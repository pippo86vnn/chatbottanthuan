// Nhận diện và che dữ liệu cá nhân trong câu hỏi của người dân.
// Dùng ở server trước khi lưu nhật ký chat hoặc gửi cảnh báo Telegram.

// SĐT di động Việt Nam: 0 hoặc +84/84, đầu số 3/5/7/8/9, tổng cộng 10 số.
// Cho phép dấu cách, chấm, gạch giữa các số ("090 123 4567").
// Không được dính liền với chữ số khác, để không khớp bên trong số CCCD 12 số.
const PHONE_SOURCE = String.raw`(?<![\d])(?:\+?84|0)[35789](?:[\s.\-]?\d){8}(?![\s.\-]?\d)`;
const PHONE_RE = new RegExp(PHONE_SOURCE);
const PHONE_RE_GLOBAL = new RegExp(PHONE_SOURCE, 'g');

// Số CCCD (12 số, có thể có dấu cách) và CMND cũ (9 số).
const ID_NUMBER_RE = /(?<!\d)(?:\d[\s.\-]?){11}\d(?!\d)|(?<!\d)\d{9}(?!\d)/g;

const EMAIL_RE = /[\w.+\-]+@[\w\-]+(?:\.[\w\-]+)+/g;

/** Trả về SĐT di động đầu tiên trong câu (dạng 0xxxxxxxxx), hoặc null. */
export function findPhoneNumber(text: string): string | null {
  const match = text.match(PHONE_RE);
  if (!match) return null;
  const digits = match[0].replace(/\D/g, '');
  return digits.startsWith('84') ? `0${digits.slice(2)}` : digits;
}

/** Che SĐT, số CCCD/CMND và email trước khi lưu trữ hoặc chuyển cho bên thứ ba. */
export function maskPersonalData(text: string): string {
  if (!text) return text;
  return text
    .replace(PHONE_RE_GLOBAL, '[SĐT]')
    .replace(ID_NUMBER_RE, '[số giấy tờ]')
    .replace(EMAIL_RE, '[email]');
}
