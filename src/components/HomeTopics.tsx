import React from 'react';
import { Baby, FileCheck, Flower2, Gem, Hammer, HandHeart, LandPlot, Store } from 'lucide-react';
import { fieldHref, procedureHref } from '../hooks/useHashRoute';

interface Topic {
  label: string;
  icon: React.ElementType;
  /** Mở thẳng phiếu hoặc nhóm thủ tục: hiện ngay, không tốn lượt gọi AI */
  href?: string;
  /** Việc chưa có trong dữ liệu của Trung tâm thì hỏi trợ lý */
  question?: string;
}

const TOPICS: Topic[] = [
  { label: 'Đăng ký khai sinh', icon: Baby, href: procedureHref('1.001.193') },
  { label: 'Đăng ký kết hôn', icon: Gem, href: procedureHref('1.000.894') },
  { label: 'Đăng ký khai tử', icon: Flower2, href: procedureHref('1.000.656') },
  { label: 'Chứng thực bản sao', icon: FileCheck, question: 'Chứng thực bản sao cần giấy tờ gì?' },
  { label: 'Hộ kinh doanh', icon: Store, href: fieldHref('Kinh doanh') },
  { label: 'Nhà đất, sổ hồng', icon: LandPlot, href: fieldHref('Đất đai & Môi trường') },
  { label: 'Xây, sửa nhà', icon: Hammer, href: fieldHref('Xây dựng & Đô thị') },
  { label: 'Trợ cấp, bảo hiểm', icon: HandHeart, href: fieldHref('Lao động & Thương binh Xã hội') },
];

const tile =
  'flex flex-col items-start gap-2 h-full w-full min-h-24 p-3.5 text-left font-semibold leading-snug bg-white border border-line rounded-xl hover:border-admin-700';

export const HomeTopics: React.FC<{ onAsk: (question: string) => void }> = ({ onAsk }) => (
  <section>
    <h2 className="font-semibold text-lg mb-3">Việc thường làm</h2>
    <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      {TOPICS.map(({ label, icon: Icon, href, question }) => {
        const content = (
          <>
            <Icon className="w-6 h-6 text-admin-700" aria-hidden="true" />
            {label}
          </>
        );
        return (
          <li key={label}>
            {href ? (
              <a href={href} className={tile}>{content}</a>
            ) : (
              <button type="button" onClick={() => onAsk(question!)} className={tile}>{content}</button>
            )}
          </li>
        );
      })}
    </ul>
  </section>
);
