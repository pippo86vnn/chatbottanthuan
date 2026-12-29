import { FORM_LIST } from '.';
import { FORMS } from './definitions';
import { applies, askedQuestions, askText, isTypedOnly, missingQuestions, readAnswer, sharedResidence, talkingPoint, tidyFreeText } from './engine';
import { askMissingPlace } from './places';
import { cleanText, comparable, isSkipPhrase, matchChoice, parseSpokenDate, tidyName } from './speech';
import { Answers, FormDef, Question, SKIPPED } from './types';
import { TRUNG_TAM } from '../trungTam';
import { Address } from '../xungHo';

// Trò chuyện để điền đơn. Trợ lý (Gemini Live) lo phần nghe và nói; hỏi câu nào, ghi sao cho đúng thì quyết định ở đây, trên máy của bà con.
// Trợ lý gọi công cụ (FORM_TOOLS trong server.ts), mỗi lần gọi thì nhận lại việc cần làm tiếp.
//
// Mọi chữ gửi cho trợ lý đều viết trong tệp này, để dễ soát: mục nào bà con tự bấm, gõ hay quét thẻ thì chỉ báo "đã ghi", không gửi nội dung.
// Lời dặn nào trợ lý có thể đọc nguyên văn thì viết không có lời gọi. Gọi bà con là cô, chú hay anh chị thì theo cách họ tự xưng (xungHo.ts).
// Không dùng micro, loa hay mạng nên thử được cả cuộc trò chuyện bằng Node.

export const SKIP_WORD = 'BO_QUA';
/** Trợ lý ghi chữ này khi bà con nói "ở chung nhà", "cùng địa chỉ với mẹ" */
export const SAME_PLACE_WORD = 'CUNG_DIA_CHI';

interface InterviewOptions {
  read: (formId: string) => Answers;
  save: (formId: string, changes: Answers) => Answers;
  /** Được đọc họ tên, địa chỉ thành tiếng hay không: quanh kiosk có người khác */
  canReadBack: boolean;
  /** Máy chụp được ảnh thẻ; không thì bà con chọn ảnh có sẵn */
  hasCamera: boolean;
  /** Bà con đã chốt tờ khai với trợ lý */
  onChoose: (formId: string) => void;
  /** Bà con nói đúng hết rồi: trợ lý nói lời cuối, xong thì mở tờ khai */
  onFinish: () => void;
  /** Sắp hết thời lượng một cuộc gọi: ghi xong câu này thì tạm dừng, đừng để bị cắt ngang */
  isNearLimit: () => boolean;
  onPause: () => void;
}

interface Item {
  ma?: unknown;
  noi_dung?: unknown;
}

/** Một mục ghi hỏng chừng này lần liền thì thôi nhờ trợ lý, mời bà con tự gõ */
const MAX_FAILURES = 3;
/** Các kiểu trợ lý ghi thay cho BO_QUA */
const LEAVES_BLANK = /^(?:bo_qua|không|không ghi|trống|n\/a|-+)$/i;
/** Trợ lý ghi nguyên lời bà con thay cho CUNG_DIA_CHI. "Chung cư Ngọc Lan" là địa chỉ thật. */
const SAME_PLACE = /^(?:cung_dia_chi$|(?:(?:cũng|vẫn|đều|ở|sống)\s+)*(?:(?:cùng|như|giống)\s|chung (?!cư)|(?:địa chỉ|nhà|chỗ) (?:đó|này|trên)))/i;
const NO_FORM = { loi: 'Chưa chọn tờ khai. Hỏi cần làm thủ tục gì, xác nhận lại, rồi gọi chon_to_khai.' };
const isSame = (a: string, b: string) => comparable(a) === comparable(b);
/** Các câu sau phụ thuộc vào câu này nên không bỏ qua được */
const mustAnswer = ({ skip }: Question) => skip === false;

