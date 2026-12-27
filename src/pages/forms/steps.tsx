import React from 'react';
import { AudioLines, ChevronLeft, X } from 'lucide-react';
import { formHref, TALK_STEP } from '../../hooks/useHashRoute';
import { canTalk, prepareAudio } from '../../lib/liveSession';

/** Sang bước khác. Bước đó nằm ngay trước thì quay lại đúng nghĩa, để nút Quay lại của điện thoại không đi lòng vòng. */
export function goToStep(formId: string, step?: string) {
  const target = formHref(formId, step);
  if (window.history.state?.from === target) {
    // Trình duyệt nhảy qua những trang mà bà con không chạm vào màn hình: lùi quá thì mở lại đúng chỗ
    window.addEventListener('popstate', () => {
      if (window.location.hash !== target) window.location.hash = target;
    }, { once: true });
    window.history.back();
    return;
  }
  const from = window.location.hash;
  window.location.hash = target;
  window.history.replaceState({ ...window.history.state, from }, '');
}

/** Mở màn hình trò chuyện và nối máy luôn: phải gọi ngay trong cú bấm. Chưa biết tờ khai nào thì trợ lý hỏi. */
export function startTalking(formId?: string) {
  prepareAudio();
  if (formId) goToStep(formId, TALK_STEP);
  else goToStep(TALK_STEP);
}

interface StepLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  formId: string;
  step?: string;
}

export const StepLink: React.FC<StepLinkProps> = ({ formId, step, children, ...props }) => (
  <a
    {...props}
    href={formHref(formId, step)}
    onClick={(event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return; // mở thẻ mới
      event.preventDefault();
      goToStep(formId, step);
    }}
  >
    {children}
  </a>
);

/** Đang tự gõ mà muốn nói: những mục đã ghi vẫn giữ nguyên. */
export const TalkInstead: React.FC<{ formId: string }> = ({ formId }) =>
  canTalk && (
    <button type="button" onClick={() => startTalking(formId)} className="mt-4 inline-flex items-center gap-2 min-h-11 font-medium text-admin-700 underline underline-offset-4">
      <AudioLines className="w-5 h-5 shrink-0" aria-hidden="true" /> Chuyển sang trò chuyện
    </button>
  );

interface StepBarProps {
  formId: string;
  /** Bước trước; bỏ trống là trang giới thiệu */
  previous?: string;
  previousLabel: string;
  /** Phần đã làm xong, từ 0 đến 1 */
  progress: number;
}

export const ProgressBar: React.FC<{ value: number }> = ({ value }) => (
  <div className="h-1.5 bg-admin-100" aria-hidden="true">
    <div className="h-full bg-admin-500 transition-[width] duration-300" style={{ width: `${Math.round(value * 100)}%` }} />
  </div>
);

const barLink = 'inline-flex items-center gap-1 min-h-12 px-2 rounded-lg font-semibold text-admin-700 hover:bg-admin-50';

/** Thanh trên cùng khi đang điền: trên điện thoại thay cho đầu trang và thanh mục, để chừa chỗ cho bàn phím. */
export const StepBar: React.FC<StepBarProps> = ({ formId, previous, previousLabel, progress }) => (
  <div className="sticky top-0 z-10 bg-white">
    <div className="max-w-2xl mx-auto px-2 flex justify-between">
      <StepLink formId={formId} step={previous} className={barLink}>
        <ChevronLeft className="w-6 h-6" aria-hidden="true" /> {previousLabel}
      </StepLink>
      <StepLink formId={formId} className={barLink}>
        Thoát <X className="w-5 h-5" aria-hidden="true" />
      </StepLink>
    </div>
    <ProgressBar value={progress} />
  </div>
);
