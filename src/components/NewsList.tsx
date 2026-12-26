import React from 'react';
import { cached, useCached } from '../lib/procedureData';
import { supabase } from '../lib/supabase';
import { sectionTitle } from './ui';

export interface NewsItem {
  id: number;
  tieu_de?: string | null;
  noi_dung?: string | null;
  ngay_dang?: string | null;
  hien_thi_ticker?: boolean | null; // "Hiện trên trang chủ" trong trang Quản trị
  link_ngoai?: string | null;
}

const MAX_ITEMS = 3;

/** Các tin hiện trên trang chủ: tin mới nhất trong số tin được bật "Hiện trên trang chủ". */
export const homeNews = <T extends NewsItem>(items: T[]): T[] =>
  items
    .filter((item) => item.hien_thi_ticker !== false && (item.tieu_de || item.noi_dung))
    .sort((a, b) => (b.ngay_dang ?? '').localeCompare(a.ngay_dang ?? ''))
    .slice(0, MAX_ITEMS);

const newsData = cached<NewsItem[]>(async () => {
  const { data, error } = await supabase
    .from('tin_tuc')
    .select('id, tieu_de, noi_dung, ngay_dang, hien_thi_ticker, link_ngoai')
    .order('ngay_dang', { ascending: false, nullsFirst: false })
    .limit(20);
  if (error) throw error;
  return homeNews(data as NewsItem[]);
});

function formatDate(value?: string | null): string | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : null;
}

// Tin đứng yên, đọc được. Không có tin hoặc tải lỗi thì không chiếm chỗ.
export const NewsList: React.FC = () => {
  const { data: news } = useCached(newsData);
  if (!news || news.length === 0) return null;

  return (
    <section>
      <h2 className={sectionTitle}>Thông báo của Trung tâm</h2>
      <ul className="divide-y divide-line border-b border-line">
        {news.map((item) => {
          const title = item.tieu_de || item.noi_dung;
          const date = formatDate(item.ngay_dang);
          const link = item.link_ngoai?.trim();
          return (
            <li key={item.id} className="py-1.5">
              {link && /^https?:\/\//i.test(link) ? (
                <a href={link} target="_blank" rel="noopener noreferrer" className="block py-2.5 font-medium text-admin-700 underline underline-offset-4">
                  {title}
                </a>
              ) : (
                <p className="font-medium line-clamp-3">{title}</p>
              )}
              {date && <p className="text-sm text-ink-soft mt-0.5">{date}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
