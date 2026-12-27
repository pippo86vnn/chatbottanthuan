import { addresseeQuestion, copiesQuestion, personQuestions, phoneQuestion, RELATION_DROP } from './people';
import { Answers, FormDef, Question, When } from './types';

const extras = { residence: true, ethnicity: true, nationality: true } as const;

const timesQuestion = (person: string, who: string): Question => ({
  id: `${person}-lan`, group: person, kind: 'choice', label: 'Kết hôn lần thứ mấy', ask: `Đây là lần kết hôn thứ mấy của ${who}?`, isRequired: true,
  choices: [
    { value: 'Lần thứ nhất', label: 'Lần đầu', heard: ['thứ nhất', 'lần một', 'lần 1', 'đầu tiên'], heardAlone: ['một', '1', 'đầu'] },
    { value: 'Lần thứ hai', label: 'Lần thứ hai', heard: ['lần hai', 'lần 2', 'thứ 2'], heardAlone: ['hai', '2'] },
  ],
  other: 'Lần khác, ví dụ: Lần thứ ba',
});

export const ketHon: FormDef = {
  id: 'ket-hon',
  title: 'Tờ khai đăng ký kết hôn',
  isSubmittedOnline: true,
  prepare: ['Thẻ căn cước của hai bên'],
  reminder: 'Một bên là người nước ngoài thì dán ảnh của hai bên vào ô ở đầu tờ khai.',
  groups: [
    { id: 'nu', title: 'Bên nữ', heard: ['nữ', 'cô dâu', 'vợ'] },
    { id: 'nam', title: 'Bên nam', heard: ['nam', 'chú rể', 'chồng'] },
    { id: 'khac', title: 'Bản sao' },
  ],
  questions: [
    ...personQuestions({ key: 'nu', group: 'nu', who: 'Bên nữ', gender: 'Nữ', extras }),
    timesQuestion('nu', 'bên nữ'),
    ...personQuestions({ key: 'nam', group: 'nam', who: 'Bên nam', gender: 'Nam', extras }),
    timesQuestion('nam', 'bên nam'),
    copiesQuestion('khac', 'Trích lục kết hôn'),
    addresseeQuestion('khac'),
  ],
};

// Giấy xác nhận tình trạng hôn nhân

const isSelf: When = (a) => a['cho-ai'] === 'ban-than';
const isForOther: When = (a) => a['cho-ai'] === 'nguoi-khac';
const status = (value: string): When => (a) => a['tinh-trang'] === value;
const forMarriage: When = (a) => a['muc-dich'] === 'ket-hon';

