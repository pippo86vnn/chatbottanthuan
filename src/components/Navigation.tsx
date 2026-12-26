import React from 'react';
import { FileText, MessageSquareText, PenLine, Phone } from 'lucide-react';
import { TabType } from '../types';
import { TAB_HASH } from '../hooks/useHashRoute';

const NAV_ITEMS: { tab: TabType; label: string; shortLabel: string; icon: React.ElementType }[] = [
  { tab: 'chat', label: 'Hỏi trợ lý', shortLabel: 'Hỏi trợ lý', icon: MessageSquareText },
  { tab: 'procedures', label: 'Thủ tục và biểu mẫu', shortLabel: 'Thủ tục', icon: FileText },
  { tab: 'forms', label: 'Điền đơn', shortLabel: 'Điền đơn', icon: PenLine },
  { tab: 'contact', label: 'Liên hệ', shortLabel: 'Liên hệ', icon: Phone },
];

interface NavigationProps {
  activeTab: TabType;
}

// Máy tính: nằm trong đầu trang
export const TopNav: React.FC<NavigationProps> = ({ activeTab }) => (
  <nav aria-label="Điều hướng chính" className="hidden lg:flex items-center gap-1">
    {NAV_ITEMS.map(({ tab, label }) => (
      <a
        key={tab}
        href={TAB_HASH[tab]}
        aria-current={activeTab === tab ? 'page' : undefined}
        className="flex items-center min-h-11 px-3.5 rounded-lg font-medium text-ink hover:bg-admin-50 aria-[current=page]:bg-admin-700 aria-[current=page]:text-white aria-[current=page]:font-semibold"
      >
        {label}
      </a>
    ))}
  </nav>
);

// Điện thoại, máy tính bảng, kiosk dọc: thanh cố định dưới cùng.
// Cỡ chữ chặn theo bề ngang màn hình: điện thoại nhỏ bật A+ thì bốn mục vẫn nằm trên một dòng.
export const BottomNav: React.FC<NavigationProps> = ({ activeTab }) => (
  <nav
    aria-label="Điều hướng chính"
    className="lg:hidden shrink-0 grid grid-cols-4 bg-paper border-t border-line pb-[env(safe-area-inset-bottom)]"
  >
    {NAV_ITEMS.map(({ tab, shortLabel, icon: Icon }) => (
      <a
        key={tab}
        href={TAB_HASH[tab]}
        aria-current={activeTab === tab ? 'page' : undefined}
        className="flex flex-col items-center justify-center gap-0.5 min-h-14 py-1.5 text-[min(0.875rem,4.4vw)] leading-snug font-medium text-ink -outline-offset-2 aria-[current=page]:bg-admin-700 aria-[current=page]:text-white aria-[current=page]:font-bold aria-[current=page]:[--focus-ring:#fff]"
      >
        <Icon className="w-5 h-5" aria-hidden="true" />
        {shortLabel}
      </a>
    ))}
  </nav>
);
