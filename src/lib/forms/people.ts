import { isKiosk } from '../kiosk';
import { CACH_GOI } from '../trungTam';
import { dateNumber } from './dates';
import { has } from './engine';
import { Answers, Choice, Question, SKIPPED, When } from './types';

// Phần hỏi về một người (người đi khai, mẹ, cha, bên nữ...) giống nhau ở mọi mẫu hộ tịch.

export const KINH_GUI = 'Ủy ban nhân dân phường Tân Thuận, Thành phố Hồ Chí Minh';

/** Phần chọn dùng chung cho câu hỏi dân tộc, quốc tịch: có sẵn mục hay gặp, không có thì tự ghi */
export const ETHNICITY: Pick<Question, 'kind' | 'label' | 'choices' | 'other' | 'isProperName' | 'drop'> = {
  kind: 'choice', label: 'Dân tộc', other: 'Dân tộc khác', isProperName: true, drop: /^(?:(?:là|người|dân tộc)\s+)+/i,
  choices: [
    { name: 'Kinh', heard: ['kính', 'king', 'người việt'] },
    { name: 'Hoa' },
    { name: 'Khơ-me', heard: ['khơ me', 'khmer', 'khơ mer', 'khờ me'] },
    { name: 'Chăm', heard: ['chàm'] },
  ].map(({ name, heard }) => ({ value: name, label: name, heard })),
};
export const NATIONALITY: typeof ETHNICITY = {
  kind: 'choice', label: 'Quốc tịch', other: 'Quốc tịch khác', isProperName: true, drop: /^(?:(?:là|người|nước|có|quốc tịch)\s+)+/i,
  choices: [{ value: 'Việt Nam', label: 'Việt Nam', heard: ['việt'] }],
};
export const GENDERS: Choice[] = [
  { value: 'Nam', label: 'Nam', heard: ['nam', 'trai', 'đàn ông'], heardAlone: ['năm', 'chai'] },
  { value: 'Nữ', label: 'Nữ', heard: ['nữ', 'gái', 'đàn bà', 'phụ nữ'], heardAlone: ['nữa', 'gáy'] },
];

/** Hỏi chính người đang trả lời: "Anh là nam hay nữ?" nghe kỳ, nên hỏi theo giấy tờ */
export const GENDER_OF_SELF = 'Giới tính ghi trên giấy tờ là nam hay nữ?';

/** Tự ghi quan hệ: "tôi là dì ruột của bé" chỉ ghi "Dì ruột" */
export const RELATION_DROP = /^(?:(?:tôi|mình|con|cháu|em)\s+)?là\s+|\s+của\s+.*$/gi;

/** Cơ quan cấp thẻ in trên thẻ đổi theo thời gian; bà con sửa được ở trang xem lại. */
function cardIssuer(issuedOn: string): string {
  if (!issuedOn) return '';
  const date = dateNumber(issuedOn);
  if (date >= 20240701) return 'Bộ Công an';
  if (date >= 20181010) return 'Cục Cảnh sát QLHC về TTXH';
  return 'Cục Cảnh sát ĐKQL cư trú và DLQG về dân cư';
}

/** Đã nói họ tên rồi thì thôi chụp thẻ. Lúc tự gõ mà từng qua bước này thì vẫn bấm Câu trước quay lại được. */
export const isScanAsked = (key: string): When => (a) => !isKiosk && (`${key}-quet` in a || !(`${key}-ten` in a));

interface PersonSpec {
  /** Đầu mã câu hỏi: 'me' -> me-ten, me-ngay-sinh, me-so... */
  key: string;
  group: string;
  /** Đứng đầu câu: "Mẹ", "Bên nữ"; CACH_GOI là chính người đang trả lời */
  who: string;
  when?: When;
  gender?: 'Nam' | 'Nữ';
  /** Cha mẹ có thể đã mất hoặc không nhớ rõ: mọi mục đều bỏ qua được */
  isRelative?: boolean;
  /**
   * Mẫu này có những mục nào của người đó. Chú thích trên mẫu cho để trống khi đã có số căn cước,
   * nhưng Trung tâm muốn hỏi đủ: tờ khai còn ô trống thì bà con tưởng máy hỏi sót.
   */
  extras: Partial<Record<'gender' | 'ethnicity' | 'nationality' | 'residence', true | When>>;
}

