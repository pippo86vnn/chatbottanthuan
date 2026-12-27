import React, { useState } from 'react';
import { FileCheck, Trash2, TriangleAlert } from 'lucide-react';
import { buttonDanger, buttonPrimary, buttonSecondary, card, Dialog, sectionTitle } from '../../components/ui';
import { talkReview } from '../../lib/forms/dialogueSteps';
import { clearAnswers, saveAnswers, useAnswers, useDrafts } from '../../lib/forms/draft';
import { askedQuestions, cardWarningFor, missingQuestions, nextStep, RESULT_STEP, REVIEW_STEP, summaryOf } from '../../lib/forms/engine';
import { FormDef, Question } from '../../lib/forms/types';
import { goToStep, readHandover, StepBar, StepLink } from './steps';
import { Talk, useTalk } from './useTalk';
import { VoiceBar } from './VoiceBar';

const personOf = (question: Question) => question.id.split('-')[0];

/** Nút xóa sạch những gì vừa ghi, có hỏi lại. */
export const ClearAnswers: React.FC<{ form: FormDef }> = ({ form }) => {
  const [isAsking, setIsAsking] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsAsking(true)} className={`${buttonSecondary} w-full sm:w-auto`}>
        <Trash2 className="w-5 h-5 shrink-0" aria-hidden="true" /> Xóa hết thông tin đã ghi
      </button>
      {isAsking && (
        <Dialog title="Xóa hết thông tin đã ghi?" onClose={() => setIsAsking(false)} width="max-w-md">
          <p className="mb-5">Các câu trả lời của tờ khai này sẽ mất khỏi máy, không lấy lại được.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                goToStep(form.id);
                clearAnswers(form.id);
              }}
              className={buttonDanger}
            >
              Xóa hết
            </button>
            <button type="button" onClick={() => setIsAsking(false)} className={buttonSecondary}>Giữ lại</button>
          </div>
        </Dialog>
      )}
    </>
  );
};

const sectionId = (groupId: string) => `phan-${groupId}`;

/** Bà con đọc lại cả tờ khai, sửa từng mục rồi mới tạo PDF. */
export const ReviewStep: React.FC<{ form: FormDef }> = ({ form }) => {
  const answers = useAnswers(form.id);
  const { wantsVoice } = useDrafts();
  const [isBack] = useState(() => readHandover(REVIEW_STEP)?.isEdit ?? false);
  const [reading, setReading] = useState<string | null>(null); // phần máy đang đọc lên
  const missing = missingQuestions(form, answers);
  const titleOf = (question: Question) => form.groups.find((group) => group.id === question.group)!.title;
  const last = askedQuestions(form, answers).pop()?.id;

  const talk: Talk = useTalk(
    wantsVoice ? form.id : null,
    (io, { isAgain }) => {
      setReading(null);
      return talkReview(form, answers, io, {
        isBack: isBack && !isAgain,
        onRead: (groupId) => {
          setReading(groupId);
          document.getElementById(sectionId(groupId))?.scrollIntoView({ behavior: 'smooth' });
        },
      });
    },
    (outcome) => {
      setReading(null);
      if (outcome.type === 'done') goToStep(form.id, RESULT_STEP);
      else if (outcome.type === 'edit') goToStep(form.id, outcome.id, { lead: '', isEdit: true });
      else if (outcome.type === 'back') goToStep(form.id, last);
    }
  );

  return (
    <div className="min-h-full flex flex-col">
      <StepBar formId={form.id} previous={last} previousLabel="Câu trước" progress={1} />
      <div className="flex-1 w-full max-w-2xl mx-auto px-4 pt-5 pb-8 lg:pt-10">
        <h1 className="text-2xl sm:text-3xl font-bold leading-tight">Bà con xem lại giúp tôi</h1>
        <p className="mt-1.5 mb-6 text-ink-soft">Đọc kỹ từng chữ, từng dấu trong họ tên. Chỗ nào chưa đúng thì bấm Sửa.</p>

        {missing.length > 0 && (
          <section className="mb-8 p-4 sm:p-5 rounded-xl bg-gold/25">
            <h2 className="flex gap-2.5 font-semibold text-lg">
              <TriangleAlert className="w-6 h-6 mt-0.5 shrink-0" aria-hidden="true" /> Còn {missing.length} mục chưa ghi
            </h2>
            <p className="mt-1">Bà con ghi nốt ở đây, hoặc in ra rồi viết tay vào chỗ chấm.</p>
            <ul className="mt-2">
              {missing.map((question) => (
                <li key={question.id}>
                  <StepLink formId={form.id} step={question.id} className="inline-flex items-center min-h-11 font-medium underline underline-offset-4">
                    {titleOf(question)}: {question.label.toLocaleLowerCase('vi')}
                  </StepLink>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="space-y-8">
          {summaryOf(form, answers).map(({ group, sameAs, rows, extras }) => (
            <section key={group.id} id={sectionId(group.id)} className={`scroll-mt-20 ${reading === group.id ? 'rounded-xl outline-4 outline-offset-8 outline-gold' : ''}`}>
              <h2 className={sectionTitle}>{group.title}</h2>
              {sameAs && <p className="text-ink-soft">Lấy theo phần “{sameAs}”.</p>}
              {rows.length > 0 && (
                <ul className={`${card} divide-y divide-line overflow-hidden`}>
                  {rows.map(({ question, value }) => {
                    const warning = cardWarningFor(question, value, answers);
                    return (
                      <li key={question.id}>
                        <StepLink formId={form.id} step={question.id} className="flex items-center gap-3 px-4 py-3 hover:bg-admin-50 -outline-offset-2">
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm text-ink-soft">{question.label}</span>
                            {value ? <span className="block font-semibold wrap-anywhere">{value}</span> : <span className="block text-ink-soft">Để trống</span>}
                            {warning && <span className="block mt-1 font-medium text-alert">{warning}</span>}
                          </span>
                          <span className="shrink-0 font-medium text-admin-700 underline underline-offset-4">Sửa</span>
                        </StepLink>
                      </li>
                    );
                  })}
                </ul>
              )}
              {extras.length > 0 && (
                <p className="mt-2 text-ink-soft">
                  Đã có số căn cước nên không cần ghi {extras.map((question) => question.label.toLocaleLowerCase('vi')).join(', ')}.{' '}
                  <button
                    type="button"
                    onClick={() => goToStep(form.id, nextStep(form, saveAnswers(form.id, { [`${personOf(extras[0])}-ghi-them`]: 'co' })))}
                    className="min-h-11 font-medium text-admin-700 underline underline-offset-4"
                  >
                    Vẫn ghi thêm
                  </button>
                </p>
              )}
            </section>
          ))}
        </div>

        <div className="mt-8 space-y-3">
          <StepLink formId={form.id} step={RESULT_STEP} className={`${buttonPrimary} w-full min-h-14 text-lg`}>
            <FileCheck className="w-6 h-6 shrink-0" aria-hidden="true" /> Đúng hết rồi, tạo tờ khai
          </StepLink>
          <ClearAnswers form={form} />
        </div>
      </div>
      {wantsVoice && <VoiceBar talk={talk} waitingFor="Bà con xem lại rồi bấm giúp tôi." />}
    </div>
  );
};
