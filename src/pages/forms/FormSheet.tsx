import React from 'react';
import { TriangleAlert } from 'lucide-react';
import { card, sectionTitle } from '../../components/ui';
import { cardWarningFor, missingQuestions, summaryOf } from '../../lib/forms/engine';
import { Answers, FormDef, Question } from '../../lib/forms/types';

const personOf = (question: Question) => question.id.split('-')[0];
/** Mã phần tử của một dòng, để cuộn tới chỗ vừa ghi */
export const rowId = (questionId: string) => `muc-${questionId}`;

interface FormSheetProps {
  form: FormDef;
  answers: Answers;
  /** Đang hỏi dở: chỉ hiện những mục đã ghi */
  isPartial?: boolean;
  /** Các mục vừa ghi xong, tô nền cho dễ thấy */
  newest?: string[];
  onEdit: (question: Question) => void;
  /** Bà con muốn ghi thêm mục không bắt buộc của một người */
  onWriteMore: (changes: Answers) => void;
}

/** Tờ khai theo từng phần, mỗi mục một dòng, bấm vào là sửa. Dùng ở trang xem lại và trong lúc trò chuyện. */
export const FormSheet: React.FC<FormSheetProps> = ({ form, answers, isPartial, newest = [], onEdit, onWriteMore }) => {
  const missing = isPartial ? [] : missingQuestions(form, answers);
  const titleOf = (question: Question) => form.groups.find((group) => group.id === question.group)!.title;
  const sections = summaryOf(form, answers).map((section) => (isPartial ? { ...section, rows: section.rows.filter(({ question }) => question.id in answers), extras: [] } : section));

  return (
    <>
      {missing.length > 0 && (
        <section className="mb-8 p-4 sm:p-5 rounded-xl bg-gold/25">
          <h2 className="flex gap-2.5 font-semibold text-lg">
            <TriangleAlert className="w-6 h-6 mt-0.5 shrink-0" aria-hidden="true" /> Còn {missing.length} mục chưa ghi
          </h2>
          <p className="mt-1">Bà con ghi nốt ở đây, hoặc in ra rồi viết tay vào chỗ chấm.</p>
          <ul className="mt-2">
            {missing.map((question) => (
              <li key={question.id}>
                <button type="button" onClick={() => onEdit(question)} className="min-h-11 font-medium text-left underline underline-offset-4">
                  {titleOf(question)}: {question.label.toLocaleLowerCase('vi')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className={isPartial ? 'space-y-5' : 'space-y-8'}>
        {sections.filter(({ rows }) => !isPartial || rows.length > 0).map(({ group, sameAs, rows, extras }) => (
          <section key={group.id}>
            <h2 className={sectionTitle}>{group.title}</h2>
            {sameAs && <p className="text-ink-soft">Lấy theo phần “{sameAs}”.</p>}
            {rows.length > 0 && (
              <ul className={`${card} divide-y divide-line overflow-hidden`}>
                {rows.map(({ question, value }) => {
                  const warning = cardWarningFor(question, value, answers);
                  return (
                    <li key={question.id} id={rowId(question.id)}>
                      <button
                        type="button"
                        onClick={() => onEdit(question)}
                        className={`w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-admin-50 -outline-offset-2 ${newest.includes(question.id) ? 'bg-gold/25' : ''}`}
                      >
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm text-ink-soft">{question.label}</span>
                          {value ? <span className="block font-semibold wrap-anywhere">{value}</span> : <span className="block text-ink-soft">Để trống</span>}
                          {warning && <span className="block mt-1 font-medium text-alert">{warning}</span>}
                        </span>
                        <span className="shrink-0 font-medium text-admin-700 underline underline-offset-4">Sửa</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {extras.length > 0 && (
              <p className="mt-2 text-ink-soft">
                Đã có số căn cước nên không cần ghi {extras.map((question) => question.label.toLocaleLowerCase('vi')).join(', ')}.{' '}
                <button type="button" onClick={() => onWriteMore({ [`${personOf(extras[0])}-ghi-them`]: 'co' })} className="min-h-11 font-medium text-admin-700 underline underline-offset-4">
                  Vẫn ghi thêm
                </button>
              </p>
            )}
          </section>
        ))}
      </div>
    </>
  );
};
