import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, ChevronRight, FileCheck, FileText, Keyboard, Mic, MicOff, Pause, X } from 'lucide-react';
import { buttonPrimary, buttonSecondary, card, Dialog, sectionTitle } from '../../components/ui';
import { VoiceBars } from '../../components/VoiceBars';
import { useCallClock } from '../../hooks/useCallClock';
import { procedureHref } from '../../hooks/useHashRoute';
import { FORM_LIST } from '../../lib/forms';
import { useAnswers } from '../../lib/forms/draft';
import { askedQuestions, askText, isTypedOnly, nextStep, RESULT_STEP, talkingPoint } from '../../lib/forms/engine';
import { Answers, FormDef, Question, SKIPPED } from '../../lib/forms/types';
import { SessionPhase } from '../../lib/liveSession';
import { AnswerInput } from './AnswerInput';
import { CardScan, hasCamera, ScanStatus } from './CardScan';
import { FormSheet, rowId } from './FormSheet';
import { goToStep, ProgressBar } from './steps';
import { TypedAnswer } from './TypedAnswer';
import { Talk, useInterview } from './useInterview';

const TITLES: Record<SessionPhase, string> = {
  connecting: 'Đang kết nối…',
  listening: 'Tôi đang nghe',
  thinking: 'Chờ tôi một chút…',
  speaking: 'Tôi đang nói',
  ended: 'Đã tạm dừng',
};

const bigButton = 'w-full min-h-14 text-lg';
const barButton = 'inline-flex items-center gap-1.5 min-h-12 px-3 rounded-lg font-semibold hover:bg-admin-900';
const callButton = 'inline-flex items-center justify-center gap-2.5 min-h-14 px-5 py-2.5 rounded-lg border-2 font-bold text-lg leading-snug';

interface CallPanelProps {
  talk: Talk;
  isMuted: boolean;
  isStarted: boolean;
  onType: () => void;
  onExit: () => void;
}