export const xacNhanHonNhan: FormDef = {
  id: 'xac-nhan-hon-nhan',
  title: 'Tờ khai cấp Giấy xác nhận tình trạng hôn nhân',
  prepare: [
    'Thẻ căn cước',
    'Xin giấy để kết hôn: thông tin của người sắp cưới',
    'Đã ly hôn: bản án hoặc quyết định ly hôn',
    'Vợ hoặc chồng đã mất: giấy chứng tử hoặc trích lục khai tử',
  ],
  groups: [
    { id: 'nyc', title: 'Người đi xin giấy', heard: ['tôi', 'người đi xin'] },
    { id: 'nd', title: 'Người được xác nhận', heard: ['người được xác nhận', 'người đó'], sameAs: (a) => (isSelf(a) ? 'Người đi xin giấy' : undefined) },
    { id: 'hn', title: 'Tình trạng hôn nhân' },
    { id: 'md', title: 'Mục đích sử dụng', heard: ['sắp cưới', 'vợ', 'chồng'] },
    { id: 'khac', title: 'Liên hệ' },
  ],
  questions: [
    {
      id: 'cho-ai', group: 'nyc', kind: 'choice', label: 'Xin giấy cho', ask: 'Bà con xin giấy này cho ai?', skip: false,
      choices: [
        { value: 'ban-than', label: 'Cho chính tôi', heard: ['cho tôi', 'chính tôi', 'bản thân', 'chính mình', 'cho mình'], heardAlone: ['tôi', 'mình'], say: 'xin cho chính bà con' },
        {
          value: 'nguoi-khac', label: 'Cho người khác', say: 'xin cho người khác',
          heard: ['con', 'em', 'anh', 'chị', 'cha', 'ba', 'bố', 'mẹ', 'má', 'cháu', 'vợ', 'chồng', 'bạn'].map((name) => `cho ${name}`),
        },
      ],
    },
    ...personQuestions({ key: 'nyc', group: 'nyc', who: 'Bà con', extras: { gender: isSelf, residence: true, ethnicity: isSelf, nationality: isSelf } }),
    {
      id: 'nyc-quan-he', group: 'nyc', kind: 'choice', label: 'Quan hệ với người được xác nhận', ask: 'Bà con là gì của người được xác nhận?', isRequired: true, when: isForOther,
      choices: ['Cha', 'Mẹ', 'Con', 'Anh, chị, em ruột', 'Người được ủy quyền'].map((name) => ({ value: name, label: name, say: `bà con là ${name.toLocaleLowerCase('vi')}` })),
      other: 'Quan hệ khác', drop: RELATION_DROP,
    },
    ...personQuestions({
      key: 'nd', group: 'nd', who: 'Người được xác nhận', when: isForOther,
      extras: { gender: true, residence: true, ethnicity: true, nationality: true },
    }),
    {
      id: 'tinh-trang', group: 'hn', kind: 'choice', label: 'Tình trạng hiện nay',
      ask: (a) => (isForOther(a) ? 'Hiện nay người đó đã kết hôn chưa?' : 'Hiện nay bà con đã kết hôn chưa?'),
      choices: [
        { value: 'chua', label: 'Chưa kết hôn lần nào', heard: ['chưa', 'độc thân', ...['chưa có', 'không có', 'chưa'].flatMap((no) => [`${no} vợ`, `${no} chồng`, `${no} gia đình`]), 'chưa kết hôn', 'chưa cưới', 'chưa lập gia đình', 'chưa từng', 'chưa đăng ký'], mustConfirm: true },
        { value: 'dang', label: 'Đang có vợ hoặc chồng', heard: ['có vợ', 'có chồng', 'đang có vợ', 'đang có chồng', 'đang có gia đình', 'chưa ly hôn'], heardAlone: ['đang có', 'đang', 'còn'], mustConfirm: true },
        { value: 'ly-hon', label: 'Đã ly hôn, chưa kết hôn lại', heard: ['ly hôn', 'đã ly hôn', 'li hôn', 'ly dị', 'li dị', 'thôi nhau'], mustConfirm: true },
        { value: 'goa', label: 'Vợ hoặc chồng đã mất, chưa kết hôn lại', heard: ['đã mất', 'mất rồi', 'chồng mất', 'vợ mất', 'qua đời', 'góa', 'chết'], mustConfirm: true },
        { value: 'khac', label: 'Trường hợp khác', heard: ['khác'] },
      ],
      clarify: { heard: ['rồi', 'kết hôn', 'cưới', 'có gia đình'], say: 'Hiện đang có vợ hoặc chồng, đã ly hôn, hay vợ chồng đã mất?' },
    },
    {
      id: 'hn-ghi', group: 'hn', kind: 'text', label: 'Nội dung ghi trên tờ khai', ask: 'Bà con muốn xác nhận nội dung nào?', isRequired: true, maxLength: 300, when: status('khac'),
      hint: 'Ví dụ: Không đăng ký kết hôn với ai trong thời gian cư trú tại phường Tân Thuận, từ ngày 01/01/2015 đến ngày 01/01/2020.',
    },
    { id: 'vc-la', group: 'hn', kind: 'choice', label: 'Đang có', ask: 'Đang có vợ hay đang có chồng?', when: status('dang'), isRequired: true, choices: [{ value: 'vợ', label: 'Vợ' }, { value: 'chồng', label: 'Chồng' }] },
    { id: 'vc-ten', group: 'hn', kind: 'name', label: 'Họ và tên vợ hoặc chồng', ask: 'Họ và tên của vợ hoặc chồng là gì?', when: status('dang'), isRequired: true },
    { id: 'dkkh-so', group: 'hn', kind: 'text', label: 'Giấy chứng nhận kết hôn số', ask: 'Giấy chứng nhận kết hôn số mấy?', isCode: true, maxLength: 20, skip: 'Không nhớ', when: status('dang') },
    { id: 'dkkh-noi', group: 'hn', kind: 'text', label: 'Nơi cấp giấy chứng nhận kết hôn', ask: 'Giấy chứng nhận kết hôn do nơi nào cấp?', hint: 'Ví dụ: UBND phường Tân Thuận.', isPlace: true, maxLength: 60, skip: 'Không nhớ', when: status('dang') },
    { id: 'dkkh-ngay', group: 'hn', kind: 'date', label: 'Ngày cấp giấy chứng nhận kết hôn', ask: 'Giấy chứng nhận kết hôn cấp ngày nào?', skip: 'Không nhớ', when: status('dang') },
    { id: 'ly-so', group: 'hn', kind: 'text', label: 'Số bản án, quyết định ly hôn', ask: 'Bản án hoặc quyết định ly hôn số mấy?', hint: 'Dòng “Số” ở đầu giấy của Tòa án.', isCode: true, maxLength: 40, skip: 'Không nhớ', when: status('ly-hon') },
    { id: 'ly-ngay', group: 'hn', kind: 'date', label: 'Ngày ra bản án, quyết định', ask: 'Bản án hoặc quyết định đó ra ngày nào?', skip: 'Không nhớ', when: status('ly-hon') },
    { id: 'ly-toa', group: 'hn', kind: 'text', label: 'Tòa án giải quyết', ask: 'Tòa án nào giải quyết ly hôn?', hint: 'Ví dụ: Tòa án nhân dân Quận 7.', isPlace: true, maxLength: 60, skip: 'Không nhớ', when: status('ly-hon') },
    {
      id: 'mat-la', group: 'hn', kind: 'choice', label: 'Người đã mất', ask: 'Người đã mất là vợ hay chồng?', when: status('goa'), isRequired: true,
      choices: [{ value: 'vợ', label: 'Vợ' }, { value: 'chồng', label: 'Chồng' }],
    },
    { id: 'mat-so', group: 'hn', kind: 'text', label: 'Số giấy chứng tử, trích lục khai tử', ask: 'Giấy chứng tử hoặc trích lục khai tử số mấy?', isCode: true, maxLength: 30, skip: 'Không nhớ', when: status('goa') },
    { id: 'mat-noi', group: 'hn', kind: 'text', label: 'Nơi cấp giấy chứng tử', ask: 'Giấy đó do nơi nào cấp?', hint: 'Ví dụ: UBND phường Tân Thuận.', isPlace: true, maxLength: 60, skip: 'Không nhớ', when: status('goa') },
    { id: 'mat-ngay', group: 'hn', kind: 'date', label: 'Ngày cấp giấy chứng tử', ask: 'Giấy đó cấp ngày nào?', skip: 'Không nhớ', when: status('goa') },
    {
      id: 'muc-dich', group: 'md', kind: 'choice', label: 'Mục đích', ask: 'Bà con xin giấy để làm gì?', isRequired: true, skip: false,
      choices: [
        { value: 'ket-hon', label: 'Đăng ký kết hôn', heard: ['kết hôn', 'cưới'], say: 'để đăng ký kết hôn' },
        { value: 'Bổ sung hồ sơ mua bán, chuyển nhượng nhà đất', label: 'Mua bán, chuyển nhượng nhà đất', heard: ['mua bán', 'nhà đất', 'mua nhà', 'bán nhà', 'mua đất', 'bán đất', 'chuyển nhượng'], say: 'để mua bán, chuyển nhượng nhà đất' },
        { value: 'Bổ sung hồ sơ vay vốn ngân hàng', label: 'Vay vốn ngân hàng', heard: ['vay', 'vay vốn', 'ngân hàng'], say: 'để vay vốn ngân hàng' },
      ],
      other: 'Việc khác, ví dụ: Bổ sung hồ sơ xin việc', drop: /^(?:(?:tôi|con|cần|xin|làm|dùng)\s+)*(?:để|là)\s+/i,
    },
    ...personQuestions({
      key: 'kh', group: 'md', who: 'Vợ hoặc chồng sắp cưới', when: forMarriage, alwaysAskExtras: true,
      extras: { gender: true, residence: true, nationality: true },
    }),
    {
      id: 'kh-noi-dk', group: 'md', kind: 'text', label: 'Nơi dự định đăng ký kết hôn', ask: 'Dự định đăng ký kết hôn ở đâu?', isPlace: true, maxLength: 80, isRequired: true, when: forMarriage,
      hint: 'Ghi tên cơ quan, ví dụ: UBND phường Tân Thuận, Thành phố Hồ Chí Minh.',
    },
    phoneQuestion('khac'),
  ],
};

