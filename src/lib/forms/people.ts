import { isKiosk } from '../kiosk';
import { dateNumber } from './dates';
import { has, lacksIdentity } from './engine';
import { Answers, Choice, Question, SKIPPED, When } from './types';

// Phần hỏi về một người (người đi khai, mẹ, cha, bên nữ...) giống nhau ở mọi mẫu hộ tịch.

export const KINH_GUI = 'Ủy ban nhân dân phường Tân Thuận, Thành phố Hồ Chí Minh';

export const COUNTRIES: Choice[] = [{ value: 'Việt Nam', label: 'Việt Nam' }];
export const ETHNIC_GROUPS: Choice[] = ['Kinh', 'Hoa', 'Khơ-me', 'Chăm'].map((name) => ({ value: name, label: name }));
export const GENDERS: Choice[] = [
  { value: 'Nam', label: 'Nam', heard: ['nam', 'trai'] },
  { value: 'Nữ', label: 'Nữ', heard: ['nữ', 'gái'] },
];

/** Cơ quan cấp thẻ in trên thẻ đổi theo thời gian; bà con sửa được ở trang xem lại. */
function cardIssuer(issuedOn: string): string {
  if (!issuedOn) return '';
  const date = dateNumber(issuedOn);
  if (date >= 20240701) return 'Bộ Công an';
  if (date >= 20181010) return 'Cục Cảnh sát QLHC về TTXH';
  return 'Cục Cảnh sát ĐKQL cư trú và DLQG về dân cư';
}

interface PersonSpec {
  /** Đầu mã câu hỏi: 'me' -> me-ten, me-ngay-sinh, me-so... */
  key: string;
  group: string;
  /** Đứng đầu câu: "Bà con", "Mẹ", "Bên nữ" */
  who: string;
  when?: When;
  gender?: 'Nam' | 'Nữ';
  /** Cha mẹ có thể đã mất hoặc không nhớ rõ: mọi mục đều bỏ qua được */
  isRelative?: boolean;
  /** Mẫu này cần những mục nào của người đó khi chưa có số căn cước */
  extras: Partial<Record<'gender' | 'residence' | 'ethnicity' | 'nationality', true | When>>;
  /** Mẫu đòi ghi đủ dù đã có số căn cước */
  alwaysAskExtras?: boolean;
}

