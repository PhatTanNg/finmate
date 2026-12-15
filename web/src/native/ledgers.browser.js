/**
 * Bản chạy ngay trên máy chỉ có MỘT sổ: sổ của chủ thiết bị, đã mở sẵn trong
 * db_engine.browser.js. Không có nhiều sổ song song, không có file .db riêng
 * cho từng người, nên "mở/đóng sổ" không có gì để làm — và trình duyệt cũng
 * không có node:sqlite. Các hàm giữ đúng chữ ký của services/ledgers.js để
 * những nơi gọi (allowance, account_auth, sync) không phải đổi gì.
 */
export const ledgerFor = () => null;
export const withLedger = (_keyOrUserId, fn) => fn();
export const closeLedger = () => false;
export const openCount = () => 0;
export const closeAll = () => 0;