/** Đổi nội dung trợ lý gửi về dạng ghi được lên tờ khai; chưa ghi được thì nói lý do để trợ lý hỏi lại. note: điều phải nói thêm cho bà con. */
export function readItem(question: Question, raw: string, answers: Answers): { value: string; note?: string; isCopied?: boolean } | { problem: string } {
  const { choices = [], kind, other } = question;
  const text = cleanText(raw);
  if (!applies(question, answers)) return { problem: 'Trường hợp này không cần mục đó.' };
  if (isTypedOnly(question)) return { problem: 'Mục này người dân tự bấm trên màn hình, không ghi theo lời nói.' };
  if (!text) return { problem: `Chưa có nội dung. Người dân muốn bỏ qua thì ghi ${SKIP_WORD}.` };

  if (question.isAddress && SAME_PLACE.test(text)) {
    const place = sharedResidence(question, answers);
    return place ? { value: place, isCopied: true } : { problem: 'Chưa có địa chỉ nào ghi trước đó. Hỏi số nhà, đường, phường và tỉnh, thành phố.' };
  }

  const heard = choices.map((choice) => ({ choice, names: [choice.value, choice.label, ...(choice.heard ?? []), ...(choice.heardAlone ?? [])] }));
  const choice = heard.find(({ names }) => names.some((name) => isSame(name, text)))?.choice ?? (other ? undefined : matchChoice(text, choices));
  if (choice) return { value: choice.value };
  if (LEAVES_BLANK.test(text) || isSkipPhrase(text)) {
    if (!mustAnswer(question)) return { value: SKIPPED };
    // "Cha mẹ có giấy kết hôn không?" mà bà con không biết thì ghi là không có, đừng hỏi mãi
    const no = choices.find(({ value }) => value === 'khong' || value === '0');
    return no ? { value: no.value } : { problem: 'Câu này phải có câu trả lời, vì các câu sau phụ thuộc vào nó. Nêu lại các lựa chọn.' };
  }
  if (kind === 'choice' && !other) return { problem: `Phải là một trong các mục: ${choices.map(({ label }) => label).join(' | ')}.` };

  if (kind === 'name') return readAnswer(question, tidyName(text.replace(/\s*\(.*?\)/g, ''))); // "Tường Vy (y dài)"
  if (kind === 'number') return readAnswer(question, text);
  if (kind === 'date') {
    const parts = parseSpokenDate(text.replace(/^(\d{4})-(\d{1,2})-(\d{1,2})$/, '$3/$2/$1')); // có lúc trợ lý ghi năm đứng trước
    if (!parts) return { problem: 'Chưa ra ngày tháng. Ghi theo dạng dd/mm/yyyy.' };
    const { day, month, year } = parts;
    if (!year || (day && month)) return readAnswer(question, `${day}/${month}/${year}`);
    // Hỏi ngày mà chỉ nói năm thường là không nhớ. Ghi được tới đâu thì ghi rồi đi tiếp, đừng hỏi đi hỏi lại; nhớ ra thì bà con nói sau.
    if (!question.allowsYearOnly) return { value: SKIPPED, note: 'Mục này phải đủ ngày, tháng, năm nên tôi để trống. Nhớ ra thì nói tôi ghi, không thì xem giấy tờ rồi viết tay sau.' };
    const result = readAnswer(question, `//${year}`);
    return month && 'value' in result ? { ...result, note: `Chưa đủ ngày và tháng nên tôi chỉ ghi năm ${year}.` } : result;
  }
  const value = tidyFreeText(question, text);
  const maxLength = question.maxLength ?? 60;
  return value.length > maxLength ? { problem: `Dài quá, tờ khai chỉ đủ chỗ cho ${maxLength} ký tự. Tự viết gọn lại mà vẫn đủ ý rồi ghi lại.` } : { value };
}

export class Interview {
  form?: FormDef;
  private isConfirmed = false;
  /** Mục trợ lý tự ghi theo lời bà con. Chỉ những mục này mới được nhắc lại nội dung với trợ lý. */
  private spoken = new Set<string>();
  private hasReadName = false; // đã dặn bà con nhìn kỹ chữ trong họ tên
  private askedPlaces = new Set<string>(); // địa chỉ thiếu thì chỉ hỏi thêm một lần
  private askedNames = new Set<string>(); // họ tên sửa lại mà ngắn đi cũng vậy
  private failures = new Map<string, number>(); // số lần liền chưa ghi được từng mục
  private isAskingMore = false; // đang hỏi nốt chỗ thiếu hoặc hỏi lại mục chưa ghi được, chưa tới câu kế
  private hasSummed = false; // đã tóm tắt cả tờ khai: sửa thêm chỗ nào thì không tóm tắt lại từ đầu
  private address = new Address();

