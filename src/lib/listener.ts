// Nghe từng câu bà con nói bằng nhận diện giọng nói có sẵn của trình duyệt (vi-VN).
// Nút đọc câu hỏi (useVoiceChat.ts) và phần nói chuyện khi điền đơn (useTalk.ts) dùng chung tệp này.

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

const Recognition = typeof window === 'undefined' ? undefined : window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = Boolean(Recognition);

const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
// iPad tự xưng là máy Mac, chỉ khác ở chỗ có cảm ứng
const isApple = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);
const isMobile = isApple || /Android/i.test(agent);

const PERMISSION_MS = 30_000; // chờ bà con bấm Cho phép
const LAST_WORDS_MS = 1500; // bấm dừng rồi, chờ trình duyệt chốt chữ cuối
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type MicProblem = 'blocked' | 'no-mic' | 'offline' | 'failed';

export interface Heard {
  /** Các cách máy nghe ra câu vừa nói, cách chắc nhất đứng đầu. Rỗng là không nghe thấy gì. */
  texts: string[];
  problem?: MicProblem;
}

export interface Listening {
  done: Promise<Heard>;
  /** Nói xong: lấy phần đã nghe được */
  finish: () => void;
  /** Bỏ lượt nghe này */
  cancel: () => void;
}

interface ListenOptions {
  /** Ngừng nói bao lâu (ms) thì coi là xong câu, tùy câu đang nghe được. Bỏ trống thì để trình duyệt tự quyết. */
  quietMs?: (text: string) => number;
  /** Chờ bao lâu (ms) mà không nghe thấy gì thì thôi */
  patienceMs?: number;
  /** Micro đã mở, bà con nói được rồi */
  onReady?: () => void;
  onText?: (text: string) => void;
}

const PROBLEMS: Partial<Record<string, MicProblem>> = {
  'not-allowed': 'blocked',
  'service-not-allowed': 'blocked',
  'audio-capture': 'no-mic',
  network: 'offline',
};

/** Ghép các đoạn nghe được. Có máy Android mỗi đoạn lại gửi cả câu từ đầu: "số", "số 12", "số 12 đường..." */
export function joinSegments(segments: string[]): string {
  return segments.reduce((text, segment) => {
    const next = segment.trim();
    return next.toLowerCase().startsWith(text.toLowerCase()) ? next : `${text} ${next}`.trim();
  }, '');
}

function readResults(results: any): string[] {
  const segments = Array.from(results as ArrayLike<ArrayLike<{ transcript: string }>>, (result) => Array.from(result, (item) => item.transcript.trim()));
  const others = segments.length === 1 ? segments[0].slice(1) : [];
  return Array.from(new Set([joinSegments(segments.map(([best]) => best)), ...others])).filter(Boolean);
}

/** Lượt nghe đang mở. Trình duyệt chỉ cho một lượt mỗi lúc. */
let open: { recognition: any; ended: Promise<void> } | null = null;

const stop = (recognition: any, method: 'stop' | 'abort') => {
  try {
    recognition[method]();
  } catch {
    // lượt này đã đóng rồi
  }
};

/** Tắt hẳn micro: tạm dừng, sang mục phải bấm, hoặc thoát ra. */
export function closeMic() {
  if (open) stop(open.recognition, isApple ? 'stop' : 'abort');
}

/**
 * Nghe một câu. Mỗi lần là một lượt mới, vì dùng lại lượt cũ thì nhiều máy không nghe nữa.
 *
 * iPhone (WebKit lỗi 321436): cắt ngang một lượt đang nghe thì các lượt sau có thể điếc cả phút. Nên trên iPhone cứ để
 * lượt nghe tự kết thúc, chỉ bỏ kết quả; tắt hẳn khi không còn cách nào khác hoặc khi bà con thôi nói chuyện.
 */
