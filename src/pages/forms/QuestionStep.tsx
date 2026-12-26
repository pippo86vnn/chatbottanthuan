import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, TriangleAlert, Volume2 } from 'lucide-react';
import { buttonPrimary, buttonSecondary } from '../../components/ui';
import { useVoiceChat } from '../../hooks/useVoiceChat';
import { saveAnswers, useAnswers, useDrafts } from '../../lib/forms/draft';
import { askedQuestions, askText, cardWarningFor, nextStep, previousStep, readAnswer, readSpeech, valueOf } from '../../lib/forms/engine';
import { FormDef, Question, SKIPPED } from '../../lib/forms/types';
import { speak, useVietnameseVoice } from '../../lib/speaker';
import { AnswerInput } from './AnswerInput';
import { CardScan } from './CardScan';
import { goToStep, StepBar } from './steps';

const bigButton = 'w-full min-h-14 text-lg';

/** Một câu hỏi trên một màn hình. Trang cha đổi key theo câu, nên trạng thái ở đây chỉ thuộc về câu này. */
export const QuestionStep: React.FC<{ form: FormDef; question: Question }> = ({ form, question }) => {
  const answers = useAnswers(form.id);
  const { wantsVoice } = useDrafts();
  const [value, setValue] = useState(() => valueOf(question, answers));
  const isListed = (answer: string) => question.choices?.some((choice) => choice.value === answer) ?? false;
  const [isOther, setIsOther] = useState(question.kind === 'choice' && value !== '' && !isListed(value));
  const [problem, setProblem] = useState<string | null>(null);
  const [isHeard, setIsHeard] = useState(false); // nội dung trong ô là lời vừa nói, cần bà con xem lại
  const heading = useRef<HTMLHeadingElement>(null);
  const hasSpeaker = useVietnameseVoice();
  const stopSpeaking = useRef(() => {});
  const isAutoListening = useRef(false);
  const { isSupported, voiceError, isRecording, transcript, finalTranscript, startRecording, stopRecording } = useVoiceChat('gõ câu trả lời');

  const ask = askText(question.ask, answers);
  const hint = question.hint && askText(question.hint, answers);
  const isTyped = question.kind === 'card' || question.kind === 'phone' || question.typedOnly;
  const canDictate = isSupported && !isTyped && question.kind !== 'scan';
  const skipLabel = question.skip ?? 'Để trống';
  const isPicking = question.kind === 'choice' || question.kind === 'scan';

  const asked = askedQuestions(form, answers);
  const groups = form.groups.filter((group) => asked.some((item) => item.group === group.id));
  const group = groups.findIndex((item) => item.id === question.group);
  const previous = previousStep(form, answers, question.id);

  const save = (changes: Record<string, string | undefined>) => goToStep(form.id, nextStep(form, saveAnswers(form.id, changes)));

  const readAloud = (onDone?: () => void) => {
    stopSpeaking.current();
    stopSpeaking.current = speak(ask, onDone);
  };
  const listen = () => {
    stopSpeaking.current();
    isAutoListening.current = false;
    setProblem(null);
    startRecording();
  };

  useEffect(() => {
    if (wantsVoice || isPicking) heading.current?.focus({ preventScroll: true });
    if (wantsVoice) {
      readAloud(() => {
        if (!canDictate) return;
        isAutoListening.current = true;
        startRecording();
      });
    }
    return () => stopSpeaking.current();
  }, []);

  useEffect(() => {
    if (!finalTranscript) return;
    const heard = readSpeech(question, finalTranscript);
    if (heard === SKIPPED) save({ [question.id]: SKIPPED });
    else if (heard === null) setProblem(`Tôi nghe là “${finalTranscript}” nhưng chưa ghi được. Bà con nói lại, hoặc ${isPicking ? 'bấm chọn' : 'gõ'} giúp tôi.`);
    else {
      setValue(heard);
      setIsOther(!isListed(heard));
      setIsHeard(true);
      setProblem(null);
    }
  }, [finalTranscript]);

  const submit = () => {
    if (!value.replace(/\//g, '').trim()) {
      setProblem(skipLabel ? `Bà con trả lời giúp tôi, hoặc bấm “${skipLabel}”.` : 'Bà con chọn một câu trả lời giúp tôi.');
      return;
    }
    const answer = readAnswer(question, value);
    if ('problem' in answer) setProblem(answer.problem);
    else save({ [question.id]: answer.value });
  };

  // Tự mở micro mà không được thì thôi, bà con còn nút để bấm; chỉ báo lỗi khi chính bà con bấm
  const notice = problem ?? (isAutoListening.current ? null : voiceError);
  const warning = cardWarningFor(question, value, answers);
  const needsSubmit = question.kind !== 'choice' || value !== '' || isOther; // bấm chọn là xong, không cần nút Tiếp tục

  return (
    <>
      <StepBar formId={form.id} previous={previous} previousLabel={previous ? 'Câu trước' : 'Quay lại'} progress={asked.indexOf(question) / asked.length} />
      <div className="max-w-2xl mx-auto px-4 pt-4 pb-8 lg:pt-10">
        <p className="text-sm font-semibold text-admin-800">Phần {group + 1}/{groups.length}: {groups[group]?.title}</p>
        <h1 ref={heading} tabIndex={-1} id="cau-hoi" className="mt-1 text-2xl sm:text-3xl font-bold leading-tight outline-none">{ask}</h1>
        {hint && <p id="goi-y" className="mt-2 text-ink-soft">{hint}</p>}
        {hasSpeaker && !isRecording && (
          <button type="button" onClick={() => readAloud()} className="mt-1 inline-flex items-center gap-2 min-h-11 font-medium text-admin-700 underline underline-offset-4">
            <Volume2 className="w-5 h-5 shrink-0" aria-hidden="true" /> Nghe câu hỏi
          </button>
        )}

        {question.kind === 'scan' ? (
          <div className="mt-4"><CardScan form={form} question={question} answers={answers} onDone={save} /></div>
        ) : (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
            className="mt-4 space-y-3"
          >
            <AnswerInput
              question={question}
              value={value}
              onChange={(next) => {
                setValue(next);
                setIsHeard(false);
                setProblem(null);
              }}
              onChoose={(choice) => save({ [question.id]: choice })}
              isOther={isOther}
              onOther={() => {
                setIsOther(true);
                setValue('');
              }}
              onEnter={submit}
              onFocus={() => {
                stopSpeaking.current();
                if (isRecording) stopRecording();
              }}
              autoFocus={!wantsVoice || isOther}
              labelledBy="cau-hoi"
              describedBy="goi-y"
            />

            {isRecording && (
              <p role="status" data-busy className="px-4 py-3 rounded-xl bg-paper text-lg">
                <span className="font-semibold">Đang nghe…</span> {transcript}
              </p>
            )}
            {notice && <p role="alert" className="font-medium text-alert">{notice}</p>}
            {warning && (
              <p role="status" className="flex gap-2.5 font-medium text-admin-800">
                <TriangleAlert className="w-6 h-6 shrink-0" aria-hidden="true" /> {warning}
              </p>
            )}
            {isHeard && !isRecording && (
              <p role="status" className="text-ink-soft">{isListed(value) ? 'Bà con xem tôi chọn đúng chưa.' : 'Bà con đọc lại giúp tôi, đúng từng chữ, từng dấu.'}</p>
            )}

            {needsSubmit && !isRecording && <button type="submit" className={`${buttonPrimary} ${bigButton}`}>{isHeard ? 'Đúng rồi, tiếp tục' : 'Tiếp tục'}</button>}
            {canDictate && (
              <button
                type="button"
                onClick={isRecording ? stopRecording : listen}
                className={`flex items-center justify-center gap-2 rounded-lg font-semibold ${bigButton} ${isRecording ? 'bg-alert text-white hover:bg-red-900' : 'bg-gold text-ink hover:bg-gold/80'}`}
              >
                {isRecording ? <Square className="w-6 h-6" aria-hidden="true" /> : <Mic className="w-6 h-6" aria-hidden="true" />}
                {isRecording ? 'Nói xong' : isHeard ? 'Nói lại' : 'Bấm để nói'}
              </button>
            )}
            {skipLabel && <button type="button" onClick={() => save({ [question.id]: SKIPPED })} className={`${buttonSecondary} ${bigButton}`}>{skipLabel}</button>}
            {isTyped && wantsVoice && <p className="text-ink-soft">Mục này bà con bấm, không đọc thành tiếng, để người bên cạnh không nghe thấy.</p>}
          </form>
        )}
      </div>
    </>
  );
};
