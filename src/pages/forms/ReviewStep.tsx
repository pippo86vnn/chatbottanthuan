import React, { useState } from 'react';
import { FileCheck, Trash2 } from 'lucide-react';
import { buttonDanger, buttonPrimary, buttonSecondary, Dialog } from '../../components/ui';
import { clearAnswers, saveAnswers, useAnswers } from '../../lib/forms/draft';
import { askedQuestions, nextStep, RESULT_STEP } from '../../lib/forms/engine';
import { FormDef } from '../../lib/forms/types';
import { FormSheet } from './FormSheet';
import { goToStep, StepBar, StepLink } from './steps';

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

/** Bà con đọc lại cả tờ khai, sửa từng mục rồi mới tạo PDF. */
export const ReviewStep: React.FC<{ form: FormDef }> = ({ form }) => {
  const answers = useAnswers(form.id);
  return (
    <>
      <StepBar formId={form.id} previous={askedQuestions(form, answers).pop()?.id} previousLabel="Câu trước" progress={1} />
      <div className="max-w-2xl mx-auto px-4 pt-5 pb-8 lg:pt-10">
        <h1 className="text-2xl sm:text-3xl font-bold leading-tight">Bà con xem lại giúp tôi</h1>
        <p className="mt-1.5 mb-6 text-ink-soft">Đọc kỹ từng chữ, từng dấu trong họ tên. Chỗ nào chưa đúng thì bấm Sửa.</p>
        <FormSheet
          form={form}
          answers={answers}
          onEdit={(question) => goToStep(form.id, question.id)}
          onWriteMore={(changes) => goToStep(form.id, nextStep(form, saveAnswers(form.id, changes)))}
        />
        <div className="mt-8 space-y-3">
          <StepLink formId={form.id} step={RESULT_STEP} className={`${buttonPrimary} w-full min-h-14 text-lg`}>
            <FileCheck className="w-6 h-6 shrink-0" aria-hidden="true" /> Đúng hết rồi, tạo tờ khai
          </StepLink>
          <ClearAnswers form={form} />
        </div>
      </div>
    </>
  );
};