export function listen({ quietMs, patienceMs = 10_000, onReady, onText }: ListenOptions = {}): Listening {
  let texts: string[] = [];
  let recognition: any;
  let readyAt = 0;
  let isStopping = false;
  let isOver = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let resolve!: (heard: Heard) => void;
  const done = new Promise<Heard>((settle) => { resolve = settle; });

  const end = (problem?: MicProblem) => {
    if (isOver) return;
    isOver = true;
    clearTimeout(timer);
    resolve({ texts, problem });
  };
  const after = (ms: number, action: () => void) => {
    clearTimeout(timer);
    timer = setTimeout(action, ms);
  };
  const stopAndEnd = () => {
    isStopping = true;
    stop(recognition, 'stop');
    after(LAST_WORDS_MS, end); // có máy bấm dừng rồi mà không báo lại
  };

  const start = async () => {
    if (open) {
      const previous = open;
      if (!isApple) stop(previous.recognition, 'abort');
      await Promise.race([previous.ended, wait(isApple ? 6000 : 1000)]);
      if (open === previous) {
        stop(previous.recognition, 'abort');
        await wait(300);
      }
      if (isOver) return;
    }

    recognition = new Recognition();
    recognition.lang = 'vi-VN';
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;
    // Máy tính: tự canh lúc bà con nói xong. Điện thoại mà nghe liên tục thì chữ bị lặp, nên nghe từng câu.
    recognition.continuous = Boolean(quietMs) && !isMobile;

    let markEnded = () => {};
    const session = { recognition, ended: new Promise<void>((settle) => { markEnded = settle; }) };
    open = session;

    recognition.onstart = () => {
      if (isOver) return;
      if (!readyAt) {
        readyAt = Date.now();
        onReady?.();
      }
      after(readyAt + patienceMs + (isApple ? 5000 : 0) - Date.now(), stopAndEnd);
    };
    recognition.onresult = (event: any) => {
      if (isOver) return;
      texts = readResults(event.results);
      if (texts.length === 0) return;
      onText?.(texts[0]);
      // Điện thoại trả chữ về chậm hơn nên chờ thêm; iPhone thì tự kết thúc, chỉ canh phòng khi nó quên
      after(isApple || !quietMs ? 6000 : quietMs(texts[0]) + (isMobile ? 600 : 0), stopAndEnd);
    };
    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech' && texts.length === 0) end(PROBLEMS[event.error] ?? 'failed');
    };
    recognition.onend = () => {
      if (open === session) open = null;
      markEnded();
      // Android chỉ chờ chừng 5 giây: bà con chưa kịp nói thì mở lại một lượt nữa
      const isTooSoon = texts.length === 0 && !isStopping && !isApple && readyAt > 0 && Date.now() - readyAt < patienceMs * 0.7;
      if (isTooSoon && !isOver) start();
      else end();
    };

    after(PERMISSION_MS, () => {
      stop(recognition, 'abort');
      end('blocked');
    });
    try {
      recognition.start();
    } catch (error) {
      console.error('Lỗi khi mở micro:', error);
      recognition.onend();
      end('failed');
    }
  };

  if (canListen) start();
  else end('failed');

  return {
    done,
    finish: () => {
      if (isApple || !recognition) end();
      else stopAndEnd();
    },
    cancel: () => {
      texts = [];
      end();
      if (recognition && !isApple) stop(recognition, 'abort');
    },
  };
}

/** Gọi ngay trong lúc bấm nút, để máy hỏi quyền dùng micro trước khi vào câu đầu tiên. iPhone thì tới câu đầu mới hỏi. */
export async function askForMic(): Promise<MicProblem | undefined> {
  if (isApple) return undefined;
  const listening = listen({ onReady: () => listening.cancel() });
  return (await listening.done).problem;
}

/** Lời báo khi không nghe được, kèm việc bà con cần làm. */
export const MIC_PROBLEMS: Record<MicProblem, string> = {
  blocked: 'Máy chưa cho phép dùng micro. Bà con cho phép micro trong cài đặt của trình duyệt.',
  'no-mic': 'Máy này không có micro, hoặc ứng dụng khác đang dùng micro.',
  offline: 'Mạng yếu nên tôi chưa nghe được.',
  failed: 'Micro chưa dùng được lúc này.',
};
