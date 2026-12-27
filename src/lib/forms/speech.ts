import { DateParts } from './dates';
import { Choice } from './types';

// Đổi lời nói (đã thành chữ) và chữ gõ vội thành nội dung ghi được lên tờ khai.

export const cleanText = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim();
const lower = (text: string) => cleanText(text).toLocaleLowerCase('vi');
export const capitalizeFirst = (text: string) => text.charAt(0).toLocaleUpperCase('vi') + text.slice(1);

/** Bỏ lời đưa đẩy khi nói: "dạ ... ạ". */
export const stripPoliteWords = (text: string) =>
  cleanText(text)
    .replace(/^(?:(?:dạ|vâng|thưa|ờ|à|ừ)[\s,]+)+/i, '')
    .replace(/(?:[\s,.]+(?:ạ|nhé|nha|nghen|nghe|đó))+[.\s]*$/i, '');

const capitalizeWord = (word: string) => word.charAt(0).toLocaleUpperCase('vi') + word.slice(1).toLocaleLowerCase('vi');

// Chữ cuối âm i đọc giống nhau dù viết i hay y: Vi/Vy, Mi/My, Quí/Quý. Không tính Thị, Thì, lúc nào cũng viết i.
const EITHER_I = /^(h|k|l|m|qu|s|t|th|v)([iìíỉĩịyỳýỷỹỵ])$/i;
const SHORT_I = 'iìíỉĩị';
const LONG_Y = 'yỳýỷỹỵ';
const hasEitherSpelling = (word: string) => EITHER_I.test(word) && !/^th[ịì]$/i.test(word);

const spellWith = (word: string, letters: string) => {
  const last = word.slice(-1).toLocaleLowerCase('vi');
  return word.slice(0, -1) + letters[Math.max(SHORT_I.indexOf(last), LONG_Y.indexOf(last))];
};

/** "Tường Vi" nghe thêm "y dài" -> "Tường Vy". Lời nói có nhắc chữ nào thì sửa chữ đó, không thì sửa chữ cuối. */
export function applySpelling(name: string, spoken: string): string | null {
  const match = lower(spoken).match(/(?:^|\s)(\S+\s+)?(?:là\s+)?[iy] (dài|ngắn)(?:\s|$)/);
  if (!match) return null;
  const letters = match[2] === 'dài' ? LONG_Y : SHORT_I;
  const words = name.split(' ');
  const sound = (word: string) => spellWith(word.toLocaleLowerCase('vi'), SHORT_I);
  const mentioned = match[1]?.trim();
  const target = [...words].reverse().find((word) => hasEitherSpelling(word) && (!mentioned || !hasEitherSpelling(mentioned) || sound(word) === sound(mentioned)));
  return target ? words.map((word) => (word === target ? spellWith(word, letters) : word)).join(' ') : null;
}

/** Tên viết được hai cách thì nói rõ, vì đọc lên nghe như nhau: "Vy y dài". */
export function spellingNote(name: string): string {
  const last = name.split(' ').pop() ?? '';
  if (!hasEitherSpelling(last)) return '';
  return `${last} ${LONG_Y.includes(last.slice(-1).toLocaleLowerCase('vi')) ? 'y dài' : 'i ngắn'}`;
}

/** "dạ tôi tên là nguyễn văn an ạ" -> "Nguyễn Văn An". */
export function tidyName(text: string): string {
  const [name] = stripPoliteWords(text).split(/[\s,]+[iy] (?:dài|ngắn)(?=\s|$)/i);
  const tidy = name
    .replace(/^.{0,30}?\btên(?:\s+\S+){0,4}?\s+là\s+/i, '')
    .replace(/^(?:tôi|con|em|bé|cháu|mẹ|cha|ba)\s+tên\s+(?:là\s+)?/i, '')
    .replace(/[\s,]+sinh\s+(?:ngày|tháng|năm)(?:\s.*)?$/i, '')
    .replace(/[.,;:!?"]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word) => word.split('-').map(capitalizeWord).join('-'))
    .join(' ');
  return applySpelling(tidy, text) ?? tidy;
}

const DIGITS: Record<string, number> = {
  không: 0, một: 1, mốt: 1, hai: 2, ba: 3, bốn: 4, tư: 4, năm: 5, lăm: 5, nhăm: 5, sáu: 6, bảy: 7, bẩy: 7, tám: 8, chín: 9,
};
const TENS_AND_UP = ['mười', 'mươi', 'chục', 'trăm', 'nghìn', 'ngàn'];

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
      else if (word === 'mươi' || word === 'chục') group += (pending ?? 1) * 10;
      else if (word === 'trăm') group += (pending ?? 1) * 100;
      else {
        total += (group + (pending ?? 0)) * 1000;
        group = 0;
      }
      pending = null;
    }
  }
  return total + group + (pending ?? 0);
}

