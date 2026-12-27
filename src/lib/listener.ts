// Nghe một câu bà con nói bằng nhận diện giọng nói có sẵn của trình duyệt (vi-VN): nút đọc câu hỏi và nút "Bấm để nói" khi điền đơn.
// Trò chuyện trực tiếp thì không dùng tệp này mà dùng liveSession.ts.

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

const Recognition = typeof window === 'undefined' ? undefined : window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = Boolean(Recognition);

// iPad tự xưng là máy Mac, chỉ khác ở chỗ có cảm ứng
const isApple = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

const PERMISSION_MS = 30_000; // chờ bà con bấm Cho phép
const PATIENCE_MS = 10_000; // chờ bà con bắt đầu nói
const QUIET_MS = 6000; // trình duyệt tự biết lúc nói xong, chỉ canh phòng khi nó quên
const LAST_WORDS_MS = 1500; // bấm dừng rồi, chờ trình duyệt chốt chữ cuối
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type MicProblem = 'blocked' | 'no-mic' | 'offline' | 'failed';

export interface Listening {
  /** Câu nghe được. Rỗng là không nghe thấy gì. */
  done: Promise<{ text: string; problem?: MicProblem }>;
  /** Nói xong: lấy phần đã nghe được */
  finish: () => void;
  /** Bỏ lượt nghe này */
  cancel: () => void;
}

const PROBLEMS: Partial<Record<string, MicProblem>> = {
  'not-allowed': 'blocked',
  'service-not-allowed': 'blocked',
  'audio-capture': 'no-mic',
  network: 'offline',
};

/** Ghép các đoạn nghe được. Có máy Android mỗi đoạn lại gửi cả câu từ đầu: "số", "số 12", "số 12 đường..." */
function joinSegments(segments: string[]): string {
  return segments.reduce((text, segment) => {
    const next = segment.trim();
    return next.toLowerCase().startsWith(text.toLowerCase()) ? next : `${text} ${next}`.trim();
  }, '');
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

/**
 * Nghe một câu. Mỗi lần là một lượt mới, vì dùng lại lượt cũ thì nhiều máy không nghe nữa.
 *
 * iPhone (WebKit lỗi 321436): cắt ngang một lượt đang nghe thì các lượt sau có thể điếc cả phút. Nên trên iPhone cứ để
 * lượt nghe tự kết thúc, chỉ bỏ kết quả; tắt hẳn khi không còn cách nào khác.
 */
export function listen(onText: (text: string) => void): Listening {
  let text = '';
  let recognition: any;
  let readyAt = 0;
  let isStopping = false;
  let isOver = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let resolve!: (heard: { text: string; problem?: MicProblem }) => void;
  const done = new Promise<{ text: string; problem?: MicProblem }>((settle) => { resolve = settle; });

  const end = (problem?: MicProblem) => {
    if (isOver) return;
    isOver = true;
    clearTimeout(timer);
    resolve({ text, problem });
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
    recognition.continuous = false; // điện thoại mà nghe liên tục thì chữ bị lặp

    let markEnded = () => {};
    const session = { recognition, ended: new Promise<void>((settle) => { markEnded = settle; }) };
    open = session;

    recognition.onstart = () => {
      if (isOver) return;
      if (!readyAt) readyAt = Date.now();
      after(readyAt + PATIENCE_MS + (isApple ? 5000 : 0) - Date.now(), stopAndEnd);
    };
    recognition.onresult = (event: any) => {
      if (isOver) return;
      const heard = joinSegments(Array.from(event.results as ArrayLike<ArrayLike<{ transcript: string }>>, (result) => result[0].transcript));
      if (!heard) return;
      text = heard;
      onText(text);
      after(QUIET_MS, stopAndEnd);
    };
    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech' && !text) end(PROBLEMS[event.error] ?? 'failed');
    };
    recognition.onend = () => {
      if (open === session) open = null;
      markEnded();
      // Android chỉ chờ chừng 5 giây: bà con chưa kịp nói thì mở lại một lượt nữa
      const isTooSoon = !text && !isStopping && !isApple && readyAt > 0 && Date.now() - readyAt < PATIENCE_MS * 0.7;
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
      text = '';
      end();
      if (recognition && !isApple) stop(recognition, 'abort');
    },
  };
}

/** Lời báo khi không nghe được, kèm việc bà con cần làm. */
export const MIC_PROBLEMS: Record<MicProblem, string> = {
  blocked: 'Máy chưa cho phép dùng micro. Bà con cho phép micro trong cài đặt của trình duyệt.',
  'no-mic': 'Máy này không có micro, hoặc ứng dụng khác đang dùng micro.',
  offline: 'Mạng yếu nên tôi chưa nghe được.',
  failed: 'Micro chưa dùng được lúc này.',
};
