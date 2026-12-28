import { has } from './engine';
import { addresseeQuestion, copiesQuestion, ETHNICITY, GENDER_OF_SELF, GENDERS, NATIONALITY, personQuestions, phoneQuestion, RELATION_DROP } from './people';
import { Answers, Choice, FormDef, Question, When } from './types';
import { CACH_GOI } from '../trungTam';

// Hai mẫu gần như giống nhau: tờ khai đăng ký khai sinh (cho em bé) và đăng ký lại khai sinh (thường là người lớn).

const RELATION = 'nyc-quan-he';
const isRelation = (value: string): When => (a) => a[RELATION] === value;
const isParent: When = (a) => a[RELATION] === 'Mẹ' || a[RELATION] === 'Cha';
const isNot = (value: string): When => (a) => a[RELATION] !== value;
const listsFather: When = (a) => a[RELATION] !== 'Cha' && a['cha-khai'] !== 'khong';

/** Người đi khai là mẹ hoặc cha, hoặc tự khai cho mình thì phần đó lấy lại từ "Người đi khai". */
export function personInForm(values: Answers, person: 'me' | 'cha' | 'be'): string {
  const relation = { me: 'Mẹ', cha: 'Cha', be: 'Bản thân' }[person];
  return values[RELATION] === relation ? 'nyc' : person;
}

const parentQuestions = (isRelative: boolean): Question[] => [
  ...personQuestions({
    key: 'me', group: 'me', who: 'Mẹ', gender: 'Nữ', when: isNot('Mẹ'), isRelative,
    extras: { residence: true, ethnicity: true, nationality: true },
  }),
  {
    id: 'cha-khai', group: 'cha', kind: 'choice', label: 'Ghi phần của cha', when: isNot('Cha'), skip: false,
    ask: 'Có ghi tên cha trên giấy khai sinh không?', hint: 'Mẹ đơn thân, chưa xác định được cha thì chọn Để trống.',
    choices: [
      { value: 'co', label: 'Có ghi tên cha', heard: ['có'] },
      { value: 'khong', label: 'Để trống phần của cha', heard: ['không', 'để trống'] },
    ],
  },
  ...personQuestions({
    key: 'cha', group: 'cha', who: 'Cha', gender: 'Nam', when: listsFather, isRelative,
    extras: { residence: true, ethnicity: true, nationality: true },
  }),
];

const applicantQuestions: Question[] = personQuestions({
  key: 'nyc', group: 'nyc', who: CACH_GOI,
  extras: { residence: true, ethnicity: isParent, nationality: isParent },
});

const parentGroups = [
  { id: 'me', title: 'Mẹ', sameAs: (a: Answers) => (isRelation('Mẹ')(a) ? 'Người đi khai' : undefined) },
  { id: 'cha', title: 'Cha', sameAs: (a: Answers) => (isRelation('Cha')(a) ? 'Người đi khai' : undefined) },
];

const HEARD: Record<string, string[]> = { Mẹ: ['má'], Cha: ['ba', 'bố', 'tía'] };
const relationChoices = (names: string[]): Choice[] =>
  names.map((name) => ({ value: name, label: name, heard: HEARD[name] }));