  constructor(private options: InterviewOptions, formId?: string) {
    this.form = FORMS.find(({ id }) => id === formId);
  }

  /** Bà con đã đồng ý điền tờ khai này, hoặc đang điền dở */
  get isStarted(): boolean {
    return this.form !== undefined && (this.isConfirmed || Object.keys(this.answers).length > 0);
  }

  /** Câu đang chờ bà con tự bấm (số căn cước, số điện thoại): lúc này nên tắt micro, kẻo bà con vừa bấm vừa đọc số. */
  get isWaitingForScreen(): boolean {
    const { question } = this.point;
    return this.isStarted && question !== undefined && isTypedOnly(question) && !this.isAskingMore;
  }

  /** Phụ đề lời bà con đang nói. Chỉ dùng để biết họ tự xưng là gì, không ghi gì từ đây lên tờ khai. */
  hear(said: string) {
    this.address.hear(said);
  }

  private get answers(): Answers {
    return this.form ? this.options.read(this.form.id) : {};
  }

  private get point() {
    return this.form ? talkingPoint(this.form, this.answers) : {};
  }

  // ---- Lời nhắn cho trợ lý (gửi kèm chữ "HỆ THỐNG:")

  /** Lời mở đầu: hỏi thủ tục, xác nhận tờ khai vừa chọn trên màn hình, hoặc nối lại chỗ đang dở. */
  opening(today = new Date()): string {
    this.hasSummed = false; // cuộc trò chuyện mới thì trợ lý chưa biết trong tờ khai có gì
    const info = FORM_LIST.find(({ id }) => id === this.form?.id);
    const setting = [
      `Hôm nay là ngày ${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}.`,
      !this.options.canReadBack && 'Người dân đang đứng ở máy đặt tại Trung tâm, xung quanh có người khác: KHÔNG đọc thành tiếng họ tên, ngày sinh, địa chỉ đã ghi, chỉ mời nhìn màn hình.',
    ].filter(Boolean).join(' ');
    const greeting = `Chào: "Dạ, chào cô chú, anh chị. Tôi là ${TRUNG_TAM.troLy}."`;
    if (!info) return `${setting} Cuộc trò chuyện vừa bắt đầu. ${greeting} Rồi hỏi cần làm thủ tục gì để tôi điền đơn giúp.`;
    if (!this.isStarted) {
      return `${setting} Người dân vừa bấm chọn tờ khai "${info.name}" (mã ${info.id}). ${greeting} Rồi hỏi có đúng là cần làm thủ tục "${info.name}" không. Người dân xác nhận thì gọi chon_to_khai.`;
    }
    return `${setting} Tờ khai "${info.name}" đang điền dở. Chào thật ngắn, nói là ta điền tiếp, rồi làm theo viec_can_lam. ${JSON.stringify(this.task())}`;
  }

  /** Bà con bấm chọn tờ khai trên màn hình thay vì trả lời. */
  chooseOnScreen(formId: string): string {
    return `Người dân bấm chọn tờ khai trên màn hình. ${JSON.stringify(this.choose(formId))}`;
  }

  /** Bà con vừa tự ghi một mục trên màn hình. Nội dung không gửi cho trợ lý. */
  wroteOnScreen(question: Question): string {
    this.spoken.delete(this.key(question));
    this.failures.delete(question.id);
    this.isAskingMore = false;
    const isScanned = question.kind === 'scan' && this.answers[question.id] === 'xong';
    const report = isScanned
      ? 'Máy đã đọc thẻ căn cước và tự ghi các mục in trên thẻ. Nói là đã đọc được thẻ, mời nhìn qua trên màn hình. Không nói tên người trên thẻ.'
      : `Máy đã ghi mục "${this.nameOf(question)}" do người dân tự bấm trên màn hình. Mục đó xong rồi, không ghi, không hỏi lại.`;
    return `${report} ${JSON.stringify(this.task())}`;
  }

  /** Bà con mở ô ghi rồi đóng lại, hoặc vừa quay lại từ ứng dụng khác. */
  resumeAsking = (): string => `Người dân quay lại trò chuyện. ${this.isStarted ? JSON.stringify(this.task()) : 'Hỏi lại cần làm thủ tục gì.'}`;

