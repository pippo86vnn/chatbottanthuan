import React from 'react';
import { TabType } from '../types';
import { useFontScale } from '../hooks/useFontScale';
import { TAB_HASH } from '../hooks/useHashRoute';
import { TRUNG_TAM } from '../lib/trungTam';
import { TopNav } from './Navigation';

interface HeaderProps {
  activeTab: TabType;
}

// Cỡ chữ trong đầu trang tính bằng px để không chiếm thêm chỗ khi người dùng phóng chữ
export const Header: React.FC<HeaderProps> = ({ activeTab }) => {
  const { isLargest, changeSize } = useFontScale();

  return (
    <header className="shrink-0 bg-white border-b border-line">
      <div className="flex items-center gap-2.5 lg:gap-3 px-4 lg:px-6 py-2">
        <a href={TAB_HASH.chat} className="flex items-center gap-2.5 lg:gap-3 flex-1 min-w-0 min-h-[44px] rounded-lg text-admin-800">
          <img src={TRUNG_TAM.logo} alt="" className="w-[42px] h-[42px] object-contain shrink-0" />
          <span className="min-w-0">
            {/* 3.4vw: vừa một dòng trên điện thoại từ 360px, máy nhỏ hơn thì xuống dòng chứ không thu chữ nhỏ thêm */}
            <span className="block text-[clamp(12px,3.4vw,15px)] leading-[1.35] font-semibold text-balance">{TRUNG_TAM.ten}</span>
            <span className="block text-[17px] leading-[1.3] font-bold">{TRUNG_TAM.troLy}</span>
          </span>
        </a>

        <TopNav activeTab={activeTab} />

        <button
          type="button"
          onClick={changeSize}
          aria-label={isLargest ? 'Chữ về cỡ thường' : 'Chữ to hơn'}
          title={isLargest ? 'Chữ về cỡ thường' : 'Chữ to hơn'}
          className="w-[44px] h-[44px] shrink-0 rounded-lg border border-admin-500 text-[18px] font-semibold text-admin-700 hover:bg-admin-50"
        >
          {isLargest ? 'A−' : 'A+'}
        </button>
      </div>
    </header>
  );
};
