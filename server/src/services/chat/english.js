/**
 * English rule engine: enough to log spending and income and ask about it
 * without an AI key. The Vietnamese engine (nlu.js + handlers.js) is separate
 * and untouched.
 */
import { all, get, insert, update, run } from '../../db.js';
import { today, monthKey, monthStart, monthEnd } from '../../util/date.js';
import { createTransaction, deleteTransaction } from '../ledger.js';
import { baseCurrency } from '../fx.js';
import { currency as cur } from '../../util/currency.js';

export const QUICK_EN = ['lunch 12.50', 'coffee 4', 'salary 2600', 'How much did I spend this month?', 'What is my balance?'];

const WELCOME = 'Hi 👋 I’m **FinMate**, your money assistant. Text me like you’d text a friend and I’ll do the bookkeeping.\n\nTry: **lunch 12.50**, **bus 2 yesterday**, **salary 2600**, or ask **how much did I spend this month?**';

// English words -> the category names stored in the ledger.
const CATEGORIES = [
  ['Ăn uống', 'Food & drink', /\b(breakfast|brunch|lunch|dinner|coffee|tea|food|meal|snacks?|restaurant|takeaway|pizza|burger|pint|drinks?)\b/],
  ['Đi chợ / Siêu thị', 'Groceries', /\b(grocer(y|ies)|supermarket|tesco|lidl|aldi|dunnes|supervalu|shopping for food)\b/],
  ['Di chuyển', 'Transport', /\b(bus|train|luas|dart|taxi|uber|fuel|petrol|diesel|parking|fare|transport)\b/],
  ['Nhà ở', 'Housing', /\b(rent|mortgage)\b/],
  ['Điện nước & Internet', 'Bills', /\b(electricity|gas bill|water|internet|broadband|wifi|utilit(y|ies)|bills?)\b/],
  ['Điện thoại', 'Phone', /\b(phone|mobile|top ?up)\b/],
  ['Sức khoẻ', 'Health', /\b(doctor|gp|pharmacy|medicine|dentist|health)\b/],
  ['Giải trí', 'Entertainment', /\b(cinema|movie|netflix|spotify|games?|concert)\b/],
  ['Giáo dục & Phát triển', 'Education', /\b(books?|course|college|tuition)\b/],
  ['Thể thao & Gym', 'Sport & gym', /\b(gym|sport|football)\b/],
  ['Du lịch', 'Travel', /\b(flights?|hotel|hostel|holiday|trip)\b/],
  ['Mua sắm', 'Shopping', /\b(clothes|shoes|shopping|amazon|penneys|ikea)\b/],
];
const INCOME = [
  ['Lương', 'Salary', /\b(salary|wages?|payday|paycheck|got paid)\b/],
  ['Thưởng', 'Bonus', /\bbonus\b/],
  ['Freelance / Dự án', 'Freelance', /\bfreelance\b/],
  ['Hoàn tiền', 'Refund', /\brefund(ed)?\b/],
  ['Thu khác', 'Other income', /\b(received|earned|income)\b/],
];

const SYMBOL = { EUR: '€', GBP: '£', USD: '$' };
export function money(minor, code = baseCurrency()) {
  const c = cur(code);
  const v = minor / 10 ** c.decimals;
  const body = Math.abs(v).toLocaleString('en-IE', { minimumFractionDigits: v % 1 ? c.decimals : 0, maximumFractionDigits: c.decimals });
  return `${v < 0 ? '-' : ''}${SYMBOL[c.code] || `${c.code} `}${body}`;
}

/** "€4.50", "1,200", "12,50 euro", "2.5k" -> { value, code } in major units. */
export function parseMoney(text) {
  const re = /(€|£|\$)?\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?)\s?(k\b)?\s?(€|£|euros?\b|eur\b|pounds?\b|gbp\b|dollars?\b|usd\b)?/gi;
  const found = [...String(text).matchAll(re)];
  // Prefer a number carrying a currency, then one that is not a count ("2 coffees", "3 months").
  const m = found.find((x) => x[1] || x[4])
    || found.find((x) => !/^\s*(people|[a-z]+s)\b/i.test(String(text).slice(x.index + x[0].length)))
    || found[0];
  if (!m) return null;
  const raw = /,\d{3}/.test(m[2]) ? m[2].replace(/,/g, '') : m[2].replace(',', '.');
  const value = Number(raw) * (m[3] ? 1000 : 1);
  if (!value) return null;
  const unit = (m[1] || m[4] || '').toLowerCase();
  const code = !unit ? null : /£|pound|gbp/.test(unit) ? 'GBP' : /\$|dollar|usd/.test(unit) ? 'USD' : 'EUR';
  return { value, code };
}