export const khaiSinh: FormDef = {
  id: 'khai-sinh',
  title: 'Tờ khai đăng ký khai sinh',
  isSubmittedOnline: true,
  prepare: ['Giấy chứng sinh của bé', 'Thẻ căn cước của cha và mẹ', 'Giấy chứng nhận kết hôn (nếu có)'],
  groups: [
    { id: 'nyc', title: 'Người đi khai' },
    { id: 'be', title: 'Em bé' },
    ...parentGroups,
    { id: 'gcn', title: 'Giấy chứng nhận kết hôn của cha mẹ' },
    { id: 'khac', title: 'Bản sao và liên hệ' },
  ],
  questions: [
    {
      id: RELATION, group: 'nyc', kind: 'choice', label: 'Quan hệ với em bé', ask: `${CACH_GOI} là gì của em bé?`, skip: false, isRequired: true,
      choices: relationChoices(['Mẹ', 'Cha', 'Bà nội', 'Bà ngoại', 'Ông nội', 'Ông ngoại']), other: 'Người khác, ví dụ: cô ruột', drop: RELATION_DROP,
      clarify: 'Là bà nội, bà ngoại, ông nội hay ông ngoại của em bé?',
    },
    ...applicantQuestions,
    { id: 'be-ten', group: 'be', kind: 'name', label: 'Họ và tên', ask: 'Em bé tên gì?', say: 'Em bé tên gì? Xin nói đủ họ và tên.', hint: 'Ghi đủ họ, chữ đệm và tên.', isRequired: true },
    { id: 'be-ngay-sinh', group: 'be', kind: 'date', label: 'Ngày sinh', ask: 'Em bé sinh ngày nào?', isRequired: true },
    { id: 'be-gioi-tinh', group: 'be', kind: 'choice', label: 'Giới tính', ask: 'Em bé là trai hay gái?', isRequired: true, choices: GENDERS.map((item) => ({ ...item, label: item.value === 'Nam' ? 'Trai (Nam)' : 'Gái (Nữ)' })) },
    { ...ETHNICITY, id: 'be-dan-toc', group: 'be', ask: 'Em bé theo dân tộc nào?', say: 'Em bé theo dân tộc nào, quốc tịch nước nào?', hint: 'Theo dân tộc của cha hoặc mẹ.', isRequired: true },
    { ...NATIONALITY, id: 'be-quoc-tich', group: 'be', ask: 'Em bé có quốc tịch nào?', isRequired: true },
    {
      id: 'be-noi-sinh', group: 'be', kind: 'text', label: 'Nơi sinh', ask: 'Em bé sinh ở đâu?', isPlace: true, isAddress: true, isRequired: true, maxLength: 140,
      hint: 'Ghi tên và địa chỉ bệnh viện như trên giấy chứng sinh. Không sinh ở bệnh viện thì ghi phường, xã và tỉnh, thành phố.',
      say: 'Em bé sinh ở đâu? Xin nói tên và địa chỉ bệnh viện ghi trên giấy chứng sinh.',
    },
    {
      id: 'be-que-quan', group: 'be', kind: 'text', label: 'Quê quán', ask: 'Quê quán của em bé ở đâu?', isPlace: true, isAddress: true, isRequired: true, maxLength: 90,
      hint: 'Theo quê của cha hoặc mẹ. Ghi phường, xã và tỉnh, thành phố.',
      say: 'Quê quán của em bé ở đâu? Xin nói phường, xã và tỉnh, thành phố.',
    },
    ...parentQuestions(false),
    {
      id: 'gcn-co', group: 'gcn', kind: 'choice', label: 'Có giấy chứng nhận kết hôn', skip: false, when: (a) => a['cha-khai'] !== 'khong' || a[RELATION] === 'Cha',
      ask: 'Cha mẹ có Giấy chứng nhận kết hôn không?',
      choices: [{ value: 'co', label: 'Có' }, { value: 'khong', label: 'Không có', heard: ['không', 'chưa'] }],
    },
    ...marriageCertificateQuestions(),
    copiesQuestion('khac', 'Giấy khai sinh'),
    phoneQuestion('khac'),
    addresseeQuestion('khac'),
  ],
};