const NUMBER_WORD = `(?:${[...Object.keys(DIGITS), ...TENS_AND_UP, 'lẻ', 'linh'].join('|').replace('không', 'không(?!\\s+có)')})`; // "lầu hai không có tum" không phải là 20
export const NUMBER_RUN = `${NUMBER_WORD}(?:\\s+${NUMBER_WORD})*`;
/** Đọc số nhà 12/5: miền Nam nói "xuyệt", "xẹt", giấy tờ thì đọc "trên", "gạch chéo". Máy nghe ra đủ kiểu chính tả. */
export const SLASH_WORD = '(?:x(?:uyệ|uỵ|iệ|oẹ|ẹ|ệ)[tc]|s(?:uyệ|uỵ|iệ|ẹ|ệ)[tc]|trên|gạch chéo|gạch|chéo|phần)';

/** Số giấy tờ đọc rời từng chữ số thì giữ số 0 ở đầu: "không một" -> "01". */
export function runToDigits(run: string): string {
  const words = lower(run).split(' ');
  return words.every((word) => word in DIGITS) ? words.map((word) => DIGITS[word]).join('') : String(wordsToNumber(run));
}

export const toSlashes = (text: string) => text.replace(new RegExp(`(\\d[a-z]?)\\s*${SLASH_WORD}\\s*(?=\\d)`, 'gi'), '$1/');

/** Chỗ trống trên tờ khai có hạn: dài quá thì viết tắt những chữ ai cũng hiểu. */
export function shorten(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const abbreviated = text.replace(/ủy ban nhân dân/gi, 'UBND').replace(/thành phố hồ chí minh/gi, 'TP. Hồ Chí Minh');
  return abbreviated.length <= maxLength ? abbreviated : text;
}

export const tidyText = (text: string) =>
  capitalizeFirst(
    toSlashes(stripPoliteWords(text))
      .replace(/(\d)\s+phẩy\s+(?=\d)/g, '$1,')
      .replace(/^(?:cộng|dương)\s+(?=\d)/i, '+')
      .replace(/^(?:trừ|âm)\s+(?=\d)/i, '-')
  );

/** Số giấy tờ: "số bốn mươi lăm trên hai nghìn không trăm hai mươi hai", "45 năm 2022" -> "45/2022". */
export const tidyCode = (text: string) =>
  toSlashes(
    stripPoliteWords(text)
      .replace(/^(?:(?:giấy|bản án|quyết định|quyển|số|là)\s+)+/i, '')
      .replace(new RegExp(`(^|\\s)(${NUMBER_RUN})(?=\\s+năm\\s)`, 'i'), (_, space: string, run: string) => space + runToDigits(run))
      .replace(/(\d)\s+năm\s+(?=\S)/i, '$1 trên ')
      .replace(new RegExp(`(^|\\s)(${NUMBER_RUN})(?=\\s|$)`, 'gi'), (_, space: string, run: string) => space + runToDigits(run))
      .replace(/\s*(?:gạch ngang|gạch nối)\s*/gi, '-')
  )
    .replace(/\s*([/-])\s*/g, '$1')
    .toLocaleUpperCase('vi');

/** Chữ mở đầu phần nói về một tầng khác: "lầu 1", "2 lầu", "tum" */
const FLOOR_START = '(?:\\d+ (?:tầng|lầu)(?! \\d)|(?:tầng|lầu) (?:\\d|trệt|hầm|lửng|thượng|kỹ)|tum|sân thượng|gác|áp mái|không có)';

/** Kích thước từng tầng: "tầng trệt sáu mươi mét vuông lầu một 65 mét vuông" -> "Tầng trệt 60 m², lầu 1 65 m²". */
export const tidyFloors = (text: string) =>
  capitalizeFirst(
    stripPoliteWords(text)
      .replace(new RegExp(`(^|\\s)(${NUMBER_RUN})(?=\\s|,|$)`, 'gi'), (match, space: string, run: string) => (/^không/i.test(run) ? match : space + wordsToNumber(run)))
      .replace(/(\d)\s*(?:mét vuông|m2|m 2)(?=\s|,|$)/gi, '$1 m²')
      .replace(/(\d)\s*(?:mét|m)\s+(\d)(?!\d* ?m)/gi, '$1,$2 m')
      .replace(/(\d)\s*mét(?=\s|,|$)/gi, '$1 m')
      .replace(/(\d)\s+phẩy\s+(?=\d)/gi, '$1,')
      .replace(new RegExp(`([^\\s,]+)\\s+(?=${FLOOR_START})`, 'gi'), (match, before: string) => (/^(?:và|có|gồm|với|là)$/i.test(before) ? match : `${before}, `))
  );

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

