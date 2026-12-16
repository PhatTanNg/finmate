import React, { useEffect, useState } from 'react';
import { L, EN, catName } from '../lib/i18n.js';
import { api } from '../lib/api.js';
import { Card, Progress, BarChart, Donut, Empty, Money } from '../components/ui.jsx';
import { InstallNudge } from '../components/Install.jsx';
import { short, pct, vnDate, monthLabel } from '../lib/format.js';

const ACC_ICON = { bank: '🏦', savings: '🔒', ewallet: '📱', cash: '💵', credit: '💳', credit_card: '💳', investment: '📈', brokerage: '📈', crypto: '🪙', real_estate: '🏠', loan: '🧾' };
const SEV_ICON = { danger: '🔴', warn: '🟠', info: '💡' };

/**
 * Trang chủ kiểu app ngân hàng: một con số lớn, thẻ tài khoản cuộn ngang, hàng
 * hành động nhanh, rồi tới phần cố vấn đang đề xuất gì và giao dịch gần đây.
 * Mọi thứ đều chạm được để đi tiếp — nhưng việc nào cố vấn làm được thì làm
 * ngay tại đây bằng nút Đồng ý.
 */
export default function Dashboard({ d, go, onRefresh }) {
  const [props, setProps] = useState([]);
  const [busy, setBusy] = useState(null);
  const [done, setDone] = useState({});

  const loadProps = () => api.get('/ai/proposals').then((r) => setProps(r.proposals || [])).catch(() => setProps([]));
  useEffect(() => { loadProps(); }, []);

  if (!d) return null;
  const t = d.totals || {};
  const nw = d.net_worth || {};
  const sts = d.safe_to_spend || {};
  const fire = d.fire || {};
  const health = d.health || {};
  const hist = d.net_worth_history || [];
  const delta = hist.length > 1 ? nw.net - hist[Math.max(0, hist.length - 2)].net : null;
  const name = (EN && d.profile?.name === 'Bạn' ? 'there' : d.profile?.name) || L('bạn', 'there');
  const hour = new Date().getHours();
  const greet = hour < 11 ? L('Chào buổi sáng', 'Good morning') : hour < 18 ? L('Chào buổi chiều', 'Good afternoon') : L('Chào buổi tối', 'Good evening');
  const spendPct = sts.budget_remaining + sts.spent_this_month > 0 ? sts.spent_this_month / (sts.budget_remaining + sts.spent_this_month) : 0;

  async function decide(p, yes) {
    setBusy(p.id);
    try {
      const r = await api.post(`/ai/proposals/${p.id}/${yes ? 'accept' : 'reject'}`);
      if (r.ok === false) throw new Error(r.error || 'Không làm được');
      setDone((x) => ({ ...x, [p.id]: yes ? 'done' : 'skip' }));
      if (yes) onRefresh?.();
      setTimeout(loadProps, 1200);
    } catch (e) {
      alert(e.message);
    } finally { setBusy(null); }
  }

  return (
    <>
      <div className="hello">
        <div className="avatar">{name.trim().slice(0, 1).toUpperCase()}</div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1>{greet}, {name}</h1>
          <p>{monthLabel(d.month)} · {d.accounts?.length || 0} {L('tài khoản', 'accounts')} · {L('sức khoẻ', 'health')} {health.score}/100</p>
        </div>
        <span className={`tag ${health.grade === 'A' || health.grade === 'B' ? 'ok' : health.grade === 'C' ? 'warn' : 'bad'}`}>{health.grade}</span>
      </div>

      <div className="hero">
        <div className="lab">{L('Tài sản ròng', 'Net worth')}</div>
        <div className="big">{short(nw.net)}</div>
        <div className="sub">
          {delta != null && <span className="pill">{delta >= 0 ? '▲' : '▼'} {short(Math.abs(delta))} {L('so với tháng trước', 'vs last month')}</span>}
          {delta == null && <span className="pill">{L('Tài sản', 'Assets')} {short(nw.assets)} · {L('nợ', 'debts')} {short(nw.liabilities)}</span>}
        </div>
        <div className="grid2">
          <div className="cell"><div className="lab">{L('Còn tiêu an toàn tháng này', 'Safe to spend this month')}</div><b>{short(sts.available)}</b><div className="lab">{short(sts.per_day)}/{L('ngày', 'day')} · {sts.days_left} {L('ngày', 'days left')}</div></div>
          <div className="cell"><div className="lab">{L('Tháng này', 'This month')}</div><b>{t.net >= 0 ? '+' : ''}{short(t.net)}</b><div className="lab">{L('thu', 'in')} {short(t.income)} · {L('chi', 'out')} {short(t.expense)}</div></div>
        </div>
      </div>

      <InstallNudge onOpen={() => go('settings', 'cai-app')} />

      <div className="actions">
        <button className="action primary" onClick={() => go('chat')}><span className="ic">💬</span>{L('Nhắn cố vấn', 'Chat')}</button>
        <button className="action" onClick={() => go('chat')}><span className="ic">📷</span>{L('Chụp hoá đơn', 'Receipt')}</button>
        <button className="action" onClick={() => go('transactions')}><span className="ic">➕</span>{L('Ghi giao dịch', 'Add')}</button>
        <button className="action" onClick={() => go('funds')}><span className="ic">🧺</span>{L('Quỹ', 'Funds')}</button>
        <button className="action" onClick={() => go('goals')}><span className="ic">🎯</span>{L('Mục tiêu', 'Goals')}</button>
        <button className="action" onClick={() => go('fire')}><span className="ic">🔥</span>{L('Tự do', 'Freedom')}</button>
      </div>

      <div className="section-h"><h2>{L('Tài khoản', 'Accounts')}</h2><button onClick={() => go('accounts')}>{L('Tất cả', 'All')}</button></div>
      <div className="carousel">
        {(d.accounts || []).slice(0, 8).map((a) => (
          <div key={a.id} className="acc-card" onClick={() => go('accounts')} role="button" tabIndex={0}>
            <div className="ic">{a.icon || ACC_ICON[a.type] || '🏦'}</div>
            <div className="n">{a.name}</div>
            <div className={`b ${a.balance < 0 ? 'down' : ''}`}>{short(a.balance, a.currency)}</div>
          </div>
        ))}
        <div className="acc-card add" onClick={() => go('accounts')} role="button" tabIndex={0}><span style={{ fontSize: 22 }}>＋</span>{L('Thêm tài khoản', 'Add account')}</div>
      </div>
      <div className="acc-list card pad0">
        <div className="list">
          {(d.accounts || []).slice(0, 4).map((a) => (
            <div key={a.id} className="item tap" onClick={() => go('accounts')} role="button" tabIndex={0}>
              <div className="ic">{a.icon || ACC_ICON[a.type] || '🏦'}</div>
              <div style={{ minWidth: 0 }}><div className="t">{a.name}</div><div className="s">{a.institution || a.type}{a.currency && a.currency !== (d.base_currency || 'VND') ? ` · ${a.currency}` : ''}</div></div>
              <div className={`amt ${a.balance < 0 ? 'down' : ''}`}>{short(a.balance, a.currency)}</div>
            </div>
          ))}
          {(d.accounts || []).length > 4 && <div className="item tap" onClick={() => go('accounts')} role="button" tabIndex={0}><div className="ic">…</div><div className="t">{L('Xem', 'Show')} {(d.accounts || []).length - 4} {L('tài khoản còn lại', 'more accounts')}</div></div>}
          {!(d.accounts || []).length && <div className="item tap" onClick={() => go('accounts')} role="button" tabIndex={0}><div className="ic">＋</div><div className="t">{L('Thêm tài khoản đầu tiên', 'Add your first account')}</div></div>}
        </div>
      </div>

      {!EN && props.length > 0 && (
        <>
          <div className="section-h"><h2>Cố vấn đề xuất</h2><button onClick={() => go('chat')}>Trò chuyện</button></div>
          <div className="grid" style={{ gap: 10 }}>
            {props.slice(0, 3).map((p) => (
              <div key={p.id} className={`prop ${done[p.id] ? 'done' : ''}`}>
                <div className="ic">{SEV_ICON[p.muc_do] || '💡'}</div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="t">{p.tieu_de}</div>
                  {p.noi_dung && <div className="s">{p.noi_dung.length > 220 ? `${p.noi_dung.slice(0, 220)}…` : p.noi_dung}</div>}
                  {done[p.id]
                    ? <div className="mini" style={{ marginTop: 8 }}>{done[p.id] === 'done' ? '✅ Đã làm — hoàn tác được ở trang AI đã làm gì' : 'Đã bỏ qua'}</div>
                    : (
                      <div className="btns">
                        <button className="btn primary sm" disabled={busy === p.id} onClick={() => decide(p, true)}>{busy === p.id ? 'Đang làm…' : 'Đồng ý'}</button>
                        <button className="btn sm" disabled={busy === p.id} onClick={() => decide(p, false)}>Bỏ qua</button>
                      </div>
                    )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="section-h"><h2>{L('Chi tiêu tháng này', 'Spending this month')}</h2><button onClick={() => go('budgets')}>{L('Ngân sách', 'Budgets')}</button></div>
      <Card>
        <div className="between">
          <div><div className="mini">{L('Đã chi', 'Spent')}</div><div style={{ fontSize: 24, fontWeight: 750, letterSpacing: '-.02em' }}>{short(t.expense)}</div></div>
          <div style={{ textAlign: 'right' }}><div className="mini">{L('Mức thường tháng', 'Usual monthly')}</div><div style={{ fontSize: 16, fontWeight: 650 }}>{short((sts.spent_this_month || 0) + (sts.budget_remaining || 0))}</div></div>
        </div>
        <div style={{ marginTop: 10 }}><Progress value={spendPct} tone={spendPct > 1 ? 'bad' : spendPct > 0.85 ? 'warn' : 'ok'} /></div>
        <div className="mini" style={{ marginTop: 8 }}>{L('Tiết kiệm', 'Saving')} {pct(t.savings_rate)} {L('thu nhập', 'of income')} · {(d.categories || []).slice(0, 3).map((c) => `${c.icon || ''} ${catName(c.name)} ${short(c.amount ?? c.total)}`).join(' · ')}</div>
      </Card>

      <div className="section-h"><h2>{L('Giao dịch gần đây', 'Recent')}</h2><button onClick={() => go('transactions')}>{L('Tất cả', 'All')}</button></div>
      <div className="card pad0">
        <div className="list">
          {(d.recent || []).slice(0, 6).map((t2) => (
            <div key={t2.id} className="item tap" onClick={() => go('transactions')}>
              <div className="ic">{t2.category_icon || (t2.type === 'income' ? '💰' : t2.type === 'transfer' ? '🔁' : '💸')}</div>
              <div style={{ minWidth: 0 }}>
                <div className="t">{t2.merchant || t2.note || catName(t2.category_name) || L('Giao dịch', 'Transaction')}</div>
                <div className="s">{catName(t2.category_name) || (t2.type === 'transfer' ? L('Chuyển khoản', 'Transfer') : '—')} · {vnDate(t2.date)}</div>
              </div>
              <div className="amt"><Money v={t2.type === 'income' ? t2.amount : t2.type === 'transfer' ? 0 : -t2.amount} sign /></div>
            </div>
          ))}
          {!d.recent?.length && <Empty>{L('Chưa có giao dịch. Nhắn cố vấn "trưa nay ăn 60k" để bắt đầu.', 'No transactions yet. Type "lunch 12" in Chat to start.')}</Empty>}
        </div>
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <Card title={L('Mục tiêu', 'Goals')} right={<button className="btn sm ghost" onClick={() => go('goals')}>{L('Tất cả', 'All')}</button>}>
          {!(d.goals || []).length && <Empty>{L('Chưa có mục tiêu. Nhắn "mua xe 500 triệu trong 3 năm" là có ngay.', 'No goals yet.')}</Empty>}
          {(d.goals || []).slice(0, 4).map((g) => {
            const p = g.target_amount ? Math.min(1, (g.current_amount || 0) / g.target_amount) : 0;
            return (
              <div key={g.id} style={{ padding: '7px 0' }}>
                <div className="between" style={{ fontSize: 14 }}>
                  <span style={{ fontWeight: 550 }}>{g.name}</span>
                  <span className="mini">{short(g.current_amount, g.currency)} / {short(g.target_amount, g.currency)}</span>
                </div>
                <div style={{ marginTop: 5 }}><Progress value={p} tone="ok" /></div>
              </div>
            );
          })}
        </Card>

        <Card title={L('Sắp tới hạn', 'Coming up')} right={<button className="btn sm ghost" onClick={() => go('automation')}>{L('Định kỳ', 'Recurring')}</button>}>
          <div className="list">
            {(d.upcoming || []).slice(0, 5).map((u, i) => (
              <div key={i} className="item" style={{ padding: '8px 0' }}>
                <div className="ic" style={{ width: 36, height: 36, flex: '0 0 36px', fontSize: 16 }}>{u.type === 'income' ? '💰' : '📅'}</div>
                <div style={{ minWidth: 0 }}><div className="t" style={{ fontSize: 14 }}>{u.name}</div><div className="s">{vnDate(u.date)}</div></div>
                <div className="amt"><Money v={u.type === 'income' ? u.amount : -u.amount} /></div>
              </div>
            ))}
            {!d.upcoming?.length && <Empty>{L('Không có khoản nào trong 14 ngày tới.', 'Nothing due in the next 14 days.')}</Empty>}
          </div>
        </Card>
      </div>

      <div className="grid g2" style={{ marginTop: 14 }}>
        <Card title={L('Tự do tài chính', 'Financial freedom')} right={<button className="btn sm ghost" onClick={() => go('fire')}>{L('Chi tiết', 'Details')}</button>}>
          <div className="between" style={{ marginBottom: 8 }}>
            <div>
              <div className="mini">{fire.fi_reached ? L('Trạng thái', 'Status') : L('Ngày dự kiến', 'Expected date')}</div>
              <div style={{ fontSize: 21, fontWeight: 750, letterSpacing: '-.02em' }}>{fire.fi_reached ? L('Đã đạt 🎉', 'Reached 🎉') : fire.fi_date ? vnDate(fire.fi_date) : L('Chưa xác định', 'Not yet known')}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="mini">{L('Cần tích luỹ', 'Target')}</div>
              <div style={{ fontSize: 17, fontWeight: 650 }}>{short(fire.fi_number)}</div>
            </div>
          </div>
          <Progress value={fire.progress} tone="ok" />
          <div className="mini" style={{ marginTop: 6 }}>{L('Đã đi', 'Progress')} {pct(fire.progress)} · {L('thụ động', 'passive income')} {short(fire.passive_income?.total)}/{L('tháng phủ', 'month covers')} {pct(fire.passive_coverage)} {L('chi phí', 'of costs')}</div>
        </Card>

        {!EN && <Card title={L('Cảnh báo & phát hiện', 'Alerts')} right={<button className="btn sm ghost" onClick={() => go('insights')}>Tất cả</button>}>
          <div className="list">
            {(d.insights || []).slice(0, 4).map((i) => (
              <div key={i.id} className="item" style={{ padding: '8px 0' }}>
                <div className="ic" style={{ width: 36, height: 36, flex: '0 0 36px', fontSize: 15 }}>{i.severity === 'danger' ? '🔴' : i.severity === 'warn' ? '🟡' : i.severity === 'success' ? '🟢' : '🔵'}</div>
                <div style={{ minWidth: 0 }}>
                  <div className="t" style={{ fontSize: 14, whiteSpace: 'normal' }}>{i.title}</div>
                  <div className="s" style={{ whiteSpace: 'normal' }}>{i.body}</div>
                </div>
              </div>
            ))}
            {!d.insights?.length && <Empty>Chưa có cảnh báo nào — mọi thứ đang ổn 👍</Empty>}
          </div>
        </Card>}
      </div>

      <div className="grid g2" style={{ marginTop: 14, marginBottom: 10 }}>
        <Card title={L('Thu · chi 6 tháng', 'Income and spending, 6 months')}>
          <BarChart items={(d.trend || []).map((m) => ({ label: monthLabel(m.month), a: m.income, b: m.expense }))} />
        </Card>
        <Card title={L('Chi theo danh mục', 'By category')}>
          <Donut items={(d.categories || []).map((c) => ({ label: `${c.icon || ''} ${catName(c.name)}`.trim(), value: c.amount ?? c.total }))} />
        </Card>
      </div>
    </>
  );
}