  silence = (): string => 'Người dân im lặng một lúc. Hỏi nhẹ nhàng xem có cần thêm thời gian không, rồi nhắc lại câu đang hỏi thật ngắn.';

  /** Bà con đáp hai lượt liền mà trợ lý chỉ hỏi lại, chưa ghi gì. */
  stuck = (): string => this.isStarted
    ? `Đã hai lượt mà câu đang hỏi chưa ghi được. Người dân đã trả lời, kể cả nói không có hay không nhớ, thì gọi ghi_cau_tra_loi ngay, đừng hỏi lại. Nghe chưa rõ thì mời bấm hoặc gõ trên màn hình.`
    : 'Đã hai lượt mà chưa chốt được tờ khai. Người dân đã xác nhận thủ tục thì gọi chon_to_khai ngay, đừng hỏi lại. Chưa rõ thủ tục nào thì mời bấm chọn trên màn hình.';

  // ---- Công cụ

  run(name: string, args: Record<string, unknown>): object {
    this.address.settle(!this.isStarted || this.point.question?.group === 'nyc'); // hỏi về con, về cha mẹ thì "bà tên Tám" không phải tự xưng
    switch (name) {
      case 'chon_to_khai': return this.choose(args.ma);
      case 'ghi_cau_tra_loi': return this.write(Array.isArray(args.cac_muc) ? args.cac_muc : []);
      case 'xem_to_khai': return this.form ? { to_khai: this.sheet() } : NO_FORM;
      case 'hoan_thanh': return this.finish(args.bo_qua_cau_con_lai === true);
      default: return { loi: 'Không có công cụ này.' };
    }
  }

  private choose(formId: unknown): object {
    const form = FORMS.find(({ id }) => id === formId);
    if (!form) return { loi: `Không có tờ khai mã này. Các mã dùng được: ${FORMS.map(({ id }) => id).join(', ')}.` };
    this.form = form;
    const isResumed = Object.keys(this.answers).length > 0;
    this.isConfirmed = true;
    this.options.onChoose(form.id);
    const lead = isResumed
      ? 'Nói là tờ khai này đang điền dở, ta điền tiếp.'
      : 'Nói một câu ngắn: ta bắt đầu, câu nào không nhớ thì cứ nói bỏ qua.';
    return this.task(lead);
  }

  private write(items: Item[]): object {
    const { form } = this;
    if (!form) return NO_FORM;
    this.isConfirmed = true;
    const { report, written, failed, notes, cutName } = this.record(form, items);
    const hasProblem = 'chua_ghi' in report;
    this.isAskingMore = failed.length > 0;

    const lost = failed.find(({ id }) => this.failures.get(id)! >= MAX_FAILURES);
    if (lost) {
      const press = lost !== this.point.question ? 'bấm "Sửa" ở mục đó' : lost.choices ? 'bấm chọn' : 'bấm "Tự gõ câu này"';
      return { ...report, ...this.todo(`Thử mấy lần mà mục "${this.nameOf(lost)}" chưa ghi được. Đừng ghi lại nữa: mời ${press} trên màn hình, rồi chờ.`) };
    }
    if (!hasProblem && this.options.isNearLimit()) {
      this.options.onPause();
      return { ...report, ...this.todo('Đã gần hết thời gian một cuộc trò chuyện. Nói là tôi đã ghi, mời bấm "Nói tiếp" trên màn hình để tôi hỏi tiếp. Không hỏi câu nào nữa.') };
    }
    if (cutName) {
      return {
        ...report,
        ...this.task(),
        ...this.todo(`Họ tên mới CHƯA ghi. Đừng tự ghép họ tên. Hỏi đúng một câu: nhờ đọc đủ họ, chữ lót và tên, rồi ghi lại vào mục ${cutName.id}.`),
      };
    }
    const place = written.find(({ id, isAddress }) => isAddress && this.answers[id] !== SKIPPED && !this.askedPlaces.has(id) && askMissingPlace(this.answers[id]));
    if (place && !hasProblem) {
      this.askedPlaces.add(place.id);
      this.isAskingMore = true;
      return {
        ...report,
        ...this.task(),
        ...this.todo(`Địa chỉ còn thiếu, chỉ hỏi thêm: "${askMissingPlace(this.answers[place.id])}" Người dân nói thêm thì ghi lại cả địa chỉ vào mục ${place.id}. Không nhớ thì hỏi cau_ke_tiep.`),
      };
    }
    const lead = [...notes.map((note) => `Nói ngắn: "${note}"`), this.leadAfter(written, hasProblem, failed)].join(' ');
    // Phải hỏi lại một mục khác với câu kế: xong mục đó đã, đừng hỏi hai câu một lúc
    const isAnotherItem = failed.length > 0 && !failed.includes(this.point.question!);
    return { ...report, ...this.task(lead), ...(isAnotherItem && this.todo(`${lead} Xong mục đó rồi mới làm tiếp.`)) };
  }