/** Sau chữ "tháng" mà không có chữ "năm": "8 1993", "mười hai". Lấy tên tháng dài nhất mà phần còn lại vẫn đọc ra năm. */
function splitMonthAndYear(text: string): { month: string; year: string } {
  const words = text.split(' ');
  const cuts = [2, 1].map((length) => ({ month: words.slice(0, length).join(' '), year: words.slice(length).join(' ') }));
  return cuts.find(({ month, year }) => toPart(wordsToNumber(month), 12) && (!year || toYear(findNumber(year, 'start')))) ?? cuts[1];
}

/** "hôm qua", "tháng này", "năm ngoái": đổi thành ngày tháng năm cụ thể. */
function resolveRelativeDates(text: string, today: Date): string {
  const daysAgo = (days: number) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
    return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
  };
  const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  return text
    .replace(/(?:hôm|bữa) nay/g, daysAgo(0))
    .replace(/(?:hôm|bữa) qua/g, daysAgo(1))
    .replace(/(?:hôm|bữa) kia/g, daysAgo(2))
    .replace(/tháng này/g, `tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`)
    .replace(/tháng (?:trước|rồi|vừa rồi)/g, `tháng ${lastMonth.getMonth() + 1} năm ${lastMonth.getFullYear()}`)
    .replace(/năm nay/g, `năm ${today.getFullYear()}`)
    .replace(/năm (?:ngoái|rồi|trước|vừa rồi)/g, `năm ${today.getFullYear() - 1}`);
}

/** "mùng ba tháng hai năm chín mươi lăm", "15/8/1993", "sinh năm 1955". Không nghe ra ngày thì trả null. */
export function parseSpokenDate(text: string, today = new Date()): DateParts | null {
  const spoken = resolveRelativeDates(lower(text), today).replace(/tháng giêng/g, 'tháng 1').replace(/tháng chạp/g, 'tháng 12')
    .replace(/(^|\s)(\d{1,2})\s*[/.-]\s*(\d{1,2})(?=\s+năm|$)/, '$1$2 tháng $3');

  const numeric = spoken.match(/(?:^|\D)(\d{1,2})\s*[/.\- ]\s*(\d{1,2})\s*[/.\- ]\s*(\d{4}|\d{2})(?!\d)/);
  if (numeric) {
    return { day: toPart(Number(numeric[1]), 31), month: toPart(Number(numeric[2]), 12), year: toYear(Number(numeric[3])) };
  }

  const [beforeMonth, afterMonth] = spoken.split(/\s*tháng\s+/);
  if (afterMonth !== undefined) {
    // "năm" vừa là số 5 vừa là chữ năm: phần trước chữ "năm" phải đọc ra được tháng. Chữ "năm" cuối câu là đang nói dở.
    const cuts = Array.from(afterMonth.matchAll(/\s+năm(?:\s+|$)/g), (match) => ({ month: afterMonth.slice(0, match.index), year: afterMonth.slice(match.index! + match[0].length) }));
    const cut = cuts.find((item) => toPart(wordsToNumber(item.month), 12)) ?? cuts[0] ?? splitMonthAndYear(afterMonth);
    return {
      day: toPart(findNumber(beforeMonth.replace(/mùng|mồng/g, ' '), 'end'), 31),
      month: toPart(findNumber(cut.month, 'start'), 12),
      year: toYear(findNumber(cut.year, 'start')),
    };
  }

  const year = findNumber(spoken.replace(/^.*?\bnăm\s+(?=\S)/, ''), 'start');
  return year && year >= 10 && toYear(year) ? { day: '', month: '', year: toYear(year) } : null;
}

/** Máy vừa hỏi riêng "Ngày mấy ạ?", bà con đáp cụt lủn "hai mươi". */
export const parseDatePart = (text: string, part: 'day' | 'month') =>
  toPart(findNumber(lower(text).replace(/ngày|mùng|mồng|tháng/g, ' ').replace(/giêng/g, '1').replace(/chạp/g, '12'), 'start'), part === 'day' ? 31 : 12);

