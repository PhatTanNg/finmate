/** Điều phối hội thoại: onboarding -> nhận diện ý định -> hành động -> trả lời. */
import { all, get, insert, update, run } from '../../db.js';
import { today, monthKey, monthStart, monthEnd } from '../../util/date.js';
import { norm } from '../../util/vi.js';
import { detectIntent, looksLikeQuestion } from './nlu.js';
import { HANDLERS } from './handlers.js';
import { replyEnglish, QUICK_EN } from './english.js';
import { handleOnboarding, startOnboarding, currentOnboardingQuestion } from './onboarding.js';
import { llmEnabled, classify, answer, llmStatus, llmPaused } from './llm.js';
import { baseCurrency } from '../fx.js';
import { latestPending, acceptProposal, rejectProposal, getProposal } from '../ai_proposals.js';

/**
 * "ừ" / "thôi" ngay sau một đề xuất là câu trả lời cho đề xuất đó — xử lý
 * chắc chắn ở đây, trước cả AI, để một chữ "ừ" không bao giờ bị hiểu thành
 * câu chào hay câu hỏi mở. Chỉ áp dụng khi tin gần nhất của cố vấn ĐÚNG là
 * một đề xuất; còn "ok" giữa chừng một cuộc trò chuyện khác thì để yên.
 */
const YES = new Set(['u', 'um', 'ok', 'oke', 'okay', 'okie', 'yes', 'dong y', 'lam di', 'lam luon', 'cu lam', 'cu lam di', 'duyet', 'chap nhan', 'dc', 'duoc', 'duoc roi', 'ok lam di', 'lam thoi', 'lam ngay', 'chot', 'chot luon', 'dong y lam', 'ok ban', 'ok nhe', 'u nhe', 'u lam di', 'u dong y', 'ok dong y', 'lam giup minh', 'lam giup toi', 'lam luon di', 'go', 'yep', 'yup', 'ua', 'uh', 'uhm', 'dung roi', 'dung', 'ok lam', 'lam']);
const NO = new Set(['thoi', 'bo qua', 'khong', 'ko', 'k', 'khong can', 'thoi khoi', 'de sau', 'huy', 'tu choi', 'khong lam', 'dung lam', 'no', 'nope', 'thoi di', 'khoi', 'bo di', 'khong dong y', 'thoi khong can', 'de sau di', 'khong nhe', 'thoi nhe']);
function answersProposal(message) {
  const n = norm(message).replace(/[!.,?~]+$/g, '').trim();
  if (!n || n.split(/\s+/).length > 5) return null;
  const yes = YES.has(n);
  const no = !yes && NO.has(n);
  if (!yes && !no) return null;
  const last = get("SELECT intent, data FROM chat_messages WHERE role = 'assistant' ORDER BY id DESC LIMIT 1");
  const lastIsProposal = last?.intent === 'proposal' || last?.intent === 'brief';
  const pending = latestPending();
  if (!pending || !lastIsProposal) return null;
  // Tin gần nhất là chính đề xuất đó (hoặc bản tin nhắc tới nó) -> trả lời cho nó.
  const pid = safeParse(last?.data).proposal || pending.id;
  const p = getProposal(pid) || pending;
  if (p.trang_thai !== 'pending') return null;
  return { yes, proposal: p };
}
import { runAgent, agentEnabled } from './agent.js';
import { totals } from '../reports.js';
import { netWorth } from '../networth.js';
import { fireStats, emergencyStatus } from '../fire.js';
import { healthScore } from '../advisor.js';
import { generateInsights } from '../insights.js';
import { safeToSpend } from '../forecast.js';
import { findTopic, answerTopic } from './knowledge.js';
import { detectLifeEvent, answerLifeEvent } from './life_events.js';

function saveMessage(role, content, intent = null, data = {}) {
  return insert('chat_messages', { role, content, intent, data: JSON.stringify(data || {}) });
}

export function history(limit = 100) {
  return all('SELECT * FROM chat_messages ORDER BY id ASC LIMIT ?', [limit]).map((m) => ({
    ...m,
    data: safeParse(m.data),
  }));
}

function safeParse(s) {
  try {
    return JSON.parse(s || '{}');
  } catch {
    return {};
  }
}

