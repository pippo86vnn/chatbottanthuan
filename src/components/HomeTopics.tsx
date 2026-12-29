import React from 'react';
import { Baby, Gem, Hammer, HandHeart, Store, UserCheck } from 'lucide-react';
import { procedureHref } from '../hooks/useHashRoute';
import { sectionTitle, tile } from './ui';

// Mỗi ô mở thẳng phiếu của một thủ tục: hiện ngay, không tốn lượt gọi AI. Tên ô phải đúng với thủ tục mà ô mở ra.
const TOPICS: { label: string; icon: React.ElementType; code: string }[] = [
  { label: 'Đăng ký khai sinh', icon: Baby, code: '1.001.193' },
  { label: 'Đăng ký kết hôn', icon: Gem, code: '1.000.894' },
  { label: 'Xác nhận độc thân', icon: UserCheck, code: '1.004.873' },
  { label: 'Giấy phép xây dựng', icon: Hammer, code: '1.013.225' },
  { label: 'Đăng ký hộ kinh doanh', icon: Store, code: '1.001.612' },
  { label: 'Trợ cấp người cao tuổi', icon: HandHeart, code: '1.111.113' },
];

export const HomeTopics: React.FC = () => (
  <section>
    <h2 className={sectionTitle}>Việc thường làm</h2>
    <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
      {TOPICS.map(({ label, icon: Icon, code }) => (
        <li key={code}>
          <a href={procedureHref(code)} className={`${tile} flex flex-col items-start gap-2 h-full min-h-24 p-3.5 font-semibold leading-snug`}>
            <Icon className="w-7 h-7 text-jade" aria-hidden="true" />
            {label}
          </a>
        </li>
      ))}
    </ul>
  </section>
);
