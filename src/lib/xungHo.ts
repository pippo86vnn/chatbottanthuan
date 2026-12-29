import { CACH_GOI } from './trungTam';

// Người dân tự xưng là gì thì trợ lý gọi như vậy. Để trợ lý tự nhận ra thì lúc đúng lúc sai: nghe "Cô ơi, cho tôi hỏi" là gọi luôn
// họ bằng cô, vài câu sau lại thành chú. Nên trình duyệt đọc phụ đề lời họ nói, chốt một cách gọi rồi dặn trợ lý.
// Không đoán tuổi, không đoán nam nữ qua giọng nói hay họ tên.

/** Người xưng "tôi", "em", "con", hoặc chưa rõ */
const NEUTRAL = 'anh chị';
const KIN = ['cô', 'chú', 'bác', 'ông', 'bà', 'anh', 'chị', 'dì', 'cô chú', 'ông bà', 'anh chị'];
const PLAIN = ['tôi', 'tui', 'mình', 'em', 'con', 'cháu'];

/** "Cho cô hỏi", "cho chú xin" */
const AFTER_LET = ['hỏi', 'xin', 'coi', 'xem', 'biết', 'gửi', 'làm', 'đăng', 'nộp', 'gặp'];
/** "Chú muốn", "cô cần": lời nói về chính mình */
const WANTS = ['muốn', 'cần', 'định', 'tính', 'xin', 'nhờ', 'quên'];
/** "Cô không nhớ", "chú chưa rõ" */
const KNOWS = ['nhớ', 'biết', 'rõ', 'hiểu', 'nghe', 'có', 'lấy', 'cưới', 'kết'];
/** "Chú tên", "bác là": cũng có thể đang nói về người khác */
const STATES = ['tên', 'là', 'sinh', 'ở', 'người', 'nhớ', 'có', 'lấy', 'cưới', 'sống', 'đi', 'lớn', 'già'];
const FILLERS = ['đang', 'cũng', 'chỉ', 'vẫn', 'mới', 'vừa', 'đã', 'còn', 'thì'];
const NEGATIONS = ['không', 'chưa', 'hông', 'hổng', 'chẳng'];
const QUESTION_WORDS = ['gì', 'ai', 'đâu', 'nào', 'sao', 'mấy', 'hả', 'à'];

interface Clue {
  word: string;
  /** 0: chỉ xưng "tôi", "em". 1: "chú tên". 2: "cho cô hỏi", "chú muốn". 3: dặn thẳng "gọi chú được rồi" */
  weight: number;
}