/** Số liệu tóm tắt để LLM (nếu bật) trả lời câu hỏi mở mà không bịa. */
function snapshotContext() {
  const mk = monthKey();
  const t = totals(monthStart(mk), monthEnd(mk));
  const nw = netWorth();
  const f = fireStats();
  const ef = emergencyStatus();
  const h = healthScore();
  return {
    thang_hien_tai: mk,
    thu_thang_nay: t.income,
    chi_thang_nay: t.expense,
    ty_le_tiet_kiem: Math.round(t.savings_rate * 100) + '%',
    tai_san_rong: nw.net,
    co_cau_tai_san: nw.breakdown,
    quy_khan_cap_thang: ef.months_covered,
    so_tien_can_de_tu_do: f.fi_number,
    ngay_du_kien_tu_do: f.fi_date,
    thu_nhap_thu_dong_thang: f.passive_income.total,
    chi_phi_song_thang: f.monthly_expense,
    doi_du_thang: f.monthly_surplus,
    diem_suc_khoe: h.score,
    an_toan_tieu_con_lai: safeToSpend().available,
    quy: all('SELECT name, percent, balance FROM funds'),
    muc_tieu: all("SELECT name, target_amount, current_amount, deadline FROM goals WHERE status='active'"),
    no: all("SELECT name, balance, interest_rate FROM debts WHERE status='active'"),
    nguon_thu: all('SELECT name, type, net_amount FROM income_streams WHERE active=1'),
  };
}

const OPEN_QUESTION_INTENTS = new Set(['unknown']);

/** Ý định chỉ đọc dữ liệu — an toàn để trả lời ngay cả khi đang thiết lập. */
const READ_INTENTS = new Set([
  'query_balance', 'query_spending', 'query_networth', 'query_fire', 'query_forecast',
  'query_debt', 'query_goal', 'query_budget', 'query_investment', 'query_income',
  'query_fx', 'query_tax', 'summary', 'help',
]);

/**
 * Dấu hiệu một khoản ĐÃ TIÊU/ĐÃ THU xong, xảy ra một lần tại một thời điểm:
 * "tối qua", "sáng nay", "vừa mua"... Đây là thứ phân biệt câu ghi sổ thật
 * với câu khai báo trong lúc thiết lập ("thuê nhà 5 triệu" là chi phí cố
 * định hằng tháng, còn "tối qua cà phê 40k" là một giao dịch cụ thể).
 */
const ONE_OFF_MOMENT = /\b(hom qua|hom kia|hom nay|toi qua|toi nay|sang nay|sang qua|trua nay|trua qua|chieu nay|chieu qua|dem qua|ban nay|luc nay|khi nay|nay vua|vua moi|vua an|vua mua|vua tra|vua di|moi an|moi mua|moi tra|tuan truoc|tuan roi)\b/;

/** Dấu hiệu khoản lặp lại hằng kỳ — không phải giao dịch một lần. */
const RECURRING_HINT = /(moi thang|hang thang|\/ ?thang|mot thang|moi tuan|hang tuan|moi nam|hang nam|dinh ky|thuong xuyen|trung binh)/;

/** Ý định ghi/sửa dữ liệu — không được để câu hỏi kiến thức chiếm chỗ. */
const WRITE_INTENTS = new Set([
  'add_expense', 'add_income', 'add_transfer', 'add_account', 'add_income_stream', 'add_debt',
  'add_holding', 'add_recurring', 'create_goal', 'create_budget', 'set_allocation', 'set_price',
  'update_profile', 'undo', 'contribute_goal', 'pay_debt',
]);

/** Lượt hội thoại gần nhất (đúng thứ tự thời gian) — dùng làm ngữ cảnh cho AI. */
function recent(limit = 30) {
  return all('SELECT role, content, intent FROM chat_messages ORDER BY id DESC LIMIT ?', [limit]).reverse();
}

/** Gợi ý nút bấm nhanh sau khi agent trả lời — tuỳ theo đang thiết lập hay dùng thường. */
function quickFor(onboarding) {
  return onboarding
    ? ['Bỏ qua bước này', 'Mình chưa rõ, giải thích giúp', 'Xong rồi, xem tổng quan']
    : ['Tình hình tài chính của mình', 'Tháng này tiêu bao nhiêu?', 'Mình nên làm gì tiếp theo?', 'Bao giờ mình tự do tài chính?'];
}

/**
 * Trả lời một câu hỏi bằng đường xử lý thường: cơ sở tri thức -> bộ luật ->
 * handler. Không lưu tin nhắn, để nơi gọi tự quyết định lưu thế nào.
 */
