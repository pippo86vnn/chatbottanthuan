import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useWakeLock } from '../../hooks/useWakeLock';
import { TalkIO } from '../../lib/forms/dialogue';
import { closeMic, listen, Listening, MIC_PROBLEMS } from '../../lib/listener';
import { canReadBack, hasVietnameseVoice, isSpeakerUnlocked, speak, Speaking } from '../../lib/speaker';

// Nối lời nói chuyện (dialogue.ts) với loa và micro thật của máy: máy nói xong thì tự mở micro, bà con nói xong thì tự đi tiếp.

/** opening: đang mở micro. waiting: chờ bà con bấm hoặc chụp trên màn hình. paused: bà con xin dừng, im lặng lâu, hoặc micro hỏng. */
export type TalkPhase = 'speaking' | 'opening' | 'listening' | 'waiting' | 'paused';

const ECHO_GAP_MS = 200; // loa im hẳn rồi mới mở micro, không thì máy nghe trúng tiếng của mình
const SLOW_MIC_MS = 1000; // micro mở lâu hơn vậy thường là máy đang hỏi quyền
const STOPPED = Symbol('đã dừng');
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Máy không có giọng đọc: chừa thời gian cho bà con đọc chữ trên thanh nói chuyện. */
function pauseToRead(text: string): Speaking {
  let stop!: () => void;
  const done = new Promise<void>((resolve) => { stop = resolve; });
  setTimeout(stop, Math.min(600 + text.length * 45, 5000));
  return { done, stop };
}

interface Run {
  isStopped: boolean;
  speaking?: Speaking;
  listening?: Listening;
}

interface TalkStart {
  /** Lần đầu vào bước này thì chào, nhắc lại câu vừa rồi; hỏi lại thì thôi */
  isAgain: boolean;
  /** Lời nói trước khi hỏi lại */
  lead: string;
  /** Nội dung bà con chưa kịp xác nhận trước khi tạm dừng */
  draft: string;
}

export interface Talk {
  phase: TalkPhase;
  /** Lời máy vừa nói, hiện cho người không nghe rõ */
  caption: string;
  /** Chữ đang nghe được */
  heard: string;
  /** Nội dung máy ghi được, chờ bà con xác nhận */
  draft: string;
  /** Micro không dùng được, kèm việc cần làm */
  problem: string | null;
  /** Máy đang nói dở mà bà con muốn trả lời luôn */
  answerNow: () => void;
  /** Bà con bấm Nói xong, khỏi chờ máy tự biết */
  finish: () => void;
  pause: () => void;
  /** Hỏi lại từ đầu câu này. Không ghi draft thì giữ nội dung đang chờ xác nhận. */
  restart: (options?: { draft?: string; lead?: string }) => void;
  /** Bà con chuyển sang bấm: máy thôi hỏi và chờ */
  release: () => void;
}

/**
 * Nói chuyện theo một kịch bản, từ lúc hiện ra tới lúc rời bước này. scene đổi thì chạy lại từ đầu
 * (quét thẻ xong thì nói câu khác); null là không nói gì.
 */
export function useTalk<Result extends { type: string }>(
  scene: string | null,
  script: (io: TalkIO, start: TalkStart) => Promise<Result>,
  onEnd: (result: Result) => void
): Talk {
  const [phase, setPhase] = useState<TalkPhase>(() => (scene === null ? 'waiting' : isSpeakerUnlocked() ? 'speaking' : 'paused'));
  const [caption, setCaption] = useState('');
  const [heard, setHeard] = useState('');
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const current = useRef<Run | null>(null);
  const latest = useRef({ script, onEnd, draft });
  latest.current = { script, onEnd, draft };

  const stop = () => {
    const run = current.current;
    if (!run) return;
    current.current = null;
    run.isStopped = true;
    run.speaking?.stop();
    run.listening?.cancel();
  };

  const start = (options: TalkStart) => {
    stop();
    const run: Run = { isStopped: false };
    current.current = run;
    const goOn = () => {
      if (run.isStopped) throw STOPPED;
    };
    setProblem(null);
    setHeard('');
    setDraft(options.draft);

    const io: TalkIO = {
      canReadBack: canReadBack(),
      show: setDraft,
      say: async (text, shown = text) => {
        goOn();
        setPhase('speaking');
        setCaption(shown);
        run.speaking = hasVietnameseVoice() ? speak(text) : pauseToRead(shown);
        await run.speaking.done;
        goOn();
      },
      hear: async (quietMs) => {
        setHeard('');
        await wait(ECHO_GAP_MS);
        goOn();
        const slowMic = setTimeout(() => !run.isStopped && setPhase('opening'), SLOW_MIC_MS);
        run.listening = listen({
          quietMs,
          onReady: () => {
            clearTimeout(slowMic);
            if (!run.isStopped) setPhase('listening');
          },
          onText: (text) => !run.isStopped && setHeard(text),
        });
        const result = await run.listening.done;
        clearTimeout(slowMic);
        run.listening = undefined;
        goOn();
        if (result.problem) {
          current.current = null;
          setProblem(MIC_PROBLEMS[result.problem]);
          setPhase('paused');
          throw STOPPED;
        }
        return result.texts;
      },
    };

    latest.current.script(io, options).then(
      (result) => {
        if (run.isStopped) return;
        current.current = null;
        setPhase(result.type === 'pause' ? 'paused' : 'waiting');
        latest.current.onEnd(result);
      },
      (error) => {
        if (error === STOPPED) return;
        console.error('Lỗi khi nói chuyện:', error);
        current.current = null;
        setPhase('paused');
      }
    );
  };

  const halt = (next: TalkPhase) => {
    stop();
    closeMic();
    setCaption('');
    setPhase(next);
  };

  const restart: Talk['restart'] = ({ draft: kept = latest.current.draft, lead = '' } = {}) => start({ isAgain: true, lead, draft: kept });

  // Chạy trước khi màn hình kịp vẽ, để thanh nói chuyện không nháy sang "Tôi chờ bà con" rồi mới "Tôi đang nói"
  useLayoutEffect(() => {
    if (scene === null) {
      setCaption('');
      setPhase('waiting');
      return;
    }
    // Trang vừa tải lại thì trình duyệt chưa cho phát tiếng: chờ bà con bấm Nói tiếp
    if (isSpeakerUnlocked()) start({ isAgain: false, lead: '', draft: '' });
    else setPhase('paused');
    return stop;
  }, [scene]);

  // Bà con mở ứng dụng khác thì tắt micro, quay lại thì hỏi tiếp
  useEffect(() => {
    let wasTalking = false;
    const onChange = () => {
      if (document.hidden) {
        wasTalking = current.current !== null;
        if (wasTalking) halt('paused');
      } else if (wasTalking) {
        wasTalking = false;
        restart();
      }
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  useWakeLock(phase === 'speaking' || phase === 'opening' || phase === 'listening');

  return {
    phase, caption, heard, draft, problem, restart,
    answerNow: () => current.current?.speaking?.stop(),
    finish: () => current.current?.listening?.finish(),
    pause: () => halt('paused'),
    release: () => halt('waiting'),
  };
}
