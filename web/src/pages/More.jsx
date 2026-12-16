import React from 'react';
import { IconChevron } from '../components/icons.jsx';
import { short } from '../lib/format.js';
import { L, EN } from '../lib/i18n.js';

/**
 * Trang "Thêm": mọi mục còn lại xếp thành nhóm — thay cho ngăn kéo trượt. Trên
 * điện thoại người ta quen tìm thứ hiếm dùng ở đây (Revolut gọi là Hub).
 */
const GROUPS = [
  { title: L('Tiền của tôi', 'My money'), items: [
    { k: 'accounts', ico: '🏦', label: L('Tài khoản & ví', 'Accounts & wallets'), s: L('Số dư từng nơi, đồng bộ từ ngân hàng', 'Balances in one place') },
    { k: 'funds', ico: '🧺', label: L('Quỹ & phân bổ', 'Funds'), s: L('Chia lương vào các hũ, mục tiêu quỹ', 'Split income into pots') },
    { k: 'budgets', ico: '🎛', label: L('Ngân sách', 'Budgets'), s: L('Hạn mức theo danh mục', 'Limits by category') },
    { k: 'goals', ico: '🎯', label: L('Mục tiêu', 'Goals'), s: L('Tiến độ và số cần để dành mỗi tháng', 'Progress and monthly saving needed') },
  ] },
  { title: L('Tăng trưởng', 'Growth'), items: [
    { k: 'income', ico: '💼', label: L('Nguồn thu', 'Income'), s: L('Lương, freelance, thu nhập thụ động', 'Salary, freelance, passive income') },
    { k: 'investments', ico: '📈', label: L('Đầu tư', 'Investments'), s: L('Cổ phiếu, ETF, vàng, crypto, bất động sản', 'Stocks, ETFs, gold, crypto, property') },
    { k: 'debts', ico: '💳', label: L('Nợ vay', 'Debts'), s: L('Kế hoạch trả nợ, ngày sạch nợ', 'Payoff plan and debt-free date') },
    { k: 'currency', ico: '💱', label: L('Tiền tệ & chuyển tiền', 'Currencies'), s: L('Tỷ giá, kiều hối, đồng tiền gốc', 'Exchange rates and transfers') },
    { k: 'fire', ico: '🔥', label: L('Tự do tài chính', 'Financial freedom'), s: L('Ngày FIRE, dự báo, lộ trình thụ động', 'FIRE date and forecast') },
  ] },
  { title: L('Cố vấn', 'Advisor'), items: [
    { k: 'advisor', ico: '🧭', label: L('Cố vấn', 'Advisor'), s: L('Điểm sức khoẻ, việc nên làm', 'Health score and next steps') },
    { k: 'insights', ico: '🔔', label: L('Cảnh báo & phát hiện', 'Alerts'), s: L('Bất thường, rủi ro, tin tốt', 'Anomalies, risks, good news') },
    { k: 'ailog', ico: '🧠', label: L('AI đã làm gì', 'AI activity'), s: L('Nhật ký, hoàn tác, trí nhớ, đề xuất', 'Log, undo, memory, proposals') },
    { k: 'automation', ico: '⚡', label: L('Tự động hoá', 'Automation'), s: L('Webhook ngân hàng, định kỳ, import CSV', 'Bank webhooks, recurring, CSV import') },
    { k: 'settings', ico: '⚙️', label: L('Cài đặt', 'Settings'), s: L('Hồ sơ, bảo mật, sao lưu, AI', 'Profile, security, backup, AI') },
  ] },
];

export default function More({ go, d, theme, cycleTheme, themeLabel, themeIcon, canLock, onLock, user = null, onLogout = null, alerts = 0 }) {
  return (
    <>
      <div className="page-h"><div><h1>{L('Thêm', 'More')}</h1><p>{L('Mọi thứ khác của FinMate', 'Everything else in FinMate')}</p></div></div>

      {d && (
        <div className="card" style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="avatar">{(d.profile?.name || 'B').slice(0, 1).toUpperCase()}</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 700 }}>{(EN && d.profile?.name === 'Bạn' ? 'You' : d.profile?.name) || L('Bạn', 'You')}</div>
            <div className="mini">{L('Tài sản ròng', 'Net worth')} <b>{short(d.net_worth?.net)}</b> · {L('sức khoẻ', 'health')} {d.health?.score}/100</div>
          </div>
          <button className="btn sm" onClick={cycleTheme} title={themeLabel}>{themeIcon}</button>
        </div>
      )}

      {GROUPS.map((g) => (
        <div key={g.title} className="hub-group">
          <h3>{g.title}</h3>
          <div className="card pad0">
            {g.items.map((it) => (
              <button key={it.k} className="hub-item" onClick={() => go(it.k)}>
                <span className="ic">{it.ico}</span>
                <span style={{ minWidth: 0 }}>
                  <div>{it.label}{it.k === 'insights' && alerts > 0 && <span className="tag bad" style={{ marginLeft: 8 }}>{alerts}</span>}</div>
                  <div className="s">{it.s}</div>
                </span>
                <span className="chev"><IconChevron /></span>
              </button>
            ))}
          </div>
        </div>
      ))}

      {onLogout && (
        <div className="note mini" style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center' }}>
          <span style={{ flex: 1 }}>
            {L('Đang đăng nhập:', 'Signed in as')} <b>{user?.name || user?.email || L('bạn', 'you')}</b>
            {user?.name && user?.email ? <span className="muted"> · {user.email}</span> : null}
            <div className="muted">{L('Sổ của bạn nằm trên tài khoản này — đăng nhập máy khác là có đủ.', 'Your data is on this account; sign in on another device to see it.')}</div>
          </span>
          <button className="btn sm" onClick={onLogout}>{L('Đăng xuất', 'Sign out')}</button>
        </div>
      )}
      {canLock && (
        <button className="btn" style={{ width: '100%', marginTop: 4 }} onClick={onLock}>🔒 {L('Khoá app', 'Lock app')}</button>
      )}
      <p className="mini" style={{ textAlign: 'center', marginTop: 16 }}>FinMate · {L('dữ liệu nằm trên máy bạn', 'your data stays on this device')} · <kbd>Ctrl</kbd> <kbd>K</kbd> {L('tìm nhanh', 'quick search')}</p>
    </>
  );
}
