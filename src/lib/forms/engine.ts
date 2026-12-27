import { dateProblem, isFullDate, joinDate } from './dates';
import { tidyPlace } from './places';
import { capitalizeFirst, cleanText, isSkipPhrase, matchChoice, matchYesNo, parseSpokenDate, parseSpokenNumber, shorten, stripPoliteWords, tidyCode, tidyFloors, tidyName, tidyText } from './speech';
import { Answers, FormDef, Question, SKIPPED } from './types';

/** Bước cuối trên địa chỉ trang: #dien-don/khai-sinh/xem-lai */
export const REVIEW_STEP = 'xem-lai';
export const RESULT_STEP = 'xong';

export const has = (answers: Answers, id: string) => Boolean(answers[id]) && answers[id] !== SKIPPED;

const isRelevant = (question: Question, answers: Answers) => !question.when || question.when(answers);

/** Mục có trên tờ khai trong trường hợp của bà con. */
export const applies = (question: Question, answers: Answers) =>
  isRelevant(question, answers) && (!question.isNeeded || question.isNeeded(answers));

/** Mục không bắt buộc vì đã có số căn cước, bà con muốn thì ghi thêm. */
export const isExtra = (question: Question, answers: Answers) =>
  isRelevant(question, answers) && question.isNeeded !== undefined && !question.isNeeded(answers);

export const askedQuestions = (form: FormDef, answers: Answers) =>
  form.questions.filter((question) => applies(question, answers) && (!question.isAsked || question.isAsked(answers)));

export function valueOf(question: Question, answers: Answers): string {
  if (answers[question.id] === SKIPPED) return '';
  return answers[question.id] || question.fallback?.(answers) || '';
}

/** Chỉ giữ những mục đang có trên tờ khai: đổi câu trả lời trước thì câu cũ không còn liên quan phải biến mất. */
export function resolveAnswers(form: FormDef, answers: Answers): Answers {
  const result: Answers = {};
  for (const question of form.questions) {
    if (!applies(question, answers)) continue;
    const value = valueOf(question, answers);
    if (value) result[question.id] = value;
  }
  return result;
}

export const askText = (text: Question['ask'], answers: Answers) => (typeof text === 'function' ? text(answers) : text);

const displayValue = (question: Question, value: string) =>
  question.choices?.find((choice) => choice.value === value)?.label ??
  (question.kind === 'name' ? value.toLocaleUpperCase('vi') : question.unit ? `${value} ${question.unit}` : value);

/** Đúng chữ ghi trên tờ khai (nút "Gái (Nữ)" thì ghi "Nữ"). Rỗng nếu là câu chỉ để biết hỏi tiếp phần nào, tờ khai không có mục đó. */
const writtenValue = (question: Question, value: string) =>
  question.skip === false && !question.isRequired ? '' : question.choices ? value : displayValue(question, value);

/** Số giấy tờ, số điện thoại: chỉ bấm trên màn hình, không đọc thành tiếng, không gửi cho trợ lý. */
export const isTypedOnly = (question: Question) => question.kind === 'card' || question.kind === 'phone' || question.typedOnly === true;

/** Các mục đã ghi theo từng phần của tờ khai, cho trang xem lại và danh sách chép sang Cổng. */
export const summaryOf = (form: FormDef, answers: Answers) =>
  form.groups
    .map((group) => ({
      group,
      sameAs: group.sameAs?.(answers),
      rows: form.questions
        .filter((question) => question.group === group.id && question.kind !== 'scan' && applies(question, answers))
        .map((question) => {
          const value = valueOf(question, answers);
          return { question, value: displayValue(question, value), written: writtenValue(question, value) };
        }),
      extras: form.questions.filter((question) => question.group === group.id && isExtra(question, answers)),
    }))
    .filter((section) => section.sameAs || section.rows.length > 0);

/** Mục tờ khai cần có mà bà con đang để trống. */
export const missingQuestions = (form: FormDef, answers: Answers) =>
  form.questions.filter((question) => question.isRequired && applies(question, answers) && !valueOf(question, answers));

/** Câu đầu tiên chưa trả lời, kể cả câu mới phát sinh sau khi sửa. Hết câu thì tới trang xem lại. */
export const nextStep = (form: FormDef, answers: Answers) =>
  askedQuestions(form, answers).find((question) => !(question.id in answers))?.id ?? REVIEW_STEP;

/**
 * Câu đang hỏi lúc trò chuyện. Chụp thẻ căn cước không phải một câu riêng mà đi kèm câu hỏi họ tên: có thẻ thì bấm chụp,
 * không thì nói luôn. Hỏi riêng "có thẻ ở đây không?" thì bà con đáp "không, cứ hỏi đi" là trợ lý hỏi lại mãi câu đó.
 */
export function talkingPoint(form: FormDef, answers: Answers): { question?: Question; scan?: Question } {
  const next = askedQuestions(form, answers).find(({ id }) => !(id in answers));
  return next?.kind === 'scan' ? { question: form.questions.find(({ id }) => id === `${next.person}-ten`), scan: next } : { question: next };
}

export function previousStep(form: FormDef, answers: Answers, currentId: string): string | undefined {
  const order = form.questions.findIndex((question) => question.id === currentId);
  return askedQuestions(form, answers)
    .filter((question) => form.questions.indexOf(question) < order)
    .pop()?.id;
}

/**
 * Số căn cước 12 số có ghi giới tính, thế kỷ (số thứ 4) và hai số cuối của năm sinh (số thứ 5, 6),
 * nên gõ nhầm hoặc cầm nhầm thẻ thì nhận ra được. Chỉ nhắc, không chặn.
 */