/** Phần trò chuyện: ai đang nói, phụ đề, nút tạm dừng. Nằm trên tờ khai; màn hình ngang thì nằm bên trái. */
const CallPanel: React.FC<CallPanelProps> = ({ talk: { state, isActive, bars, start, pause }, isMuted, isStarted, onType, onExit }) => {
  const captions = useRef<HTMLDivElement>(null);
  const clock = useCallClock(state?.startedAt ?? null, isActive);
  const phase = state?.phase ?? 'ended';
  const isMicOff = isMuted && phase === 'listening';
  const hasFailed = phase === 'ended' && state !== null && state.startedAt === null;

  useEffect(() => {
    captions.current?.scrollTo({ top: captions.current.scrollHeight });
  }, [state?.said, state?.reply]);

  const title = !state ? 'Trò chuyện để điền đơn' : isMicOff ? 'Micro đang tắt' : hasFailed ? 'Chưa trò chuyện được' : TITLES[phase];
  const hint = !state
    ? isStarted ? 'Những điều đã ghi vẫn còn trên máy.' : 'Tôi hỏi từng câu, bà con trả lời, tôi ghi vào tờ khai.'
    : isActive && isMuted ? 'Bà con bấm trên tờ khai, xong tôi hỏi tiếp.'
    : phase === 'connecting' ? 'Máy hỏi quyền dùng micro thì bà con bấm Cho phép.'
    : state.notice;

  return (
    <section aria-label="Cuộc trò chuyện" className="relative shrink-0 flex flex-col bg-admin-800 text-white [--focus-ring:var(--color-gold)] sm:landscape:w-[clamp(19rem,34vw,27rem)] sm:landscape:overflow-y-auto">
      <div className="flex justify-between px-1.5 pt-1">
        <button type="button" onClick={onExit} className={barButton}><X className="w-5 h-5" aria-hidden="true" /> Thoát</button>
        {isActive && <button type="button" onClick={pause} className={barButton}><Pause className="w-5 h-5" aria-hidden="true" /> Tạm dừng</button>}
      </div>

      <div className="flex-1 min-h-0 flex flex-col w-full max-w-2xl mx-auto px-4 pb-4">
        <div className="flex items-center gap-3.5 sm:landscape:mt-4">
          {isActive && (isMicOff
            ? <MicOff className="shrink-0 w-9 h-9 lg:landscape:w-14 lg:landscape:h-14 text-gold" aria-hidden="true" />
            : <VoiceBars ref={bars} phase={phase} className="shrink-0 [--size:2.5rem] lg:landscape:[--size:4.5rem]" />)}
          <div role="status" className="flex-1 min-w-0">
            <h1 className="text-xl font-bold leading-tight">{title}</h1>
            {hint && <p className="mt-0.5 text-admin-100">{hint}</p>}
          </div>
          {isActive && clock && <span className="shrink-0 tabular-nums text-admin-100">{clock}<span className="max-sm:sr-only"> / 5:00</span></span>}
        </div>

        {/* Đang mời bà con bấm thì câu hỏi đã hiện ngay ô bấm: điện thoại ẩn phụ đề, nhường chỗ cho ô đó và bàn phím */}
        {isActive && state && (state.reply || state.said) && (
          <div ref={captions} tabIndex={0} role="group" aria-label="Phụ đề" className={`relative mt-3 max-h-[24dvh] overflow-y-auto sm:landscape:max-h-none sm:landscape:min-h-24 sm:landscape:flex-1 ${isMuted ? 'max-sm:hidden' : ''}`}>
            {state.said && <p className="text-admin-100"><span className="sr-only">Bà con nói: </span>“{state.said.trim()}”</p>}
            {state.reply && <p className="mt-1 text-xl font-medium leading-snug">{state.reply}</p>}
          </div>
        )}

        {!isActive && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 sm:landscape:grid-cols-1 gap-2.5">
            <button type="button" onClick={start} className={`${callButton} border-gold bg-gold text-ink hover:bg-white hover:border-white`}>
              <AudioLines className="w-6 h-6 shrink-0" aria-hidden="true" /> {hasFailed ? 'Thử lại' : state || isStarted ? 'Nói tiếp' : 'Bắt đầu trò chuyện'}
            </button>
            <button type="button" onClick={onType} className={`${callButton} border-white hover:bg-admin-900`}>
              <Keyboard className="w-6 h-6 shrink-0" aria-hidden="true" /> {isStarted ? 'Tự bấm và gõ tiếp' : 'Tự bấm và gõ'}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

/** Chưa chốt tờ khai: bà con nói tên thủ tục, hoặc bấm vào đây. */
const FormPicker: React.FC<{ talk: Talk; suggestedId?: string }> = ({ talk, suggestedId }) => (
  <div className="max-w-2xl mx-auto px-4 py-5">
    {talk.slip && (
      <a href={procedureHref(talk.slip.code)} className={`${card} mb-6 flex items-center gap-3 p-4 hover:bg-admin-50`}>
        <FileText className="w-7 h-7 shrink-0 text-jade" aria-hidden="true" />
        <span className="flex-1 min-w-0">
          <span className="block text-ink-soft">Xem phiếu hướng dẫn</span>
          <span className="block font-semibold leading-snug">{talk.slip.name}</span>
        </span>
        <ChevronRight className="w-5 h-5 shrink-0 text-admin-600" aria-hidden="true" />
      </a>
    )}
    <h2 className={sectionTitle}>Các tờ khai tôi điền được</h2>
    <p className="mb-3">{talk.isActive ? 'Bà con nói tên thủ tục, hoặc bấm chọn.' : 'Bà con bấm chọn một tờ khai.'}</p>
    <ul className="grid grid-cols-1 gap-2.5">
      {FORM_LIST.map(({ id, name, purpose }) => (
        <li key={id}>
          <button type="button" onClick={() => talk.choose(id)} className={`w-full px-4 py-3 rounded-xl border-2 text-left hover:border-admin-700 ${id === suggestedId ? 'border-admin-500 bg-admin-50' : 'border-line bg-white'}`}>
            {id === suggestedId && <span className="block font-medium text-admin-700">Bà con vừa chọn</span>}
            <span className="block font-semibold text-lg leading-snug">{name}</span>
            <span className="block text-ink-soft">{purpose}</span>
          </button>
        </li>
      ))}
    </ul>
  </div>
);

interface TalkSheetProps {
  form: FormDef;
  answers: Answers;
  talk: Talk;
  onEdit: (question: Question, startsWithOther?: boolean) => void;
  scanStatus: ScanStatus;
  onScanStatus: (status: ScanStatus) => void;
}

/** Đang đọc ảnh thẻ, hoặc bà con đang xem lại nội dung đọc được */
const isBusyScanning = (status: ScanStatus) => status === 'reading' || status === 'read';

/** Chụp thẻ đi kèm câu hỏi họ tên nên không tính là một câu */
function progressOf(form: FormDef, answers: Answers) {
  const asked = askedQuestions(form, answers).filter(({ kind }) => kind !== 'scan');
  return { done: asked.filter(({ id }) => id in answers).length, total: asked.length };
}

/** Tờ khai hiện dần theo lời bà con. Dưới cùng là câu đang hỏi, kèm chỗ để bấm. */
const TalkSheet: React.FC<TalkSheetProps> = ({ form, answers, talk, onEdit, scanStatus, onScanStatus }) => {
  const scroller = useRef<HTMLDivElement>(null);
  const asking = useRef<HTMLElement>(null);
  const { newest, isActive, isWaitingForScreen } = talk;
  const { question: current, scan } = talkingPoint(form, answers);
  const { done, total } = progressOf(form, answers);
  const info = FORM_LIST.find(({ id }) => id === form.id)!;
  const isScanning = isBusyScanning(scanStatus);

  // Cuộn tới câu đang hỏi, đủ chỗ thì thấy luôn dòng vừa ghi. Vừa sửa một dòng cũ thì cuộn tới dòng đó.
  useEffect(() => {
    const area = scroller.current!;
    const topOf = (element: Element) => element.getBoundingClientRect().top - area.getBoundingClientRect().top + area.scrollTop;
    const row = newest.ids.map((id) => document.getElementById(rowId(id))).find(Boolean);
    const isFixed = newest.isFix && !isWaitingForScreen;
    let top = 0;
    if (row && (isFixed || !asking.current)) top = newest.isFix ? topOf(row) : 0;
    else if (asking.current) {
      const start = topOf(asking.current);
      const hasRoom = row && start + asking.current.offsetHeight - topOf(row) <= area.clientHeight - 24;
      top = hasRoom ? topOf(row) : start;
      const alert = asking.current.querySelector('[role=alert]'); // không đọc được thẻ: lời báo nằm cuối ô câu hỏi
      if (alert) top = Math.max(top, topOf(alert) + alert.clientHeight + 24 - area.clientHeight);
    }
    area.scrollTop = top - 12;
  }, [current?.id, newest, scanStatus]);

  const save = (value: string) => talk.answer(current!, { [current!.id]: value });
  const labelId = `dang-hoi-${current?.id}`;
  const hint = current?.hint && askText(current.hint, answers);

  return (
    <div ref={scroller} className="relative flex-1 min-h-0 overflow-y-auto scroll-smooth motion-reduce:scroll-auto">
      <div className="max-w-2xl mx-auto px-4 pt-5 pb-8">
        <h2 className="text-2xl font-bold leading-tight">{current ? info.name : 'Bà con xem lại giúp tôi'}</h2>
        <p className="mt-1 mb-5 text-ink-soft">
          {current
            ? `Đã trả lời ${done} trên ${total} câu.`
            : 'Đọc kỹ từng chữ, từng dấu trong họ tên. Chỗ nào chưa đúng thì nói cho tôi sửa, hoặc bấm Sửa.'}
        </p>

        <FormSheet form={form} answers={answers} isPartial={Boolean(current)} newest={newest.ids} onEdit={onEdit} onWriteMore={talk.writeMore} />

        {current ? (
          <section key={current.id} ref={asking} aria-labelledby={labelId} className="mt-5 p-4 sm:p-5 rounded-xl border-2 border-admin-500 bg-admin-50">
            <p className="text-sm font-semibold text-admin-800">Đang hỏi</p>
            <h3 id={labelId} className="mt-0.5 text-xl font-semibold leading-snug">{scan && isScanning ? scan.label : askText(current.ask, answers)}</h3>
            {hint && !isScanning && <p id={`${labelId}-goi-y`} className="mt-1 text-ink-soft">{hint}</p>}
            <div className="mt-3.5">
              {isTypedOnly(current) ? (
                <TypedAnswer question={current} answers={answers} labelId={labelId} isTalking autoFocus={false} onSave={save} />
              ) : !isScanning && (
                <div className="space-y-3">
                  {isActive && <p className="flex items-center gap-2 font-medium"><Mic className="w-6 h-6 shrink-0 text-jade" aria-hidden="true" /> Bà con nói, tôi ghi vào tờ khai.</p>}
                  {current.kind === 'choice' && (
                    <AnswerInput
                      question={current} value="" onChoose={save} isOther={false} onOther={() => onEdit(current, true)} autoFocus={false}
                      onChange={() => {}} onEnter={() => {}} onFocus={() => {}} labelledBy={labelId} describedBy={`${labelId}-goi-y`}
                    />
                  )}
                  <div className="flex flex-wrap gap-2.5">
                    {current.kind !== 'choice' && (
                      <button type="button" onClick={() => onEdit(current)} className={buttonSecondary}><Keyboard className="w-5 h-5 shrink-0" aria-hidden="true" /> Tự gõ câu này</button>
                    )}
                    {current.skip !== false && <button type="button" onClick={() => save(SKIPPED)} className={buttonSecondary}>{current.skip ?? 'Để trống'}</button>}
                  </div>
                </div>
              )}
              {scan && (
                <div className={isScanning ? '' : 'mt-5 pt-4 border-t border-admin-200'}>
                  {!isScanning && <p className="mb-3 font-medium">{askText(scan.ask, answers)}</p>}
                  <CardScan form={form} question={scan} isTalking onDone={(changes) => talk.answer(scan, changes)} onStatus={onScanStatus} />
                </div>
              )}
            </div>
          </section>
        ) : (
          <button type="button" onClick={() => goToStep(form.id, RESULT_STEP)} className={`${buttonPrimary} ${bigButton} mt-8`}>
            <FileCheck className="w-6 h-6 shrink-0" aria-hidden="true" /> Đúng hết rồi, tạo tờ khai
          </button>
        )}
      </div>
    </div>
  );
};

/**
 * Trò chuyện trực tiếp để điền đơn: trợ lý chào, hỏi thủ tục cần làm, hỏi từng câu rồi ghi vào tờ khai hiện ngay bên dưới.
 * Số căn cước, số điện thoại thì bà con bấm, lúc đó micro tắt.
 */
export const TalkPage: React.FC<{ formId?: string }> = ({ formId }) => {
  const talk = useInterview(formId);
  const { form, isActive, isWaitingForScreen } = talk;
  const answers = useAnswers(form?.id);
  const [editing, setEditing] = useState<{ question: Question; startsWithOther?: boolean } | null>(null);
  const [scanStatus, setScanStatus] = useState<ScanStatus>('idle');
  const [isHidden, setIsHidden] = useState(false);
  const step = form && nextStep(form, answers);
  const progress = form && progressOf(form, answers);

  useEffect(() => {
    const onChange = () => setIsHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  // Đang bấm số, đang gõ, đang chụp thẻ (điện thoại mở máy ảnh nên trang bị ẩn) thì trợ lý không nghe
  const isTakingPhoto = hasCamera && isHidden && form?.questions.find(({ id }) => id === step)?.kind === 'scan';
  const isMuted = isWaitingForScreen || editing !== null || isBusyScanning(scanStatus) || isTakingPhoto;
  useEffect(() => talk.mute(isMuted), [isMuted, isActive]);

  // Hộp thoại vừa mở thì trình duyệt chọn nút Đóng; đưa con trỏ vào ô chữ để bà con gõ được ngay
  useEffect(() => {
    if (editing) document.querySelector<HTMLElement>('dialog input, dialog textarea')?.focus();
  }, [editing]);

  const edit = (question: Question, startsWithOther?: boolean) => {
    talk.hush();
    setEditing({ question, startsWithOther });
  };
  const labelId = 'sua-muc';
  const hint = editing?.question.hint && askText(editing.question.hint, answers);

  return (
    // Kiosk: đang trò chuyện thì không tính là bỏ máy. Đang chờ bà con bấm mà không ai chạm vào thì vẫn tính.
    <div data-busy={(isActive && !isMuted) || undefined} className="h-full flex flex-col sm:landscape:flex-row">
      <CallPanel
        talk={talk}
        isMuted={isMuted}
        isStarted={form !== undefined}
        onType={() => (form ? goToStep(form.id, step) : goToStep(formId ?? ''))}
        onExit={() => goToStep(formId ?? '')}
      />
      <div className="flex-1 min-h-0 min-w-0 flex flex-col">
        {form ? (
          <>
            <ProgressBar value={progress!.done / progress!.total} />
            <TalkSheet key={form.id} form={form} answers={answers} talk={talk} onEdit={edit} scanStatus={scanStatus} onScanStatus={setScanStatus} />
          </>
        ) : (
          <div className="relative flex-1 min-h-0 overflow-y-auto"><FormPicker talk={talk} suggestedId={formId} /></div>
        )}
      </div>

      {editing && (
        <Dialog
          title={editing.question.label}
          onClose={() => {
            setEditing(null);
            talk.resumeAsking();
          }}
        >
          <p id={labelId} className="text-xl font-semibold leading-snug">{askText(editing.question.ask, answers)}</p>
          {hint && <p id={`${labelId}-goi-y`} className="mt-1 text-ink-soft">{hint}</p>}
          <div className="mt-4">
            <TypedAnswer
              question={editing.question}
              answers={answers}
              labelId={labelId}
              startsWithOther={editing.startsWithOther}
              isTalking
              onSave={(value) => {
                setEditing(null);
                talk.answer(editing.question, { [editing.question.id]: value });
              }}
            />
          </div>
        </Dialog>
      )}
    </div>
  );
};
