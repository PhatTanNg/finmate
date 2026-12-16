import React, { useEffect, useMemo, useRef, useState } from 'react';
import { L, EN, LANG } from '../lib/i18n.js';
import { api } from '../lib/api.js';
import { Md } from '../components/ui.jsx';

const DEFAULT_QUICK = EN
  ? ['lunch 12.50', 'coffee 4', 'salary 2600', 'How much did I spend this month?', 'What is my balance?']
  : [
  'Tình hình tài chính của mình',
  'Tháng này tiêu bao nhiêu?',
  'Bao giờ mình tự do tài chính?',
  'Mình dư tiền nên làm gì?',
];

/** Tên công cụ -> nhãn ngắn để người dùng thấy AI vừa làm gì trong app. */
const TOOL_LABEL = EN ? {
  ghi_giao_dich: '✍️ Transaction logged',
  xoa_giao_dich: '🗑️ Transaction deleted',
  sua_giao_dich: '✏️ Transaction edited',
  hoan_tac_gan_nhat: '↩️ Undone',
  hoan_tac: '↩️ Undone',
  tao_tai_khoan: '🏦 Account added',
  sua_tai_khoan: '🏦 Account edited',
  xoa_tai_khoan: '🏦 Account deleted',
  capnhat_so_du: '💰 Balance updated',
  tao_muc_tieu: '🎯 Goal created',
  sua_muc_tieu: '🎯 Goal edited',
  xoa_muc_tieu: '🎯 Goal deleted',
  gop_tien_muc_tieu: '🎯 Added to goal',
  dat_ngan_sach: '📊 Budget set',
  xoa_ngan_sach: '📊 Budget removed',
  dat_phan_bo_quy: '🧺 Funds re-split',
  can_bang_phan_bo: '🧺 Funds balanced to 100%',
  chuyen_quy: '🔁 Moved between funds',
  tao_quy: '🧺 Fund saved',
  dat_muc_tieu_quy: '🧺 Fund target set',
  dong_quy: '🧺 Fund closed',
  mo_lai_quy: '🧺 Fund reopened',
  xoa_quy: '🧺 Fund deleted',
  them_nguon_thu: '💼 Income source added',
  sua_nguon_thu: '💼 Income source edited',
  xoa_nguon_thu: '💼 Income source deleted',
  them_no: '💳 Debt added',
  sua_no: '💳 Debt edited',
  xoa_no: '💳 Debt deleted',
  tra_no: '💳 Repayment logged',
  them_dau_tu: '📈 Investment added',
  xoa_dau_tu: '📈 Investment deleted',
  cap_nhat_gia: '📈 Prices updated',
  tao_giao_dich_dinh_ky: '🔁 Recurring payment set',
  sua_dinh_ky: '🔁 Recurring payment edited',
  xoa_dinh_ky: '🔁 Recurring payment deleted',
  cap_nhat_ho_so: '👤 Profile updated',
  hoan_tat_thiet_lap: '✅ Setup complete',
  ghi_nho: '🧠 Remembered',
  quen_di: '🧠 Forgotten',
  don_trung_lap: '🧹 Duplicates removed',
  xoa_het_du_lieu: '🗑️ All data erased',
} : {
  ghi_giao_dich: '✍️ Đã ghi giao dịch',
  xoa_giao_dich: '🗑️ Đã xoá giao dịch',
  sua_giao_dich: '✏️ Đã sửa giao dịch',
  hoan_tac_gan_nhat: '↩️ Đã hoàn tác',
  hoan_tac: '↩️ Đã hoàn tác',
  tao_tai_khoan: '🏦 Đã thêm tài khoản',
  sua_tai_khoan: '🏦 Đã sửa tài khoản',
  xoa_tai_khoan: '🏦 Đã xoá tài khoản',
  capnhat_so_du: '💰 Đã cập nhật số dư',
  tao_muc_tieu: '🎯 Đã tạo mục tiêu',
  sua_muc_tieu: '🎯 Đã sửa mục tiêu',
  xoa_muc_tieu: '🎯 Đã xoá mục tiêu',
  gop_tien_muc_tieu: '🎯 Đã góp vào mục tiêu',
  dat_ngan_sach: '📊 Đã đặt ngân sách',
  xoa_ngan_sach: '📊 Đã xoá ngân sách',
  dat_phan_bo_quy: '🧺 Đã chia lại quỹ',
  can_bang_phan_bo: '🧺 Đã cân bằng quỹ về 100%',
  chuyen_quy: '🔁 Đã chuyển quỹ',
  tao_quy: '🧺 Đã mở/sửa quỹ',
  dat_muc_tieu_quy: '🧺 Đã đặt mục tiêu quỹ',
  dong_quy: '🧺 Đã đóng quỹ',
  mo_lai_quy: '🧺 Đã mở lại quỹ',
  xoa_quy: '🧺 Đã xoá quỹ',
  them_nguon_thu: '💼 Đã thêm nguồn thu',
  sua_nguon_thu: '💼 Đã sửa nguồn thu',
  xoa_nguon_thu: '💼 Đã xoá nguồn thu',
  them_no: '💳 Đã thêm khoản nợ',
  sua_no: '💳 Đã sửa khoản nợ',
  xoa_no: '💳 Đã xoá khoản nợ',
  tra_no: '💳 Đã ghi trả nợ',
  them_dau_tu: '📈 Đã thêm khoản đầu tư',
  xoa_dau_tu: '📈 Đã xoá khoản đầu tư',
  cap_nhat_gia: '📈 Đã cập nhật giá',
  tao_giao_dich_dinh_ky: '🔁 Đã đặt giao dịch định kỳ',
  sua_dinh_ky: '🔁 Đã sửa khoản định kỳ',
  xoa_dinh_ky: '🔁 Đã xoá khoản định kỳ',
  cap_nhat_ho_so: '👤 Đã cập nhật hồ sơ',
  hoan_tat_thiet_lap: '✅ Đã thiết lập xong',
  ghi_nho: '🧠 Đã ghi nhớ',
  quen_di: '🧠 Đã quên',
  don_trung_lap: '🧹 Đã dọn bản trùng',
  xoa_het_du_lieu: '🗑️ Đã xoá sạch dữ liệu',
};