async function answerNormally(message) {
  let { intent, score, entities, is_question } = detectIntent(message);

  // Biến cố lớn của đời phải được chặn TRƯỚC bộ luật: "vừa ly hôn", "vợ sắp
  // sinh", "được thừa kế đất" đều bị bộ luật quy về ý định ghi sổ sai (cập
  // nhật hồ sơ, hỏi giá món đồ, hỏi mã cổ phiếu) và trả lời rất vô duyên đúng
  // lúc người dùng cần cố vấn nhất.
  const sukien = detectLifeEvent(message);
  if (sukien) {
    const res = answerLifeEvent(sukien);
    if (res) return { ...res, intent: 'life_event', score: 9 };
  }

  // Câu hỏi kiến thức tài chính (không kèm số tiền, không phải lệnh ghi sổ)
  // -> trả lời bằng cơ sở tri thức, gắn với số liệu thật của người dùng.
  // Bỏ qua khi bộ luật đã khớp rất chắc (score 9: tỷ giá, kiều hối, thuế...)
  // vì các handler đó trả lời sát tình huống hơn bài viết kiến thức chung.
  if (!entities.amount && !WRITE_INTENTS.has(intent) && score < 9) {
    const topic = findTopic(message);
    if (topic) {
      return {
        reply: answerTopic(topic), intent: 'explain', topic: topic.key, score,
        quick: ['Việc nên làm tiếp theo', 'Tình hình tài chính của mình', 'Bao giờ tự do tài chính'],
      };
    }
  }

  // bộ luật không chắc -> nhờ LLM phân loại (nếu có cấu hình)
  if ((intent === 'unknown' || score < 3) && llmEnabled()) {
    const guess = await classify(message, { currency: baseCurrency() });
    if (guess && guess.confidence >= 0.5 && HANDLERS[guess.intent]) {
      intent = guess.intent;
      if (guess.amount && !entities.amount) entities.amount = guess.amount;
    }
  }

  const handler = HANDLERS[intent] || HANDLERS.unknown;
  let result;
  try {
    // Vài handler gọi internet (giá thị trường, giá vàng) nên là async — chờ được cả hai kiểu.
    result = (await handler(message, entities)) || HANDLERS.unknown(message, entities);
  } catch (e) {
    result = { reply: `Mình gặp trục trặc khi xử lý: ${e.message}. Bạn thử diễn đạt khác giúp mình nhé.` };
  }

  // câu hỏi mở: để LLM diễn giải dựa trên số liệu thật
  if (OPEN_QUESTION_INTENTS.has(intent) && is_question && llmEnabled()) {
    const llmReply = await answer(message, snapshotContext(), { currency: baseCurrency() });
    if (llmReply) result = { reply: llmReply, data: result.data, quick: result.quick };
  }

  return { ...result, intent, score };
}

/**
 * Người dùng có thể dựng xong dữ liệu mà không đi qua cuộc trò chuyện thiết
 * lập: nhập tay ở các tab, khôi phục bản sao lưu, hay để tự động hoá đọc tin
 * nhắn ngân hàng. Khi đó cờ `onboarded` vẫn bằng 0 và app sẽ hỏi lại "Tiền
 * đang nằm ở đâu?" với một người đã có hàng trăm giao dịch — vừa vô duyên vừa
 * nuốt mất câu hỏi thật của họ. Có đủ tài khoản và giao dịch thì coi như xong.
 */
function alreadySetUp() {
  const accounts = get('SELECT COUNT(*) n FROM accounts WHERE is_active = 1')?.n || 0;
  const tx = get('SELECT COUNT(*) n FROM transactions')?.n || 0;
  const done = accounts >= 2 && tx >= 20;
  if (done) update('profile', 1, { onboarded: 1, onboarding_step: 'done' });
  return done;
}

/** Ảnh gửi kèm phải là data URL ảnh, không quá lớn — chặn ngay ở cửa. */
const IMAGE_RE = /^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=\s]+$/;
export function validImage(image) {
  if (!image) return null;
  const s = String(image);
  if (s.length > 6_000_000) throw new Error('Ảnh quá lớn (tối đa ~4MB). Hãy chụp lại hoặc thu nhỏ ảnh.');
  if (!IMAGE_RE.test(s)) throw new Error('Ảnh không hợp lệ: chỉ nhận JPEG, PNG, GIF, WebP.');
  return s;
}

