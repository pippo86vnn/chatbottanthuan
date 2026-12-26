import { DateParts } from './dates';
import { Choice } from './types';

// Đổi lời nói (đã thành chữ) và chữ gõ vội thành nội dung ghi được lên tờ khai.

export const cleanText = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim();
const lower = (text: string) => cleanText(text).toLocaleLowerCase('vi');

/** Bỏ lời đưa đẩy khi nói: "dạ ... ạ". */
const stripPoliteWords = (text: string) =>
  cleanText(text)
    .replace(/^(?:(?:dạ|vâng|thưa|ờ|à|ừ)[\s,]+)+/i, '')
    .replace(/[\s,.]+(?:ạ|nhé|nha|nghen|nghe|đó)[.\s]*$/i, '');

const capitalizeWord = (word: string) => word.charAt(0).toLocaleUpperCase('vi') + word.slice(1).toLocaleLowerCase('vi');

/** "dạ tôi tên là nguyễn văn an ạ" -> "Nguyễn Văn An". */
export function tidyName(text: string): string {
  return stripPoliteWords(text)
    .replace(/^.{0,30}?\btên(?:\s+\S+){0,4}?\s+là\s+/i, '')
    .replace(/^(?:tôi|con|em|bé|cháu|mẹ|cha|ba)\s+tên\s+(?:là\s+)?/i, '')
    .replace(/[.,;:!?"]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word) => word.split('-').map(capitalizeWord).join('-'))
    .join(' ');
}

const UNIT_WORDS = 'phường|xã|thị trấn|đặc khu|quận|huyện|thị xã|thành phố|tỉnh|khu phố|tổ dân phố|ấp|thôn';

/** Địa chỉ đọc liền một hơi: thêm dấu phẩy trước phường, tỉnh... cho dễ đọc. */
export function tidyPlace(text: string): string {
  const place = stripPoliteWords(text)
    .replace(/^(?:ở|tại|địa chỉ(?:\s+là)?)\s+/i, '')
    .replace(new RegExp(`([^\\s,])\\s+(?=(?:${UNIT_WORDS})\\s)`, 'gi'), (match, before: string, offset: number, whole: string) => {
      // "tổ dân phố", "UBND phường", "Công an thành phố" là một cụm, không tách ở giữa
      const previousWord = whole.slice(0, offset + before.length).split(/[\s,]+/).pop()!.toLocaleLowerCase('vi');
      return ['dân', 'ubnd', 'an', 'nhân', 'viện', 'sản', 'tế', 'sinh'].includes(previousWord) ? match : `${before}, `;
    });
  return place.charAt(0).toLocaleUpperCase('vi') + place.slice(1);
}

export function tidyText(text: string): string {
  const value = stripPoliteWords(text);
  return value.charAt(0).toLocaleUpperCase('vi') + value.slice(1);
}

const DIGITS: Record<string, number> = {
  không: 0, một: 1, mốt: 1, hai: 2, ba: 3, bốn: 4, tư: 4, năm: 5, lăm: 5, nhăm: 5, sáu: 6, bảy: 7, bẩy: 7, tám: 8, chín: 9,
};
const TENS_AND_UP = ['mười', 'mươi', 'trăm', 'nghìn', 'ngàn'];

/** "hai mươi mốt" -> 21, "một nghìn chín trăm chín mươi ba" hay "một chín chín ba" -> 1993. Có chữ không phải số thì trả null. */
export function wordsToNumber(text: string): number | null {
  const words = lower(text).split(' ').filter((word) => word && word !== 'lẻ' && word !== 'linh');
  if (words.length === 0) return null;
  let total = 0;
  let group = 0; // phần dưới một nghìn đang đọc
  let pending: number | null = null; // chữ số vừa đọc, chưa biết là hàng nào
  for (const word of words) {
    if (/^\d+$/.test(word)) pending = Number(`${pending ?? ''}${word}`);
    else if (word in DIGITS) pending = (pending ?? 0) * 10 + DIGITS[word];
    else if (!TENS_AND_UP.includes(word)) return null;
    else {
      if (word === 'mười') group += 10;
      else if (word === 'mươi') group += (pending ?? 0) * 10;
      else if (word === 'trăm') group += (pending ?? 0) * 100;
      else {
        total += (group + (pending ?? 0)) * 1000;
        group = 0;
      }
      pending = null;
    }
  }
  return total + group + (pending ?? 0);
}

/** Lấy con số nằm ở đầu hoặc cuối một đoạn: "sinh ngày mười lăm" -> 15. */
function findNumber(text: string, from: 'start' | 'end'): number | null {
  const words = lower(text).replace(/[,.;]/g, ' ').split(/\s+/).filter(Boolean);
  for (let length = words.length; length > 0; length--) {
    const part = from === 'start' ? words.slice(0, length) : words.slice(-length);
    const value = wordsToNumber(part.join(' '));
    if (value !== null) return value;
  }
  return null;
}

/** "95" -> 1995, "05" -> 2005. */
function toYear(value: number | null): string {
  if (!value || (value >= 100 && value < 1000) || value > 9999) return '';
  if (value >= 1000) return String(value);
  const thisYear = new Date().getFullYear() % 100;
  return String(value + (value > thisYear ? 1900 : 2000));
}

const toPart = (value: number | null, max: number) => (value !== null && value >= 1 && value <= max ? String(value) : '');

/** "mùng ba tháng hai năm chín mươi lăm", "15/8/1993", "sinh năm 1955". Không nghe ra ngày thì trả null. */
export function parseSpokenDate(text: string): DateParts | null {
  const spoken = lower(text).replace(/tháng giêng/g, 'tháng 1').replace(/tháng chạp/g, 'tháng 12');

  const numeric = spoken.match(/(?:^|\D)(\d{1,2})\s*[/.\- ]\s*(\d{1,2})\s*[/.\- ]\s*(\d{4}|\d{2})(?!\d)/);
  if (numeric) {
    return { day: toPart(Number(numeric[1]), 31), month: toPart(Number(numeric[2]), 12), year: toYear(Number(numeric[3])) };
  }

  const [beforeMonth, afterMonth] = spoken.split(/\s*tháng\s+/);
  if (afterMonth !== undefined) {
    // "năm" vừa là số 5 vừa là chữ năm: phần trước chữ "năm" phải đọc ra được tháng
    const cuts = Array.from(afterMonth.matchAll(/\s+năm\s+/g), (match) => ({ month: afterMonth.slice(0, match.index), year: afterMonth.slice(match.index! + match[0].length) }));
    const cut = cuts.find((item) => toPart(wordsToNumber(item.month), 12)) ?? cuts[0];
    const words = afterMonth.split(' ');
    return {
      day: toPart(findNumber(beforeMonth.replace(/mùng|mồng/g, ' '), 'end'), 31),
      month: toPart(cut ? wordsToNumber(cut.month) : findNumber(words[0], 'start'), 12),
      year: toYear(cut ? findNumber(cut.year, 'start') : findNumber(words.slice(1).join(' '), 'start')),
    };
  }

  const year = findNumber(spoken.replace(/^.*?\bnăm\s+(?=\S)/, ''), 'start');
  return year && year >= 10 && toYear(year) ? { day: '', month: '', year: toYear(year) } : null;
}

/** "sáu mươi lăm phẩy năm mét vuông" -> "65,5". Không có số thì trả chuỗi rỗng. */
export function parseSpokenNumber(text: string): string {
  const spoken = lower(text);
  const numeric = spoken.replace(/(\d)[.\s](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:\s*(?:[.,]|phẩy)\s*\d+)?/);
  if (numeric) return numeric[0].replace(/\s*(?:[.,]|phẩy)\s*/, ',');
  const [whole, fraction] = spoken.split(/\s+phẩy\s+/);
  const value = findNumber(whole, fraction === undefined ? 'start' : 'end') ?? findNumber(whole, 'end');
  const decimals = fraction === undefined ? null : findNumber(fraction, 'start');
  if (value === null || (value === 0 && decimals === null)) return ''; // "không có", "không nhớ"
  return decimals === null ? String(value) : `${value},${decimals}`;
}

/** "tôi không nhớ", "không có", "bỏ qua": muốn để trống mục này. */
export const isSkipPhrase = (text: string) =>
  /^(?:(?:tôi|con|em)\s+)?(?:cũng\s+)?(?:(?:không|chưa|chẳng)\s+(?:nhớ|biết|rõ|có)(?:\s+(?:rõ|gì|nữa|hết|đâu|luôn|số|giấy|ngày))*|quên(?:\s+rồi)?|bỏ qua|để trống|bỏ trống)[.\s]*$/i.test(stripPoliteWords(text));

const comparable = (text: string) => ` ${lower(text).replace(/[.,;:!?()“”"]/g, ' ').replace(/\s+/g, ' ').trim()} `;

/** Bà con nói một lựa chọn: lấy mục có cụm chữ dài nhất nghe được. */
export function matchChoice(text: string, choices: Choice[]): Choice | undefined {
  const spoken = comparable(stripPoliteWords(text));
  let best: { choice: Choice; length: number } | undefined;
  for (const choice of choices) {
    for (const phrase of [choice.label, ...(choice.heard ?? [])]) {
      const target = comparable(phrase);
      if (spoken.includes(target) && target.length > (best?.length ?? 0)) best = { choice, length: target.length };
    }
  }
  return best?.choice;
}