export function personQuestions({ key, group, who, when, gender, isRelative, extras, alwaysAskExtras }: PersonSpec): Question[] {
  const id = (name: string) => `${key}-${name}`;
  const isSelf = who === 'Bà con';
  const of = `của ${who.toLocaleLowerCase('vi')}`;
  const both = (first?: When, second?: true | When): When => (a) => (!first || first(a)) && (typeof second !== 'function' || second(a));
  // Quét thẻ xong thì những mục đọc được từ thẻ không cần hỏi nữa
  const isAsked = (name: string): When => (a) => a[id('quet')] !== 'xong' || !(id(name) in a);
  const isNeeded: When | undefined = alwaysAskExtras ? undefined : (a) => lacksIdentity(a, key);
  const skip = isRelative ? 'Không nhớ' : undefined;

  const questions: Question[] = [
    {
      id: id('quet'), group, kind: 'scan', label: 'Quét thẻ căn cước', person: key, gender, when, skip: false,
      ask: isSelf ? 'Bà con có thẻ căn cước ở đây không?' : `Bà con có thẻ căn cước ${of} ở đây không?`,
      isAsked: () => !isKiosk,
    },
    {
      id: id('ten'), group, kind: 'name', label: 'Họ và tên', when, isRequired: true, isAsked: isAsked('ten'), skip,
      ask: `Họ và tên đầy đủ ${of} là gì?`,
    },
    {
      id: id('ngay-sinh'), group, kind: 'date', label: 'Ngày sinh', when, isRequired: true, isAsked: isAsked('ngay-sinh'), skip,
      ask: `${who} sinh ngày nào?`, allowsYearOnly: isRelative,
      hint: isRelative ? 'Không nhớ ngày, tháng thì chỉ ghi năm.' : undefined,
    },
    {
      id: id('so'), group, kind: 'card', label: 'Số căn cước', when, isAsked: isAsked('so'), person: key, gender,
      ask: `Số căn cước ${of}?`, hint: '12 số in trên thẻ, bà con bấm giúp tôi.',
      skip: isRelative ? 'Không có hoặc không nhớ' : 'Không có căn cước',
    },
    {
      id: id('ngay-cap'), group, kind: 'date', label: 'Ngày cấp căn cước', isAsked: isAsked('ngay-cap'),
      when: (a) => both(when)(a) && has(a, id('so')), ask: 'Thẻ căn cước đó cấp ngày nào?', hint: 'Xem ở mặt sau của thẻ.', skip: 'Không nhớ',
    },
    {
      id: id('noi-cap'), group, kind: 'text', label: 'Nơi cấp căn cước', maxLength: 60, isAsked: () => false,
      when: (a) => both(when)(a) && has(a, id('so')), ask: 'Thẻ căn cước đó do nơi nào cấp?', hint: 'Ghi theo dòng chữ in trên thẻ.',
      fallback: (a) => cardIssuer(has(a, id('ngay-cap')) ? a[id('ngay-cap')] : ''),
    },
    {
      id: id('giay-to'), group, kind: 'text', label: 'Giấy tờ thay căn cước', maxLength: 110, typedOnly: true, isRequired: !isRelative, skip,
      when: (a) => both(when)(a) && a[id('so')] === SKIPPED, ask: `${who} dùng giấy tờ nào thay thẻ căn cước?`,
      hint: 'Ghi loại giấy, số, nơi cấp, ngày cấp. Ví dụ: Hộ chiếu số C1234567 do Cục Quản lý xuất nhập cảnh cấp ngày 05/03/2022.',
    },
  ];

  const extraQuestions: Record<keyof PersonSpec['extras'], Question> = {
    gender: { id: id('gioi-tinh'), group, kind: 'choice', label: 'Giới tính', choices: GENDERS, ask: `${who} là nam hay nữ?`, isRequired: true, isAsked: isAsked('gioi-tinh') },
    residence: {
      id: id('cu-tru'), group, kind: 'text', label: 'Nơi cư trú', isPlace: true, maxLength: 130, isRequired: !isRelative, skip,
      ask: `${who} đang cư trú ở đâu?`, hint: 'Ghi nơi đăng ký thường trú, không có thì ghi nơi tạm trú.',
    },
    ethnicity: { id: id('dan-toc'), group, kind: 'choice', label: 'Dân tộc', choices: ETHNIC_GROUPS, other: 'Dân tộc khác', ask: `${who} là người dân tộc nào?`, isRequired: !isRelative, skip },
    nationality: { id: id('quoc-tich'), group, kind: 'choice', label: 'Quốc tịch', choices: COUNTRIES, other: 'Quốc tịch khác', ask: `${who} có quốc tịch nào?`, isRequired: !isRelative, skip },
  };
  for (const [name, question] of Object.entries(extraQuestions) as [keyof PersonSpec['extras'], Question][]) {
    if (extras[name]) questions.push({ ...question, when: both(when, extras[name]), isNeeded });
  }
  return questions;
}

/** Dòng "Giấy tờ tùy thân" theo ví dụ trong chú thích của mẫu. */
export function identityText(values: Answers, person: string): string {
  const card = values[`${person}-so`];
  if (!card) return values[`${person}-giay-to`] ?? '';
  const issuedOn = values[`${person}-ngay-cap`];
  const issuer = values[`${person}-noi-cap`];
  const type = issuedOn && dateNumber(issuedOn) < 20240701 ? 'Căn cước công dân' : 'Căn cước';
  return `${type} số ${card}${issuer ? ` do ${issuer}` : ''}${issuedOn ? ` cấp ngày ${issuedOn}` : ''}`;
}

export const phoneQuestion = (group: string, isRequired = false): Question => ({
  id: 'sdt', group, kind: 'phone', label: 'Số điện thoại liên hệ', ask: 'Số điện thoại để Trung tâm liên hệ?', isRequired,
});

/** Mục "Kính gửi" ghi sẵn, chỉ hiện ở trang xem lại. */
export const addresseeQuestion = (group: string): Question => ({
  id: 'kinh-gui', group, kind: 'text', label: 'Kính gửi', maxLength: 80, ask: 'Đơn gửi tới cơ quan nào?', isAsked: () => false, fallback: () => KINH_GUI,
});

export const copiesQuestion = (group: string, document: string): Question => ({
  id: 'ban-sao', group, kind: 'choice', label: 'Số bản sao', ask: `Bà con cần thêm mấy bản sao ${document}?`, isRequired: true, skip: false,
  hint: 'Bản chính luôn có 1 bản. Bản sao dùng để nộp trường học, bảo hiểm, cơ quan.',
  choices: [
    { value: '0', label: 'Không cần', heard: ['không', 'thôi'] },
    ...[['1', 'một'], ['2', 'hai'], ['3', 'ba'], ['4', 'bốn'], ['5', 'năm']].map(([value, word]) => ({ value, label: `${value} bản`, heard: [value, word, `${word} bản`] })),
  ],
});
