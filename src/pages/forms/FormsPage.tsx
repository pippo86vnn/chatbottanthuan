import React, { useEffect } from 'react';
import { AudioLines, ChevronRight } from 'lucide-react';
import { buttonPrimary, card, sectionTitle } from '../../components/ui';
import { formHref, TAB_HASH, TALK_STEP } from '../../hooks/useHashRoute';
import { FORM_LIST, FormInfo } from '../../lib/forms';
import { FORMS } from '../../lib/forms/definitions';
import { useAnswers, useDrafts } from '../../lib/forms/draft';
import { applies, RESULT_STEP, REVIEW_STEP } from '../../lib/forms/engine';
import { canFillHere } from '../../lib/kiosk';
import { canTalk } from '../../lib/liveSession';
import { TRUNG_TAM } from '../../lib/trungTam';
import { FormIntro, InAppNotice, WayButton } from './FormIntro';
import { QuestionStep } from './QuestionStep';
import { ResultStep } from './ResultStep';
import { ReviewStep } from './ReviewStep';
import { startTalking } from './steps';
import { TalkPage } from './TalkPage';

const FormList: React.FC = () => {
  const { answers } = useDrafts();
  return (
    <div className="max-w-2xl mx-auto px-4 py-6 lg:py-10">
      <h1 className="text-2xl sm:text-3xl font-bold leading-tight">Điền đơn giúp bà con</h1>
      <p className="mt-1.5">Bà con cho biết cần làm thủ tục gì. Tôi hỏi từng câu, ghi vào tờ khai, rồi bà con in ra và ký.</p>
      <InAppNotice />
      {canFillHere && canTalk && (
        <div className="mt-5">
          <WayButton Icon={AudioLines} title="Trò chuyện để điền đơn" note="Tôi hỏi bằng giọng nói, bà con cứ trả lời tự nhiên." className={buttonPrimary} onClick={() => startTalking()} />
          <p className="mt-2.5 text-ink-soft">
            Tiếng nói của bà con được gửi tới trợ lý AI của Google để nghe và hiểu; Trung tâm không ghi âm, không lưu. Số căn cước, số điện thoại thì bà con bấm trên màn hình, không gửi đi đâu.
          </p>
        </div>
      )}
      <section className="mt-8">
        <h2 className={sectionTitle}>Các tờ khai điền được</h2>
        <ul className={`${card} divide-y divide-line overflow-hidden`}>
          {FORM_LIST.map((form) => (
            <li key={form.id}>
              <a href={formHref(form.id)} className="flex items-center gap-3 min-h-16 px-4 py-3 hover:bg-admin-50 -outline-offset-2">
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold text-lg leading-snug">{form.name}</span>
                  <span className="block text-ink-soft">{answers[form.id] ? 'Đã ghi một phần, bấm để làm tiếp' : form.purpose}</span>
                </span>
                <ChevronRight className="w-5 h-5 shrink-0 text-admin-600" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-ink-soft">
          Cần mẫu khác thì bà con tìm trong <a href={TAB_HASH.procedures} className="font-medium text-admin-700 underline underline-offset-4">Thủ tục và biểu mẫu</a>.
        </p>
      </section>
    </div>
  );
};

const FormSteps: React.FC<{ info?: FormInfo; step?: string }> = ({ info, step }) => {
  const form = FORMS.find((item) => item.id === info?.id);
  const answers = useAnswers(info?.id);
  const question = form?.questions.find((item) => item.id === step);
  const isStarted = Object.keys(answers).length > 0;
  const isOpen = question ? applies(question, answers) : isStarted && (step === REVIEW_STEP || step === RESULT_STEP);

  // Mở lại địa chỉ cũ mà câu đó không còn thuộc trường hợp của bà con, hoặc bản đang ghi đã mất: về trang giới thiệu
  useEffect(() => {
    if (form && step && !isOpen) window.location.replace(formHref(form.id));
  }, [form, step, isOpen]);

  if (!form || !info) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-6 lg:py-10">
        <h1 className="mb-4 text-2xl font-bold leading-tight">Không tìm thấy mẫu đơn này</h1>
        <a href={TAB_HASH.forms} className={buttonPrimary}>Xem các mẫu điền được</a>
      </div>
    );
  }
  if (!step || !isOpen) return <FormIntro form={form} info={info} />;
  if (question) return <QuestionStep key={question.id} form={form} question={question} />;
  return step === REVIEW_STEP ? <ReviewStep form={form} /> : <ResultStep form={form} info={info} />;
};

export const FormsPage: React.FC<{ path: string[] }> = ({ path: [formId, step] }) => {
  const info = FORM_LIST.find(({ id }) => id === formId);

  useEffect(() => {
    if (!info) return;
    const siteTitle = document.title;
    document.title = `Điền đơn: ${info.name} – ${TRUNG_TAM.phuong}`;
    return () => {
      document.title = siteTitle;
    };
  }, [info]);

  // Chốt tờ khai với trợ lý xong thì địa chỉ đổi từ #dien-don/tro-chuyen sang #dien-don/<mẫu>/tro-chuyen mà cuộc trò chuyện vẫn tiếp tục
  if (canFillHere && (formId === TALK_STEP || step === TALK_STEP)) return <TalkPage formId={info?.id} />;
  return formId ? <FormSteps info={info} step={step} /> : <FormList />;
};