/**
 * Trần số ảnh một lượt. Đọc lúc gọi chứ không lúc nạp module, để đổi biến môi
 * trường là có hiệu lực ngay mà không phải khởi động lại.
 *
 * Vì sao 10 chứ không phải trần của API: Claude nhận tới 100 ảnh mỗi request
 * (600 với model cửa sổ 1 triệu token), nhưng ba thứ khác chạm trần trước.
 *  - Tiền: mỗi ảnh 1600px tốn khoảng 2.500 token thị giác. Mười ảnh là 25.000
 *    token đầu vào cho MỘT câu hỏi — người dùng trả bằng khoá API của chính họ.
 *  - Kích thước request: trần 32MB cho cả lượt, mà lịch sử hội thoại và mô tả
 *    công cụ cũng nằm trong đó.
 *  - Việc thật: xấp hoá đơn một buổi đi chợ hiếm khi quá mười tờ.
 */
const maxImages = () => Math.max(1, Number(process.env.FINMATE_MAX_IMAGES) || 10);

/** Tổng dung lượng ảnh một lượt. Dưới trần 32MB của API, chừa chỗ cho lịch sử. */
const TONG_ANH_TOI_DA = 20_000_000;

/**
 * Nhiều ảnh một lượt: một xấp hoá đơn, sao kê chụp làm mấy trang.
 *
 * Nhận cả `image` lẻ (đường cũ, vẫn còn client cũ gọi) lẫn `images` mảng, và
 * luôn trả về mảng — chỗ gọi không phải phân biệt hai dạng nữa.
 */
export function validImages(images, image = null) {
  const raw = [...(Array.isArray(images) ? images : []), ...(image ? [image] : [])]
    .map((x) => (x == null ? '' : String(x)))
    .filter(Boolean);
  if (!raw.length) return [];
  const tran = maxImages();
  if (raw.length > tran) {
    throw new Error(`Nhiều ảnh quá — mỗi lượt gửi tối đa ${tran} ảnh. Hãy gửi làm vài lượt.`);
  }
  const ok = raw.map(validImage);
  const tong = ok.reduce((n, x) => n + x.length, 0);
  if (tong > TONG_ANH_TOI_DA) {
    throw new Error('Tổng dung lượng ảnh quá lớn. Hãy bớt vài ảnh rồi gửi lại.');
  }
  return ok;
}

/**
 * @param {string} text
 * @param {{image?: string|null, images?: string[], onEvent?: (ev: object) => void}} [opts]
 *   image   một ảnh kèm theo (data URL) — đường cũ, client cũ vẫn gọi.
 *   images  nhiều ảnh một lượt: xấp hoá đơn, sao kê chụp làm mấy trang.
 *   onEvent nhận tiến trình từng bước (đang suy nghĩ, đang gọi công cụ nào) để
 *           giao diện hiện theo thời gian thực thay vì ba chấm chờ đợi.
 */