/** "sáu mươi lăm phẩy năm mét vuông" -> "65,5", "mười ba mét tư" -> "13,4". Không có số thì trả chuỗi rỗng. */
export function parseSpokenNumber(text: string): string {
  const spoken = lower(text)
    .replace(/(\d)[.\s](?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d)m(?=\s|\d|$)/g, '$1 mét ')
    .replace(/(?:\s+(?:mét vuông|mét|m))?\s+rưỡi/g, ' phẩy năm')
    .replace(new RegExp(`\\s+(?:mét|m)\\s+(?=\\d|${NUMBER_WORD}(?:\\s|$))`, 'g'), ' phẩy ');
  const numeric = spoken.match(/\d+(?:\s*(?:[.,]|phẩy)\s*\d+)?/);
  const [whole, fraction] = spoken.split(/\s+phẩy\s+/);
  if (numeric && (fraction === undefined || /phẩy|[.,]/.test(numeric[0]))) return numeric[0].replace(/\s*(?:[.,]|phẩy)\s*/, ',');
  const value = findNumber(whole, fraction === undefined ? 'start' : 'end') ?? findNumber(whole.replace(/\s+mét vuông$/, ''), 'end');
  const decimals = fraction === undefined ? null : findNumber(fraction, 'start');
  if (value === null || (value === 0 && decimals === null)) return ''; // "không có", "không nhớ"
  return decimals === null ? String(value) : `${value},${decimals}`;
}

/** "tôi không nhớ", "không có", "bỏ qua": muốn để trống mục này. */
export const isSkipPhrase = (text: string) =>
  /^(?:(?:tôi|con|em)\s+)?(?:cũng\s+)?(?:(?:không|chưa|chẳng|hông|hổng)\s+(?:nhớ|biết|rõ|có)(?:\s+(?:rõ|gì|nữa|hết|đâu|luôn|số|giấy|ngày|quyển|chức vụ))*|quên(?:\s+(?:rồi|mất))*|bỏ qua|qua câu khác|để trống|bỏ trống)[.\s]*$/i.test(stripPoliteWords(text));

/** Bỏ dấu câu, viết thường, chừa khoảng trắng hai đầu để so từng cụm chữ trọn vẹn. */
export const comparable = (text: string) => ` ${lower(text).replace(/[.,;:!?()“”"]/g, ' ').replace(/\s+/g, ' ').trim()} `;

export const mentions = (text: string, phrases: string[]) => phrases.some((phrase) => comparable(text).includes(comparable(phrase)));

/** Bà con nói một lựa chọn: lấy mục có cụm chữ dài nhất nghe được. */
export function matchChoice(text: string, choices: Choice[]): Choice | undefined {
  const spoken = comparable(stripPoliteWords(text));
  const exact = choices.find((choice) => choice.heardAlone?.some((phrase) => comparable(phrase) === spoken));
  if (exact) return exact;
  let best: { choice: Choice; length: number } | undefined;
  for (const choice of choices) {
    for (const phrase of [choice.label, ...(choice.heard ?? [])]) {
      const target = comparable(phrase);
      if (spoken.includes(target) && target.length > (best?.length ?? 0)) best = { choice, length: target.length };
    }
  }
  return best?.choice;
}

/** Câu hỏi có hay không: "có mà không nhớ số" vẫn là có, "chưa có" là không. */
export function matchYesNo(text: string): boolean | undefined {
  const spoken = comparable(stripPoliteWords(text)).replace(/^ (?:(?:tôi|con|em|mình|nhà|bé|cha|mẹ|thì|là) )*/, ' ');
  if (/^ (?:không|chưa|hông|hổng|chẳng|khỏi|thôi|hết) /.test(spoken)) return false;
  return /^ (?:có|rồi|đúng|phải|ừ|vâng|được|còn|biết|nhớ) /.test(spoken) ? true : undefined;
}

/** Chữ viết tắt, dấu xuyệt, ngày tháng trên màn hình đổi thành chữ cho giọng máy đọc đúng. */
export const toSpeech = (text: string) =>
  text
    .replace(/(\d{2})\/(\d{2})\/(\d{4})/g, (_, day, month, year) => `ngày ${Number(day)} tháng ${Number(month)} năm ${year}`)
    .replace(/(\d[a-z]?)\/(?=\d)/gi, '$1 xuyệt ')
    .replace(/\s?m²/g, ' mét vuông')
    .replace(/(\d) m(?=[\s,.]|$)/g, '$1 mét')
    .replace(/cấp (IV|III|II)(?![A-Z])/gi, (_, level) => `cấp ${{ iv: 'bốn', iii: 'ba', ii: 'hai' }[level.toLowerCase() as 'iv' | 'iii' | 'ii']}`)
    .replace(/UBND/g, 'Ủy ban nhân dân')
    .replace(/TP\.\s?/g, 'thành phố ')
    .replace(/[“”"()]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ (?=[,.])/g, '')
    .trim();
