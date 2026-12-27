import React, { useEffect, useState } from 'react';
import { MessageCircle, Mic, Square, TriangleAlert } from 'lucide-react';
import { buttonPrimary, buttonSecondary } from '../../components/ui';
import { useVoiceChat } from '../../hooks/useVoiceChat';
import { isTypedOnly } from '../../lib/forms/dialogue';
import { setWantsVoice } from '../../lib/forms/draft';
import { cardWarningFor, readAnswer, readSpeech } from '../../lib/forms/engine';
import { Answers, Question, SKIPPED } from '../../lib/forms/types';
import { stopSpeaking, unlockSpeaker } from '../../lib/speaker';
import { AnswerInput } from './AnswerInput';

const bigButton = 'w-full min-h-14 text-lg';

interface TypedAnswerProps {
  question: Question;
  answers: Answers;
  /** Nội dung ghi sẵn trong ô: câu trả lời cũ, hoặc lời vừa nghe được để bà con sửa lại */
  initial: string;
  /** Mở thẳng ô "khác" của câu chọn */
  startsWithOther?: boolean;
  /** Đang nói chuyện thì máy tự nghe, không cần nút Bấm để nói */
  isTalking: boolean;
  onSave: (value: string) => void;
}

/** Trả lời bằng cách bấm chọn hoặc gõ; ngại gõ thì bấm nút rồi nói riêng câu này. */
export const TypedAnswer: React.FC<TypedAnswerProps> = ({ question, answers, initial, startsWithOther, isTalking, onSave }) => {
  const isListed = (answer: string) => question.choices?.some((choice) => choice.value === answer) ?? false;
  const [value, setValue] = useState(startsWithOther && isListed(initial) ? '' : initial);
  const [isOther, setIsOther] = useState(startsWithOther || (question.kind === 'choice' && initial !== '' && !isListed(initial)));
  const [problem, setProblem] = useState<string | null>(null);
  const [isHeard, setIsHeard] = useState(false); // nội dung trong ô là lời vừa nói, cần bà con xem lại
  const { isSupported, voiceError, isRecording, transcript, finalTranscript, startRecording, stopRecording } = useVoiceChat('gõ câu trả lời');

  const canDictate = isSupported && !isTalking && !isTypedOnly(question);
  const skipLabel = question.skip ?? 'Để trống';

  useEffect(() => {
    if (!finalTranscript) return;
    const heard = readSpeech(question, finalTranscript);
    if (heard === SKIPPED) onSave(SKIPPED);
    else if (heard === null) setProblem(`Tôi nghe là “${finalTranscript}” nhưng chưa ghi được. Bà con nói lại, hoặc ${question.kind === 'choice' ? 'bấm chọn' : 'gõ'} giúp tôi.`);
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
    else onSave(answer.value);
  };

  const notice = problem ?? voiceError;
  const warning = cardWarningFor(question, value, answers);
  const needsSubmit = question.kind !== 'choice' || value !== '' || isOther; // bấm chọn là xong, không cần nút Tiếp tục

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="space-y-3"
    >
      <AnswerInput
        question={question}
        value={value}
        onChange={(next) => {
          setValue(next);
          setIsHeard(false);
          setProblem(null);
        }}
        onChoose={onSave}
        isOther={isOther}
        onOther={() => {
          setIsOther(true);
          setValue('');
        }}
        onEnter={submit}
        onFocus={() => {
          if (!isTalking) stopSpeaking();
          if (isRecording) stopRecording();
        }}
        autoFocus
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
          onClick={() => {
            if (isRecording) return stopRecording();
            stopSpeaking();
            setProblem(null);
            startRecording();
          }}
          className={`flex items-center justify-center gap-2 rounded-lg font-semibold ${bigButton} ${isRecording ? 'bg-alert text-white hover:bg-red-900' : 'bg-gold text-ink hover:bg-gold/80'}`}
        >
          {isRecording ? <Square className="w-6 h-6" aria-hidden="true" /> : <Mic className="w-6 h-6" aria-hidden="true" />}
          {isRecording ? 'Nói xong' : isHeard ? 'Nói lại' : 'Bấm để nói'}
        </button>
      )}
      {skipLabel && <button type="button" onClick={() => onSave(SKIPPED)} className={`${buttonSecondary} ${bigButton}`}>{skipLabel}</button>}
      {isSupported && !isTalking && (
        <button
          type="button"
          onClick={() => {
            unlockSpeaker();
            setWantsVoice(true);
          }}
          className="inline-flex items-center gap-2 min-h-11 font-medium text-admin-700 underline underline-offset-4"
        >
          <MessageCircle className="w-5 h-5 shrink-0" aria-hidden="true" /> Chuyển sang nói chuyện
        </button>
      )}
    </form>
  );
};