export function cardWarning(card: string, birthday: string, gender?: string): string | null {
  const code = Number(card[3]); // 0, 1: sinh 1900 đến 1999; 2, 3: sinh 2000 đến 2099; số lẻ là nữ
  const year = birthday.slice(-4);
  if (year && (String(19 + Math.floor(code / 2)) !== year.slice(0, 2) || card.slice(4, 6) !== year.slice(2))) {
    return `Số này không khớp với năm sinh ${year}. Bà con xem lại số căn cước và ngày sinh.`;
  }
  if (gender && (code % 2 === 1 ? 'Nữ' : 'Nam') !== gender) {
    return `Đây là số căn cước của ${gender === 'Nữ' ? 'nam' : 'nữ'}. Bà con xem lại có cầm nhầm thẻ không.`;
  }
  return null;
}

/** Ô ngày đang nhập dở giữ dạng "15/8/", đủ ngày mới đổi thành 15/08/1993. */
export function datePartsOf(value: string) {
  const parts = value.split('/');
  return parts.length === 3 ? { day: parts[0], month: parts[1], year: parts[2] } : { day: '', month: '', year: value };
}

/** Lời nhắc khi số căn cước không khớp với ngày sinh, giới tính đã ghi. */
export function cardWarningFor(question: Question, card: string, answers: Answers): string | null {
  if (question.kind !== 'card' || !/^\d{12}$/.test(card)) return null;
  const birthday = `${question.person}-ngay-sinh`;
  return cardWarning(card, has(answers, birthday) ? answers[birthday] : '', question.gender ?? answers[`${question.person}-gioi-tinh`]);
}

/** Kiểm tra nội dung bà con vừa ghi và đổi về dạng lưu lại; chưa dùng được thì trả lời báo. */
export function readAnswer(question: Question, raw: string): { value: string } | { problem: string } {
  const text = cleanText(raw);
  const digits = text.replace(/\D/g, '');
  switch (question.kind) {
    case 'name':
      return /\d/.test(text) ? { problem: 'Họ tên không có chữ số. Bà con xem lại.' } : { value: tidyName(text) };
    case 'date': {
      const parts = datePartsOf(raw);
      const problem = dateProblem(parts, question.allowsYearOnly);
      return problem ? { problem } : { value: joinDate(parts) };
    }
    case 'card':
      return digits.length === 12 ? { value: digits } : { problem: `Số căn cước có 12 số, bà con mới ghi ${digits.length} số.` };
    case 'phone': {
      const phone = digits.replace(/^84(?=\d{9}$)/, '0');
      return /^0\d{9,10}$/.test(phone) ? { value: phone } : { problem: 'Số điện thoại bắt đầu bằng số 0 và có 10 số.' };
    }
    case 'number': {
      const number = parseSpokenNumber(text);
      return number ? { value: number } : { problem: 'Mục này chỉ ghi số, ví dụ 65 hoặc 65,5.' };
    }
    default:
      return { value: text };
  }
}

/** Câu chỉ trả lời có hoặc không */
const isYesNo = (question: Question) => question.choices?.length === 2 && question.choices.every(({ value }) => value === 'co' || value === 'khong');

/** Sửa chữ nghe được cho hợp với ô: thêm dấu phẩy, đổi số nhà, bỏ lời nói kèm, viết hoa tên riêng. */
export function tidyFreeText(question: Question, spoken: string): string {
  const tidy = question.isPlace ? tidyPlace : question.isCode ? tidyCode : question.isFloors ? tidyFloors : tidyText;
  const text = tidy(question.drop ? stripPoliteWords(spoken).replace(question.drop, '') : spoken);
  // Nghe ra toàn chữ thường thì viết hoa tên riêng; đã có chữ hoa ("Cộng hòa Liên bang Đức") thì để nguyên
  const isPlain = question.isProperName && text.slice(1) === text.slice(1).toLocaleLowerCase('vi');
  return shorten(isPlain ? text.split(' ').map(capitalizeFirst).join(' ') : text, question.maxLength ?? 60);
}

/** Đổi lời bà con vừa nói thành nội dung điền vào ô. SKIPPED là muốn bỏ qua, null là chưa hiểu. */
export function readSpeech(question: Question, spoken: string): string | null {
  const yes = isYesNo(question) ? matchYesNo(spoken) : undefined;
  if (yes !== undefined) return yes ? 'co' : 'khong';
  const choice = question.choices && matchChoice(spoken, question.choices);
  if (choice) return choice.value;
  if (question.skip !== false && isSkipPhrase(spoken)) return SKIPPED;
  switch (question.kind) {
    case 'name':
      return tidyName(spoken) || null;
    case 'date': {
      const parts = parseSpokenDate(spoken);
      return parts && `${parts.day}/${parts.month}/${parts.year}`;
    }
    case 'number':
      return parseSpokenNumber(spoken) || null;
    case 'choice':
      if (!question.other) return null;
  }
  return tidyFreeText(question, spoken) || null;
}

/** Mẫu hộ tịch chỉ bắt buộc ghi nơi cư trú, dân tộc, quốc tịch khi thiếu số căn cước hoặc thiếu ngày sinh đầy đủ. */
export const lacksIdentity = (answers: Answers, person: string) =>
  !has(answers, `${person}-so`) || !isFullDate(answers[`${person}-ngay-sinh`] ?? '') || answers[`${person}-ghi-them`] === 'co';