function marriageCertificateQuestions(): Question[] {
  const when: When = (a) => a['gcn-co'] === 'co' && (a['cha-khai'] !== 'khong' || a[RELATION] === 'Cha');
  return [
    { id: 'gcn-so', group: 'gcn', kind: 'text', label: 'Số', ask: 'Giấy chứng nhận kết hôn số mấy?', say: 'Giấy chứng nhận kết hôn số mấy? Số này ghi ở đầu giấy.', hint: 'Dòng “Số” ở đầu giấy, ví dụ 45/2022.', isCode: true, maxLength: 12, skip: 'Không nhớ', when },
    { id: 'gcn-quyen', group: 'gcn', kind: 'text', label: 'Quyển số', ask: 'Giấy đó thuộc quyển số mấy?', hint: 'Giấy không ghi quyển số thì bỏ qua.', isCode: true, maxLength: 12, skip: 'Không có', when },
    { id: 'gcn-ngay', group: 'gcn', kind: 'date', label: 'Ngày đăng ký', ask: 'Cha mẹ đăng ký kết hôn ngày nào?', skip: 'Không nhớ', when },
    { id: 'gcn-noi', group: 'gcn', kind: 'text', label: 'Nơi đăng ký', ask: 'Cha mẹ đăng ký kết hôn ở đâu?', hint: 'Ghi tên cơ quan, ví dụ: UBND phường Tân Thuận.', isPlace: true, maxLength: 40, skip: 'Không nhớ', when },
  ];
}

/** Khai sinh lại cho chính mình thì hỏi thẳng người đó, khỏi phải nghĩ "người được khai sinh lại" là ai. */
const subject = (a: Answers) => (isRelation('Bản thân')(a) ? CACH_GOI : 'Người được khai sinh lại');
const ofSubject = (a: Answers) => `của ${isRelation('Bản thân')(a) ? CACH_GOI : 'người được khai sinh lại'}`;

const remembersOldCertificate: When = (a) => a['cu-nho'] === 'co';

