import React, { useEffect, useRef } from 'react';
import { CircleQuestionMark, ExternalLink, FileDown, FileText, LayoutDashboard, LogOut, Megaphone, MessagesSquare, SquarePlay, UsersRound } from 'lucide-react';
import { adminHref, TAB_HASH } from '../../hooks/useHashRoute';
import { TRUNG_TAM } from '../../lib/trungTam';
import { AccountsAdmin } from './AccountsAdmin';
import { ChatLogsAdmin } from './ChatLogsAdmin';
import { DashboardAdmin } from './DashboardAdmin';
import { FaqAdmin } from './FaqAdmin';
import { FormsAdmin } from './FormsAdmin';
import { NewsAdmin } from './NewsAdmin';
import { ProceduresAdmin } from './ProceduresAdmin';
import { ROLES, useRole } from './role';
import { VideosAdmin } from './VideosAdmin';

// Địa chỉ mỗi mục: #quan-tri/<id>, phần sau nữa (vd /can-bo-sung) truyền vào trang qua `view`
const SECTIONS: { id: string; label: string; icon: React.ElementType; Page: React.FC<{ view?: string }>; adminOnly?: boolean }[] = [
  { id: 'tong-quan', label: 'Tổng quan', icon: LayoutDashboard, Page: DashboardAdmin },
  { id: 'nhat-ky', label: 'Nhật ký hỏi đáp', icon: MessagesSquare, Page: ChatLogsAdmin, adminOnly: true },
  { id: 'thu-tuc', label: 'Thủ tục', icon: FileText, Page: ProceduresAdmin },
  { id: 'bieu-mau', label: 'Biểu mẫu', icon: FileDown, Page: FormsAdmin },
  { id: 'video', label: 'Video hướng dẫn', icon: SquarePlay, Page: VideosAdmin },
  { id: 'cau-hoi', label: 'Câu hỏi thường gặp', icon: CircleQuestionMark, Page: FaqAdmin },
  { id: 'thong-bao', label: 'Thông báo', icon: Megaphone, Page: NewsAdmin },
  { id: 'tai-khoan', label: 'Tài khoản', icon: UsersRound, Page: AccountsAdmin, adminOnly: true },
];

const headerAction = 'inline-flex items-center justify-center gap-2 min-w-11 min-h-11 px-2.5 rounded-lg font-medium text-admin-700 hover:bg-admin-50';

export const AdminLayout: React.FC<{ path: string[]; onLogout: () => void }> = ({ path, onLogout }) => {
  const { role, isAdmin } = useRole();
  const sections = SECTIONS.filter(({ adminOnly }) => isAdmin || !adminOnly);
  const section = sections.find(({ id }) => id === path[0]) ?? sections[0];
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    // Điện thoại: thanh mục cuộn ngang, đưa mục đang mở vào giữa
    const nav = navRef.current!;
    const current = nav.querySelector<HTMLElement>('[aria-current]')!;
    nav.scrollLeft = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
  }, [section]);

  return (
    <>
      <header className="shrink-0 flex items-center gap-1 pl-4 pr-2 lg:px-6 py-2 bg-white border-b border-line">
        <a href={adminHref(SECTIONS[0].id)} className="flex items-center gap-3 flex-1 min-w-0 min-h-[44px] rounded-lg">
          <img src={TRUNG_TAM.logo} alt="" className="w-[42px] h-[42px] object-contain shrink-0" />
          <span className="min-w-0">
            <span className="block text-[15px] leading-[1.25] font-bold text-admin-800">Quản trị trợ lý AI</span>
            <span className="block text-[13px] leading-[1.4] text-admin-800">{ROLES[role].label}, {TRUNG_TAM.phuong}</span>
          </span>
        </a>
        <a href={TAB_HASH.chat} aria-label="Xem trang người dân" className={headerAction}>
          <ExternalLink className="w-5 h-5" aria-hidden="true" /> <span className="hidden sm:inline">Trang người dân</span>
        </a>
        <button type="button" onClick={onLogout} aria-label="Đăng xuất" className={headerAction}>
          <LogOut className="w-5 h-5" aria-hidden="true" /> <span className="hidden sm:inline">Đăng xuất</span>
        </button>
      </header>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <nav
          ref={navRef}
          aria-label="Các mục quản trị"
          className="relative shrink-0 flex lg:flex-col gap-1 px-2 py-1.5 lg:w-64 lg:p-3 overflow-x-auto lg:overflow-y-auto bg-white border-b lg:border-b-0 lg:border-r border-line"
        >
          {sections.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={adminHref(id)}
              aria-current={id === section.id ? 'page' : undefined}
              className="flex items-center gap-2.5 min-h-11 px-3 rounded-lg shrink-0 whitespace-nowrap font-medium -outline-offset-2 hover:bg-admin-50 aria-[current=page]:bg-admin-700 aria-[current=page]:text-white aria-[current=page]:font-semibold aria-[current=page]:[--focus-ring:#fff]"
            >
              <Icon className="w-5 h-5 shrink-0" aria-hidden="true" /> {label}
            </a>
          ))}
        </nav>

        {/* Đổi key theo mục để sang mục khác thì về đầu trang */}
        <div key={section.id} className="relative flex-1 min-w-0 min-h-0 overflow-y-auto bg-paper">
          <div className="max-w-6xl px-4 py-5 lg:p-8">
            <section.Page view={path[1]} />
          </div>
        </div>
      </div>
    </>
  );
};
