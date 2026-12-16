import React, { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { L, EN, LANG, switchLang } from './lib/i18n.js';
import { api, getKey, setKey, setLockHandler, EMBEDDED, guiHangChoNgay, xoaKhoGet, setLedger } from './lib/api.js';
import { soViec, theoDoi, datChu } from './lib/queue.js';
import { short, setBaseCurrency } from './lib/format.js';
import { applyTheme, readTheme, watchSystemTheme, NEXT_THEME, THEME_ICON, THEME_LABEL } from './lib/theme.js';
import CommandPalette from './components/CommandPalette.jsx';
import { IconHome, IconChat, IconList, IconBell, IconGrid, IconSearch } from './components/icons.jsx';
import Lock from './pages/Lock.jsx';
import Login from './pages/Login.jsx';
import Reset from './pages/Reset.jsx';
import Chat from './pages/Chat.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Transactions from './pages/Transactions.jsx';
import Accounts from './pages/Accounts.jsx';
import Funds from './pages/Funds.jsx';
import Goals from './pages/Goals.jsx';
import Budgets from './pages/Budgets.jsx';
import Income from './pages/Income.jsx';
import Investments from './pages/Investments.jsx';
import Debts from './pages/Debts.jsx';
import Fire from './pages/Fire.jsx';
import Advisor from './pages/Advisor.jsx';
import AiLog from './pages/AiLog.jsx';
import Insights from './pages/Insights.jsx';
import Automation from './pages/Automation.jsx';
import Currency from './pages/Currency.jsx';
import Settings from './pages/Settings.jsx';
import More from './pages/More.jsx';

const NAV = [
  { g: L('Hằng ngày', 'Everyday') },
  { k: 'dashboard', ico: '🏠', label: L('Trang chủ', 'Home') },
  { k: 'chat', ico: '💬', label: L('Trò chuyện', 'Chat') },
  { k: 'transactions', ico: '🧾', label: L('Giao dịch', 'Transactions') },
  { k: 'insights', ico: '🔔', label: L('Cảnh báo', 'Alerts'), badge: true },
  { g: L('Tiền của tôi', 'My money') },
  { k: 'accounts', ico: '🏦', label: L('Tài khoản', 'Accounts') },
  { k: 'funds', ico: '🧺', label: L('Quỹ & phân bổ', 'Funds') },
  { k: 'budgets', ico: '🎛', label: L('Ngân sách', 'Budgets') },
  { k: 'goals', ico: '🎯', label: L('Mục tiêu', 'Goals') },
  { g: L('Tăng trưởng', 'Growth') },
  { k: 'income', ico: '💼', label: L('Nguồn thu', 'Income') },
  { k: 'investments', ico: '📈', label: L('Đầu tư', 'Investments') },
  { k: 'debts', ico: '💳', label: L('Nợ vay', 'Debts') },
  { k: 'currency', ico: '💱', label: L('Tiền tệ & chuyển tiền', 'Currencies') },
  { k: 'fire', ico: '🔥', label: L('Tự do tài chính', 'Financial freedom') },
  { g: L('Cố vấn', 'Advisor') },
  { k: 'advisor', ico: '🧭', label: L('Cố vấn', 'Advisor') },
  { k: 'ailog', ico: '🧠', label: L('AI đã làm gì', 'AI activity') },
  { k: 'automation', ico: '⚡', label: L('Tự động hoá', 'Automation') },
  { k: 'settings', ico: '⚙️', label: L('Cài đặt', 'Settings') },
];

const PAGES = NAV.filter((n) => n.k);
const TITLE = { ...Object.fromEntries(PAGES.map((n) => [n.k, n.label])), more: L('Thêm', 'More') };
// Thanh dưới trên điện thoại: 5 mục, Trò chuyện ở giữa.
const BOTTOM = [
  { k: 'dashboard', label: L('Trang chủ', 'Home'), Icon: IconHome },
  { k: 'transactions', label: L('Giao dịch', 'Transactions'), Icon: IconList },
  { k: 'chat', label: L('Trò chuyện', 'Chat'), Icon: IconChat },
  { k: 'insights', label: L('Cảnh báo', 'Alerts'), Icon: IconBell, badge: true },
  { k: 'more', label: L('Thêm', 'More'), Icon: IconGrid },
];
const MORE_PAGES = new Set(['accounts', 'funds', 'budgets', 'goals', 'income', 'investments', 'debts', 'currency', 'fire', 'advisor', 'ailog', 'automation', 'settings', 'more']);

/**
 * Vé đặt lại mật khẩu đi trong HASH (#reset=...) chứ không phải query string:
 * phần hash không bao giờ được trình duyệt gửi lên máy chủ, nên vé không lọt
 * vào log truy cập hay header Referer của bất kỳ ai.
 */
const veTrongDiaChi = () => {
  const m = /(?:^|[#&])reset=([^&]+)/.exec(typeof location === 'undefined' ? '' : location.hash);
  return m ? decodeURIComponent(m[1]) : null;
};

export default function App() {
  // Đọc vé một lần rồi xoá khỏi thanh địa chỉ ngay: bấm chia sẻ trang hay chụp
  // màn hình gửi cho ai đó thì cũng không kèm theo vé.
  const [ve, setVe] = useState(() => {
    const t = veTrongDiaChi();
    if (t) { try { history.replaceState(null, '', location.pathname + location.search); } catch { location.hash = ''; } }
    return t;
  });
  // (dòng trên đã xoá hash nếu đó là vé, nên chỗ này không bao giờ nhận nhầm vé làm tên tab)
  const [tab, setTab] = useState(() => location.hash.slice(1) || 'dashboard');
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [cmd, setCmd] = useState(false);
  const [auth, setAuth] = useState(null); // null = đang kiểm tra
  const [curKey, setCurKey] = useState(0); // buộc vẽ lại khi đổi đồng tiền gốc
  const [theme, setTheme] = useState(readTheme);
  // Mất mạng: app vẫn chạy đủ (máy chủ nằm ngay trên máy/LAN), chỉ cố vấn AI
  // tạm nghỉ và bộ luật tiếng Việt trả lời thay. Báo cho người dùng biết rõ.
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  // Đồng bộ dừng lại vì hai bên cùng đổi — chỉ người dùng mới quyết được.
  const [lechDongBo, setLechDongBo] = useState(null);
  // Bản dùng máy chủ: những việc ghi lúc mất mạng đang nằm chờ trong máy.
  const [cho, setCho] = useState(() => (EMBEDDED ? 0 : soViec()));
  useEffect(() => {
    const on = () => { setOffline(false); if (!EMBEDDED) flushCho(); };
    const off = () => setOffline(true);
    addEventListener('online', on);
    addEventListener('offline', off);
    return () => { removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);

  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => watchSystemTheme(() => setTheme((t) => t)), []);

  const refresh = useCallback(() => {
    (EN ? api.post('/chat/english').catch(() => {}) : Promise.resolve()).then(() => api.get('/dashboard')).then((r) => {
      if (setBaseCurrency(r.base_currency || r.profile?.currency)) setCurKey((k) => k + 1);
      setD(r);
    }).catch((e) => setErr(e.message));
  }, []);

  const checkAuth = useCallback(async () => {
    try {
      // /health nói máy chủ chạy chế độ nào. Nhiều người dùng thì cửa vào là
      // tài khoản (sổ theo người, sang máy khác vẫn còn); một sổ thì cửa vào
      // là khoá PIN của chính máy này. Hai chuyện khác hẳn nhau.
      const h = await api.get('/health').catch(() => null);
      // Việc xếp hàng lúc mất mạng phải biết nó thuộc tài khoản nào, để máy dùng
      // chung không gửi việc của người này vào sổ người kia.
      datChu(h?.user?.email || 'local');
      // Và biết nó thuộc SỔ nào: một người mở được nhiều sổ, nên gắn theo
      // người thôi là chưa đủ để việc xếp hàng về đúng chỗ.
      setLedger(h?.ledger?.key || '');
      if (h?.multi_user) {
        setAuth({ multi: true, user: h.user || null, unlocked: Boolean(h.user), canMoi: Boolean(h.signup_code_required), coEmail: Boolean(h.mail_enabled) });
        return;
      }
      const s = await api.get('/auth/status');
      setAuth({ pinSet: s.pin_set, unlocked: !s.pin_set || Boolean(getKey()) });
    } catch {
      setAuth({ pinSet: false, unlocked: true });
    }
  }, []);

  useEffect(() => {
    setLockHandler(() => setAuth((a) => ({ ...(a || { pinSet: true }), unlocked: false })));
    checkAuth();
  }, [checkAuth]);

  useEffect(() => { if (auth?.unlocked) refresh(); }, [auth?.unlocked, refresh]);

  /**
   * Gửi nốt những việc đã ghi lúc mất mạng.
   *
   * Gửi xong mới nạp lại số liệu: không thì màn hình vẫn là bản chưa có mấy
   * khoản vừa gửi, người dùng tưởng mất.
   */
  const flushCho = useCallback(async () => {
    if (EMBEDDED || !soViec()) return;
    const r = await guiHangChoNgay().catch(() => null);
    // Nạp lại cả trang đang mở, không chỉ số liệu trang chủ: người dùng đang
    // đứng ở trang Giao dịch thì thứ họ chờ thấy là khoản vừa gửi hiện ra ở đó.
    if (r?.gui) { refresh(); setCurKey((k) => k + 1); }
  }, [refresh]);

  useEffect(() => {
    if (EMBEDDED) return undefined;
    const bo = theoDoi(() => setCho(soViec()));
    if (auth?.unlocked) flushCho();
    return bo;
  }, [auth?.unlocked, flushCho]);

  // Bản chạy trên máy, đã nối với một tài khoản: mỗi lần mở app thử đồng bộ một
  // lượt. Chỉ tự làm việc không thể mất dữ liệu — máy chủ mới hơn mà máy này
  // chưa sửa gì thì lấy về, máy này có sửa mà máy chủ đứng yên thì gửi lên. Cả
  // hai cùng đổi thì dừng lại và hiện băng nhắc, để người dùng tự chọn.
  useEffect(() => {
    if (!EMBEDDED || !auth?.unlocked) return;
    let bo = false;
    (async () => {
      try {
        const sync = await import('./lib/sync.js');
        if (!sync.daNoi()) return;
        const m = (await import('./native/boot.js')).embedded();
        const kq = await sync.dongBoMotLuot({
          layBytes: () => m.exportDb(),
          thaySo: (b) => m.importDb(b),
          saoLuu: () => api.post('/backup/run').catch(() => null),
        });
        if (bo) return;
        // Việc lấy về đã làm xong từ lúc mở app (native/boot.js), nên ở đây chỉ
        // còn gửi lên — hoặc dừng lại vì hai bên cùng đổi.
        if (kq.viec === 'lech') setLechDongBo(kq);
      } catch (e) {
        // Mất mạng hay máy chủ nghỉ là chuyện thường của một app dùng offline —
        // không được làm phiền, lần mở sau thử lại.
        console.info('[finmate] chưa đồng bộ được:', e?.message || e);
      }
    })();
    return () => { bo = true; };
  }, [auth?.unlocked]);

  useEffect(() => {
    location.hash = tab;
    document.querySelector('.main')?.scrollTo(0, 0);
  }, [tab]);

  useEffect(() => {
    const onHash = () => {
      // Bấm đường dẫn trong thư khi app đang mở sẵn ở tab này: trình duyệt chỉ
      // đổi hash chứ không tải lại trang, nên phải tự bắt lấy vé ở đây — không
      // thì người dùng bấm vào thư mà màn hình chẳng nhúc nhích.
      const t = veTrongDiaChi();
      if (t) {
        setVe(t);
        try { history.replaceState(null, '', location.pathname + location.search); } catch { location.hash = ''; }
        return;
      }
      setTab(location.hash.slice(1) || 'dashboard');
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmd((v) => !v); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // Gắn nhãn cột cho từng ô bảng (data-label = chữ ở thead) để CSS điện thoại
  // xếp mỗi hàng thành thẻ dọc mà vẫn đọc được ô nào là gì. Làm ở đây một lần
  // cho mọi trang, không phải sửa từng bảng.
  useEffect(() => {
    const label = () => {
      for (const table of document.querySelectorAll('.main table')) {
        const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
        if (!heads.length) continue;
        for (const tr of table.querySelectorAll('tbody tr')) {
          [...tr.children].forEach((td, i) => { if (td.dataset.label !== (heads[i] || '')) td.dataset.label = heads[i] || ''; });
        }
      }
    };
    label();
    let t = null;
    const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(label, 30); });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { mo.disconnect(); clearTimeout(t); };
  }, []);

  useEffect(() => {
    if (!err) return undefined;
    const t = setTimeout(() => setErr(null), 6000);
    return () => clearTimeout(t);
  }, [err]);

  /** Chuyển trang; kèm `anchor` thì cuộn tới đúng thẻ đó sau khi trang vẽ xong. */
  const go = (t, anchor) => {
    setTab(t);
    if (anchor) setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  };
  const alerts = d?.insights?.filter((i) => !i.read && (i.severity === 'danger' || i.severity === 'warn')).length || 0;
  const cycleTheme = () => setTheme((t) => NEXT_THEME[t] || 'light');
  const initial = (d?.profile?.name || 'B').trim().slice(0, 1).toUpperCase();

  const commands = useMemo(() => {
    let group = '';
    const out = [];
    for (const n of NAV) {
      if (n.g) { group = n.g; continue; }
      out.push({ id: `go:${n.k}`, ico: n.ico, label: n.label, group, run: () => setTab(n.k) });
    }
    out.push({ id: 'theme', ico: THEME_ICON[theme], label: `${L('Đổi chủ đề (đang:', 'Change theme (now:')} ${THEME_LABEL[theme]})`, group: L('Giao diện', 'Appearance'), hint: 'theme sang toi dark light', run: cycleTheme });
    out.push({ id: 'reload', ico: '↻', label: L('Tải lại số liệu', 'Reload figures'), group: L('Giao diện', 'Appearance'), hint: 'refresh cap nhat', run: refresh });
    return out;
  }, [theme, refresh]);

  const logout = async () => {
    try { await api.post('/account/logout', {}); } catch { /* token có thể đã hết hạn */ }
    setKey('');
    // Bản chụp các trang là dữ liệu tài chính của người vừa đăng xuất — không
    // được để người đăng nhập sau mở ra xem lúc mất mạng. (Hàng chờ thì giữ
    // nguyên: nó mang tên chủ và chỉ gửi khi đúng người đó quay lại.)
    xoaKhoGet();
    datChu('local');
    setLedger('');
    setAuth((a) => ({ ...a, user: null, unlocked: false }));
  };

  const lock = () => {
    api.post('/auth/logout').catch(() => {});
    setKey('');
    // Khoá máy lại thì bản chụp các trang cũng phải biến mất: người dùng bấm
    // khoá là để dữ liệu tài chính không còn nằm phơi ra trên máy này nữa.
    xoaKhoGet();
    setAuth((a) => ({ ...a, unlocked: false }));
  };

  const page = () => {
    switch (tab) {
      case 'chat': return <Chat onRefresh={refresh} offline={offline} />;
      case 'dashboard': return d ? <Dashboard d={d} go={go} onRefresh={refresh} /> : null;
      case 'transactions': return <Transactions onRefresh={refresh} />;
      case 'currency': return <Currency onRefresh={refresh} />;
      case 'insights': return <Insights onRefresh={refresh} />;
      case 'accounts': return <Accounts onRefresh={refresh} />;
      case 'funds': return <Funds onRefresh={refresh} />;
      case 'budgets': return <Budgets onRefresh={refresh} />;
      case 'goals': return <Goals onRefresh={refresh} />;
      case 'income': return <Income onRefresh={refresh} />;
      case 'investments': return <Investments onRefresh={refresh} />;
      case 'debts': return <Debts onRefresh={refresh} />;
      case 'fire': return <Fire />;
      case 'advisor': return <Advisor />;
      case 'ailog': return <AiLog onRefresh={refresh} />;
      case 'automation': return <Automation onRefresh={refresh} />;
      case 'settings': return <Settings onRefresh={refresh} />;
      case 'more': return <More go={go} d={d} theme={theme} cycleTheme={cycleTheme} themeLabel={THEME_LABEL[theme]} themeIcon={THEME_ICON[theme]} canLock={auth?.pinSet} onLock={lock} user={auth?.user} onLogout={auth?.multi ? logout : null} alerts={alerts} />;
      default: return d ? <Dashboard d={d} go={go} onRefresh={refresh} /> : null;
    }
  };

  if (!auth) {
    return (
      <div className="lock">
        <div className="lock-box"><div className="lock-logo">F</div><p className="muted">{L('Đang mở FinMate…', 'Opening FinMate…')}</p></div>
      </div>
    );
  }
  // Mở đường dẫn trong thư: đặt mật khẩu mới trước đã, kể cả khi máy này đang
  // còn đăng nhập sẵn một tài khoản khác.
  if (ve && auth.multi) {
    return (
      <Reset
        token={ve}
        onDone={(user) => { setVe(null); setAuth({ ...auth, user, unlocked: true }); }}
        onHuy={() => { setVe(null); setAuth({ ...auth, user: null, unlocked: false }); }}
      />
    );
  }
  if (!auth.unlocked) {
    return auth.multi
      ? <Login canMoi={auth.canMoi} coEmail={auth.coEmail} onDone={(user) => setAuth({ ...auth, user, unlocked: true })} />
      : <Lock pinSet={auth.pinSet} onUnlock={() => setAuth({ ...auth, unlocked: true })} />;
  }

  return (
    <div className="app">
      <header className="topbar">
        <button className="avatar" onClick={() => setTab('more')} aria-label={L('Hồ sơ và cài đặt', 'Profile and settings')} style={{ border: 0, cursor: 'pointer' }}>{initial}</button>
        <div className="tb-title">{TITLE[tab] || 'FinMate'}</div>
        {offline && <span className="tag warn" title={L('Không có internet. Mọi tính năng vẫn dùng được; cố vấn AI tạm nghỉ, bộ luật trả lời thay.', 'No internet. Everything still works; the built-in rules answer instead of AI.')}>📴 {L('Ngoại tuyến', 'Offline')}</span>}
        {cho > 0 && (
          <button className="tag warn" style={{ border: 0, cursor: 'pointer' }} onClick={() => setTab('settings')}
            title={L('Những việc ghi lúc mất mạng đang chờ gửi lên máy chủ. Bấm để xem.', 'Changes made offline are waiting to be sent. Tap to view.')}>⏳ {cho} {L('chờ gửi', 'pending')}</button>
        )}
        {lechDongBo && (
          <button className="tag warn" style={{ border: 0, cursor: 'pointer' }} onClick={() => setTab('settings')}
            title={L('Sổ trên máy này và trên máy chủ cùng có thay đổi. Vào Cài đặt để chọn giữ bản nào.', 'This device and the server both changed. Open Settings to choose.')}>⇅ {L('Lệch đồng bộ', 'Out of sync')}</button>
        )}
        <button className="btn ghost sm" onClick={switchLang} aria-label={L('Switch to English', 'Chuyển sang tiếng Việt')}>{EN ? 'VI' : 'EN'}</button>
        <button className="btn ghost icon" onClick={() => setCmd(true)} aria-label={L('Tìm nhanh', 'Quick search')}><IconSearch /></button>
        <button className="btn ghost icon" onClick={cycleTheme} aria-label={THEME_LABEL[theme]} title={THEME_LABEL[theme]}>{THEME_ICON[theme]}</button>
      </header>

      <aside className="sidebar">
        <div className="brand">
          <span className="logo">F</span>
          <div>FinMate<small>{L('Cố vấn tài chính của bạn', 'Your money assistant')}</small></div>
        </div>

        <button className="navbtn" onClick={() => setCmd(true)} style={{ marginBottom: 4 }}>
          <span className="ico"><IconSearch width={18} height={18} /></span>
          <span>{L('Tìm nhanh', 'Quick search')}</span>
          <span style={{ marginLeft: 'auto', fontSize: 11, opacity: .8 }}><kbd>Ctrl</kbd> <kbd>K</kbd></span>
        </button>

        {NAV.map((n, i) => (n.g
          ? <div key={`g${i}`} className="sb-sep">{n.g}</div>
          : (
            <button key={n.k} className={`navbtn ${tab === n.k ? 'active' : ''}`} onClick={() => setTab(n.k)} aria-current={tab === n.k ? 'page' : undefined}>
              <span className="ico">{n.ico}</span>
              <span>{n.label}</span>
              {n.badge && alerts > 0 && <span className="badge">{alerts}</span>}
            </button>
          )))}

        <div className="sb-foot">
          <button className="btn ghost sm" style={{ width: '100%', marginBottom: 6 }} onClick={switchLang}>{EN ? 'Tiếng Việt' : 'English'}</button>
          <div className="card" style={{ padding: 14 }}>
            <div className="mini">{L('Tài sản ròng', 'Net worth')}</div>
            <div style={{ fontWeight: 750, fontSize: 18, fontVariantNumeric: 'tabular-nums', letterSpacing: '-.02em' }}>{d ? short(d.net_worth?.net) : '—'}</div>
            <div className="row" style={{ marginTop: 10, gap: 6 }}>
              <button className="btn ghost sm" style={{ flex: 1 }} onClick={cycleTheme} title={THEME_LABEL[theme]}>{THEME_ICON[theme]} {THEME_LABEL[theme]}</button>
            </div>
            {auth.pinSet && <button className="btn ghost sm" style={{ marginTop: 4, width: '100%' }} onClick={lock}>🔒 {L('Khoá app', 'Lock app')}</button>}
          </div>
        </div>
      </aside>

      <main className="main">
        {offline && <div className="offline-bar">{L('📴 Không có internet — mọi tính năng vẫn dùng được, cố vấn AI tạm nghỉ và bộ luật trả lời thay.', '📴 No internet: everything still works and the built-in rules answer.')}</div>}
        {/* Ghi lúc mất mạng thì việc nằm lại trong máy. Phải nói ra ở chỗ dễ
            thấy nhất: người vừa bấm Lưu cần biết ngay là nó chưa lên sổ, chứ
            không phải mở Cài đặt mới biết. */}
        {cho > 0 && (
          <div className="offline-bar" style={{ cursor: 'pointer' }} onClick={() => setTab('settings')}>
            ⏳ {cho} {L('việc ghi lúc mất mạng đang chờ gửi —', 'offline changes waiting —')} {offline ? L('sẽ tự gửi khi có mạng lại', 'they will send when you are back online') : L('app đang gửi', 'sending now')}. {L('Bấm để xem.', 'Tap to view.')}
          </div>
        )}
        {err && <div className="toast" onClick={() => setErr(null)} role="alert">⚠️ {err}</div>}
        <Fragment key={`${curKey}-${tab}`}><div className="page-fade">
          {EN && !['dashboard', 'chat', 'transactions', 'more'].includes(tab) && <div className="offline-bar">This page is not translated yet; it is shown in Vietnamese.</div>}
          {page()}
        </div></Fragment>
      </main>

      <nav className="botnav">
        {BOTTOM.map(({ k, label, Icon, badge }) => {
          const active = tab === k || (k === 'more' && MORE_PAGES.has(tab));
          return (
            <button key={k} className={active ? 'active' : ''} onClick={() => setTab(k)} aria-label={label} aria-current={active ? 'page' : undefined}>
              <span className="ico"><Icon /></span>
              <span>{label}</span>
              {badge && alerts > 0 && <span className="dot">{alerts}</span>}
            </button>
          );
        })}
      </nav>

      {cmd && <CommandPalette items={commands} onClose={() => setCmd(false)} />}
    </div>
  );
}
