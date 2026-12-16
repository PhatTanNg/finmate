import React, { useEffect, useMemo, useState } from 'react';
import { L, catName } from '../lib/i18n.js';
import { api } from '../lib/api.js';
import { Empty, Loading, Money, Modal, Form } from '../components/ui.jsx';
import { vnDate, short, baseCurrency, toMinor, toMajor, CURRENCIES } from '../lib/format.js';

const KINDS = [['', L('Tất cả', 'All')], ['expense', L('Chi', 'Out')], ['income', L('Thu', 'In')], ['transfer', L('Chuyển', 'Transfer')]];

function dayLabel(iso) {
  const today = new Date().toISOString().slice(0, 10);
  const y = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (iso === today) return L('Hôm nay', 'Today');
  if (iso === y) return L('Hôm qua', 'Yesterday');
  return vnDate(iso);
}

/** Danh sách kiểu app ngân hàng: nhóm theo ngày, chạm vào hàng để sửa. */
export default function Transactions({ onRefresh }) {
  const [data, setData] = useState(null);
  const [cats, setCats] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [review, setReview] = useState(false);
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(false);
  const [nguoi, setNguoi] = useState(null);   // id -> tên, chỉ có khi đang mở sổ chung
  const [toi, setToi] = useState(null);

  const load = () => {
    const p = new URLSearchParams({ limit: '300' });
    if (q) p.set('search', q);
    if (kind) p.set('type', kind);
    api.get(`/transactions?${p}`).then((d) => setData(d.transactions));
  };
  useEffect(load, [q, kind]);
  useEffect(() => {
    api.get('/categories').then((d) => setCats(d.categories));
    api.get('/accounts').then((d) => setAccounts(d.accounts));
    // Trong sổ chung, "ai ghi khoản này" là câu hỏi hay được hỏi nhất. Cột
    // created_by chỉ có id, mà tên người thì nằm ở sổ danh bạ — lấy một lần
    // rồi tra tại chỗ, không gọi thêm gì cho mỗi dòng.
    api.get('/health').then((h) => {
      if (h?.ledger?.kind !== 'family') return;
      setToi(h.user?.id ?? null);
      return api.get('/account/families/members')
        .then((m) => setNguoi(Object.fromEntries(m.members.map((x) => [x.id, x.name || x.email]))));
    }).catch(() => { /* sổ riêng, hoặc chạy một mình: không có ai để ghi tên */ });
  }, []);

  const rows = useMemo(() => (data || []).filter((t) => !review || t.needs_review), [data, review]);
  const groups = useMemo(() => {
    const out = [];
    let cur = null;
    for (const t of rows) {
      if (!cur || cur.date !== t.date) { cur = { date: t.date, items: [], sum: 0 }; out.push(cur); }
      cur.items.push(t);
      if (t.type === 'expense') cur.sum -= (t.base_amount ?? t.amount);
      if (t.type === 'income') cur.sum += (t.base_amount ?? t.amount);
    }
    return out;
  }, [rows]);

  if (!data) return <Loading />;

  const catOptions = [{ value: '', label: L('— Chưa phân loại —', '— Uncategorised —') }, ...cats.map((c) => ({ value: String(c.id), label: `${c.icon || ''} ${catName(c.name)} (${c.kind === 'income' ? L('thu', 'in') : L('chi', 'out')})` }))];
  const accOptions = [{ value: '', label: L('— Không —', '— None —') }, ...accounts.map((a) => ({ value: String(a.id), label: a.name }))];

  async function save(v) {
    const code = v.currency || accounts.find((a) => String(a.id) === String(v.account_id))?.currency || baseCurrency();
    const body = { ...v, currency: code, amount: toMinor(v.amount, code), category_id: v.category_id ? Number(v.category_id) : null, account_id: v.account_id ? Number(v.account_id) : null };
    if (v.type === 'transfer') {
      if (!v.counter_account_id) { alert(L('Chuyển khoản cần chọn tài khoản nhận, nếu không số tiền sẽ bị trừ mà không vào đâu cả.', 'Choose the account the transfer goes to.')); return; }
      if (String(v.counter_account_id) === String(v.account_id)) { alert(L('Tài khoản gửi và nhận không được trùng nhau.', 'The two accounts must be different.')); return; }
      body.counter_account_id = Number(v.counter_account_id);
    } else {
      delete body.counter_account_id;
    }
    if (edit) await api.patch(`/transactions/${edit.id}`, body);
    else await api.post('/transactions', body);
    setEdit(null); setAdding(false); load(); onRefresh?.();
  }
  async function del(id) {
    if (!confirm(L('Xoá giao dịch này?', 'Delete this transaction?'))) return;
    await api.del(`/transactions/${id}`); setEdit(null); load(); onRefresh?.();
  }

  const fields = [
    { k: 'type', label: L('Loại', 'Type'), type: 'select', options: [{ value: 'expense', label: L('Chi', 'Out') }, { value: 'income', label: L('Thu', 'In') }, { value: 'transfer', label: L('Chuyển khoản', 'Transfer') }], def: 'expense' },
    { k: 'amount', label: L('Số tiền', 'Amount'), type: 'number' },
    { k: 'currency', label: L('Đồng tiền', 'Currency'), type: 'select', options: Object.values(CURRENCIES).map((c) => ({ value: c.code, label: `${c.flag} ${c.code}` })), def: edit?.currency || baseCurrency() },
    { k: 'date', label: L('Ngày', 'Date'), type: 'date', def: new Date().toISOString().slice(0, 10) },
    { k: 'account_id', label: L('Tài khoản', 'Account'), type: 'select', options: accOptions },
    { k: 'counter_account_id', label: L('Chuyển đến tài khoản', 'To account'), type: 'select', options: [{ value: '', label: L('— Chọn tài khoản nhận —', '— Choose account —') }, ...accounts.map((a) => ({ value: String(a.id), label: `${a.name} (${a.currency})` }))], when: (v) => v.type === 'transfer' },
    { k: 'category_id', label: L('Danh mục', 'Category'), type: 'select', options: catOptions, when: (v) => v.type !== 'transfer' },
    { k: 'merchant', label: L('Nơi chi/nguồn thu', 'Shop or source') },
    { k: 'note', label: L('Ghi chú', 'Note'), full: true },
  ];

  const needReview = data.filter((t) => t.needs_review).length;

  return (
    <>
      <div className="page-h">
        <div>
          <h1>{L('Giao dịch', 'Transactions')}</h1>
          <p>{data.length} {L('giao dịch', 'transactions')}{needReview ? ` · ${needReview} ${L('cần xem lại', 'to review')}` : ''}</p>
        </div>
        <button className="btn primary hide-m" onClick={() => setAdding(true)}>{L('+ Thêm', '+ Add')}</button>
      </div>

      <div className="row wrap" style={{ marginBottom: 12, gap: 8 }}>
        <input className="inp" style={{ flex: '1 1 200px', maxWidth: 360 }} placeholder={L('Tìm nơi chi, ghi chú…', 'Search shop or note…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="seg">
          {KINDS.map(([v, l]) => <button key={v} className={kind === v ? 'on' : ''} onClick={() => setKind(v)}>{l}</button>)}
        </div>
        {needReview > 0 && <button className={`chip ${review ? 'on' : ''}`} onClick={() => setReview(!review)}>{L('Cần xem lại', 'To review')} · {needReview}</button>}
      </div>

      <div className="card pad0">
        {groups.map((g) => (
          <div key={g.date}>
            <div className="day-h"><span>{dayLabel(g.date)}</span><span className={g.sum > 0 ? 'up' : g.sum < 0 ? '' : 'dim'}>{g.sum ? short(g.sum) : ''}</span></div>
            <div className="list">
              {g.items.map((t) => (
                <div key={t.id} className="item tap" onClick={() => setEdit(t)} role="button" tabIndex={0}>
                  <div className="ic">{t.category_icon || (t.type === 'income' ? '💰' : t.type === 'transfer' ? '🔁' : '💸')}</div>
                  <div style={{ minWidth: 0 }}>
                    <div className="t">{t.merchant || t.note || catName(t.category_name) || L('Giao dịch', 'Transaction')}{t.needs_review ? <span className="tag warn" style={{ marginLeft: 6 }}>{L('cần xem', 'review')}</span> : null}</div>
                    <div className="s">
                      {catName(t.category_name) || (t.type === 'transfer' ? L('Chuyển khoản', 'Transfer') : L('Chưa phân loại', 'Uncategorised'))}
                      {t.account_name ? ` · ${t.account_name}` : ''}
                      {t.source && t.source !== 'manual' ? ` · ${t.source}` : ''}
                      {/* Chỉ ghi tên người KHÁC. Gắn "bạn" vào mọi dòng của chính
                          mình thì màn hình đầy chữ thừa mà không thêm tin gì. */}
                      {nguoi && t.created_by && t.created_by !== toi
                        ? ` · ${nguoi[t.created_by] || L('người khác', 'someone else')}` : ''}
                    </div>
                  </div>
                  <div className="amt">
                    <Money v={t.type === 'income' ? t.amount : t.type === 'transfer' ? 0 : -t.amount} sign />
                    {t.currency && t.currency !== baseCurrency() && <div className="s">{t.currency}</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {!rows.length && <Empty>{L('Không có giao dịch nào khớp.', 'No matching transactions.')}</Empty>}
      </div>

      <button className="fab" onClick={() => setAdding(true)} aria-label={L('Thêm giao dịch', 'Add transaction')}>＋</button>

      {(adding || edit) && (
        <Modal title={edit ? L('Sửa giao dịch', 'Edit transaction') : L('Thêm giao dịch', 'Add transaction')} onClose={() => { setEdit(null); setAdding(false); }}>
          <Form
            fields={fields}
            initial={edit ? { ...edit, amount: toMajor(edit.amount, edit.currency), category_id: edit.category_id ? String(edit.category_id) : '', account_id: edit.account_id ? String(edit.account_id) : '' } : {}}
            onSubmit={save}
            onCancel={() => { setEdit(null); setAdding(false); }}
          />
          {edit && (
            <div className="between" style={{ marginTop: 12 }}>
              <p className="mini" style={{ margin: 0 }}>{L('💡 Sửa danh mục thì FinMate tự học cho lần sau.', '💡 FinMate learns from category changes.')}</p>
              <button className="btn sm danger" onClick={() => del(edit.id)}>{L('Xoá', 'Delete')}</button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