/** Nhãn hiện lúc AI đang làm — khác thì hiện tên công cụ để người dùng vẫn biết chuyện gì đang xảy ra. */
const DOING = EN ? {
  ghi_giao_dich: 'Logging a transaction',
  capnhat_so_du: 'Updating a balance',
  tao_tai_khoan: 'Opening an account',
  tao_muc_tieu: 'Creating a goal',
  gop_tien_muc_tieu: 'Adding to a goal',
  dat_ngan_sach: 'Setting a budget',
  dat_phan_bo_quy: 'Re-splitting funds',
  can_bang_phan_bo: 'Balancing funds',
  chuyen_quy: 'Moving funds',
  tao_quy: 'Opening a fund',
  dat_muc_tieu_quy: 'Setting a fund target',
  dong_quy: 'Closing a fund',
  them_nguon_thu: 'Adding an income source',
  them_no: 'Adding a debt',
  tra_no: 'Logging a repayment',
  them_dau_tu: 'Adding an investment',
  cap_nhat_gia: 'Updating prices',
  tao_giao_dich_dinh_ky: 'Setting a recurring payment',
  cap_nhat_ho_so: 'Updating your profile',
  ghi_nho: 'Remembering',
  hoan_tac: 'Undoing',
  don_trung_lap: 'Removing duplicates',
  xem_chi_tieu: 'Checking spending',
  xem_giao_dich: 'Searching transactions',
  xem_tai_san: 'Working out net worth',
  xem_tu_do_tai_chinh: 'Working out the freedom date',
  xem_du_bao: 'Forecasting cash flow',
  xem_ngan_sach: 'Checking budgets',
  xem_no: 'Checking debts',
  xem_dau_tu: 'Checking investments',
  xem_suc_khoe: 'Scoring financial health',
  xem_xu_huong: 'Checking trends',
  tu_van_tien_du: 'Planning spare cash',
  xem_ty_gia: 'Checking exchange rates',
  tinh_chuyen_tien: 'Working out transfer fees',
  tinh_thue: 'Working out tax',
} : {
  ghi_giao_dich: 'Đang ghi giao dịch', capnhat_so_du: 'Đang cập nhật số dư', tao_tai_khoan: 'Đang mở tài khoản',
  tao_muc_tieu: 'Đang tạo mục tiêu', gop_tien_muc_tieu: 'Đang góp vào mục tiêu', dat_ngan_sach: 'Đang đặt ngân sách',
  dat_phan_bo_quy: 'Đang chia lại quỹ', can_bang_phan_bo: 'Đang cân bằng quỹ', chuyen_quy: 'Đang chuyển quỹ',
  tao_quy: 'Đang mở quỹ', dat_muc_tieu_quy: 'Đang đặt mục tiêu quỹ', dong_quy: 'Đang đóng quỹ',
  them_nguon_thu: 'Đang thêm nguồn thu', them_no: 'Đang thêm khoản nợ', tra_no: 'Đang ghi trả nợ',
  them_dau_tu: 'Đang thêm khoản đầu tư', cap_nhat_gia: 'Đang cập nhật giá', tao_giao_dich_dinh_ky: 'Đang đặt khoản định kỳ',
  cap_nhat_ho_so: 'Đang cập nhật hồ sơ', ghi_nho: 'Đang ghi nhớ', hoan_tac: 'Đang hoàn tác', don_trung_lap: 'Đang dọn bản trùng',
  xem_chi_tieu: 'Đang xem chi tiêu', xem_giao_dich: 'Đang tra giao dịch', xem_tai_san: 'Đang tính tài sản ròng',
  xem_tu_do_tai_chinh: 'Đang tính ngày tự do tài chính', xem_du_bao: 'Đang dự báo dòng tiền', xem_ngan_sach: 'Đang xem ngân sách',
  xem_no: 'Đang xem nợ', xem_dau_tu: 'Đang xem danh mục đầu tư', xem_suc_khoe: 'Đang chấm điểm sức khoẻ tài chính',
  xem_xu_huong: 'Đang xem xu hướng', tu_van_tien_du: 'Đang tính phương án cho tiền dư', xem_ty_gia: 'Đang tra tỷ giá',
  tinh_chuyen_tien: 'Đang tính phí chuyển tiền', tinh_thue: 'Đang tính thuế',
};
const doing = (name, args = {}) => {
  const base = DOING[name] || `${L('Đang chạy', 'Running')} ${name}`;
  const bits = [args.so_tien && `${args.so_tien}${args.dong_tien ? ` ${args.dong_tien}` : ''}`, args.mo_ta || args.ten || args.quy || args.muc_tieu || args.tai_khoan || args.danh_muc]
    .filter(Boolean);
  return bits.length ? `${base}: ${bits.join(' · ')}` : base;
};