  /** Ghi từng mục lên tờ khai. failed: mục phải hỏi lại bà con bằng lời. */
  private record(form: FormDef, items: Item[]) {
    const written: Question[] = [];
    const failed: Question[] = [];
    const problems: { ma: unknown; ly_do: string }[] = [];
    const notes: string[] = [];
    let hasWrongCode = false;
    let cutName: Question | undefined;
    for (const { ma, noi_dung } of items) {
      const question = form.questions.find(({ id, kind }) => id === ma && kind !== 'scan');
      if (!question) {
        problems.push({ ma, ly_do: 'Sai mã mục. Tìm mã đúng trong ma_cac_muc rồi ghi lại ngay.' });
        hasWrongCode = true;
        continue;
      }
      let result = readItem(question, String(noi_dung ?? ''), this.answers);
      if ('value' in result && this.mayBeCut(question, result.value)) {
        cutName = question;
        result = { problem: 'Ít chữ hơn họ tên đang ghi, có thể thiếu họ hoặc chữ lót.' };
      }
      if ('problem' in result) {
        problems.push({ ma, ly_do: result.problem });
        this.failures.set(question.id, (this.failures.get(question.id) ?? 0) + 1);
        if (applies(question, this.answers) && !isTypedOnly(question)) failed.push(question);
        continue;
      }
      this.options.save(form.id, { [question.id]: result.value });
      // Địa chỉ chép lại có thể là do bà con tự gõ, trợ lý không được biết
      if (result.isCopied) this.spoken.delete(this.key(question));
      else this.spoken.add(this.key(question));
      this.failures.delete(question.id);
      written.push(question);
      if (result.note) notes.push(result.note);
    }
    const report: Record<string, unknown> = {
      ...(written.length > 0 && { da_ghi: Object.fromEntries(written.map((question) => [this.nameOf(question), this.contentOf(question)])) }),
      ...(problems.length > 0 && { chua_ghi: problems }),
      ...(hasWrongCode && { ma_cac_muc: this.codes() }),
    };
    return { report, written, failed, notes, cutName };
  }

  /** Sửa họ tên mà bà con chỉ nói phần tên ("cháu là Gia Hân") thì trợ lý hay tự ghép thêm họ, rơi mất chữ lót: hỏi lại một lần. */
  private mayBeCut({ id, kind }: Question, name: string): boolean {
    const old = this.answers[id];
    const isShorter = kind === 'name' && old && old !== SKIPPED && name !== SKIPPED && name.split(' ').length < old.split(' ').length;
    if (!isShorter || this.askedNames.has(id)) return false;
    this.askedNames.add(id);
    return true;
  }

  private finish(isForced: boolean): object {
    const { form } = this;
    if (!form) return NO_FORM;
    const left = askedQuestions(form, this.answers).filter(({ id, kind }) => !(id in this.answers) && kind !== 'scan').length;
    if (left > 0 && !isForced) {
      return {
        loi: `Còn ${left} câu chưa hỏi.`,
        ...this.task(),
        ...this.todo('Hỏi muốn trả lời nốt, hay tạo tờ khai luôn rồi viết tay vào chỗ trống. Muốn tạo luôn thì gọi lại hoan_thanh với bo_qua_cau_con_lai là true.'),
      };
    }
    this.options.onFinish();
    return { ket_qua: 'Tờ khai đã tạo xong.', ...this.todo('Nói một câu: tờ khai đã điền xong, bấm nút trên màn hình để lấy về, ký tên rồi nộp cùng giấy tờ. Chào tạm biệt, không hỏi thêm.') };
  }

