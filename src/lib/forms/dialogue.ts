import { DateParts, splitDate } from './dates';
import { askText, datePartsOf, isYesNo, readAnswer, readSpeech } from './engine';
import { addMissingPlace, askMissingPlace, mergePlace, tidyPlace } from './places';
import { applySpelling, comparable, isSkipPhrase, matchChoice, parseDatePart, parseSpokenDate, spellingNote, stripPoliteWords, tidyName } from './speech';
import { Answers, Question, SKIPPED } from './types';

// Cách nói chuyện với bà con: hỏi gì, hiểu câu đáp ra sao, lúc nào đọc lại để bà con xác nhận.
// Chỉ có hàm thuần; đọc và nghe thật nằm ở useTalk.ts, nên thử được cả cuộc nói chuyện mà không cần micro.
// Bước quét thẻ và bước xem lại nằm ở dialogueSteps.ts.

export interface TalkIO {
  /** Đọc thành tiếng. caption: chữ hiện trên thanh nói chuyện, không ghi thì hiện cả câu. */
  say: (text: string, caption?: string) => Promise<void>;
  /** Nghe một câu, trả về các cách máy nghe ra; rỗng là bà con im lặng. quietMs: ngừng nói bao lâu thì coi là xong câu. */
  hear: (quietMs: (text: string) => number) => Promise<string[]>;
  /** Hiện nội dung đang chờ bà con xác nhận; rỗng là xóa đi */
  show: (draft: string) => void;
  /** Được đọc họ tên, ngày sinh... thành tiếng hay không */
  canReadBack: boolean;
}

/** Một câu máy nói rồi chờ bà con đáp */
export interface Line {
  type?: undefined;
  say: string;
  caption?: string;
}

