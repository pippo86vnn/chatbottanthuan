// Đọc và tìm kiếm thủ tục. Dùng chung cho server (server.ts) và giao diện, nên chỉ chứa hàm thuần.
// Lưu ý: không dùng lookbehind trong regex ở file này, iPhone đời cũ (iOS dưới 16.4) sẽ không mở được trang.

export interface ProcedureRow {
  id?: number;
  ma_thu_tuc: string;
  ten_thu_tuc: string;
  ten_thu_tuc_chuan?: string | null;
  mo_ta_ngan?: string | null;
  cach_thuc_nop?: string | null;
  thoi_gian_xu_ly?: string | null;
  le_phi?: string | null;
  can_cu_phap_ly?: string | null;
  tu_khoa_tim_kiem?: string | null;
  linh_vuc?: string | null;
  do_uu_tien?: number | null;
}

export interface FormRow {
  id?: number;
  ma_thu_tuc?: string | null;
  ten_bieu_mau?: string | null;
  link_tai?: string | null;
  dinh_dang?: string | null;
  tieu_de_video?: string | null;
  link_video?: string | null;
}

// Không dùng select('*') vì cột search_vector nặng gần bằng cả nội dung
export const PROCEDURE_COLUMNS =
  'id, ma_thu_tuc, ten_thu_tuc, ten_thu_tuc_chuan, mo_ta_ngan, cach_thuc_nop, thoi_gian_xu_ly, le_phi, can_cu_phap_ly, tu_khoa_tim_kiem, linh_vuc, do_uu_tien';

export interface SlipLink {
  label: string;
  url: string;
}

/** Phiếu hướng dẫn: những gì người dân cần để chuẩn bị hồ sơ cho một thủ tục. */
export interface Slip {
  code: string;
  name: string;
  field: string;
  documents: string[];
  duration: string;
  fee: string;
  submit: string;
  notes: string[];
  legalBasis: string;
  forms: SlipLink[];
  videos: SlipLink[];
}

const DEFAULT_FIELD = 'Thủ tục khác';

const oneLine = (text?: string | null) => (text ?? '').replace(/\s+/g, ' ').trim();
const multiLine = (text?: string | null) =>
  (text ?? '').replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim()).filter(Boolean).join('\n');

export const procedureField = (row: ProcedureRow) => oneLine(row.linh_vuc) || DEFAULT_FIELD;

/** Tên để hiển thị: một dòng, viết hoa chữ đầu, không viết hoa cả câu. */
export function displayName(text?: string | null): string {
  const name = oneLine(text).replace(/:$/, '');
  const calm = name.length > 12 && name === name.toUpperCase() ? name.toLowerCase() : name;
  return calm.charAt(0).toUpperCase() + calm.slice(1);
}

export function removeAccents(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

export const toSlug = (text: string) =>
  removeAccents(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// =========================================================================
// Ô "cach_thuc_nop" gộp chung giấy tờ, nơi nộp và link biểu mẫu.
// Trang Quản trị lưu theo mẫu có nhãn (buildSubmissionText). Dữ liệu cũ viết liền
// thành câu thì splitFreeText tách theo dấu câu, giữ nguyên lời văn.
// =========================================================================
export interface Submission {
  documents: string[];
  submit: string;
  notes: string[];
  formUrls: string[];
}

const DOCUMENTS_LABEL = 'Giấy tờ cần chuẩn bị:';
const SUBMIT_LABEL = 'Nơi nộp:';
const NOTE_LABEL = 'Lưu ý:';
const FORM_LABEL = 'Biểu mẫu:';

export function buildSubmissionText({ documents, submit, notes, formUrls }: Submission): string {
  const lines: string[] = [];
  const cleanDocuments = documents.map(oneLine).filter(Boolean);
  if (cleanDocuments.length > 0) lines.push(DOCUMENTS_LABEL, ...cleanDocuments.map((doc) => `- ${doc}`));
  if (oneLine(submit)) lines.push(`${SUBMIT_LABEL} ${oneLine(submit)}`);
  for (const note of notes.map(oneLine).filter(Boolean)) lines.push(`${NOTE_LABEL} ${note}`);
  for (const url of formUrls.map(oneLine).filter(Boolean)) lines.push(`${FORM_LABEL} ${url}`);
  return lines.join('\n');
}

export function parseSubmission(text?: string | null, procedureName = ''): Submission {
  const lines = multiLine(text).split('\n').filter(Boolean);
  const isLabelled = lines.some((line) => line === DOCUMENTS_LABEL || line.startsWith(SUBMIT_LABEL));
  return isLabelled ? readLabelled(lines) : splitFreeText(lines, procedureName);
}

const URL_RE = /https?:\/\/[^\s)]+/i;

function readLabelled(lines: string[]): Submission {
  const result: Submission = { documents: [], submit: '', notes: [], formUrls: [] };
  for (const line of lines) {
    if (line === DOCUMENTS_LABEL) continue;
    if (line.startsWith(SUBMIT_LABEL)) result.submit = line.slice(SUBMIT_LABEL.length).trim();
    else if (line.startsWith(NOTE_LABEL)) result.notes.push(line.slice(NOTE_LABEL.length).trim());
    else if (line.startsWith(FORM_LABEL)) result.formUrls.push(line.slice(FORM_LABEL.length).trim());
    else result.documents.push(line.replace(/^-\s+/, ''));
  }
  return result;
}

const INTRO_RES = [
  /^\*?\s*giấy tờ cần chuẩn bị:\s*/i,
  /^cần chuẩn bị một số giấy tờ cơ bản sau:\s*/i,
  /^người dân\/tổ chức nộp hồ sơ theo các thành phần sau:\s*/i,
  /^hồ sơ [^:;.]*?gồm:?\s+/i,
  /^hồ sơ [^:;.]*?gồm:$/i,
];
const MARKER_RE = /^(?:[-–•*]|[a-zđ]\)|[A-ZĐ]\.|\d{1,2}\.)\s+/;
const NOTE_RE = /^(?:kết quả|số lượng hồ sơ|lưu ý)/i;
// Câu bổ nghĩa cho giấy tờ đứng trước ("Nếu không có bản sao thì...", "Tờ khai phải có...")
const CONTINUATION_RE = /^(?:nếu |trường hợp |không yêu cầu|\d+ bản (?:chính|sao)|\S+(?: \S+){0,3} phải )/i;

