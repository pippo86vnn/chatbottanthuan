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
  const { canDecrease, canIncrease, decrease, increase } = useFontScale();

  return (
    <header className="shrink-0 bg-white border-b border-line">
      <div className="flex items-center gap-3 px-4 lg:px-6 py-2">
        <a href={TAB_HASH.chat} className="flex items-center gap-3 flex-1 min-w-0 min-h-[44px] rounded-lg">
          <img src={TRUNG_TAM.logo} alt="" className="w-[42px] h-[42px] object-contain shrink-0" />
          <span className="min-w-0">
            <span className="block text-[15px] leading-[1.25] font-bold text-admin-800">{TRUNG_TAM.ten}</span>
            <span className="block text-[13px] leading-[1.4] text-admin-800">{TRUNG_TAM.phuong}</span>
          </span>
        </a>

        <TopNav activeTab={activeTab} />

        <div role="group" aria-label="Cỡ chữ" className="flex shrink-0 rounded-lg border border-admin-500 overflow-hidden text-admin-700">
          <button
            type="button"
            onClick={decrease}
            aria-label="Chữ nhỏ hơn"
            aria-disabled={!canDecrease}
            className="w-[44px] h-[44px] text-[15px] font-semibold hover:bg-admin-50 aria-disabled:text-gray-400 -outline-offset-2"
          >
            A
          </button>
          <button
            type="button"
            onClick={increase}
            aria-label="Chữ to hơn"
            aria-disabled={!canIncrease}
            className="w-[44px] h-[44px] text-[18px] font-semibold border-l border-admin-500 hover:bg-admin-50 aria-disabled:text-gray-400 -outline-offset-2"
          >
            A+
          </button>
        </div>
      </div>
    </header>
  );
};