/** First visit in English: a euro ledger with one account, ready to type into. */
export function setupEnglish() {
  const p = get('SELECT onboarded FROM profile WHERE id = 1') || {};
  const fresh = !p.onboarded
    && !get('SELECT COUNT(*) n FROM transactions').n
    && !get('SELECT COUNT(*) n FROM accounts WHERE balance <> 0').n;
  // Once only: the ledger then counts as set up, so a currency chosen later is never overwritten.
  if (fresh) {
    update('profile', 1, { currency: 'EUR', onboarded: 1, onboarding_step: 'done' });
    // The starter accounts were created in dong; nothing is in them yet, so make them euro.
    run("UPDATE accounts SET currency = 'EUR'");
    run("UPDATE accounts SET name = 'Cash' WHERE name = 'Tiền mặt'");
    if (!get('SELECT COUNT(*) n FROM accounts WHERE is_active = 1').n) {
      insert('accounts', { name: 'Cash', type: 'cash', currency: 'EUR', balance: 0, opening_balance: 0 });
    }
  }
  // Swap the Vietnamese greeting for an English one if nobody has spoken yet.
  // Only greetings go: bank and autopilot notices stay.
  if (!get("SELECT COUNT(*) n FROM chat_messages WHERE role = 'user'").n) {
    run("DELETE FROM chat_messages WHERE intent IN ('greeting', 'onboarding')");
    if (!get('SELECT COUNT(*) n FROM chat_messages').n) {
      insert('chat_messages', { role: 'assistant', content: WELCOME, intent: 'welcome', data: '{}' });
    }
  }
}

const spentThisMonth = () => {
  const mk = monthKey();
  return all(
    "SELECT c.name, SUM(COALESCE(t.base_amount, t.amount)) total FROM transactions t LEFT JOIN categories c ON c.id = t.category_id WHERE t.type = 'expense' AND COALESCE(t.excluded, 0) = 0 AND t.date BETWEEN ? AND ? GROUP BY c.name ORDER BY total DESC",
    [monthStart(mk), monthEnd(mk)]
  );
};
const englishName = (vi) => [...CATEGORIES, ...INCOME].find(([n]) => n === vi)?.[1] || 'Other';

export function replyEnglish(text) {
  const n = String(text).toLowerCase().trim();
  const isQuestion = /\?$|^(how|what|where|when|why|can|should|could|do|did|am|is)\b/.test(n);

  if (/\bundo\b|delete (the )?last/.test(n)) {
    const last = get("SELECT * FROM transactions WHERE source IN ('chat','manual') ORDER BY id DESC LIMIT 1");
    if (!last) return { intent: 'undo', reply: 'There is nothing to undo.' };
    deleteTransaction(last.id);
    return { intent: 'undo', refresh: true, reply: `↩️ Removed **${money(last.amount, last.currency)}** (${last.note || 'no note'}).` };
  }
  if (/\bbalance\b|how much (money )?(do i have|is left)|how much.*\bleft\b/.test(n)) {
    const rows = all('SELECT name, balance, currency FROM accounts WHERE is_active = 1');
    return { intent: 'query_balance', reply: `**Your balances**\n${rows.map((a) => `• ${a.name}: **${money(a.balance, a.currency || baseCurrency())}**`).join('\n') || 'No accounts yet.'}` };
  }
  if (/\b(spend|spent|spending|expenses?)\b/.test(n) && (isQuestion || !parseMoney(n))) {
    const rows = spentThisMonth();
    const total = rows.reduce((s, r) => s + r.total, 0);
    if (!total) return { intent: 'query_spending', reply: 'No spending recorded this month yet.' };
    return { intent: 'query_spending', reply: `You’ve spent **${money(total)}** this month.\n${rows.slice(0, 5).map((r) => `• ${englishName(r.name)}: ${money(r.total)}`).join('\n')}` };
  }

  const amount = parseMoney(n);
  // Plans and questions that mention money must not land in the ledger.
  if (amount && !isQuestion && !/\b(i want|i'd like|i plan|planning|should|budget|goal|save|saving|afford|i will|i'll|going to|next (week|month|year))\b/.test(n)) {
    const income = INCOME.find(([, , re]) => re.test(n));
    const found = income || CATEGORIES.find(([, , re]) => re.test(n));
    const code = amount.code || baseCurrency();
    const { transaction } = createTransaction({
      type: income ? 'income' : 'expense',
      amount: Math.round(amount.value * 10 ** cur(code).decimals),
      currency: code,
      category_name: found ? found[0] : income ? 'Thu khác' : 'Chi khác',
      note: String(text).trim(),
      date: /\byesterday\b/.test(n) ? new Date(new Date(today()).getTime() - 86400000).toISOString().slice(0, 10) : today(),
      source: 'chat',
    });
    const spent = spentThisMonth().reduce((s, r) => s + r.total, 0);
    return {
      intent: income ? 'add_income' : 'add_expense',
      refresh: true,
      reply: `✍️ Logged ${income ? 'income' : 'expense'} **${money(transaction.amount, code)}** under **${found ? found[1] : 'Other'}**.\n_Spent this month: ${money(spent)}. Say "undo" to remove it._`,
    };
  }

  return { intent: 'help', reply: 'I can log spending and income, show your balance and this month’s spending, and undo the last entry. For open questions, add an AI key in Settings.' };
}