function stripIntro(text: string): string {
  let result = text.replace(MARKER_RE, '');
  for (const intro of INTRO_RES) result = result.replace(intro, '');
  return result.replace(MARKER_RE, '');
}

function splitFreeText(lines: string[], procedureName: string): Submission {
  const result: Submission = { documents: [], submit: '', notes: [], formUrls: [] };
  const submitParts: string[] = [];
  const nameKey = toSlug(procedureName);
  let prefix = '';

  for (const rawLine of lines) {
    const url = rawLine.match(URL_RE);
    let line = rawLine;
    if (url) {
      result.formUrls.push(url[0]);
      line = rawLine.slice(0, url.index).trim();
      if (/^(?:biểu mẫu|mẫu[^:.]*)?:?$/i.test(line)) continue;
    }
    if (nameKey && toSlug(line) === nameKey) continue;

    // Bỏ lời dẫn trước khi tách, vì dấu ":" trong lời dẫn làm cả dòng bị coi là một yêu cầu
    for (const part of splitParts(stripIntro(line))) {
      let item = stripIntro(part).replace(/[\s.;,]+$/, '').trim();
      if (!item) continue;
      if (item.endsWith(':')) {
        prefix = `${item} `;
        continue;
      }
      item = prefix + item;
      prefix = '';
      item = item.charAt(0).toUpperCase() + item.slice(1);

      if (/^nộp\s/i.test(item)) submitParts.push(item);
      else if (NOTE_RE.test(item)) result.notes.push(item);
      else if (CONTINUATION_RE.test(item) && result.documents.length > 0) {
        result.documents[result.documents.length - 1] += `. ${item}`;
      } else result.documents.push(item);
    }
  }
  result.submit = submitParts.join('. ');
  return result;
}

const isUpper = (char: string | undefined) => Boolean(char) && char !== char!.toLowerCase();
const withoutParentheses = (text: string) => text.replace(/\([^)]*\)/g, '');

/** Cắt tại các vị trí thỏa điều kiện, bỏ qua mọi thứ nằm trong ngoặc đơn. */
function cutOutsideParentheses(text: string, isCut: (text: string, index: number) => boolean): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && isCut(text, i)) {
      parts.push(text.slice(start, i + 1).trim());
      start = i + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts.filter(Boolean);
}

