// Ngày trên tờ khai ghi dd/mm/yyyy, hoặc chỉ yyyy khi bà con không nhớ ngày tháng.

export interface DateParts {
  day: string;
  month: string;
  year: string;
}

const pad = (value: string) => value.padStart(2, '0');

export function splitDate(value: string): DateParts {
  const match = value.match(/^(?:(\d{2})\/(\d{2})\/)?(\d{4})$/);
  return { day: match?.[1] ?? '', month: match?.[2] ?? '', year: match?.[3] ?? '' };
}

export const joinDate = ({ day, month, year }: DateParts) => (day || month ? `${pad(day)}/${pad(month)}/${year}` : year);

export const isFullDate = (value: string) => /^\d{2}\/\d{2}\/\d{4}$/.test(value);

/** 20/11/2021 -> 20211120, để so sánh hai ngày. */
export function dateNumber(value: string): number {
  const { day, month, year } = splitDate(value);
  return Number(`${year}${month || '00'}${day || '00'}`);
}

/** Lời báo cho bà con khi ngày ghi chưa đúng, null là đúng. */
export function dateProblem(parts: DateParts, allowsYearOnly = false, today = new Date()): string | null {
  const { day, month, year } = parts;
  if (!year) return 'Vui lòng ghi thêm năm.';
  if (!/^\d{4}$/.test(year)) return 'Năm ghi đủ 4 số, ví dụ 1985.';
  if (Number(year) < 1900) return 'Năm này chưa đúng. Vui lòng xem lại.';
  if (!day && !month) {
    if (!allowsYearOnly) return 'Vui lòng ghi đủ ngày và tháng.';
    return Number(year) > today.getFullYear() ? 'Năm này chưa tới. Vui lòng xem lại.' : null;
  }
  if (!day || !month) return allowsYearOnly ? 'Vui lòng ghi đủ cả ngày và tháng, hoặc chỉ ghi năm.' : 'Vui lòng ghi đủ ngày và tháng.';
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  if (date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) return 'Không có ngày này trong lịch. Vui lòng xem lại.';
  if (date > today) return 'Ngày này chưa tới. Vui lòng xem lại.';
  return null;
}

const DIGIT_WORDS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

/** Đọc số từ 1 đến 9999, đủ cho ngày, tháng, năm. */
function numberInWords(value: number): string {
  const [thousands, hundreds, tens, ones] = String(value).padStart(4, '0').split('').map(Number);
  const words: string[] = [];
  if (thousands) words.push(DIGIT_WORDS[thousands], 'nghìn');
  if (thousands || hundreds) words.push(DIGIT_WORDS[hundreds], 'trăm');
  if (tens > 1) words.push(DIGIT_WORDS[tens], 'mươi');
  else if (tens === 1) words.push('mười');
  else if (words.length > 0 && ones) words.push('linh');
  if (ones === 1 && tens > 1) words.push('mốt');
  else if (ones === 4 && tens > 1) words.push('tư');
  else if (ones === 5 && tens > 0) words.push('lăm');
  else if (ones) words.push(DIGIT_WORDS[ones]);
  return words.join(' ');
}

/** Ngày sinh ghi bằng chữ trên tờ khai khai sinh. */
export function dateInWords(value: string): string {
  if (!isFullDate(value)) return '';
  const [day, month, year] = value.split('/').map(Number);
  return `Ngày ${numberInWords(day)}, tháng ${month === 4 ? 'tư' : numberInWords(month)}, năm ${numberInWords(year)}`;
}