  // ---- Việc cần làm tiếp

  /** Lần nào cũng dặn lại cách gọi: chỉ dặn một lần ở đầu thì vài câu sau trợ lý đổi sang gọi khác. */
  private todo = (text: string) => ({ viec_can_lam: [text, this.address.note].filter(Boolean).join(' ') });

  /** Trước khi hỏi câu kế: nhắc ngắn điều vừa ghi để bà con kịp sửa. Không dừng lại chờ bà con xác nhận từng câu, cuối cùng còn xem lại cả tờ. */
  private leadAfter(written: Question[], hasProblem: boolean, failed: Question[]): string {
    const { canReadBack } = this.options;
    const filled = written.filter((question) => this.answers[question.id] !== SKIPPED);
    const next = this.point.question;
    const isFirstName = filled.some(({ kind }) => kind === 'name') && !this.hasReadName;
    const isFix = failed.some(({ id }) => (this.answers[id] ?? SKIPPED) !== SKIPPED);
    const giveUp = isFix ? 'để nguyên như cũ' : next && mustAnswer(next) ? 'mời bấm chọn trên màn hình' : `ghi ${SKIP_WORD}`;
    const parts = [hasProblem && `Mục trong "chua_ghi" CHƯA ghi, đừng nói là đã ghi: tự sửa rồi ghi lại nếu được, không thì nói ngắn lý do và hỏi lại mục đó một lần. Người dân vẫn không trả lời được thì ${giveUp}.`];
    if (isFirstName) {
      this.hasReadName = true;
      parts.push(`${canReadBack ? 'Đọc lại họ tên vừa ghi, dặn' : 'Dặn'} nhìn chữ trên màn hình, sai thì nói để tôi sửa, rồi làm tiếp luôn.`);
    } else if (filled.length > 0) parts.push(canReadBack ? 'Nhắc lại đúng nội dung vừa ghi, thật ngắn, rồi làm tiếp luôn.' : 'Làm tiếp luôn, không đọc nội dung vừa ghi.');
    const last = written[written.length - 1];
    if (last && next && next.group !== last.group) parts.push(`Báo là sang phần "${this.groupOf(next)}".`);
    return parts.filter(Boolean).join(' ');
  }

  /** Câu phải hỏi kế tiếp, hoặc đã hỏi hết thì xem lại. */
  private task(lead = ''): object {
    const form = this.form!;
    const { question: next, scan } = this.point;
    const title = FORM_LIST.find(({ id }) => id === form.id)!.name;
    const todo = (text: string) => this.todo(`${lead} ${text}`.trim());
    const isSecondLook = this.hasSummed;
    this.hasSummed = !next;
    if (!next) {
      const done = { dang_dien: title, da_hoi_het: true };
      if (isSecondLook) return { ...done, ...todo('Hỏi còn chỗ nào cần sửa nữa không. Người dân nói đúng hết rồi thì gọi hoan_thanh.') };
      const missing = missingQuestions(form, this.answers).map(this.codeOf);
      const people = this.options.canReadBack ? this.people() : [];
      return {
        ...done,
        ma_cac_muc: this.codes(),
        ...(people.length > 0 && { doc_lai: people }),
        ...(missing.length > 0 && { con_trong: missing }),
        ...todo(
          [
            'Nói là đã hỏi xong.',
            people.length > 0 ? 'Đọc lại đúng các dòng trong doc_lai, không nhắc tên ai khác.' : '',
            'Mời xem lại trên màn hình, kỹ từng chữ trong họ tên.',
            missing.length > 0 ? 'Nhắc các mục còn trống, nhớ thì nói luôn, không thì viết tay sau.' : '',
            'Hỏi có chỗ nào cần sửa không. Người dân nói đúng hết rồi thì gọi hoan_thanh.',
          ].filter(Boolean).join(' ')
        ),
      };
    }

    const say = (text: Question['ask']) => this.address.fill(askText(text, this.answers));
    const later = askedQuestions(form, this.answers).filter(
      (question) => question.group === next.group && question !== next && !(question.id in this.answers) && !isTypedOnly(question) && question.kind !== 'scan'
    );
    const question = {
      ma: next.id,
      phan: this.groupOf(next),
      hoi: say(next.say ?? next.ask),
      ...(next.hint && { giai_thich: say(next.hint) }),
      ...(next.choices && { lua_chon: this.choicesOf(next) }),
      ...(next.clarify && { chua_ro_thi_hoi: say(next.clarify) }),
      ...(isTypedOnly(next) && { tren_man_hinh: true }),
      ...(mustAnswer(next) && { phai_tra_loi: true }),
      ...(sharedResidence(next, this.answers) && { o_cung_nha_voi_nguoi_da_ghi: `ghi ${SAME_PLACE_WORD}` }),
    };
    if (isTypedOnly(next)) {
      return { dang_dien: title, cau_ke_tiep: question, ...todo('Mời người dân tự bấm cau_ke_tiep trên màn hình, đừng đọc thành tiếng. Nói xong thì dừng, chờ tin HỆ THỐNG.') };
    }
    // "Có thẻ căn cước của mẹ ở đây không?" -> "có thẻ căn cước của mẹ ở đây"
    const card = scan && askText(scan.ask, this.answers).replace(/^Có\s/, 'có ').replace(/\s+không\?$/, '');
    const photoButton = this.options.hasCamera ? 'Chụp mã trên thẻ' : 'Chọn ảnh thẻ có sẵn';
    return {
      dang_dien: title,
      cau_ke_tiep: question,
      ...(later.length > 0 && { muc_sau_chi_ghi_khi_nguoi_dan_tu_noi: later.slice(0, 4).map((item) => `[${item.id}] ${item.label}`) }),
      ...todo(card ? `Hỏi cau_ke_tiep, kèm đúng một ý: ${card} thì bấm nút "${photoButton}" cho nhanh.` : 'Hỏi cau_ke_tiep.'),
    };
  }

