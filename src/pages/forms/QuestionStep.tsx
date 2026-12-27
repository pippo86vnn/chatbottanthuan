import React, { useEffect, useRef } from 'react';
import { Volume2 } from 'lucide-react';
import { saveAnswers, useAnswers } from '../../lib/forms/draft';
import { askedQuestions, askText, nextStep, previousStep } from '../../lib/forms/engine';
import { FormDef, Question } from '../../lib/forms/types';
import { speak, stopSpeaking, useVietnameseVoice } from '../../lib/speaker';
import { CardScan } from './CardScan';
import { goToStep, StepBar, TalkInstead } from './steps';
import { TypedAnswer } from './TypedAnswer';

const LABEL_ID = 'cau-hoi';

/** Tự bấm và gõ: một câu hỏi trên một màn hình. Trang cha đổi key theo câu, nên trạng thái ở đây chỉ thuộc về câu này. */
export const QuestionStep: React.FC<{ form: FormDef; question: Question }> = ({ form, question }) => {
  const answers = useAnswers(form.id);
  const heading = useRef<HTMLHeadingElement>(null);
  const hasVoice = useVietnameseVoice();
  const ask = askText(question.ask, answers);
  const hint = question.hint && askText(question.hint, answers);
  const previous = previousStep(form, answers, question.id);

  const asked = askedQuestions(form, answers);
  const groups = form.groups.filter((group) => asked.some((item) => item.group === group.id));
  const group = groups.findIndex((item) => item.id === question.group);

  const save = (changes: Record<string, string | undefined>) => goToStep(form.id, nextStep(form, saveAnswers(form.id, changes)));

  useEffect(() => {
    // Câu gõ thì con trỏ nằm sẵn trong ô; câu bấm thì đặt ở câu hỏi để trình đọc màn hình đọc lên
    if (question.kind === 'choice' || question.kind === 'scan') heading.current?.focus({ preventScroll: true });
    return stopSpeaking;
  }, []);

  return (
    <>
      <StepBar formId={form.id} previous={previous} previousLabel={previous ? 'Câu trước' : 'Quay lại'} progress={asked.indexOf(question) / asked.length} />
      <div className="max-w-2xl mx-auto px-4 pt-4 pb-8 lg:pt-10">
        <p className="text-sm font-semibold text-admin-800">Phần {group + 1}/{groups.length}: {groups[group]?.title}</p>
        <h1 ref={heading} tabIndex={-1} id={LABEL_ID} className="mt-1 text-2xl sm:text-3xl font-bold leading-tight outline-none">{ask}</h1>
        {hint && <p id={`${LABEL_ID}-goi-y`} className="mt-2 text-ink-soft">{hint}</p>}
        {hasVoice && (
          <button type="button" onClick={() => speak(ask)} className="mt-1 inline-flex items-center gap-2 min-h-11 font-medium text-admin-700 underline underline-offset-4">
            <Volume2 className="w-5 h-5 shrink-0" aria-hidden="true" /> Nghe câu hỏi
          </button>
        )}
        <div className="mt-4">
          {question.kind === 'scan' ? (
            <CardScan form={form} question={question} isScanned={answers[question.id] === 'xong'} onDone={save} />
          ) : (
            <TypedAnswer question={question} answers={answers} labelId={LABEL_ID} onSave={(value) => save({ [question.id]: value })} />
          )}
        </div>
        <TalkInstead formId={form.id} />
      </div>
    </>
  );
};
