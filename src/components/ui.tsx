import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

const buttonBase =
  'inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2 rounded-lg border font-semibold leading-snug text-center disabled:opacity-60';
export const buttonPrimary = `${buttonBase} bg-admin-700 border-admin-700 text-white hover:bg-admin-800`;
export const buttonSecondary = `${buttonBase} bg-white border-admin-500 text-admin-700 hover:bg-admin-50 hover:border-admin-700`;
export const buttonDanger = `${buttonBase} bg-alert border-alert text-white hover:bg-red-900`;

export const iconButton = 'grid place-items-center min-w-11 min-h-11 rounded-lg shrink-0 text-admin-700 hover:bg-admin-50';
export const card = 'bg-white border border-line rounded-xl';
/** Ô danh mục (việc thường làm, lĩnh vực) */
export const tile = 'bg-paper rounded-lg hover:bg-admin-50 active:bg-admin-100';
/** Tiêu đề từng nhóm trên trang người dân: chữ cam đất, gạch chân dày */
export const sectionTitle = 'mb-3 pb-2 border-b-[3px] border-admin-500 font-semibold text-lg leading-snug text-admin-700';

interface DialogProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Bề rộng tối đa, vd 'max-w-lg' */
  width?: string;
  /** Hỏi lại trước khi đóng bằng phím Esc hoặc bấm ra ngoài, để không mất nội dung đang nhập */
  confirmClose?: () => boolean;
}

/** Cửa sổ nổi dùng thẻ <dialog> có sẵn của trình duyệt: tự giữ tiêu điểm bên trong, tự chặn phần phía sau. */
export const Dialog: React.FC<DialogProps> = ({ title, onClose, children, width = 'max-w-lg', confirmClose }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  const tryClose = () => {
    if (!confirmClose || confirmClose()) onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        tryClose();
      }}
      onClose={() => {
        // Trình duyệt tự đóng mà không hỏi (nút Quay lại của Android, bấm Esc hai lần liền)
        if (confirmClose && !confirmClose()) ref.current?.showModal();
        else onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) tryClose();
      }}
      className={`m-auto w-[calc(100%-1.5rem)] ${width} max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl bg-white text-ink backdrop:bg-ink/60`}
    >
      <div className="sticky top-0 z-10 flex items-center gap-3 bg-white border-b border-line pl-5 pr-2 py-2">
        <h2 id={titleId} className="flex-1 min-w-0 py-1 font-semibold text-lg leading-snug">{title}</h2>
        <button type="button" onClick={tryClose} aria-label="Đóng" className={iconButton}>
          <X className="w-6 h-6" aria-hidden="true" />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
};