function wordsOf(clause: string): string[] {
  const words: string[] = [];
  for (const word of clause.normalize('NFC').toLocaleLowerCase('vi').split(/[\s"“”()]+/).filter(Boolean)) {
    const pair = `${words[words.length - 1]} ${word}`;
    if (KIN.includes(pair)) words[words.length - 1] = pair; // "cô chú", "anh chị" là một cách gọi
    else words.push(word);
  }
  return words;
}

/** "Gọi tôi là cô", "con gọi bác được rồi". Không tính "đừng gọi cô", "để tôi gọi chú hỏi lại". */
function isCalledSo(words: string[], i: number): boolean {
  const call = words.findIndex((word) => word === 'gọi' || word === 'kêu');
  if (call < 0 || call >= i || words.slice(0, call).some((word) => ['đừng', 'để', 'tôi', 'tui'].includes(word))) return false;
  if (['là', 'bằng'].includes(words[i - 1])) return true;
  return i === call + 1 && (i === words.length - 1 || ['là', 'thôi', 'được', 'cho', 'đi', 'nha', 'nhé'].includes(words[i + 1]));
}

/** Chữ thứ i có phải là lời tự xưng không, chắc tới đâu */
function weigh(words: string[], i: number, isQuestion: boolean): number | null {
  if (words[i - 1] === 'cho' && AFTER_LET.includes(words[i + 1])) return 2;
  let next = i + 1;
  while (FILLERS.includes(words[next])) next++;
  const isNegated = NEGATIONS.includes(words[next]);
  if (isNegated) next++;
  const verb = words[next];
  if (WANTS.includes(verb)) return isQuestion && ['gì', 'thêm', 'thông'].includes(words[next + 1]) ? null : 2; // "Cô cần gì nữa?" là hỏi trợ lý
  if (isQuestion) return null;
  if (isNegated && KNOWS.includes(verb)) return 2;
  return STATES.includes(verb) && !words.slice(next).some((word) => QUESTION_WORDS.includes(word)) ? 1 : null;
}

/** Trong câu vừa nói, người dân tự xưng là gì. Không thấy thì null. */
export function readClue(said: string): Clue | null {
  const sentences = (said.match(/[^.!?…\n]+[.!?…]*/g) ?? []).map((sentence) => ({
    isQuestion: sentence.includes('?'),
    clauses: sentence.split(/[,;:.!?…]/).map(wordsOf),
  }));
  // Đã xưng "tôi" thì cô, chú trong câu là gọi trợ lý ("Cô cho tôi hỏi") hoặc nói về người khác
  const saysToi = sentences.some(({ clauses }) => clauses.some((words) => words.includes('tôi') || words.includes('tui')));
  let best: Clue | null = saysToi ? { word: NEUTRAL, weight: 0 } : null;
  for (const { isQuestion, clauses } of sentences) {
    for (const words of clauses) {
      words.forEach((word, i) => {
        const isKin = KIN.includes(word);
        if (!isKin && !PLAIN.includes(word)) return;
        const weight = isKin && isCalledSo(words, i) ? 3 : isKin && saysToi ? null : weigh(words, i, isQuestion);
        if (weight === null) return;
        const clue = isKin ? { word, weight } : { word: NEUTRAL, weight: 0 };
        if (!best || clue.weight > best.weight) best = clue;
      });
    }
  }
  return best;
}

/** Cách gọi người dân trong một cuộc trò chuyện: chốt rồi thì giữ tới hết cuộc, trừ khi họ dặn gọi khác. */
export class Address {
  private clue: Clue | null = null;
  private said = '';
  private unread: string[] = [];

  /** Phụ đề của lượt đang nói, máy nghe tới đâu đưa tới đó */
  hear(said: string) {
    if (!said.startsWith(this.said)) this.unread.push(this.said);
    this.said = said;
  }

  /** Đọc những câu vừa nghe. isAboutThem: đang nói chuyện của chính họ, không phải khai cho con hay cho vợ chồng. */
  settle(isAboutThem = true) {
    for (const said of [...this.unread, this.said]) {
      const clue = readClue(said);
      if (!clue) continue;
      const isStronger = clue.weight > (this.clue?.weight ?? -1);
      const isTrusted = isAboutThem || (!this.clue && clue.weight !== 1);
      if (clue.weight === 3 || (isStronger && isTrusted)) this.clue = clue;
    }
    this.unread = [];
  }

  /** Lời dặn trợ lý. Không dặn "đủ hai chữ" thì nghe tên đàn ông là trợ lý rút "anh chị" còn "anh". */
  get note(): string {
    if (!this.clue) return '';
    const { word } = this.clue;
    return `Gọi người dân là "${word}"${word.includes(' ') ? ', đủ hai chữ' : ''}.`;
  }

  /** "Cô/Chú/Anh/Chị sinh ngày nào?" thành "Chú sinh ngày nào?" */
  fill(text: string): string {
    const word = this.clue?.word ?? NEUTRAL;
    return text.split(CACH_GOI).reduce((done, rest) => `${done}${/(?:^|[.?!]\s+)$/.test(done) ? word[0].toLocaleUpperCase('vi') + word.slice(1) : word}${rest}`);
  }
}