function splitParts(line: string): string[] {
  const sentences = cutOutsideParentheses(line, (text, i) => {
    const rest = text.slice(i + 1);
    const before = text.slice(0, i);
    // Hết câu: ". " rồi viết hoa hoặc số; trừ "Mẫu số 24. Đơn..." và mục "B. Số lượng..."
    if (text[i] === '.' && rest[0] === ' ') {
      const next = rest.trimStart()[0];
      const isAbbreviation = /(?:^|\s)(?:\p{L}|số \d{1,3}|\d{1,2})$/iu.test(before);
      return !isAbbreviation && (isUpper(next) || /\d/.test(next ?? ''));
    }
    // Trước mục đánh số: "... a) Đơn", "... 2. Đối với"
    return text[i] === ' ' && /^(?:[a-zđ]\)|\d{1,2}\.) +\p{Lu}/u.test(rest) && !/số$/i.test(before);
  });

  return sentences.flatMap((sentence) => {
    // "gồm một trong các giấy tờ như: A; B; C" là một yêu cầu: từ vế có dấu ":" trở đi không tách nữa
    const clauses = cutOutsideParentheses(sentence, (text, i) => text[i] === ';');
    const listStart = clauses.findIndex((clause) => withoutParentheses(clause).replace(/:$/, '').includes(':'));
    if (listStart >= 0) clauses.splice(listStart, clauses.length, clauses.slice(listStart).join(' '));

    return clauses.flatMap((clause) => {
      // "Bản sao A, B hoặc C" cũng là một yêu cầu
      if (/ hoặc |:./i.test(withoutParentheses(clause))) return [clause];
      return cutOutsideParentheses(
        clause,
        (text, i) =>
          text[i] === ',' &&
          text[i + 1] === ' ' &&
          (isUpper(text[i + 2]) || text.startsWith('giấy tờ tùy thân', i + 2)) &&
          // "theo Mẫu số 5, Phụ lục II, Thông tư số 68" là căn cứ của giấy tờ đứng trước
          !/^(?:Mẫu số|Phụ lục|Thông tư|Nghị định|Luật|Điều|Khoản) /.test(text.slice(i + 2))
      );
    });
  });
}

export function buildSlip(row: ProcedureRow, formRows: FormRow[]): Slip {
  const submission = parseSubmission(row.cach_thuc_nop, row.ten_thu_tuc);
  const related = formRows.filter((form) => form.ma_thu_tuc && form.ma_thu_tuc === row.ma_thu_tuc);

  const forms: SlipLink[] = related
    .filter((form) => form.link_tai)
    .map((form) => ({ label: displayName(form.ten_bieu_mau) || 'Mẫu đơn', url: form.link_tai!.trim() }));
  for (const url of submission.formUrls) {
    if (!forms.some((form) => form.url === url)) forms.push({ label: 'Mẫu đơn', url });
  }

  return {
    code: row.ma_thu_tuc,
    name: displayName(row.ten_thu_tuc),
    field: procedureField(row),
    documents: submission.documents,
    duration: multiLine(row.thoi_gian_xu_ly),
    fee: multiLine(row.le_phi),
    submit: submission.submit,
    notes: submission.notes,
    legalBasis: multiLine(row.can_cu_phap_ly),
    forms,
    videos: related
      .filter((form) => form.link_video)
      .map((form) => ({ label: displayName(form.tieu_de_video) || 'Video hướng dẫn', url: form.link_video!.trim() })),
  };
}

/** Những mục phiếu còn trống. Cán bộ dựa vào đây để bổ sung, người dân biết để hỏi trước khi đi nộp. */
export const missingInfo = (slip: Slip): string[] => [
  ...(slip.duration ? [] : ['thời gian giải quyết']),
  ...(slip.fee ? [] : ['lệ phí']),
  ...(slip.submit ? [] : ['nơi nộp']),
  ...(slip.documents.length > 0 ? [] : ['giấy tờ cần chuẩn bị']),
];

// =========================================================================
// TÌM KIẾM: so theo từng tiếng, gõ không dấu vẫn ra. Tiếng hiếm ("hôn", "tử") nặng hơn
// tiếng gặp ở nhiều thủ tục ("đăng", "ký", "giấy").
// =========================================================================
export interface RankedProcedure<T extends ProcedureRow> {
  row: T;
  score: number;
  /** Phần ý nghĩa của câu hỏi mà thủ tục đáp ứng, từ 0 đến 1. 1 là mọi tiếng có nghĩa đều khớp. */
  coverage: number;
}

const STOP_WORDS = new Set(
  ('toi muon can lam gi the nao cho o dau bao nhieu la co khong duoc xin hoi ve va thi a nhu phai ' +
    'minh em anh chi bac co chu nha nhe voi khi neu may de ra vay ha giup dum thu tuc huong dan').split(' ')
);

const toTokens = (text: string) => text.toLowerCase().normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const joinTokens = (tokens: string[]) => ` ${tokens.join(' ')} `;

interface IndexedProcedure<T> {
  row: T;
  name: Set<string>;
  keywords: Set<string>;
  all: Set<string>;
  allPlain: Set<string>;
  text: string;
  textPlain: string;
}