export function personQuestions({ key, group, who, when, gender, isRelative, extras }: PersonSpec): Question[] {
  const id = (name: string) => `${key}-${name}`;
  const isSelf = who === CACH_GOI;
  const of = `của ${isSelf ? who : who.toLocaleLowerCase('vi')}`;
  const both = (first?: When, second?: true | When): When => (a) => (!first || first(a)) && (typeof second !== 'function' || second(a));
  // Quét thẻ xong thì những mục đọc được từ thẻ không cần hỏi nữa
  const isAsked = (name: string): When => (a) => a[id('quet')] !== 'xong' || !(id(name) in a);
  const skip = isRelative ? 'Không nhớ' : undefined;

  const questions: Question[] = [
    {
      id: id('quet'), group, kind: 'scan', label: 'Quét thẻ căn cước', person: key, gender, when, skip: false,
      ask: isSelf ? 'Có thẻ căn cước ở đây không?' : `Có thẻ căn cước ${of} ở đây không?`,
      isAsked: isScanAsked(key),
    },
    {
      id: id('ten'), group, kind: 'name', label: 'Họ và tên', when, isRequired: true, isAsked: isAsked('ten'), skip,
      ask: `Họ và tên đầy đủ ${of} là gì?`,
    },
    {
      id: id('ngay-sinh'), group, kind: 'date', label: 'Ngày sinh', when, isRequired: true, isAsked: isAsked('ngay-sinh'), skip,
      ask: `${who} sinh ngày nào?`, allowsYearOnly: isRelative,
      say: isRelative ? `${who} sinh ngày nào? Không nhớ ngày, tháng thì chỉ cần nói năm sinh.` : undefined,
      hint: isRelative ? 'Không nhớ ngày, tháng thì chỉ ghi năm.' : undefined,
    },
    {
      id: id('so'), group, kind: 'card', label: 'Số căn cước', when, isAsked: isAsked('so'), person: key, gender,
      ask: `Số căn cước ${of}?`, hint: 'Bấm đủ 12 số in trên thẻ.',
      skip: isRelative ? 'Không có hoặc không nhớ' : 'Không có căn cước',
    },
    {
      id: id('ngay-cap'), group, kind: 'date', label: 'Ngày cấp căn cước', isAsked: isAsked('ngay-cap'),
      when: (a) => both(when)(a) && has(a, id('so')), ask: 'Thẻ căn cước đó cấp ngày nào?', hint: 'Xem ở mặt sau của thẻ.', skip: 'Không nhớ',
      say: 'Thẻ căn cước đó cấp ngày nào? Ngày cấp ghi ở mặt sau của thẻ.',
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
    gender: { id: id('gioi-tinh'), group, kind: 'choice', label: 'Giới tính', choices: GENDERS, ask: isSelf ? GENDER_OF_SELF : `${who} là nam hay nữ?`, isRequired: true, isAsked: isAsked('gioi-tinh') },
    ethnicity: {
      ...ETHNICITY, id: id('dan-toc'), group, ask: `${who} là người dân tộc nào?`, isRequired: !isRelative, skip,
      say: extras.nationality && `${who} là người dân tộc nào, quốc tịch nước nào?`,
    },
    nationality: { ...NATIONALITY, id: id('quoc-tich'), group, ask: `${who} có quốc tịch nào?`, isRequired: !isRelative, skip },
    residence: {
      id: id('cu-tru'), group, kind: 'text', label: 'Nơi cư trú', isPlace: true, isAddress: true, maxLength: 130, isRequired: !isRelative, skip,
      ask: `${who} đang cư trú ở đâu?`, hint: 'Ghi nơi đăng ký thường trú, không có thì ghi nơi tạm trú.',
      say: `${who} đang cư trú ở đâu? Xin nói số nhà, đường, phường và tỉnh, thành phố.`,
    },
  };
  for (const [name, question] of Object.entries(extraQuestions) as [keyof PersonSpec['extras'], Question][]) {
    if (extras[name]) questions.push({ ...question, when: both(when, extras[name]) });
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
  id: 'ban-sao', group, kind: 'choice', label: 'Số bản sao', ask: `Cần thêm mấy bản sao ${document}?`, isRequired: true, skip: false,
  hint: 'Bản chính luôn có 1 bản. Bản sao dùng để nộp trường học, bảo hiểm, cơ quan.',
  choices: [
    { value: '0', label: 'Không cần', heard: ['không', 'thôi', 'khỏi'] },
    ...[['1', 'một'], ['2', 'hai'], ['3', 'ba'], ['4', 'bốn'], ['5', 'năm']].map(([value, word]) => ({ value, label: `${value} bản`, heard: [value, word, `${word} bản`] })),
  ],
});
