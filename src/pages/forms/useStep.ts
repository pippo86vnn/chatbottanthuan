import { useState } from 'react';
import { saveAnswers, useAnswers, useDrafts } from '../../lib/forms/draft';
import { nextStep, previousStep, REVIEW_STEP } from '../../lib/forms/engine';
import { FormDef, Question } from '../../lib/forms/types';
import { goToStep, readHandover } from './steps';

/** Việc chung của mọi câu hỏi: đang có câu trả lời nào, ghi lại rồi sang câu nào, và khi nói chuyện thì mở lời ra sao. */
export function useStep(form: FormDef, question: Question) {
  const answers = useAnswers(form.id);
  const { wantsVoice } = useDrafts();
  const [arrival] = useState(() => {
    const handover = readHandover(question.id);
    // Mọi câu đều đã trả lời mà mở lại một câu thì là đang sửa
    return { ...handover, isEdit: handover?.isEdit ?? nextStep(form, answers) === REVIEW_STEP };
  });
  const last = form.questions.find((item) => item.id === arrival.previousId);
  const previousId = previousStep(form, answers, question.id);

  const groupAt = (item: Question) => form.groups.findIndex((group) => group.id === item.group);
  const isNewGroup = last !== undefined && groupAt(question) > groupAt(last) && !(question.id in answers);
  const transition = isNewGroup ? `Giờ tới phần ${form.groups[groupAt(question)].title.toLocaleLowerCase('vi')}.` : '';

  return {
    answers,
    isTalking: wantsVoice,
    /** Câu ngay trước trên tờ khai */
    previousId,
    /** Câu bà con vừa trả lời, trước khi tới câu này */
    last,
    /** Lời nói trước câu hỏi */
    lead: `${arrival.lead ?? ''} ${transition}`.trim(),
    save: (changes: Record<string, string | undefined>, lead = 'Vâng.') =>
      goToStep(form.id, nextStep(form, saveAnswers(form.id, changes)), { lead, previousId: question.id, isEdit: arrival.isEdit }),
    /** Bà con nói "câu trước": về câu vừa trả lời. Đang ở câu đầu thì trả về false. */
    goBack: (): boolean => {
      const target = last?.id ?? previousId;
      if (target) goToStep(form.id, target);
      return target !== undefined;
    },
  };
}