export async function chat(text, { image = null, images = null, onEvent = null, offline = false, lang = 'vi' } = {}) {
  const message = String(text || '').trim();
  const imgs = validImages(images, image);
  if (!message && !imgs.length) return { reply: lang === 'en' ? 'What would you like to ask?' : 'Bạn muốn hỏi gì nào?', quick: [] };
  // Không lưu ảnh vào lịch sử (nặng và không cần thiết), chỉ ghi dấu là có ảnh
  // và có mấy tấm — để đọc lại lịch sử còn hiểu lượt đó dựa trên những gì.
  const dauAnh = imgs.length > 1 ? `\n📷 [đã gửi kèm ${imgs.length} ảnh]` : '\n📷 [đã gửi kèm ảnh]';
  const loiMacDinh = imgs.length > 1 ? 'Ghi giúp mình các giao dịch trong những ảnh này.' : 'Ghi giúp mình giao dịch trong ảnh này.';
  saveMessage('user', imgs.length ? `${message || loiMacDinh}${dauAnh}` : message, null, imgs.length ? { image: true, images: imgs.length } : {});

  // English without an AI model uses its own rules; with a model, the model is asked to answer in English.
  if (lang === 'en' && !imgs.length && (offline || !agentEnabled() || llmPaused())) {
    const res = replyEnglish(message);
    saveMessage('assistant', res.reply, res.intent);
    return { ...res, quick: QUICK_EN };
  }

  const p = get('SELECT * FROM profile WHERE id = 1') || {};
  const isOnboarding = !p.onboarded && !alreadySetUp();

  // Gật/lắc cho đề xuất đang chờ: làm ngay, không cần model.
  const ans = !imgs.length ? answersProposal(message) : null;
  if (ans) {
    if (ans.yes) {
      const r = acceptProposal(ans.proposal.id, { source: 'proposal' });
      const reply = r.ok
        ? `✅ Xong: **${ans.proposal.tieu_de}**.${r.so_buoc > 1 ? ` (${r.so_buoc} bước)` : ''}\n_Không ưng thì bấm Hoàn tác hoặc nhắn "hoàn tác"._`
        : `⚠️ Mình chưa làm được: ${r.error}`;
      if (r.mutates) generateInsights();
      saveMessage('assistant', reply, 'proposal_done', { proposal: ans.proposal.id, batch: r.batch, mutated: !!r.mutates, tools: (r.ket_qua || []).map((x) => x.tool) });
      return { reply, intent: 'proposal_done', refresh: !!r.mutates, batch: r.batch, tools: (r.ket_qua || []).map((x) => x.tool), quick: quickFor(isOnboarding) };
    }
    rejectProposal(ans.proposal.id);
    const reply = `Được, mình bỏ qua "${ans.proposal.tieu_de}". Có gì đổi ý cứ nói.`;
    saveMessage('assistant', reply, 'proposal_skip', { proposal: ans.proposal.id });
    return { reply, intent: 'proposal_skip', quick: quickFor(isOnboarding) };
  }

  // Ưu tiên AI cố vấn: hiểu ngữ cảnh cả cuộc trò chuyện và tự thao tác trong app.
  // Không cấu hình LLM (hoặc gọi lỗi) thì lùi về bộ luật tiếng Việt bên dưới.
  let fallback = null;
  // Giao diện báo đang mất mạng (navigator.onLine): không gọi model cho phí
  // thời gian, đi thẳng vào bộ luật và nói rõ vì sao.
  if (offline && agentEnabled()) {
    fallback = { nguon: 'rules', ly_do: 'offline', offline: true };
  } else if (agentEnabled() && llmPaused()) {
    fallback = { nguon: 'rules', ly_do: 'mất kết nối tới máy chủ AI, tạm dùng bộ luật', offline: true };
  } else if (agentEnabled()) {
    const prior = recent(30).slice(0, -1); // bỏ chính câu vừa lưu
    const res = await runAgent(message, prior, { onboarding: isOnboarding, images: imgs, onEvent, lang });
    if (res) {
      if (res.mutated) generateInsights();
      saveMessage('assistant', res.reply, isOnboarding ? 'onboarding' : 'agent', { tools: res.calls, batch: res.batch, mutated: res.mutated });
      return {
        reply: res.reply,
        intent: isOnboarding && !res.onboarded ? 'onboarding' : 'agent',
        tools: res.calls,
        batch: res.batch,
        refresh: res.mutated,
        onboarding: isOnboarding && !res.onboarded,
        onboarded: res.onboarded || undefined,
        quick: quickFor(isOnboarding && !res.onboarded),
      };
    }
    // AI có bật mà không trả lời được: nói cho giao diện biết để người dùng
    // không tưởng câu trả lời theo mẫu bên dưới là của AI.
    fallback = { nguon: 'rules', ly_do: llmStatus().loi_gan_nhat || 'model không trả lời được', ...(llmPaused() ? { offline: true } : {}) };
  }

  // The model failed: an English reader still gets the English rules, not the Vietnamese ones.
  if (lang === 'en' && !imgs.length) {
    const res = replyEnglish(message);
    saveMessage('assistant', res.reply, res.intent);
    return { ...res, quick: QUICK_EN, ...(fallback ? { fallback } : {}) };
  }

  if (lang === 'en' && !agentEnabled()) {
    const reply = 'Reading receipts needs an AI key (add one in Settings). Type the amount and shop instead, like “lunch 12.50”.';
    saveMessage('assistant', reply, 'no_vision');
    return { reply, intent: 'no_vision', quick: QUICK_EN };
  }

  if (imgs.length && !agentEnabled()) {
    const reply = 'Mình nhận được ảnh rồi, nhưng đọc hoá đơn cần bật cố vấn AI (điền FINMATE_LLM_KEY trong Cài đặt). Hiện tại bạn nhắn cho mình số tiền và nơi chi, mình ghi ngay.';
    saveMessage('assistant', reply, 'no_vision');
    return { reply, intent: 'no_vision', quick: quickFor(isOnboarding) };
  }

  if (isOnboarding) {
    // Đang thiết lập nhưng người dùng hỏi một câu thật ("số dư AIB còn bao
    // nhiêu?", "mình nên trả khoản nào trước?") thì phải trả lời câu hỏi đó
    // rồi quay lại bước đang dở — tuyệt đối không được coi câu hỏi là dữ liệu
    // khai báo, vì như vậy vừa mất câu hỏi vừa ghi sai số liệu tài chính.
    const probe = detectIntent(message);
    // Câu hỏi có kèm con số vẫn là câu hỏi khi ý định là tra cứu — "1 euro
    // bằng bao nhiêu tiền Việt?" không được ghi thành lương 1 EUR/tháng.
    const asking = looksLikeQuestion(message)
      && !WRITE_INTENTS.has(probe.intent)
      && (!probe.entities.amount || READ_INTENTS.has(probe.intent));
    if (asking) {
      const ans = await answerNormally(message);
      if (ans?.reply) {
        const step = currentOnboardingQuestion();
        const reply = step ? `${ans.reply}\n\n---\nMình quay lại phần thiết lập nhé — ${step}` : ans.reply;
        saveMessage('assistant', reply, 'onboarding-answer', { intent: ans.intent });
        return { reply, intent: ans.intent, onboarding: true, quick: quickFor(true) };
      }
    }

    // Đang thiết lập nhưng người dùng ghi một khoản vừa tiêu ("tối qua cà phê
    // 40k") thì phải ghi ĐÚNG khoản đó rồi quay lại bước đang dở. Nếu để câu
    // này rơi vào bộ hỏi đáp thiết lập, 40k sẽ bị ghi thành *lương tháng* —
    // sai hẳn hồ sơ tài chính mà người dùng không hề hay biết. Chỉ nhận khi
    // câu có mốc thời gian một lần và không mang nghĩa lặp hằng kỳ, để các
    // câu khai báo thật ("thuê nhà 5 triệu", "lương 30 triệu") vẫn đi đúng
    // đường thiết lập.
    const n = norm(message);
    const recording = !asking
      && (probe.intent === 'add_expense' || probe.intent === 'add_income' || probe.intent === 'add_transfer')
      && probe.entities.amount
      && ONE_OFF_MOMENT.test(n)
      && !RECURRING_HINT.test(n);
    if (recording) {
      const res = await answerNormally(message);
      if (res?.reply) {
        if (res.refresh) generateInsights();
        const step = currentOnboardingQuestion();
        const reply = step ? `${res.reply}\n\n---\nMình quay lại phần thiết lập nhé — ${step}` : res.reply;
        saveMessage('assistant', reply, 'onboarding-record', { intent: res.intent });
        return { reply, intent: res.intent, onboarding: true, refresh: true, quick: quickFor(true) };
      }
    }

    const res = handleOnboarding(message);
    saveMessage('assistant', res.reply, 'onboarding', { step: res.step });
    return { ...res, onboarding: !res.onboarded, intent: 'onboarding', ...(fallback ? { fallback } : {}) };
  }

  const result = await answerNormally(message);
  if (result.refresh) generateInsights();
  saveMessage('assistant', result.reply, result.intent, result.data ? { intent: result.intent } : {});
  return fallback ? { ...result, fallback } : result;
}

export function ensureWelcome() {
  const count = get('SELECT COUNT(*) c FROM chat_messages').c;
  if (count > 0) return null;
  const p = get('SELECT * FROM profile WHERE id = 1') || {};
  if (!p.onboarded) {
    const start = startOnboarding();
    saveMessage('assistant', start.reply, 'onboarding', { step: start.step });
    return start;
  }
  // Đã setup xong: chào lại kèm tình hình hiện tại thay vì hỏi onboarding.
  const back = HANDLERS.greeting('', {});
  saveMessage('assistant', back.reply, 'greeting');
  return back;
}

export function resetChat({ keepData = true } = {}) {
  run('DELETE FROM chat_messages');
  if (!keepData) update('profile', 1, { onboarded: 0, onboarding_step: 'welcome' });
  return ensureWelcome();
}

export { startOnboarding };
