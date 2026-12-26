import React from 'react';
import { MapPin, MessageCircle, Phone } from 'lucide-react';
import { TAB_HASH } from '../hooks/useHashRoute';
import { isKiosk } from '../lib/kiosk';
import { LINK_CHI_DUONG, TRUNG_TAM } from '../lib/trungTam';
import { buttonPrimary, buttonSecondary, card } from './ui';

export const ContactCard: React.FC<{ title?: string }> = ({ title }) => (
  <section className={`${card} overflow-hidden`}>
    {title && <h2 className="px-5 py-2.5 bg-ink/10 font-semibold text-lg">{title}</h2>}
    <dl className="px-5 pt-5 space-y-3">
      {[
        ['Địa chỉ', TRUNG_TAM.diaChi],
        ['Giờ làm việc', TRUNG_TAM.gioLamViec],
        ['Hotline', TRUNG_TAM.hotline],
      ].map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-ink-soft">{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
    <div className="flex flex-wrap gap-2 p-5">
      <a href={TRUNG_TAM.hotlineTel} className={buttonPrimary}>
        <Phone className="w-5 h-5" aria-hidden="true" /> Gọi hotline
      </a>
      <a href={TRUNG_TAM.zalo} target="_blank" rel="noopener noreferrer" className={buttonSecondary}>
        <MessageCircle className="w-5 h-5" aria-hidden="true" /> Nhắn Zalo
      </a>
      <a href={LINK_CHI_DUONG} target="_blank" rel="noopener noreferrer" className={buttonSecondary}>
        <MapPin className="w-5 h-5" aria-hidden="true" /> Chỉ đường
      </a>
    </div>
  </section>
);

/** Dải tên Trung tâm ở đáy trang trên máy tính; điện thoại đã có thanh mục ở chỗ này. */
export const Footer: React.FC = () => (
  <footer className="hidden lg:block shrink-0 px-6 py-2.5 bg-admin-800 text-white text-center font-semibold">
    {TRUNG_TAM.ten} {TRUNG_TAM.phuong}. Hotline: {TRUNG_TAM.hotline}
  </footer>
);

export const ContactPage: React.FC = () => (
  <div className="max-w-2xl mx-auto px-4 py-6 lg:py-10">
    <h1 className="text-2xl sm:text-3xl font-bold leading-tight">Gặp cán bộ Trung tâm</h1>
    <p className="text-ink-soft mt-1.5 mb-5">Gọi hotline trong giờ làm việc, hoặc nhắn Zalo cho Trung tâm.</p>
    <ContactCard />
    {!isKiosk && (
      <p className="mt-8 text-sm text-ink-soft">
        <a href={TAB_HASH.admin} className="inline-flex items-center min-h-11 underline underline-offset-4 hover:text-admin-800">
          Dành cho cán bộ: đăng nhập Quản trị
        </a>
      </p>
    )}
  </div>
);
