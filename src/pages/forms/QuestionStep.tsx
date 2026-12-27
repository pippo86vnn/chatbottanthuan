import React, { useState } from 'react';
import { buttonPrimary, buttonSecondary, card } from '../../components/ui';
import { isTypedOnly, talkAbout } from '../../lib/forms/dialogue';
import { displayValue, valueOf } from '../../lib/forms/engine';
import { FormDef, Question, SKIPPED } from '../../lib/forms/types';
import { AnswerInput } from './AnswerInput';
import { QuestionFrame } from './QuestionFrame';
import { TypedAnswer } from './TypedAnswer';
import { useStep } from './useStep';
import { Talk, useTalk } from './useTalk';
import { VoiceBar } from './VoiceBar';

const bigButton = 'w-full min-h-14 text-lg';

interface SpokenAnswerProps {
  question: Question;
  talk: Talk;
  onSave: (value: string) => void;
  onOther: () => void;
}

/** Trong lúc nói chuyện: các mục để bấm nếu muốn, và nội dung máy vừa ghi để bà con xem lại. */
const SpokenAnswer: React.FC<SpokenAnswerProps> = ({ question, talk, onSave, onOther }) => {
  const { draft } = talk;
  const isListed = question.choices?.some(({ value }) => value === draft) ?? false;
  return (
    <div className="space-y-3">
      {question.kind === 'choice' && (!draft || isListed) && (
        <AnswerInput
          question={question} value={draft} onChoose={onSave} isOther={false} onOther={onOther} autoFocus={false}
          onChange={() => {}} onEnter={() => {}} onFocus={() => {}} labelledBy="cau-hoi" describedBy="goi-y"
        />
      )}
      {draft && !isListed && (
        <div className={`${card} p-4 sm:p-5`}>
          <p className="text-ink-soft">Tôi ghi là</p>
          <p className="mt-0.5 text-2xl font-bold leading-snug wrap-anywhere">{displayValue(question, draft)}</p>
        </div>
      )}
      {draft && <button type="button" onClick={() => onSave(draft)} className={`${buttonPrimary} ${bigButton}`}>Đúng rồi</button>}
      {draft && !isListed && <button type="button" onClick={() => talk.restart({ draft: '' })} className={`${buttonSecondary} ${bigButton}`}>Nói lại</button>}
      {!draft && question.skip !== false && <button type="button" onClick={() => onSave(SKIPPED)} className={buttonSecondary}>{question.skip ?? 'Không nhớ'}, bỏ qua câu này</button>}
    </div>
  );
};

/** Một câu hỏi trên một màn hình. Trang cha đổi key theo câu, nên trạng thái ở đây chỉ thuộc về câu này. */
export const QuestionStep: React.FC<{ form: FormDef; question: Question }> = ({ form, question }) => {
  const { answers, isTalking, previousId, last, lead, save, goBack } = useStep(form, question);
  /** Đang nói chuyện nhưng riêng câu này thì gõ. other: mở thẳng ô "khác". */
  const [typing, setTyping] = useState<'answer' | 'other' | null>(isTypedOnly(question) ? 'answer' : null);

  const talk: Talk = useTalk(
    isTalking ? question.id : null,
    (io, start) => {
      if (start.isAgain) return talkAbout(question, answers, io, { lead: start.lead, draft: start.draft, previous: last });
      const draft = valueOf(question, answers);
      io.show(draft);
      return talkAbout(question, answers, io, { lead, draft, previous: last });
    },
    (outcome) => {
      if (outcome.type === 'answer') save({ [question.id]: outcome.value }, outcome.lead);
      else if (outcome.type === 'type') setTyping((now) => now ?? 'answer');
      else if (outcome.type === 'back' && !goBack()) talk.restart({ draft: '', lead: 'Đây là câu đầu tiên.' });
    }
  );
  const type = (kind: 'answer' | 'other') => {
    talk.release();
    setTyping(kind);
  };

  const isTyping = !isTalking || typing !== null;
  const onSave = (value: string) => save({ [question.id]: value });

  return (
    <QuestionFrame
      form={form}
      question={question}
      answers={answers}
      previousId={previousId}
      isTyping={isTyping}
      showsAnswer={isTalking && talk.draft !== ''}
      voiceBar={
        isTalking && (
          <VoiceBar
            talk={{
              ...talk,
              restart: (options) => {
                if (!isTypedOnly(question)) setTyping(null);
                talk.restart(options);
              },
            }}
            waitingFor="Xong thì bà con bấm “Tiếp tục”, tôi hỏi câu sau."
            isAtEnd={isTyping}
            isTypedOnly={isTypedOnly(question)}
            onType={isTyping ? undefined : () => type('answer')}
          />
        )
      }
    >
      {isTyping ? (
        <TypedAnswer
          key={isTalking ? 'noi-chuyen' : 'tu-go'}
          question={question}
          answers={answers}
          initial={talk.draft || valueOf(question, answers)}
          startsWithOther={typing === 'other'}
          isTalking={isTalking}
          onSave={onSave}
        />
      ) : (
        <SpokenAnswer question={question} talk={talk} onSave={onSave} onOther={() => type('other')} />
      )}
    </QuestionFrame>
  );
};