  // ---- Chữ để nói với trợ lý

  private key = (question: Question) => `${this.form!.id}/${question.id}`;
  private groupOf = (question: Question) => this.form!.groups.find(({ id }) => id === question.group)!.title;
  private nameOf = (question: Question) => `${this.groupOf(question)}: ${question.label}`;
  private choicesOf = ({ choices = [], other }: Question) => [...choices.map(({ label }) => label), other].filter(Boolean).join(' | ');

  private contentOf(question: Question): string {
    const value = this.answers[question.id];
    if (value === SKIPPED) return 'để trống';
    if (!this.spoken.has(this.key(question))) return 'đã ghi, bạn không biết nội dung, mời xem trên màn hình';
    return question.choices?.find((choice) => choice.value === value)?.label ?? (question.unit ? `${value} ${question.unit}` : value);
  }

  private codeOf = (question: Question) => `[${question.id}] ${this.nameOf(question)}`;

  /** Trợ lý chỉ được biết mã của vài câu gần nhất. Lúc xem lại, hoặc bà con sửa mục cũ mà trợ lý đoán sai mã, thì đưa cả danh sách. */
  private codes = (): string[] =>
    this.form!.questions.filter((question) => applies(question, this.answers) && !isTypedOnly(question) && question.kind !== 'scan').map(this.codeOf);

  /**
   * Họ tên, ngày sinh trợ lý đã ghi theo lời bà con, để đọc lại lần cuối. Soạn sẵn ở đây chứ không nhờ trợ lý tóm tắt:
   * ai quét thẻ hay tự gõ thì trợ lý không được biết tên, bảo tóm tắt là nó bịa ra một tên.
   */
  private people(): string[] {
    const { questions } = this.form!;
    const isKnown = (question?: Question): question is Question =>
      question !== undefined && applies(question, this.answers) && this.spoken.has(this.key(question)) && this.answers[question.id] !== SKIPPED;
    return questions
      .filter((question) => question.kind === 'name' && isKnown(question))
      .map((question) => {
        const birthday = questions.find(({ id }) => id === question.id.replace(/ten$/, 'ngay-sinh'));
        return `${this.nameOf(question)}: ${this.contentOf(question)}${isKnown(birthday) ? `, sinh ${this.contentOf(birthday)}` : ''}`;
      });
  }

  private sheet = (): string[] =>
    askedQuestions(this.form!, this.answers)
      .filter((question) => question.id in this.answers && question.kind !== 'scan')
      .map((question) => `${this.codeOf(question)}: ${this.contentOf(question)}`);
}
