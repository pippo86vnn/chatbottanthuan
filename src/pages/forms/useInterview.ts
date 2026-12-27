import { useEffect, useRef, useState } from 'react';
import { talkHref } from '../../hooks/useHashRoute';
import { formForProcedure } from '../../lib/forms';
import { FORMS } from '../../lib/forms/definitions';
import { answersOf, saveAnswers } from '../../lib/forms/draft';
import { RESULT_STEP } from '../../lib/forms/engine';
import { Interview } from '../../lib/forms/interview';
import { Question } from '../../lib/forms/types';
import { isKiosk } from '../../lib/kiosk';
import { INITIAL_SESSION, LiveSession, prepareAudio, SessionState, wasJustTapped } from '../../lib/liveSession';
import { Slip } from '../../lib/procedures';
import { lookUpProcedure } from '../../lib/voiceLookup';
import { hasCamera } from './CardScan';
import { goToStep } from './steps';

const SILENCE_MS = 20_000;
const SILENCE_NOTICE = 'Tôi chưa nghe thấy bà con nói nên tạm dừng. Khi nào sẵn sàng thì bấm “Nói tiếp”.';
const LIMIT_NOTICE = 'Mỗi lần trò chuyện tối đa 5 phút. Bà con bấm “Nói tiếp”, tôi hỏi tiếp từ chỗ này.';
const PAUSE_NOTICE = 'Những điều đã ghi vẫn còn trên máy.';

type Changes = Record<string, string | undefined>;

/**
 * Nối cuộc trò chuyện (LiveSession) với tờ khai (Interview). Tạm dừng rồi nói tiếp thì mở cuộc mới,
 * nhưng vẫn cùng một Interview nên trợ lý hỏi tiếp từ chỗ đang dở.
 */
export function useInterview(formId?: string) {
  /** null: chưa bắt đầu trò chuyện */
  const [state, setState] = useState<SessionState | null>(null);
  const [newest, setNewest] = useState<{ ids: string[]; isFix: boolean }>({ ids: [], isFix: false });
  const [slip, setSlip] = useState<Slip | null>(null);
  const bars = useRef<HTMLDivElement>(null);
  const session = useRef<LiveSession | null>(null);
  const isFinishing = useRef(false);

  const save = (id: string, changes: Changes) => {
    const before = answersOf(id);
    const ids = Object.keys(changes);
    setNewest({ ids, isFix: ids.some((key) => key in before) });
    return saveAnswers(id, changes);
  };

  const [interview] = useState(() => new Interview({
    read: answersOf,
    save,
    canReadBack: !isKiosk,
    hasCamera,
    onChoose: (id) => {
      setChosenId(id);
      setSlip(null);
      // Thay địa chỉ chứ không thêm: bấm Quay lại thì về trang trước khi trò chuyện
      window.location.replace(talkHref(id));
    },
    onFinish: () => {
      isFinishing.current = true;
      session.current?.endAfterReply();
    },
    isNearLimit: () => session.current?.isNearLimit() ?? false,
    onPause: () => session.current?.endAfterReply(LIMIT_NOTICE),
  }, formId));
  /** Tờ khai bà con đã chốt với trợ lý, hoặc đang điền dở */
  const [chosenId, setChosenId] = useState(interview.isStarted ? formId : undefined);

  const start = () => {
    session.current?.dispose();
    let isNudged = false;
    const next: LiveSession = new LiveSession({
      purpose: 'dien-don',
      instead: 'tự bấm và gõ tờ khai',
      opening: () => interview.opening(),
      onTool: async (name, args) =>
        name === 'tra_cuu_thu_tuc'
          ? { result: await lookUpProcedure(String(args.tu_khoa ?? '').trim(), ({ code }) => (formForProcedure(code) ? 'Có trong danh sách tờ khai điền được.' : ''), setSlip) }
          : interview.run(name, args),
      silenceMs: SILENCE_MS,
      onSilence: () => {
        if (isNudged) return next.end(SILENCE_NOTICE);
        isNudged = true;
        next.tell(interview.silence());
      },
      onSpeech: () => { isNudged = false; },
      onStuck: () => next.tell(interview.stuck()),
      onChange: (change) => {
        setState(change);
        if (change.phase === 'ended' && isFinishing.current) goToStep(interview.form!.id, RESULT_STEP);
      },
      onLevel: (level) => bars.current?.style.setProperty('--level', level.toFixed(2)),
    });
    session.current = next;
    setState(INITIAL_SESSION);
    next.start();
  };

  useEffect(() => {
    if (wasJustTapped()) start(); // tải lại trang hoặc bấm Quay lại thì chờ bà con bấm nút
    return () => session.current?.dispose();
  }, []);

  /** Bà con vừa làm một việc trên màn hình, trợ lý hỏi tiếp từ đó. */
  const carryOn = (message: string) => {
    if (session.current?.isNearLimit()) session.current.end(LIMIT_NOTICE);
    else session.current?.tell(message);
  };

  return {
    state,
    isActive: state !== null && state.phase !== 'ended',
    form: FORMS.find(({ id }) => id === chosenId),
    newest,
    /** Thủ tục trợ lý vừa tra, khi bà con hỏi việc không có trong các tờ khai */
    slip,
    bars,
    isWaitingForScreen: interview.isWaitingForScreen,
    /** Gọi ngay trong cú bấm nút */
    start: () => {
      prepareAudio();
      start();
    },
    pause: () => session.current?.end(PAUSE_NOTICE),
    choose: (id: string) => carryOn(interview.chooseOnScreen(id)),
    answer: (question: Question, changes: Changes) => {
      save(interview.form!.id, changes);
      carryOn(interview.wroteOnScreen(question));
    },
    /** Bà con muốn ghi thêm mục không bắt buộc */
    writeMore: (changes: Changes) => {
      save(interview.form!.id, changes);
      carryOn(interview.resumeAsking());
    },
    /** Bà con mở ô để gõ: trợ lý ngừng nói */
    hush: () => session.current?.hush(),
    /** Đóng ô mà không ghi gì: hỏi lại câu đang dở */
    resumeAsking: () => carryOn(interview.resumeAsking()),
    mute: (isMuted: boolean) => session.current?.mute(isMuted),
  };
}

export type Talk = ReturnType<typeof useInterview>;