function indexProcedure<T extends ProcedureRow>(row: T): IndexedProcedure<T> {
  const name = toTokens(row.ten_thu_tuc ?? '');
  const keywords = toTokens(row.tu_khoa_tim_kiem ?? '');
  const others = toTokens(`${row.mo_ta_ngan ?? ''} ${row.ten_thu_tuc_chuan ?? ''} ${row.linh_vuc ?? ''}`);
  const tokens = [...name, '|', ...keywords, '|', ...others];
  const text = joinTokens(tokens);
  return {
    row,
    name: new Set(name.map(removeAccents)),
    keywords: new Set(keywords.map(removeAccents)),
    all: new Set(tokens),
    allPlain: new Set(tokens.map(removeAccents)),
    text,
    textPlain: removeAccents(text),
  };
}

// Giữ chỉ mục theo mảng dữ liệu: mảng chỉ đổi khi tải lại từ Supabase
const indexCache = new WeakMap<object, IndexedProcedure<any>[]>();

/**
 * Xếp thủ tục theo mức khớp với câu hỏi, khớp nhất đứng đầu.
 * `typing`: ô tìm kiếm đang gõ dở nên tiếng cuối chỉ cần khớp phần đầu ("khai si" ra khai sinh).
 */
export function rankProcedures<T extends ProcedureRow>(rows: T[], query: string, typing = false): RankedProcedure<T>[] {
  let index = indexCache.get(rows) as IndexedProcedure<T>[] | undefined;
  if (!index) {
    index = rows.map(indexProcedure);
    indexCache.set(rows, index);
  }

  const code = query.trim();
  const queryTokens = toTokens(query);
  const lastToken = queryTokens[queryTokens.length - 1];
  const terms = queryTokens
    .map((token) => ({ token, plain: removeAccents(token), isPrefix: typing && token === lastToken }))
    .filter(({ plain }, i, list) => list.findIndex((other) => other.plain === plain) === i)
    .filter(({ plain }) => !STOP_WORDS.has(plain));

  // Gõ có dấu thì so có dấu ("tử" khác "từ"); gõ không dấu thì so không dấu
  const matches = (entry: IndexedProcedure<T>, term: (typeof terms)[number]) => {
    const tokens = term.token === term.plain ? entry.allPlain : entry.all;
    if (tokens.has(term.token)) return true;
    return term.isPrefix && Array.from(tokens).some((token) => token.startsWith(term.token));
  };
  const weights = terms.map((term) => {
    const count = index!.filter((entry) => matches(entry, term)).length;
    return Math.log(1 + index!.length / Math.max(count, 0.5));
  });
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);

  return index
    .map((entry) => {
      if (code && entry.row.ma_thu_tuc === code) return { row: entry.row, score: 1000, coverage: 1 };
      let score = 0;
      let matchedWeight = 0;
      let matchedInName = 0;
      terms.forEach((term, i) => {
        if (!matches(entry, term)) return;
        matchedWeight += weights[i];
        if (entry.name.has(term.plain)) matchedInName++;
        score += weights[i] * (entry.name.has(term.plain) || entry.keywords.has(term.plain) ? 2 : 1);
      });
      if (matchedWeight === 0) return { row: entry.row, score: 0, coverage: 0 };

      // Hai tiếng liền nhau trong câu hỏi cũng liền nhau trong thủ tục ("khai sinh", "kết hôn")
      for (let i = 0; i + 1 < queryTokens.length; i++) {
        const pair = `${queryTokens[i]} ${queryTokens[i + 1]}`;
        const plainPair = removeAccents(pair);
        if (plainPair.split(' ').every((token) => STOP_WORDS.has(token))) continue;
        if ((pair === plainPair ? entry.textPlain : entry.text).includes(` ${pair} `)) score += 3;
      }
      // Tên ngắn, khớp gần trọn được ưu tiên hơn tên dài chỉ khớp vài tiếng
      score += (4 * matchedInName) / Math.max(entry.name.size, 1);
      score += (entry.row.do_uu_tien ?? 0) / 100;
      return { row: entry.row, score, coverage: matchedWeight / totalWeight };
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score);
}

/** Thủ tục được hỏi nhiều đứng trước (cột do_uu_tien), rồi theo tên. */
export const byPriority = (a: ProcedureRow, b: ProcedureRow) =>
  (b.do_uu_tien ?? 0) - (a.do_uu_tien ?? 0) || a.ten_thu_tuc.localeCompare(b.ten_thu_tuc, 'vi');

/** Lọc danh sách: mọi tiếng có nghĩa trong ô tìm kiếm đều có trong nội dung, gõ không dấu vẫn được. */
export function containsQuery(text: string, query: string): boolean {
  const haystack = removeAccents(joinTokens(toTokens(text)));
  const terms = toTokens(removeAccents(query));
  const meaningful = terms.filter((term) => !STOP_WORDS.has(term));
  return (meaningful.length > 0 ? meaningful : terms).every((term) => haystack.includes(` ${term}`));
}