export const khaiSinhLai: FormDef = {
  id: 'khai-sinh-lai',
  title: 'Tờ khai đăng ký lại khai sinh',
  isSubmittedOnline: true,
  prepare: ['Thẻ căn cước của người đi khai', 'Giấy khai sinh cũ hoặc bản sao (nếu còn)', 'Họ tên, năm sinh của cha và mẹ'],
  groups: [
    { id: 'nyc', title: 'Người đi khai' },
    { id: 'be', title: 'Người được khai sinh lại' },
    ...parentGroups,
    { id: 'cu', title: 'Lần khai sinh trước đây' },
    { id: 'khac', title: 'Bản sao' },
  ],
  questions: [
    {
      id: RELATION, group: 'nyc', kind: 'choice', label: 'Quan hệ với người được khai sinh', ask: `${CACH_GOI} khai sinh lại cho ai?`, skip: false, isRequired: true,
      hint: 'Khai cho người khác thì chọn mình là gì của người đó.',
      choices: [
        { value: 'Bản thân', label: 'Cho chính tôi', heard: ['cho tôi', 'chính tôi', 'bản thân', 'chính mình', 'cho mình'], heardAlone: ['tôi', 'mình'] },
        { value: 'Mẹ', label: 'Tôi là mẹ', heard: ['là mẹ', 'là má'] },
        { value: 'Cha', label: 'Tôi là cha', heard: ['là cha', 'là ba', 'là bố'] },
        // Hỏi "khai cho ai" mà đáp "mẹ tôi" thì người đi khai là con
        {
          value: 'Con', label: 'Tôi là con',
          heard: ['là con', ...['cha', 'mẹ', 'ba', 'má', 'bố'].flatMap((name) => [`cho ${name}`, `${name} tôi`])], heardAlone: ['cha', 'mẹ', 'ba', 'má', 'bố'],
        },
      ],
      other: 'Quan hệ khác, ví dụ: anh ruột', drop: RELATION_DROP,
      clarify: `${CACH_GOI} là gì của người đó? Ví dụ: mẹ, cha, anh ruột.`,
    },
    ...applicantQuestions,
    { id: 'be-ten', group: 'be', kind: 'name', label: 'Họ và tên', ask: 'Người được khai sinh lại tên gì?', say: 'Người được khai sinh lại tên gì? Xin nói đủ họ và tên.', hint: 'Ghi đủ họ, chữ đệm và tên.', isRequired: true, when: isNot('Bản thân') },
    { id: 'be-ngay-sinh', group: 'be', kind: 'date', label: 'Ngày sinh', ask: 'Người đó sinh ngày nào?', isRequired: true, when: isNot('Bản thân') },
    {
      id: 'be-gioi-tinh', group: 'be', kind: 'choice', label: 'Giới tính', ask: (a) => (isRelation('Bản thân')(a) ? GENDER_OF_SELF : `${subject(a)} là nam hay nữ?`), isRequired: true, choices: GENDERS,
      // Tự khai cho mình và đã quét thẻ thì giới tính có sẵn trên thẻ
      isAsked: (a) => !(isRelation('Bản thân')(a) && has(a, 'nyc-gioi-tinh')),
      fallback: (a) => (isRelation('Bản thân')(a) && has(a, 'nyc-gioi-tinh') ? a['nyc-gioi-tinh'] : ''),
    },
    { ...ETHNICITY, id: 'be-dan-toc', group: 'be', ask: (a) => `${subject(a)} là người dân tộc nào?`, say: (a) => `${subject(a)} là người dân tộc nào, quốc tịch nước nào?`, isRequired: true },
    { ...NATIONALITY, id: 'be-quoc-tich', group: 'be', ask: (a) => `${subject(a)} có quốc tịch nào?`, isRequired: true },
    {
      id: 'be-noi-sinh', group: 'be', kind: 'text', label: 'Nơi sinh', ask: (a) => `${subject(a)} sinh ở đâu?`, isPlace: true, isRequired: true, maxLength: 110,
      hint: 'Ghi tên và địa chỉ bệnh viện, hoặc phường, xã và tỉnh. Không nhớ rõ thì chỉ ghi tỉnh, thành phố.',
      say: (a) => `${subject(a)} sinh ở đâu? Không nhớ rõ thì chỉ cần nói tỉnh, thành phố.`,
    },
    { id: 'be-que-quan', group: 'be', kind: 'text', label: 'Quê quán', ask: (a) => `Quê quán ${ofSubject(a)} ở đâu?`, hint: 'Ghi phường, xã và tỉnh, thành phố.', isPlace: true, isAddress: true, isRequired: true, maxLength: 90, say: (a) => `Quê quán ${ofSubject(a)} ở đâu? Xin nói phường, xã và tỉnh, thành phố.` },
    ...parentQuestions(true),
    {
      id: 'cu-noi', group: 'cu', kind: 'text', label: 'Đã đăng ký khai sinh tại', ask: 'Trước đây đã đăng ký khai sinh ở đâu?', isPlace: true, isRequired: true, maxLength: 80,
      hint: 'Ghi tên cơ quan ghi trên giấy khai sinh cũ, ví dụ: UBND xã Tân Phú, tỉnh Đồng Nai.',
      say: 'Trước đây đã đăng ký khai sinh ở đâu? Xin nói tên cơ quan ghi trên giấy khai sinh cũ.',
    },
    {
      id: 'cu-nho', group: 'cu', kind: 'choice', label: 'Biết số giấy khai sinh cũ', ask: `${CACH_GOI} có biết số giấy khai sinh cũ không?`, skip: false,
      choices: [{ value: 'co', label: 'Có biết', heard: ['có', 'biết', 'nhớ'] }, { value: 'khong', label: 'Không biết', heard: ['không', 'không nhớ'] }],
    },
    { id: 'cu-so', group: 'cu', kind: 'text', label: 'Giấy khai sinh số', ask: 'Giấy khai sinh cũ số mấy?', isCode: true, maxLength: 20, skip: 'Không nhớ', when: remembersOldCertificate },
    { id: 'cu-quyen', group: 'cu', kind: 'text', label: 'Quyển số', ask: 'Giấy đó thuộc quyển số mấy?', isCode: true, maxLength: 12, skip: 'Không có', when: remembersOldCertificate },
    { id: 'cu-ngay', group: 'cu', kind: 'date', label: 'Ngày đăng ký', ask: 'Giấy khai sinh cũ đăng ký ngày nào?', skip: 'Không nhớ', when: remembersOldCertificate },
    copiesQuestion('khac', 'Giấy khai sinh'),
    addresseeQuestion('khac'),
  ],
};
