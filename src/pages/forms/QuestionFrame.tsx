import React, { useEffect, useRef } from 'react';
import { Volume2 } from 'lucide-react';
import { speakingHint } from '../../lib/forms/dialogue';
import { askedQuestions, askText } from '../../lib/forms/engine';
import { Answers, FormDef, Question } from '../../lib/forms/types';
import { speak, Speaking, useVietnameseVoice } from '../../lib/speaker';
import { StepBar } from './steps';

interface QuestionFrameProps {
  form: FormDef;
  question: Question;
  answers: Answers;
  previousId?: string;
  /** Bà con đang gõ câu này: con trỏ nằm sẵn trong ô, và gợi ý là cách ghi chứ không phải cách nói */
  isTyping: boolean;
  /** Thanh nói chuyện. Không có thì hiện nút nghe câu hỏi. */
  voiceBar?: React.ReactNode;
  /** Máy vừa ghi xong, hoặc đang chờ bà con bấm: màn hình nhỏ thì cuộn tới đó, kẻo bị thanh nói chuyện che */
  showsAnswer?: boolean;
  children: React.ReactNode;
}

/** Khung chung của mọi câu hỏi: đang ở phần nào, câu hỏi, lời gợi ý, rồi tới chỗ trả lời. */
export const QuestionFrame: React.FC<QuestionFrameProps> = ({ form, question, answers, previousId, isTyping, voiceBar, showsAnswer, children }) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const reading = useRef<Speaking | null>(null);
  const hasVoice = useVietnameseVoice();
  const ask = askText(question.ask, answers);
  const hint = isTyping ? question.hint && askText(question.hint, answers) : speakingHint(question, answers);

  const asked = askedQuestions(form, answers);
  const groups = form.groups.filter((group) => asked.some((item) => item.group === group.id));
  const group = groups.findIndex((item) => item.id === question.group);

  useEffect(() => {
    if (!isTyping || question.kind === 'choice') heading.current?.focus({ preventScroll: true });
    // Chỉ dừng lời của nút "Nghe câu hỏi": lúc này câu sau có khi đã bắt đầu nói
    return () => reading.current?.stop();
  }, []);

  useEffect(() => {
    if (showsAnswer) answer.current?.scrollIntoView({ behavior: 'smooth' });
  }, [showsAnswer]);

  return (
    <div className="min-h-full flex flex-col">
      <StepBar formId={form.id} previous={previousId} previousLabel={previousId ? 'Câu trước' : 'Quay lại'} progress={asked.indexOf(question) / asked.length} />
      <div className="flex-1 w-full max-w-2xl mx-auto px-4 pt-4 pb-8 lg:pt-10">
        <p className="text-sm font-semibold text-admin-800">Phần {group + 1}/{groups.length}: {groups[group]?.title}</p>
        <h1 ref={heading} tabIndex={-1} id="cau-hoi" className="mt-1 text-2xl sm:text-3xl font-bold leading-tight outline-none">{ask}</h1>
        {hint && <p id="goi-y" className="mt-2 text-ink-soft">{hint}</p>}
        {!voiceBar && hasVoice && (
          <button type="button" onClick={() => { reading.current = speak(ask); }} className="mt-1 inline-flex items-center gap-2 min-h-11 font-medium text-admin-700 underline underline-offset-4">
            <Volume2 className="w-5 h-5 shrink-0" aria-hidden="true" /> Nghe câu hỏi
          </button>
        )}
        <div ref={answer} className="mt-4 scroll-mt-18">{children}</div>
      </div>
      {voiceBar}
    </div>
  );
};
