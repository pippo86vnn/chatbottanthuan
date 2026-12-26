import React from 'react';
import { ChevronRight, PenLine } from 'lucide-react';
import { TAB_HASH } from '../hooks/useHashRoute';

/** Lối vào mục Điền đơn, đặt ở trang chủ và trang Thủ tục. */
export const FormFillBanner: React.FC = () => (
  <a href={TAB_HASH.forms} className="flex items-center gap-3.5 min-h-16 px-4 py-3.5 rounded-xl border-2 border-admin-500 bg-admin-50 hover:bg-admin-100">
    <PenLine className="w-7 h-7 shrink-0 text-jade" aria-hidden="true" />
    <span className="flex-1 min-w-0">
      <span className="block font-semibold text-lg leading-snug">Điền đơn giúp bà con</span>
      <span className="block leading-snug">Khai sinh, kết hôn, xác nhận hôn nhân, xây nhà. Bà con trả lời từng câu, tôi điền vào mẫu.</span>
    </span>
    <ChevronRight className="w-5 h-5 shrink-0 text-admin-600" aria-hidden="true" />
  </a>
);