const DOTS = '....................';

/** Mục (4) của tờ khai, theo đúng câu mẫu trong phần chú thích. Chỗ bà con không nhớ thì để dòng chấm ghi tay. */
export function maritalStatusText(v: Answers): string {
  const or = (id: string) => v[id] ?? DOTS;
  const NOT_MARRIED = 'hiện tại chưa đăng ký kết hôn với ai';
  switch (v['tinh-trang']) {
    case 'chua':
      return 'Hiện tại chưa đăng ký kết hôn với ai.';
    case 'dang':
      return `Hiện tại đang có ${v['vc-la'] ?? 'vợ/chồng'} là ${v['vc-la'] === 'vợ' ? 'bà' : v['vc-la'] === 'chồng' ? 'ông' : 'bà/ông'} ${v['vc-ten']?.toLocaleUpperCase('vi') ?? DOTS} (Giấy chứng nhận kết hôn số ${or('dkkh-so')}, do ${or('dkkh-noi')} cấp ngày ${or('dkkh-ngay')}).`;
    case 'ly-hon':
      return `Đã đăng ký kết hôn, nhưng đã ly hôn theo Bản án/Quyết định ly hôn số ${or('ly-so')} ngày ${or('ly-ngay')} của ${or('ly-toa')}; ${NOT_MARRIED}.`;
    case 'goa':
      return `Đã đăng ký kết hôn, nhưng ${v['mat-la'] ?? 'vợ/chồng'} đã chết (Giấy chứng tử/Trích lục khai tử số ${or('mat-so')} do ${or('mat-noi')} cấp ngày ${or('mat-ngay')}); ${NOT_MARRIED}.`;
    default:
      return v['hn-ghi'] ?? '';
  }
}

/** Mục (5): xin giấy để kết hôn thì phải ghi rõ kết hôn với ai, đăng ký ở đâu. */
export function purposeText(v: Answers, identity: string): string {
  if (v['muc-dich'] !== 'ket-hon') return v['muc-dich'] ?? '';
  const title = v['kh-gioi-tinh'] === 'Nữ' ? 'bà' : v['kh-gioi-tinh'] === 'Nam' ? 'ông' : 'ông/bà';
  const details = [
    `Để đăng ký kết hôn với ${title} ${v['kh-ten']?.toLocaleUpperCase('vi') ?? DOTS}`,
    `sinh ngày ${v['kh-ngay-sinh'] ?? DOTS}`,
    `quốc tịch ${v['kh-quoc-tich'] ?? DOTS}`,
    identity || `giấy tờ tùy thân ${DOTS}`,
    `nơi cư trú: ${v['kh-cu-tru'] ?? DOTS}`,
  ].join('; ');
  return `${details}. Nơi dự định đăng ký kết hôn: ${v['kh-noi-dk'] ?? DOTS}.`;
}