/** Nói xong bước này. say: lời nói trước khi dừng. */
interface End {
  type: string;
  say?: string;
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
export const line = (say: string, caption?: string): Line => ({ say: oneLine(say), caption: caption === undefined ? undefined : oneLine(caption) });

export const PAUSE = { type: 'pause' as const, say: 'Vâng, tôi chờ. Khi nào tiếp, bà con bấm Nói tiếp.' };
const TOO_QUIET = { type: 'pause' as const, say: 'Tôi tạm dừng ở đây. Khi nào tiếp, bà con bấm Nói tiếp.' };
const WAITING = line('Bà con cứ từ từ, tôi chờ.');

/** Nói một câu, nghe đáp, cứ thế tới khi xong. Bà con im lặng thì lần đầu nhắc lại, lần hai bảo cứ từ từ, lần ba thì tạm dừng. */
export async function converse<Result extends End>(
  io: TalkIO,
  opening: Line,
  quietMs: (text: string) => number,
  onReply: (texts: string[], last: Line) => Line | Result | Promise<Line | Result>,
  remind = (last: Line) => last
): Promise<Result | typeof TOO_QUIET> {
  let next: Line | Result | typeof TOO_QUIET = opening;
  let last = opening;
  let silences = 0;
  while (next.type === undefined) {
    const { say, caption } = next as Line;
    await io.say(say, caption);
    const texts = await io.hear(quietMs);
    if (texts.length > 0) {
      // Máy vừa bảo "cứ từ từ" mà bà con đáp "dạ" thì chưa phải là trả lời
      next = silences === 2 && /^(?:dạ|vâng|ừ|ừm|ờ|ok|được|rồi)$/.test(bare(texts[0])) ? last : await onReply(texts, last);
      silences = 0;
      if (next.type === undefined) last = next as Line;
    } else {
      silences += 1;
      next = silences === 1 ? remind(last) : silences === 2 ? WAITING : TOO_QUIET;
    }
  }
  if (next.say) await io.say(next.say);
  return next as Result | typeof TOO_QUIET;
}

/** Bỏ lời đưa đẩy ở hai đầu để so trọn câu: "dạ đọc lại giùm tôi với" -> "đọc lại". */
export const bare = (text: string) =>
  comparable(text)
    .trim()
    .replace(/(?: (?:giùm|giúp|dùm|hộ|với|đi|cái|nào|ơi|con|em|cháu|cô|chú|bác|anh|chị|bạn|tôi|mình|nhé|nha|nghen|ạ|à))+$/, '')
    .replace(/^(?:(?:dạ|vâng|thưa|ờ|à|ừ) )+/, '');

const YES_WORDS = 'đúng|dúng|dùng|phải|chính xác|chuẩn|ok|okay|oke|ô kê|được|rồi|vâng|dạ|ừ|ừm|ờ|có|đồng ý|xong|tiếp|tiếp tục|tiếp theo|vậy|như vậy|giữ nguyên|không sai';
const YES = new RegExp(`^(?=(?:.* )?(?:${YES_WORDS})(?: |$))(?:(?:${YES_WORDS}|thế|như thế|đó|đấy|luôn|mà|cả|hết|để|ghi|thôi|cảm ơn|cám ơn)(?: |$))+$`);
export const isYes = (text: string) => YES.test(bare(text));

const NO = /^(?:(?:không|chưa|hông|hổng|chẳng)(?: (?:phải|đúng|được|chính xác))?|sai|nhầm|lộn|trật|sửa)(?: (?:rồi|bét|hết|mất|đâu|vậy|lại|lắm|con|em|cháu|ơi))*(?=[\s,.]|$)[\s,.]*/i;
/** Lời dẫn trước nội dung nói lại: "tên tôi là", "phải ghi lại thành" */
const LEAD_IN = /^(?:(?:tôi|mình|nó|phải|mà|tên|ghi|nói|đổi|sửa) )*(?:lại )?(?:là|thành) /i;

/** "không, Nguyễn Văn Anh" -> phần nói lại. Chỉ nói "sai rồi" thì trả chuỗi rỗng, không phải lời chối thì trả null. */
export function splitNo(text: string): string | null {
  const spoken = stripPoliteWords(text);
  const match = spoken.match(NO);
  return match && spoken.slice(match[0].length).trim();
}

/** Máy vừa nhắc lại câu trước ("Vâng, bé gái") mà bà con thấy sai: "sai rồi", "không, bé trai". */
export function objectsTo(previous: Question | undefined, spoken: string): boolean {
  if (/^(?:sai|nhầm|lộn|trật)(?: mất)?(?: rồi)?$/.test(bare(spoken))) return true;
  const correction = splitNo(spoken);
  return Boolean(correction && previous?.choices && !isYesNo(previous) && matchChoice(correction, previous.choices));
}

type Command = 'repeat' | 'redo' | 'explain' | 'back' | 'pause' | 'type';

const WISH = '(?:(?:để|cho) (?:tôi|con|mình|em) |(?:tôi|con|mình|em) (?:muốn|cần|xin) )';
const A_WHILE = '(?: (?:lại|đã|chút|một chút|xíu|một xíu|chút xíu|tí|một tí|lát|một lát))*';

/** Lời nhờ máy làm việc khác. Phải trùng trọn câu, để không lẫn với câu trả lời. */
const COMMANDS = ([
  ['repeat', `${WISH}?(?:(?:đọc|nhắc|hỏi|lặp|nghe) lại(?: câu hỏi| câu đó| câu này)?|(?:nói|đọc) (?:to|lớn|chậm)(?: lên| lại| hơn)*|(?:không|chưa) nghe(?: rõ| kịp| thấy| được)*|nghe (?:không|chưa) (?:rõ|kịp|thấy|được)|hả|hở|gì|cái gì|(?:nói|hỏi) (?:gì|cái gì))`],
  ['redo', `${WISH}?(?:nói|làm|ghi|trả lời) lại(?: từ đầu)?`],
  ['explain', '(?:.* )?(?:là sao|là gì|(?:không|chưa|hông|hổng) hiểu|(?:xem|coi|tìm|nằm|ghi) (?:ở đâu|chỗ nào)|(?:trả lời|nói|ghi) (?:sao|thế nào|như thế nào|làm sao))'],
  ['back', `${WISH}?(?:(?:quay|trở|lùi) (?:lại|về)(?: câu trước)?|(?:(?:sửa|nhầm|sai|lộn|về|xem)(?: lại| rồi)? )?câu (?:trước|hồi nãy|vừa rồi|lúc nãy|vừa nãy|ban nãy)(?: (?:sai|nhầm|lộn))?)`],
  ['pause', `${WISH}?(?:(?:tạm )?(?:dừng|ngừng|nghỉ|từ từ)${A_WHILE}|(?:khoan|đợi|chờ)(?: .*)?|thoát(?: ra)?|(?:thôi )?(?:không|hông) (?:làm|điền|nói|khai) nữa)|(?:để|cho) (?:tôi|con|mình|em) (?:đi )?(?:lấy|tìm|kiếm|coi|xem|hỏi)(?: .*)?`],
  ['type', `${WISH}?(?:(?:tự )?(?:gõ|bấm|nhập|ghi tay|viết tay)(?: (?:tay|chữ|phím|máy|nút))*|tự ghi)`],
] as [Command, string][]).map(([command, pattern]) => ({ command, pattern: new RegExp(`^(?:${pattern})(?: vậy| thế| rồi)?$`) }));

export const commandIn = (text: string) => COMMANDS.find(({ pattern }) => pattern.test(bare(text)))?.command;

/** 05/08/1993 -> "ngày 5 tháng 8 năm 1993" */
export function spokenDate(value: string): string {
  const { day, month, year } = splitDate(value);
  return day ? `ngày ${Number(day)} tháng ${Number(month)} năm ${year}` : `năm ${year}`;
}

/** Nội dung đã ghi, đổi thành lời máy nói ra. */
export function spokenValue(question: Question, value: string): string {
  const choice = question.choices?.find((item) => item.value === value);
  if (choice) return choice.say ?? choice.label.toLocaleLowerCase('vi');
  if (question.kind === 'date') return spokenDate(value);
  if (question.kind === 'name') return [value, spellingNote(value)].filter(Boolean).join(', ');
  return question.unit ? `${value} ${question.unit}` : value;
}

/** Lời gợi ý trên màn hình viết cho người gõ; đọc thành tiếng thì "Ghi tên..." phải là "Bà con nói tên...". */
const spokenHint = (hint: string) => hint.replace(/(^|\. )Ghi /g, '$1Bà con nói ').replace(/(thì (?:chỉ )?|, )ghi /g, '$1nói ');

/** Gợi ý cách trả lời bằng lời, hiện dưới câu hỏi. */
export function speakingHint(question: Question, answers: Answers): string {
  if (question.hint) return spokenHint(askText(question.hint, answers));
  if (question.kind === 'date') return 'Ví dụ: ngày 5 tháng 8 năm 1993.';
  if (question.kind === 'name') return 'Bà con nói đủ họ, chữ đệm và tên.';
  return '';
}

/** Câu chỉ thêm khi bà con chưa trả lời được. */
function helpFor(question: Question, answers: Answers): string {
  const hint = speakingHint(question, answers);
  if (isYesNo(question)) return `Bà con trả lời có hoặc không. ${hint}`;
  if (!question.choices) return hint;
  const names = question.choices.map(({ label }) => (question.isProperName ? label : label.charAt(0).toLocaleLowerCase('vi') + label.slice(1)));
  return `Bà con chọn giúp tôi: ${[...names, ...(question.other ? ['hoặc mục khác'] : [])].join('; ')}. ${hint}`;
}

type DatePart = 'year' | 'day' | 'month' | 'day-month';
const DATE_QUESTIONS: Record<DatePart, string> = { year: 'Năm nào ạ?', day: 'Ngày mấy ạ?', month: 'Tháng mấy ạ?', 'day-month': 'Ngày mấy, tháng mấy ạ?' };
const NO_DATE: DateParts = { day: '', month: '', year: '' };

function missingDatePart({ day, month, year }: DateParts, allowsYearOnly?: boolean): DatePart | undefined {
  if (!year) return 'year';
  if (!day && !month) return allowsYearOnly ? undefined : 'day-month';
  return !day ? 'day' : !month ? 'month' : undefined;
}

/** Ghép phần vừa nghe vào ngày đang ghi: chỉ nói "tháng 9" thì giữ nguyên ngày và năm. */
function readDate(text: string, known: DateParts, wanted?: string): DateParts | null {
  const isOnePart = !/tháng|[/.-]/i.test(text) && (/^(?:ngày|mùng|mồng)\s/i.test(text) || wanted === 'day' || wanted === 'month' || wanted === 'day-month');
  if (isOnePart) {
    const part = wanted === 'month' ? 'month' : 'day';
    const value = parseDatePart(text, part);
    return value ? { ...known, [part]: value } : null;
  }
  const heard = parseSpokenDate(text);
  return heard && { day: heard.day || known.day, month: heard.month || known.month, year: heard.year || known.year };
}

const dateText = ({ day, month, year }: DateParts) => `${day}/${month}/${year}`;
const withoutZeros = (text: string) => comparable(text.replace(/(^|\/)0(?=\d)/g, '$1'));
/** 5/8/1993 cũng là 05/08/1993 */
const isSame = (a: string, b: string) => withoutZeros(a) === withoutZeros(b);

/** Sửa họ tên theo lời bà con: "họ Trần", "chữ lót là Thị", "Văn Anh", hay chỉ nói lại tên. */
function correctName(name: string, heard: string): string {
  const words = name.split(' ');
  const family = heard.match(/^họ (?:là )?(\S+)$/i);
  const middle = heard.match(/^(?:chữ lót|chữ đệm|tên đệm|tên lót) (?:là )?(.+)$/i);
  if (family) return [family[1], ...words.slice(1)].join(' ');
  if (middle) return [words[0], middle[1], words[words.length - 1]].join(' ');
  const respelled = applySpelling(name, heard);
  if (respelled) return respelled;
  const given = tidyName(heard).split(' ');
  if (given.length >= words.length && given.length > 1) return given.join(' ');
  // Nói lại một phần: "Văn Anh" thì ghép từ chữ "Văn" trở đi, một chữ thì thay tên
  const start = words.findIndex((word, index) => index > 0 && comparable(word) === comparable(given[0]));
  if (given.length > 1) return [...words.slice(0, Math.max(start, 0)), ...given].join(' ');
  return [...words.slice(0, -1), ...given].join(' ');
}

/** Chỉ nói phần nào sai chứ chưa nói lại: "sai họ rồi", "sai số nhà" */
const NAMES_A_PART = /^(?:cái |chữ )?(?:họ|tên|họ tên|chữ lót|chữ đệm|tên đệm|tên lót|chữ|số|số nhà|đường|tên đường|phường|xã|quận|huyện|tỉnh|thành phố|địa chỉ|ngày|tháng|năm|ngày sinh|năm sinh)(?: rồi)?$/i;

const UNCLEAR = 'chưa rõ';
/** "kết hôn rồi" có thể là đã ly hôn: cụm chữ chưa rõ dài hơn mọi lựa chọn nghe được thì phải hỏi thêm. */
const needsClarifying = ({ choices = [], clarify }: Question, text: string) =>
  clarify !== undefined && matchChoice(text, [...choices, { value: UNCLEAR, label: '', heard: clarify.heard }])?.value === UNCLEAR;

export const isTypedOnly = (question: Question) => question.kind === 'card' || question.kind === 'phone' || question.typedOnly === true;

export type Outcome =
  /** lead: lời nhắc lại, đọc trước câu kế tiếp để bà con biết máy đã ghi gì */
  | { type: 'answer'; value: string; lead: string; say?: undefined }
  /** type: câu này bà con bấm trên màn hình. pause: chờ bà con bấm Nói tiếp. */
  | { type: 'back' | 'type' | 'pause'; say?: string };

export interface TalkStart {
  /** Lời nói trước câu hỏi: nhắc lại câu vừa rồi, báo sang phần khác */
  lead?: string;
  /** Câu trả lời đang có, khi bà con quay lại sửa hoặc tạm dừng giữa chừng */
  draft?: string;
  /** Câu vừa trả lời xong, để hiểu được khi bà con cãi lại lời nhắc */
  previous?: Question;
}

/** Nói chuyện về một câu hỏi cho tới khi bà con trả lời xong, muốn quay lại, muốn bấm, hoặc tạm dừng. */
export async function talkAbout(question: Question, answers: Answers, io: TalkIO, { lead = '', draft = '', previous }: TalkStart = {}): Promise<Outcome> {
  const { choices = [], kind } = question;
  const ask = askText(question.ask, answers);
  const help = helpFor(question, answers);
  const canSkip = question.skip !== false;
  const skipped: Outcome = { type: 'answer', value: SKIPPED, lead: 'Vâng, tôi để trống.' };
  const cannotSkip = 'Câu này tôi cần biết để hỏi tiếp.';

  if (isTypedOnly(question)) {
    const PRESS = 'Bà con bấm trên màn hình giúp tôi, đừng đọc thành tiếng.';
    const { say, caption } = line(`${lead} ${ask} ${PRESS}`, PRESS);
    await io.say(say, caption);
    return { type: 'type' };
  }

  /** Đang chờ bà con nói gì: cả câu trả lời, lời xác nhận, hay chỉ phần còn thiếu */
  let waiting: 'answer' | 'confirm' | 'clarify' | 'place' | DatePart = draft ? 'confirm' : 'answer';
  let value = draft;
  let date = NO_DATE;
  let unclear = ''; // câu chưa đủ rõ, đang hỏi thêm
  let misses = 0;
  let refusals = 0;
  let hasAskedName = false;
  let hasAskedPlace = false;
  const refused = new Set<string>(); // bà con đã nói là sai, đừng ghi lại đúng như vậy nữa

  const readBack = (intro: string) => (io.canReadBack ? `${intro} là ${spokenValue(question, value)}.` : `${intro} như trên màn hình.`);
  const confirm = (before = ''): Line => {
    waiting = 'confirm';
    return line(`${before} ${readBack('Tôi ghi')} Đúng chưa ạ?`, `${before} Đúng chưa ạ?`);
  };
  const miss = (reason: string): Line | Outcome => {
    misses += 1;
    if (misses < 3) return line(`${reason} ${waiting === 'confirm' ? 'Bà con nói “đúng rồi”, hoặc nói lại giúp tôi.' : help || ask}`);
    return { type: 'type', say: choices.length > 0 ? 'Tôi vẫn chưa hiểu. Bà con bấm chọn trên màn hình giúp tôi.' : 'Tôi vẫn chưa nghe ra. Bà con gõ câu này giúp tôi.' };
  };
  const askAgain = (reason: string): Line => {
    waiting = 'answer';
    value = '';
    date = NO_DATE;
    io.show('');
    return line(`${reason} ${help}`);
  };

  /** Kiểm tra nội dung vừa nghe: chọn mục có sẵn thì xong luôn, còn lại đọc cho bà con nghe để xác nhận. */
  const propose = (raw: string): Line | Outcome => {
    const answer = readAnswer(question, raw);
    if ('problem' in answer) {
      waiting = 'answer';
      date = NO_DATE;
      return miss(answer.problem);
    }
    const choice = choices.find((item) => item.value === answer.value);
    if (choice && !choice.mustConfirm) return { type: 'answer', value: choice.value, lead: io.canReadBack ? `Vâng, ${spokenValue(question, choice.value)}.` : 'Vâng.' };
    if (!choice && answer.value.length > (question.maxLength ?? 60)) return miss('Câu này dài quá, tờ khai không đủ chỗ. Bà con nói ngắn lại giúp tôi.');
    value = answer.value;
    io.show(value);
    const missing = question.isAddress && !hasAskedPlace ? askMissingPlace(value) : undefined;
    if (!missing) return confirm();
    hasAskedPlace = true;
    waiting = 'place';
    return line(missing);
  };

  const proposeDate = (parts: DateParts): Line | Outcome => {
    const missing = missingDatePart(parts, question.allowsYearOnly);
    if (!missing) return propose(dateText(parts));
    date = parts;
    waiting = missing;
    return line(DATE_QUESTIONS[missing]);
  };

  /** Lấy cách nghe chắc nhất mà bà con chưa chối. Câu chọn thì chối rồi vẫn được chọn lại. */
  const pick = (candidates: (string | null)[]) =>
    candidates.find((item) => item && !refused.has(withoutZeros(item))) ?? (choices.length > 0 ? candidates.find(Boolean) : null);

  const onAnswer = (texts: string[]): Line | Outcome => {
    const [spoken] = texts;
    if (waiting === 'clarify') {
      const said = stripPoliteWords(spoken);
      const choice = [`là ${said}`, `${unclear} ${said}`, said].map((text) => matchChoice(text, choices)).find(Boolean);
      waiting = 'answer';
      if (choice) return propose(choice.value);
    } else if (needsClarifying(question, spoken)) {
      unclear = stripPoliteWords(spoken);
      waiting = 'clarify';
      return line(question.clarify!.say);
    }

    const raw = pick(texts.map((text) => readSpeech(question, text)));
    if (raw === SKIPPED) return skipped;
    if (!choices.some((choice) => choice.value === raw)) {
      if (objectsTo(previous, spoken)) return { type: 'back' };
      if (isYes(spoken)) return miss(''); // "dạ", "ừ" chỉ là đáp cho có
      if (splitNo(spoken) === '') return canSkip && choices.length === 0 && refusals === 0 ? skipped : miss('Tôi chưa hiểu.');
      if (isSkipPhrase(spoken)) return miss(cannotSkip);
    }
    if (!raw) return miss(kind === 'number' ? 'Tôi chưa nghe ra con số.' : kind === 'date' ? 'Tôi chưa nghe ra ngày tháng.' : 'Tôi chưa hiểu.');
    if (kind === 'date') return proposeDate(datePartsOf(raw));
    if (kind === 'name' && !raw.includes(' ') && !hasAskedName) {
      hasAskedName = true;
      return line('Bà con nói đủ cả họ và tên giúp tôi.');
    }
    return propose(raw);
  };

  /** Bà con đáp riêng ngày, tháng hoặc năm còn thiếu. */
  const onDatePart = (spoken: string): Line | Outcome => {
    if (isSkipPhrase(spoken) || splitNo(spoken) === '') {
      if (question.allowsYearOnly && date.year) return propose(`//${date.year}`);
      return canSkip ? skipped : miss(cannotSkip);
    }
    const parts = readDate(stripPoliteWords(spoken), date, waiting);
    return parts ? proposeDate(parts) : miss('Tôi chưa nghe ra.');
  };

  const onPlace = (spoken: string): Line | Outcome =>
    isSkipPhrase(spoken) || splitNo(spoken) === '' ? confirm() : propose(addMissingPlace(value, spoken));

  /** Nội dung bà con nói lại để sửa; null là chưa nói lại gì. */
  const readCorrection = (text: string): string | null => {
    const said = (splitNo(text) ?? stripPoliteWords(text))
      .replace(/^.*[\s,]mà là /i, '')
      .replace(/^(?:(?:đúng|phải) rồi|thêm|còn thiếu|thiếu|còn|và|với)[\s,]+/i, '')
      .replace(/\s+nữa$/i, '')
      .replace(/[\s,]+(?:chứ )?(?:không|hông) phải .*$/i, '');
    if (!said || NAMES_A_PART.test(said)) return null;
    if (choices.length > 0) return readSpeech(question, said); // giữ chữ "là": "là mẹ" khác với "mẹ"
    return correct(said.replace(LEAD_IN, ''));
  };

  const correct = (said: string): string | null => {
    if (kind === 'name') return correctName(value, said);
    if (kind === 'date') {
      const parts = readDate(said, datePartsOf(value));
      return parts && dateText(parts);
    }
    if (!question.isPlace) return readSpeech(question, said);
    const place = tidyPlace(said);
    const merged = mergePlace(value, place);
    return refused.has(withoutZeros(merged)) ? place : merged; // ghép vào mà vẫn y như chỗ vừa chối thì lấy đúng câu bà con mới nói
  };

  const onConfirm = (texts: string[]): Line | Outcome => {
    const [spoken] = texts;
    const correction = splitNo(spoken);
    if (isYes(spoken) || (correction === null && texts.some(isYes))) return { type: 'answer', value, lead: 'Vâng.' };
    if (canSkip && isSkipPhrase(spoken)) return skipped;
    if (isYesNo(question) && correction) {
      const chosen = readSpeech(question, spoken); // "không có" là câu trả lời, không phải lời chối
      if (chosen === value) return { type: 'answer', value, lead: 'Vâng.' };
      if (chosen) return propose(chosen);
    }

    const wrongPart = kind === 'date' && correction?.match(/^(ngày|tháng|năm)(?: sinh)?(?: rồi)?$/i);
    if (wrongPart) {
      const part = { ngày: 'day', tháng: 'month', năm: 'year' }[wrongPart[1].toLocaleLowerCase('vi') as 'ngày' | 'tháng' | 'năm'];
      return proposeDate({ ...datePartsOf(value), [part]: '' });
    }

    if (correction !== null) refused.add(withoutZeros(value));
    const change = pick(texts.map(readCorrection));
    if (change && change !== SKIPPED && !isSame(change, value)) return kind === 'date' ? proposeDate(datePartsOf(change)) : propose(change);
    if (correction === null) {
      // Đọc lại y như vậy là đồng ý; chỉ nhắc lại một phần thì hỏi cho chắc
      const agrees = /^(?:đúng|phải)[\s,]/i.test(stripPoliteWords(spoken)) || texts.some((text) => isSame(readSpeech(question, text) ?? '', value));
      return agrees ? { type: 'answer', value, lead: 'Vâng.' } : miss('');
    }

    // Chỉ nói "không": câu có hai lựa chọn thì là mục còn lại
    const others = choices.filter((item) => item.value !== value);
    if (others.length === 1 && !question.other) {
      value = others[0].value;
      io.show(value);
      return confirm();
    }
    refusals += 1;
    if (refusals >= 3) return { type: 'type', say: 'Tôi nghe mãi chưa đúng. Bà con sửa trên màn hình giúp tôi.' };
    return askAgain(refusals === 1 ? 'Bà con nói lại giúp tôi.' : 'Bà con nói chậm từng chữ giúp tôi, hoặc nói: tự gõ.');
  };

  const onReply = (texts: string[], last: Line): Line | Outcome => {
    switch (commandIn(texts[0])) {
      case 'repeat': return last;
      case 'redo': return waiting === 'answer' ? last : askAgain(`Vâng. ${ask}`);
      case 'explain': return waiting === 'confirm' ? confirm(help) : line(`${help} ${ask}`);
      case 'back': return { type: 'back' };
      case 'pause': return PAUSE;
      case 'type': return { type: 'type', say: 'Vâng, bà con bấm trên màn hình giúp tôi.' };
    }
    if (waiting === 'confirm') return onConfirm(texts);
    if (waiting === 'place') return onPlace(texts[0]);
    if (waiting === 'answer' || waiting === 'clarify') return onAnswer(texts);
    return onDatePart(texts[0]);
  };

  /** Địa chỉ dài thì chờ lâu, "đúng rồi" thì đi tiếp ngay. */
  const quietMs = (text: string): number => {
    if (waiting === 'confirm') return isYes(text) ? 500 : 1300;
    if (kind === 'choice') return matchChoice(text, choices) ? 700 : 1400;
    if (kind === 'date') return missingDatePart(readDate(text, date, waiting) ?? NO_DATE, question.allowsYearOnly) ? 1700 : 900;
    if (kind === 'name') return text.trim().split(/\s+/).length > 2 ? 1000 : 1600;
    return kind === 'number' ? 1200 : question.isCode ? 1500 : 2200;
  };

  // Câu hỏi đang hiện to trên màn hình nên thanh nói chuyện chỉ ghi lời nhắc lại câu trước
  const opening = value
    ? line(`${lead} ${ask} ${readBack('Đang ghi')} Bà con nói lại, hoặc nói: đúng rồi.`, `${lead} Bà con nói lại, hoặc nói “đúng rồi”.`)
    : line(`${lead} ${askText(question.say ?? question.ask, answers)}`, lead);
  const remind = (last: Line) => (waiting === 'answer' ? line(`Bà con trả lời giúp tôi. ${ask} ${help}`) : last);
  return converse<Outcome>(io, opening, quietMs, onReply, remind);
}