// Trần số ảnh một lượt — khớp với FINMATE_MAX_IMAGES mặc định ở máy chủ. Chặn
// ngay trên máy để người dùng biết trước khi ngồi chờ thu nhỏ mười mấy tấm rồi
// mới bị máy chủ từ chối.
const MAX_SHOTS = 10;

const history = () => (EN ? api.post('/chat/english').catch(() => {}) : Promise.resolve())
  .then(() => api.get('/chat/history'));

const THINKING = [L('Đang đọc dữ liệu của bạn…', 'Reading your data…'), L('Đang tra số liệu…', 'Looking up figures…'), L('Đang tính toán…', 'Calculating…'), L('Sắp xong rồi…', 'Almost done…')];

/** Thu nhỏ ảnh trước khi gửi: ảnh chụp điện thoại 4-8MB là thừa cho việc đọc số trên hoá đơn. */
function shrinkImage(file, max = 1600, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(L('Không đọc được ảnh này.', 'Could not read this image.'))); };
    img.src = url;
  });
}

export default function Chat({ onRefresh, offline = false }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState(0);
  const [steps, setSteps] = useState([]);   // các bước AI đang làm trong lượt hiện tại
  const [quick, setQuick] = useState(DEFAULT_QUICK);
  const [onboarding, setOnboarding] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [shots, setShots] = useState([]);   // các ảnh chờ gửi (data URL)
  const [undone, setUndone] = useState({}); // batch -> true khi đã hoàn tác
  const [props, setProps] = useState({});   // id đề xuất -> đề xuất đang chờ
  const [decided, setDecided] = useState({}); // id đề xuất -> 'done' | 'skip' | 'busy'
  const [ai, setAi] = useState(null);        // /health.llm — đang nói với AI hay với bộ luật?
  const endRef = useRef(null);
  const taRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    history().then((d) => {
      setMessages(d.messages || []);
      setOnboarding(!d.profile?.onboarded);
      setProps(Object.fromEntries((d.proposals || []).map((p) => [p.id, p])));
      const last = [...(d.messages || [])].reverse().find((m) => m.role === 'assistant');
      if (last?.data?.quick?.length) setQuick(last.data.quick);
    }).catch(() => {}).finally(() => setLoaded(true));
  }, []);

  // Người dùng phải nhìn thấy ngay mình đang nói với AI thật hay với bộ luật:
  // hai bên trả lời khác hẳn nhau, và "chưa lưu key" là lý do số một khiến
  // người ta tưởng AI hỏng trong khi nó chưa từng được bật. Tải lại sau mỗi
  // lượt để lỗi gần nhất của AI (nếu có) hiện lên ngay.
  useEffect(() => {
    api.get('/health').then((d) => setAi(d.llm || null)).catch(() => setAi(null));
  }, [messages.length]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, busy, quick, steps]);

  // Đổi câu trạng thái theo thời gian chờ để người dùng biết AI vẫn đang làm việc.
  useEffect(() => {
    if (!busy) { setPhase(0); return undefined; }
    const t = setInterval(() => setPhase((p) => Math.min(p + 1, THINKING.length - 1)), 2200);
    return () => clearInterval(t);
  }, [busy]);

  function grow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }

  async function pickImage(e) {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    // Nối vào xấp đang có chứ không thay thế: chọn ảnh trên iOS mỗi lần chỉ
    // được một album, nên "chọn thêm" là thao tác bình thường, không phải
    // trường hợp hiếm. Thay thế thì mỗi lần bấm lại là mất công chọn từ đầu.
    const conTrong = MAX_SHOTS - shots.length;
    if (conTrong <= 0) {
      setMessages((m) => [...m, { role: 'assistant', content: L(`⚠️ Mỗi lượt gửi tối đa ${MAX_SHOTS} ảnh. Gửi xấp này trước rồi chọn tiếp nhé.`, `⚠️ Up to ${MAX_SHOTS} images at a time. Send these first.`), id: `e${Date.now()}` }]);
      return;
    }
    const bo = files.slice(0, conTrong);
    const du = files.length - bo.length;
    try {
      // Thu nhỏ song song: mười ảnh chụp điện thoại làm lần lượt là chờ thấy rõ.
      const moi = await Promise.all(bo.map((f) => shrinkImage(f)));
      setShots((cu) => [...cu, ...moi]);
      if (du > 0) {
        setMessages((m) => [...m, { role: 'assistant', content: L(`⚠️ Chỉ nhận ${MAX_SHOTS} ảnh mỗi lượt nên mình bỏ qua ${du} tấm cuối.`, `⚠️ Only ${MAX_SHOTS} images at a time, so the last ${du} were skipped.`), id: `e${Date.now()}` }]);
      }
      taRef.current?.focus();
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', content: `⚠️ ${err.message}`, id: `e${Date.now()}` }]);
    }
  }

  function onEvent(ev, data) {
    if (ev === 'tool') {
      setSteps((s) => [...s.map((x) => ({ ...x, on: false })), { key: `${data.name}-${Date.now()}`, name: data.name, label: doing(data.name, data.args), on: true }]);
    } else if (ev === 'tool_done') {
      setSteps((s) => s.map((x, i) => (i === s.length - 1 ? { ...x, on: false, ok: data.ok, error: data.error } : x)));
    } else if (ev === 'thinking' && data.step > 0) {
      setSteps((s) => [...s.map((x) => ({ ...x, on: false })), { key: `think-${data.step}`, label: L('Đang soạn câu trả lời…', 'Writing the answer…'), on: true, think: true }]);
    }
  }

  async function send(msg) {
    const content = (msg ?? text).trim();
    const images = msg == null ? shots : [];
    if ((!content && !images.length) || busy) return;
    setText('');
    setShots([]);
    if (taRef.current) taRef.current.style.height = 'auto';
    const macDinh = images.length > 1 ? L('Ghi giúp mình các giao dịch trong những ảnh này.', 'Log the transactions in these images.') : L('Ghi giúp mình giao dịch trong ảnh này.', 'Log the transaction in this image.');
    setMessages((m) => [...m, { role: 'user', content: content || macDinh, images, id: `u${Date.now()}` }]);
    setBusy(true);
    setSteps([]);
    try {
      const body = { lang: LANG, message: content, ...(images.length ? { images } : {}), ...(offline ? { offline: true } : {}) };
      let r;
      try {
        r = await api.chatStream(body, onEvent);
      } catch (e) {
        // Luồng không mở được (server cũ chưa có /chat/stream, proxy không cho
        // SSE, hay 401 do khoá phiên): dùng đường thường — api.post tự xử lý
        // khoá app khi 401. Còn lỗi phát ra GIỮA luồng là lỗi thật của lượt
        // chat (ảnh sai định dạng…), không gọi lại để khỏi ghi sổ hai lần.
        if (!e.status) throw e;
        r = await api.post('/chat', body);
      }
      setMessages((m) => [...m, {
        role: 'assistant', content: r.reply, id: `a${Date.now()}`,
        data: { tools: r.tools, quick: r.quick, batch: r.batch, mutated: r.refresh, fallback: r.fallback },
      }]);
      setQuick(r.quick?.length ? r.quick : DEFAULT_QUICK);
      setOnboarding(Boolean(r.onboarding));
      if (r.refresh || r.onboarded || r.intent === 'onboarding') onRefresh?.();
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', content: `⚠️ ${L('Không gửi được', 'Could not send')}: ${e.message}`, id: `e${Date.now()}` }]);
    } finally {
      setBusy(false);
      setSteps([]);
      taRef.current?.focus();
    }
  }

  /** Bấm Đồng ý/Bỏ qua ngay dưới tin nhắn đề xuất — không cần gõ "ừ". */
  async function decide(pid, yes) {
    if (!pid || decided[pid]) return;
    setDecided((x) => ({ ...x, [pid]: 'busy' }));
    try {
      const r = await api.post(`/ai/proposals/${pid}/${yes ? 'accept' : 'reject'}`);
      if (r.ok === false) throw new Error(r.error || L('Không làm được', 'That did not work'));
      setDecided((x) => ({ ...x, [pid]: yes ? 'done' : 'skip' }));
      const p = props[pid];
      if (yes) {
        setMessages((m) => [...m, { role: 'assistant', content: L(`✅ Xong: **${p?.tieu_de || 'đề xuất'}**.${r.so_buoc > 1 ? ` (${r.so_buoc} bước)` : ''}\n_Không ưng thì bấm Hoàn tác — mọi thứ trả về như cũ._`, `✅ Done: **${p?.tieu_de || 'proposal'}**.\n_Press Undo to put everything back._`), id: `a${Date.now()}`, data: { batch: r.batch, mutated: r.mutates, tools: (r.ket_qua || []).map((x) => x.tool) } }]);
        if (r.mutates) onRefresh?.();
      } else {
        setMessages((m) => [...m, { role: 'assistant', content: L(`Được, mình bỏ qua "${p?.tieu_de || 'đề xuất'}".`, `OK, skipped "${p?.tieu_de || 'proposal'}".`), id: `a${Date.now()}` }]);
      }
    } catch (e) {
      setDecided((x) => ({ ...x, [pid]: undefined }));
      setMessages((m) => [...m, { role: 'assistant', content: `⚠️ ${e.message}`, id: `e${Date.now()}` }]);
    }
  }

  async function undoBatch(batch) {
    if (!batch || undone[batch]) return;
    if (!window.confirm(L('Trả lại toàn bộ dữ liệu về trước lượt này? (số dư, quỹ, mục tiêu đều được khôi phục)', 'Restore all data to before this turn? (balances, funds and goals)'))) return;
    setUndone((u) => ({ ...u, [batch]: 'busy' }));
    try {
      const r = await api.post('/ai/undo', { batch });
      if (r.ok === false) throw new Error(r.error || L('Không hoàn tác được', 'Could not undo'));
      setUndone((u) => ({ ...u, [batch]: true }));
      setMessages((m) => [...m, { role: 'assistant', content: L(`↩️ Đã hoàn tác ${r.so_thao_tac_hoan_tac} thao tác của lượt đó. Dữ liệu đã về như trước.`, `↩️ Undid ${r.so_thao_tac_hoan_tac} actions from that turn.`), id: `a${Date.now()}` }]);
      onRefresh?.();
    } catch (e) {
      setUndone((u) => ({ ...u, [batch]: false }));
      setMessages((m) => [...m, { role: 'assistant', content: `⚠️ ${e.message}`, id: `e${Date.now()}` }]);
    }
  }

  async function restart() {
    if (!window.confirm(L('Bắt đầu lại cuộc trò chuyện? (dữ liệu tài chính vẫn giữ nguyên)', 'Restart the chat? (your financial data is kept)'))) return;
    await api.post('/chat/reset', { keep_data: true });
    const d = await history();
    setMessages(d.messages || []);
    setQuick(DEFAULT_QUICK);
    setOnboarding(!d.profile?.onboarded);
  }

  const hint = useMemo(
    () => (offline
      ? L('📴 Đang ngoại tuyến — bộ luật trả lời: ghi chi tiêu, hỏi số liệu, tạo mục tiêu vẫn được; đọc ảnh hoá đơn cần mạng.', '📴 Offline: the built-in rules still log and answer.')
      : onboarding
        ? L('Đang làm quen — cứ trả lời tự nhiên như nhắn tin nhé.', 'Getting to know you.')
        : L('Nhắn tự nhiên: ghi chi tiêu, hỏi số liệu, đặt mục tiêu, xin lời khuyên. Hoặc chụp hoá đơn 📷.', 'Type it like a text: “lunch 12.50”, “salary 2600”, or ask what you spent.')),
    [onboarding, offline],
  );

  return (
    <div className="chat">
      <div className="page-h chat-h">
        <div>
          <h1>{L('Cố vấn tài chính', 'Money assistant')}</h1>
          <p>{hint}</p>
        </div>
        <button className="btn sm ghost" onClick={restart} title={L('Bắt đầu lại cuộc trò chuyện', 'Restart chat')}>↻</button>
      </div>
      {ai && !offline && (
        <div className={`ai-mode ${ai.enabled ? (ai.trang_thai?.loi_gan_nhat ? 'warn' : 'on') : 'off'}`}>
          {ai.enabled
            ? (ai.trang_thai?.loi_gan_nhat
              ? <>⚠️ AI <b>{ai.model}</b> {L('đang lỗi', 'has an error')}: <code>{String(ai.trang_thai.loi_gan_nhat).slice(0, 110)}</code>{' '}
                <button className="lnk" onClick={() => { location.hash = 'settings'; }}>{L('Kiểm tra key', 'Check key')}</button></>
              : <>🤖 {L('Cố vấn AI đang bật', 'AI advisor on')} · <b>{ai.model}</b></>)
            : <>📐 {L('Đang trả lời bằng', 'Answering with')} <b>{L('bộ luật', 'built-in rules')}</b> — {L('chưa có key AI được lưu.', 'no AI key saved.')}{' '}
              <button className="lnk" onClick={() => { location.hash = 'settings'; }}>{L('Dán key trong Cài đặt', 'Add a key in Settings')}</button></>}
        </div>
      )}

      <div className="chat-scroll">
        {loaded && messages.length === 0 && (
          <div className="chat-empty">
            <div className="chat-empty-ic">💬</div>
            <b>{L('Chào bạn!', 'Hi!')}</b>
            <p>{L('Mình là cố vấn tài chính riêng của bạn. Kể mình nghe bạn đang tiêu gì, kiếm được bao nhiêu, hay đang lo điều gì về tiền bạc.', 'Tell me what you spend and earn, and I keep the books.')}</p>
          </div>
        )}

        {messages.map((m) => {
          const acts = (m.data?.tools || []).map((t) => TOOL_LABEL[t]).filter(Boolean);
          const batch = m.data?.batch;
          const canUndo = m.role === 'assistant' && m.data?.mutated && batch;
          const fb = m.data?.fallback;
          const pid = m.data?.proposal;
          const prop = pid && m.intent === 'proposal' ? props[pid] : null;
          const showButtons = prop && prop.trang_thai === 'pending' && !decided[pid];
          const origin = m.intent === 'ingest' ? L('💳 Tự động từ ngân hàng', '💳 From your bank') : m.intent === 'brief' ? L('☀️ Bản tin sáng', '☀️ Morning brief') : m.intent === 'autopilot' ? L('🤖 Tự lái đã làm', '🤖 Autopilot') : m.intent === 'ai_review' ? L('🔍 Tự rà soát', '🔍 Auto review') : null;
          return (
            <div key={m.id ?? `${m.role}${m.created_at}${m.content?.slice(0, 8)}`} className={`msg ${m.role}`}>
              <div className="av">{m.role === 'user' ? '' : 'F'}</div>
              <div className="bub-wrap">
                <div className="bub">
                  {(m.images?.length || m.image) && (
                    <div className={`shots${(m.images?.length || 1) > 1 ? ' many' : ''}`}>
                      {(m.images?.length ? m.images : [m.image]).map((src, i) => (
                        <img key={src.slice(-24) + i} className="shot" src={src} alt={m.images?.length > 1 ? `${L('ảnh đã gửi', 'sent image')} ${i + 1}/${m.images.length}` : L('ảnh đã gửi', 'sent image')} />
                      ))}
                    </div>
                  )}
                  <Md text={m.content} />
                </div>
                {(showButtons || decided[pid]) && (
                  <div className="prop-card">
                    {showButtons
                      ? (
                        <div className="prop">
                          <div className="ic">💡</div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="t">{prop.tieu_de}</div>
                            {prop.hanh_dong?.length > 1 && <div className="s">{prop.hanh_dong.length} {L('bước, làm một lượt — hoàn tác được cả cụm.', 'steps in one go, undone together.')}</div>}
                            <div className="btns">
                              <button className="btn primary sm" onClick={() => decide(pid, true)}>{L('Đồng ý, làm đi', 'Yes, do it')}</button>
                              <button className="btn sm" onClick={() => decide(pid, false)}>{L('Bỏ qua', 'Skip')}</button>
                            </div>
                          </div>
                        </div>
                      )
                      : <span className="act-chip dim">{decided[pid] === 'busy' ? L('⏳ Đang làm…', '⏳ Working…') : decided[pid] === 'done' ? L('✅ Đã làm', '✅ Done') : L('Đã bỏ qua', 'Skipped')}</span>}
                  </div>
                )}
                {(acts.length > 0 || canUndo || fb || origin) && (
                  <div className="acts-done">
                    {origin && <span className="act-chip">{origin}</span>}
                    {[...new Set(acts)].map((a) => <span key={a} className="act-chip">{a}</span>)}
                    {canUndo && (undone[batch] === true
                      ? <span className="act-chip dim">↩️ {L('Đã hoàn tác lượt này', 'Turn undone')}</span>
                      : <button className="act-chip undo" disabled={undone[batch] === 'busy'} onClick={() => undoBatch(batch)} title={L('Trả dữ liệu về trước lượt này', 'Restore data to before this turn')}>↩️ {L('Hoàn tác lượt này', 'Undo this turn')}</button>)}
                    {fb && (fb.offline
                      ? <span className="act-chip" title={fb.ly_do || ''}>📴 {L('Bộ luật trả lời — đang ngoại tuyến', 'Built-in rules: offline')}</span>
                      : <span className="act-chip warn" title={fb.ly_do || ''}>📐 {L('Bộ luật trả lời — AI không phản hồi được', 'Built-in rules: AI did not respond')}{fb.ly_do ? `: ${String(fb.ly_do).slice(0, 80)}` : ''}</span>)}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {busy && (
          <div className="msg assistant">
            <div className="av">F</div>
            <div className="bub-wrap">
              <div className="bub typing"><span /><span /><span /></div>
              {steps.length > 0
                ? (
                  <div className="steps-live">
                    {steps.map((s) => (
                      <div key={s.key} className={`step ${s.on ? 'on' : ''} ${s.ok === false ? 'bad' : ''}`}>
                        {s.on ? '⏳' : s.ok === false ? '⚠️' : s.think ? '💬' : '✅'} {s.label}{s.ok === false && s.error ? ` — ${s.error}` : ''}
                      </div>
                    ))}
                  </div>
                )
                : <div className="think">{THINKING[phase]}</div>}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="chat-foot">
        {!busy && quick?.length > 0 && (
          <div className="quick">
            {quick.map((q) => <button key={q} onClick={() => send(q)}>{q}</button>)}
          </div>
        )}
        {shots.length > 0 && (
          <div className="pending-shot">
            <div className="thumbs">
              {shots.map((src, i) => (
                <div className="thumb" key={src.slice(-24) + i}>
                  <img src={src} alt={`${L('ảnh sắp gửi', 'image to send')} ${i + 1}`} />
                  {shots.length > 1 && <span className="n">{i + 1}</span>}
                  <button
                    className="x"
                    onClick={() => setShots((cu) => cu.filter((_, j) => j !== i))}
                    aria-label={`${L('Bỏ ảnh', 'Remove image')} ${i + 1}`}
                  >✕</button>
                </div>
              ))}
            </div>
            <span>
              {shots.length > 1 ? `${shots.length} ${L('ảnh sẽ gửi kèm', 'images attached')}` : L('Ảnh sẽ gửi kèm', 'Image attached')}
              {L(' — nhắn thêm gì đó hoặc bấm gửi luôn.', ': add a message or just send.')}
            </span>
            <button onClick={() => setShots([])} aria-label={L('Bỏ hết ảnh', 'Remove all images')}>✕</button>
          </div>
        )}
        <div className="chat-in">
          {/* KHÔNG đặt capture="environment": thuộc tính đó bảo iOS "ô này để
              chụp", nên Safari mở thẳng camera và không hiện bảng chọn — không
              có cách nào lấy ảnh có sẵn trong máy. Bỏ đi thì iOS hiện đủ
              "Thư viện ảnh / Chụp ảnh / Chọn tệp", vốn là thứ người ta cần
              nhất: ảnh chụp màn hình số dư, danh mục chứng khoán đã lưu sẵn. */}
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={pickImage} />
          <button
            className={`attach ${shots.length ? 'on' : ''}`}
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            title={L(`Gửi ảnh: hoá đơn, sao kê, màn hình số dư, danh mục chứng khoán. Chọn được nhiều tấm một lúc (tối đa ${MAX_SHOTS}).`, `Send receipts or statements (up to ${MAX_SHOTS} images).`)}
            aria-label={L('Gửi ảnh từ thư viện hoặc chụp mới — chọn được nhiều tấm', 'Add photos')}
          >
            📷{shots.length > 1 && <span className="badge">{shots.length}</span>}
          </button>
          <textarea
            ref={taRef}
            className="inp"
            rows={1}
            enterKeyHint="send"
            placeholder={shots.length ? L(`Ghi chú thêm cho ${shots.length > 1 ? `${shots.length} ảnh` : 'ảnh'} (không bắt buộc)…`, 'Add a note (optional)…') : L('Nhắn cho cố vấn của bạn…', 'Try “lunch 12.50”')}
            value={text}
            onChange={(e) => { setText(e.target.value); grow(e.target); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
          />
          <button className="send" onClick={() => send()} disabled={busy || (!text.trim() && !shots.length)} aria-label={L('Gửi', 'Send')}>
            {busy ? '…' : '➤'}
          </button>
        </div>
      </div>
    </div>
  );
}
