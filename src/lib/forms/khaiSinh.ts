import { has } from './engine';
import { addresseeQuestion, copiesQuestion, ETHNICITY, GENDERS, NATIONALITY, personQuestions, phoneQuestion, RELATION_DROP } from './people';
import { Answers, Choice, FormDef, Question, When } from './types';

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
      { value: 'khong', label: 'Để trống phần của cha', heard: ['không', 'để trống'], mustConfirm: true },
    ],
  },
  ...personQuestions({
    key: 'cha', group: 'cha', who: 'Cha', gender: 'Nam', when: listsFather, isRelative,
    extras: { residence: true, ethnicity: true, nationality: true },
  }),
];

const applicantQuestions: Question[] = personQuestions({
  key: 'nyc', group: 'nyc', who: 'Bà con',
  extras: { residence: true, ethnicity: isParent, nationality: isParent },
});

const APPLICANT = ['tôi', 'người đi khai', 'người khai'];
const parentGroups = [
  { id: 'me', title: 'Mẹ', heard: ['mẹ', 'má'], sameAs: (a: Answers) => (isRelation('Mẹ')(a) ? 'Người đi khai' : undefined) },
  { id: 'cha', title: 'Cha', heard: ['cha', 'ba', 'bố'], sameAs: (a: Answers) => (isRelation('Cha')(a) ? 'Người đi khai' : undefined) },
];

const HEARD: Record<string, string[]> = { Mẹ: ['má'], Cha: ['ba', 'bố', 'tía'] };
const relationChoices = (names: string[]): Choice[] =>
  names.map((name) => ({ value: name, label: name, heard: HEARD[name], say: `bà con là ${name.toLocaleLowerCase('vi')} của bé` }));

