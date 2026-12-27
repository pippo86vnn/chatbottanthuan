import React, { useEffect } from 'react';
import { ChevronRight } from 'lucide-react';
import { buttonPrimary, card } from '../../components/ui';
import { formHref, TAB_HASH } from '../../hooks/useHashRoute';
import { FORM_LIST } from '../../lib/forms';
import { FORMS } from '../../lib/forms/definitions';
import { useAnswers, useDrafts } from '../../lib/forms/draft';
import { applies, RESULT_STEP, REVIEW_STEP } from '../../lib/forms/engine';
import { closeMic } from '../../lib/listener';
import { TRUNG_TAM } from '../../lib/trungTam';
import { FormIntro } from './FormIntro';
import { QuestionStep } from './QuestionStep';
import { ResultStep } from './ResultStep';
import { ReviewStep } from './ReviewStep';
import { ScanStep } from './ScanStep';

const FormList: React.FC = () => {
  const { answers } = useDrafts();
  return (
    <div className="max-w-2xl mx-auto px-4 py-6 lg:py-10">
      <h1 className="text-2xl sm:text-3xl font-bold leading-tight">Điền đơn giúp bà con</h1>
      <p className="mt-1.5 mb-5">Bà con cần điền tờ khai nào? Tôi hỏi, bà con trả lời bằng lời, tôi ghi vào tờ khai. Không tiện nói thì bấm và gõ.</p>
      <ul className={`${card} divide-y divide-line overflow-hidden`}>
        {FORM_LIST.map((form) => (
          <li key={form.id}>
            <a href={formHref(form.id)} className="flex items-center gap-3 min-h-16 px-4 py-3 hover:bg-admin-50 -outline-offset-2">
              <span className="flex-1 min-w-0">
                <span className="block font-semibold text-lg leading-snug">{form.name}</span>
                {answers[form.id] && <span className="block text-ink-soft">Đã ghi một phần, bấm để làm tiếp</span>}
              </span>
              <ChevronRight className="w-5 h-5 shrink-0 text-admin-600" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-ink-soft">
        Cần mẫu khác thì bà con tìm trong <a href={TAB_HASH.procedures} className="font-medium text-admin-700 underline underline-offset-4">Thủ tục và biểu mẫu</a>.
      </p>
    </div>
  );
};

const FormSteps: React.FC<{ formId: string; step?: string }> = ({ formId, step }) => {
  const info = FORM_LIST.find((item) => item.id === formId);
  const form = FORMS.find((item) => item.id === formId);
  const answers = useAnswers(formId);
  const { wantsVoice } = useDrafts();
  const question = form?.questions.find((item) => item.id === step);
  const isStarted = Object.keys(answers).length > 0;
  const isOpen = question ? applies(question, answers) : isStarted && (step === REVIEW_STEP || step === RESULT_STEP);

  // Mở lại địa chỉ cũ mà câu đó không còn thuộc trường hợp của bà con, hoặc bản đang ghi đã mất: về trang giới thiệu
  useEffect(() => {
    if (form && step && !isOpen) window.location.replace(formHref(form.id));
  }, [form, step, isOpen]);

  // Thôi nói chuyện, điền xong hoặc sang mục khác thì tắt hẳn micro
  const isTalking = wantsVoice && isOpen && step !== RESULT_STEP;
  useEffect(() => (isTalking ? closeMic : undefined), [isTalking]);

  useEffect(() => {
    if (!info) return;
    const siteTitle = document.title;
    document.title = `Điền đơn: ${info.name} – ${TRUNG_TAM.phuong}`;
    return () => {
      document.title = siteTitle;
    };
  }, [info]);

  if (!form || !info) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-6 lg:py-10">
        <h1 className="mb-4 text-2xl font-bold leading-tight">Không tìm thấy mẫu đơn này</h1>
        <a href={TAB_HASH.forms} className={buttonPrimary}>Xem các mẫu điền được</a>
      </div>
    );
  }
  if (!step || !isOpen) return <FormIntro form={form} info={info} />;
  if (question) {
    const Step = question.kind === 'scan' ? ScanStep : QuestionStep;
    return <Step key={question.id} form={form} question={question} />;
  }
  return step === REVIEW_STEP ? <ReviewStep form={form} /> : <ResultStep form={form} info={info} />;
};

export const FormsPage: React.FC<{ path: string[] }> = ({ path }) =>
  path[0] ? <FormSteps formId={path[0]} step={path[1]} /> : <FormList />;
