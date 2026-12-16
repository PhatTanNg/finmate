/**
 * Vietnamese is the default. `?lang=en` (or the VI/EN button) switches to
 * English and is remembered on this device.
 */
const KEY = 'finmate.lang';
const read = () => {
  try {
    const q = new URLSearchParams(globalThis.location?.search || '').get('lang');
    if (q === 'en' || q === 'vi') globalThis.localStorage?.setItem(KEY, q);
    return globalThis.localStorage?.getItem(KEY) === 'en' ? 'en' : 'vi';
  } catch { return 'vi'; }
};

export const LANG = read();
export const EN = LANG === 'en';
/** L('Trang chủ', 'Home') */
export const L = (vi, en) => (EN ? en : vi);

export function switchLang() {
  localStorage.setItem(KEY, EN ? 'vi' : 'en');
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  location.replace(url);
  if (url.href === location.href) location.reload();
}

// Category names are stored in the ledger in Vietnamese; show them in English.
const CATEGORY = {
  'Ăn uống': 'Food & drink', 'Đi chợ / Siêu thị': 'Groceries', 'Di chuyển': 'Transport', 'Nhà ở': 'Housing',
  'Điện nước & Internet': 'Bills', 'Điện thoại': 'Phone', 'Mua sắm': 'Shopping', 'Sức khoẻ': 'Health',
  'Giải trí': 'Entertainment', 'Giáo dục & Phát triển': 'Education', 'Thể thao & Gym': 'Sport & gym',
  'Du lịch': 'Travel', 'Làm đẹp': 'Beauty', 'Quà tặng & Hiếu hỉ': 'Gifts', 'Từ thiện': 'Charity',
  'Gia đình & Con cái': 'Family', 'Bảo hiểm': 'Insurance', 'Thuế & Phí': 'Tax & fees',
  'Trả nợ & Lãi vay': 'Debt', 'Thú cưng': 'Pets', 'Tiết kiệm & Đầu tư': 'Savings', 'Chi khác': 'Other',
  'Lương': 'Salary', 'Thưởng': 'Bonus', 'Freelance / Dự án': 'Freelance', 'Kinh doanh': 'Business',
  'Cổ tức': 'Dividends', 'Lãi ngân hàng': 'Bank interest', 'Cho thuê BĐS': 'Rental income',
  'Lãi vốn đầu tư': 'Capital gains', 'Hoàn tiền': 'Refund', 'Quà tặng nhận': 'Gift received', 'Thu khác': 'Other income',
};
export const catName = (n) => (EN ? CATEGORY[n] || n : n);