export const khaiSinh: FormDef = {
  id: 'khai-sinh',
  title: 'Tờ khai đăng ký khai sinh',
  isSubmittedOnline: true,
  prepare: ['Giấy chứng sinh của bé', 'Thẻ căn cước của cha và mẹ', 'Giấy chứng nhận kết hôn (nếu có)'],
  groups: [
    { id: 'nyc', title: 'Người đi khai', heard: APPLICANT },
    { id: 'be', title: 'Em bé', heard: ['em bé', 'bé', 'con', 'cháu'] },
    ...parentGroups,
    { id: 'gcn', title: 'Giấy chứng nhận kết hôn của cha mẹ' },
    { id: 'khac', title: 'Bản sao và liên hệ' },
  ],
  questions: [
    {
      id: RELATION, group: 'nyc', kind: 'choice', label: 'Quan hệ với em bé', ask: 'Bà con là gì của em bé?', skip: false, isRequired: true,
      choices: relationChoices(['Mẹ', 'Cha', 'Bà nội', 'Bà ngoại', 'Ông nội', 'Ông ngoại']), other: 'Người khác, ví dụ: cô ruột', drop: RELATION_DROP,
      clarify: { heard: ['bà', 'ông'], say: 'Bà con là bà nội, bà ngoại, ông nội hay ông ngoại?' },
    },
    ...applicantQuestions,
    { id: 'be-ten', group: 'be', kind: 'name', label: 'Họ và tên', ask: 'Em bé tên gì?', say: 'Em bé tên gì? Bà con nói đủ họ và tên.', hint: 'Ghi đủ họ, chữ đệm và tên.', isRequired: true },
    { id: 'be-ngay-sinh', group: 'be', kind: 'date', label: 'Ngày sinh', ask: 'Em bé sinh ngày nào?', isRequired: true },
    { id: 'be-gioi-tinh', group: 'be', kind: 'choice', label: 'Giới tính', ask: 'Em bé là trai hay gái?', isRequired: true, choices: GENDERS.map((item) => ({ ...item, ...(item.value === 'Nam' ? { label: 'Trai (Nam)', say: 'bé trai' } : { label: 'Gái (Nữ)', say: 'bé gái' }) })) },
    { ...ETHNICITY, id: 'be-dan-toc', group: 'be', ask: 'Em bé theo dân tộc nào?', hint: 'Theo dân tộc của cha hoặc mẹ.', isRequired: true },
    { ...NATIONALITY, id: 'be-quoc-tich', group: 'be', ask: 'Em bé có quốc tịch nào?', isRequired: true },
    {
      id: 'be-noi-sinh', group: 'be', kind: 'text', label: 'Nơi sinh', ask: 'Em bé sinh ở đâu?', isPlace: true, isAddress: true, isRequired: true, maxLength: 140,
      hint: 'Ghi tên và địa chỉ bệnh viện như trên giấy chứng sinh. Không sinh ở bệnh viện thì ghi phường, xã và tỉnh, thành phố.',
      say: 'Em bé sinh ở đâu? Bà con nói tên và địa chỉ bệnh viện ghi trên giấy chứng sinh.',
    },
    {
      id: 'be-que-quan', group: 'be', kind: 'text', label: 'Quê quán', ask: 'Quê quán của em bé ở đâu?', isPlace: true, isAddress: true, isRequired: true, maxLength: 90,
      hint: 'Theo quê của cha hoặc mẹ. Ghi phường, xã và tỉnh, thành phố.',
      say: 'Quê quán của em bé ở đâu? Bà con nói phường, xã và tỉnh, thành phố.',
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
    { id: 'gcn-so', group: 'gcn', kind: 'text', label: 'Số', ask: 'Giấy chứng nhận kết hôn số mấy?', say: 'Giấy chứng nhận kết hôn số mấy? Bà con xem dòng số ở đầu giấy.', hint: 'Dòng “Số” ở đầu giấy, ví dụ 45/2022.', isCode: true, maxLength: 12, skip: 'Không nhớ', when },
    { id: 'gcn-quyen', group: 'gcn', kind: 'text', label: 'Quyển số', ask: 'Giấy đó thuộc quyển số mấy?', hint: 'Giấy không ghi quyển số thì bỏ qua.', isCode: true, maxLength: 12, skip: 'Không có', when },
    { id: 'gcn-ngay', group: 'gcn', kind: 'date', label: 'Ngày đăng ký', ask: 'Cha mẹ đăng ký kết hôn ngày nào?', skip: 'Không nhớ', when },
    { id: 'gcn-noi', group: 'gcn', kind: 'text', label: 'Nơi đăng ký', ask: 'Cha mẹ đăng ký kết hôn ở đâu?', hint: 'Ghi tên cơ quan, ví dụ: UBND phường Tân Thuận.', isPlace: true, maxLength: 40, skip: 'Không nhớ', when },
  ];
}

/** Khai sinh lại cho chính mình thì hỏi thẳng "Bà con", khỏi phải nghĩ "người được khai sinh lại" là ai. */
const subject = (a: Answers) => (isRelation('Bản thân')(a) ? 'Bà con' : 'Người được khai sinh lại');

const remembersOldCertificate: When = (a) => a['cu-nho'] === 'co';

export const khaiSinhLai: FormDef = {
  id: 'khai-sinh-lai',
  title: 'Tờ khai đăng ký lại khai sinh',
  isSubmittedOnline: true,
  prepare: ['Thẻ căn cước của người đi khai', 'Giấy khai sinh cũ hoặc bản sao (nếu còn)', 'Họ tên, năm sinh của cha và mẹ'],
  groups: [
    { id: 'nyc', title: 'Người đi khai', heard: APPLICANT },
    { id: 'be', title: 'Người được khai sinh lại', heard: ['người được khai sinh', 'người đó'] },
    ...parentGroups,
    { id: 'cu', title: 'Lần khai sinh trước đây' },
    { id: 'khac', title: 'Bản sao' },
  ],
  questions: [
    {
      id: RELATION, group: 'nyc', kind: 'choice', label: 'Quan hệ với người được khai sinh', ask: 'Bà con khai sinh lại cho ai?', skip: false, isRequired: true,
      hint: 'Khai cho người khác thì chọn bà con là gì của người đó.',
      choices: [
        { value: 'Bản thân', label: 'Cho chính tôi', heard: ['cho tôi', 'chính tôi', 'bản thân', 'chính mình', 'cho mình'], heardAlone: ['tôi', 'mình'], say: 'khai cho chính bà con' },
        { value: 'Mẹ', label: 'Tôi là mẹ', heard: ['là mẹ', 'là má'], say: 'bà con là mẹ của người đó' },
        { value: 'Cha', label: 'Tôi là cha', heard: ['là cha', 'là ba', 'là bố'], say: 'bà con là cha của người đó' },
        // Hỏi "khai cho ai" mà đáp "mẹ tôi" thì người đi khai là con
        {
          value: 'Con', label: 'Tôi là con', say: 'bà con là con của người đó',
          heard: ['là con', ...['cha', 'mẹ', 'ba', 'má', 'bố'].flatMap((name) => [`cho ${name}`, `${name} tôi`])], heardAlone: ['cha', 'mẹ', 'ba', 'má', 'bố'],
        },
      ],
      other: 'Quan hệ khác, ví dụ: anh ruột', drop: RELATION_DROP,
      clarify: { heard: ['cho con', 'cho em', 'cho anh', 'cho chị', 'cho cháu', 'cho vợ', 'cho chồng', 'cho người', 'cho bạn'], say: 'Bà con là gì của người đó? Ví dụ: mẹ, cha, anh ruột.' },
    },
    ...applicantQuestions,
    { id: 'be-ten', group: 'be', kind: 'name', label: 'Họ và tên', ask: 'Người được khai sinh lại tên gì?', say: 'Người được khai sinh lại tên gì? Bà con nói đủ họ và tên.', hint: 'Ghi đủ họ, chữ đệm và tên.', isRequired: true, when: isNot('Bản thân') },
    { id: 'be-ngay-sinh', group: 'be', kind: 'date', label: 'Ngày sinh', ask: 'Người đó sinh ngày nào?', isRequired: true, when: isNot('Bản thân') },
    {
      id: 'be-gioi-tinh', group: 'be', kind: 'choice', label: 'Giới tính', ask: (a) => `${subject(a)} là nam hay nữ?`, isRequired: true, choices: GENDERS,
      // Tự khai cho mình và đã quét thẻ thì giới tính có sẵn trên thẻ
      isAsked: (a) => !(isRelation('Bản thân')(a) && has(a, 'nyc-gioi-tinh')),
      fallback: (a) => (isRelation('Bản thân')(a) && has(a, 'nyc-gioi-tinh') ? a['nyc-gioi-tinh'] : ''),
    },
    { ...ETHNICITY, id: 'be-dan-toc', group: 'be', ask: (a) => `${subject(a)} là người dân tộc nào?`, isRequired: true },
    { ...NATIONALITY, id: 'be-quoc-tich', group: 'be', ask: (a) => `${subject(a)} có quốc tịch nào?`, isRequired: true },
    {
      id: 'be-noi-sinh', group: 'be', kind: 'text', label: 'Nơi sinh', ask: (a) => `${subject(a)} sinh ở đâu?`, isPlace: true, isRequired: true, maxLength: 110,
      hint: 'Ghi tên và địa chỉ bệnh viện, hoặc phường, xã và tỉnh. Không nhớ rõ thì chỉ ghi tỉnh, thành phố.',
      say: (a) => `${subject(a)} sinh ở đâu? Không nhớ rõ thì chỉ cần nói tỉnh, thành phố.`,
    },
    { id: 'be-que-quan', group: 'be', kind: 'text', label: 'Quê quán', ask: (a) => `Quê quán của ${subject(a).toLocaleLowerCase('vi')} ở đâu?`, hint: 'Ghi phường, xã và tỉnh, thành phố.', isPlace: true, isAddress: true, isRequired: true, maxLength: 90, say: (a) => `Quê quán của ${subject(a).toLocaleLowerCase('vi')} ở đâu? Bà con nói phường, xã và tỉnh, thành phố.` },
    ...parentQuestions(true),
    {
      id: 'cu-noi', group: 'cu', kind: 'text', label: 'Đã đăng ký khai sinh tại', ask: 'Trước đây đã đăng ký khai sinh ở đâu?', isPlace: true, isRequired: true, maxLength: 80,
      hint: 'Ghi tên cơ quan ghi trên giấy khai sinh cũ, ví dụ: UBND xã Tân Phú, tỉnh Đồng Nai.',
      say: 'Trước đây đã đăng ký khai sinh ở đâu? Bà con nói tên cơ quan ghi trên giấy khai sinh cũ.',
    },
    {
      id: 'cu-nho', group: 'cu', kind: 'choice', label: 'Biết số giấy khai sinh cũ', ask: 'Bà con có biết số giấy khai sinh cũ không?', skip: false,
      choices: [{ value: 'co', label: 'Có biết', heard: ['có', 'biết', 'nhớ'] }, { value: 'khong', label: 'Không biết', heard: ['không', 'không nhớ'] }],
    },
    { id: 'cu-so', group: 'cu', kind: 'text', label: 'Giấy khai sinh số', ask: 'Giấy khai sinh cũ số mấy?', isCode: true, maxLength: 20, skip: 'Không nhớ', when: remembersOldCertificate },
    { id: 'cu-quyen', group: 'cu', kind: 'text', label: 'Quyển số', ask: 'Giấy đó thuộc quyển số mấy?', isCode: true, maxLength: 12, skip: 'Không có', when: remembersOldCertificate },
    { id: 'cu-ngay', group: 'cu', kind: 'date', label: 'Ngày đăng ký', ask: 'Giấy khai sinh cũ đăng ký ngày nào?', skip: 'Không nhớ', when: remembersOldCertificate },
    copiesQuestion('khac', 'Giấy khai sinh'),
    addresseeQuestion('khac'),
  ],
};
