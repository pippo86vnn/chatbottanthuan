import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Hand } from 'lucide-react';
import { CACH_GOI, TRUNG_TAM } from '../lib/trungTam';
import { buttonPrimary, buttonSecondary, Dialog } from './ui';

const IDLE_MS = 90_000;
const COUNTDOWN_SECONDS = 20;
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;

type Mode = 'welcome' | 'active' | 'asking';

/**
 * Chế độ máy đặt tại Trung tâm (?kiosk=1): màn hình chờ, tự xóa nội dung của người trước,
 * và hiện liên kết ra ngoài thành mã QR vì trên kiosk mở trang khác thì không quay lại được.
 */
export const KioskMode: React.FC<{ onReset: () => void }> = ({ onReset }) => {
  const [mode, setMode] = useState<Mode>('welcome');
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [link, setLink] = useState<{ url: string; label: string } | null>(null);
  const lastActivity = useRef(Date.now());

  const finish = () => {
    setLink(null);
    setMode('welcome');
    onReset();
  };
  const keepGoing = () => {
    lastActivity.current = Date.now();
    setMode('active');
  };

  useEffect(() => {
    const onActivity = () => {
      lastActivity.current = Date.now();
    };
    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, onActivity, { passive: true, capture: true }));
    return () => ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, onActivity, { capture: true }));
  }, []);

  useEffect(() => {
    if (mode === 'active') {
      const timer = setInterval(() => {
        // Đang gọi thoại, đang chờ trả lời, đang xem video thì không coi là bỏ máy
        if (document.querySelector('[data-busy]')) lastActivity.current = Date.now();
        else if (Date.now() - lastActivity.current >= IDLE_MS) {
          setCountdown(COUNTDOWN_SECONDS);
          setMode('asking');
        }
      }, 1000);
      return () => clearInterval(timer);
    }
    if (mode === 'asking') {
      const timer = setInterval(() => setCountdown((n) => n - 1), 1000);
      return () => clearInterval(timer);
    }
  }, [mode]);

  useEffect(() => {
    if (mode === 'asking' && countdown <= 0) finish();
  }, [mode, countdown]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element).closest?.<HTMLAnchorElement>('a[href]');
      if (!anchor || anchor.getAttribute('href')!.startsWith('#')) return;
      event.preventDefault();
      setLink({ url: anchor.href, label: anchor.textContent?.trim() || anchor.href });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  if (mode === 'welcome') {
    return (
      <button
        type="button"
        onClick={keepGoing}
        className="fixed inset-0 z-50 w-full flex flex-col items-center justify-center gap-10 p-8 text-center bg-admin-800 text-white"
      >
        <img src={TRUNG_TAM.logo} alt="" className="shrink-0 size-[min(10rem,25vh)] p-2 rounded-full bg-white object-contain" />
        <span>
          <span className="block text-xl text-admin-100">{TRUNG_TAM.ten} {TRUNG_TAM.phuong}</span>
          <span className="block mt-4 text-4xl sm:text-5xl font-bold leading-tight text-balance"><span className="whitespace-nowrap">{CACH_GOI}</span> cần làm thủ tục gì?</span>
          <span className="block mt-4 text-xl text-admin-100 text-balance">Hỏi về khai sinh, kết hôn, xác nhận độc thân, xây nhà, trợ cấp…</span>
        </span>
        <span className="inline-flex items-center gap-3 min-h-16 px-8 rounded-full bg-gold text-ink text-2xl font-bold">
          <Hand className="w-8 h-8" aria-hidden="true" /> Chạm để bắt đầu
        </span>
      </button>
    );
  }

  return (
    <>
      {link && (
        <Dialog title={link.url.startsWith('tel:') ? 'Quét mã để gọi' : 'Quét mã để mở trên điện thoại'} onClose={() => setLink(null)} width="max-w-md">
          <div className="flex flex-col items-center gap-4 text-center">
            <p className="font-semibold text-lg wrap-anywhere">{link.label}</p>
            <div className="p-4 bg-white border border-line rounded-xl">
              <QRCodeSVG value={link.url} size={256} className="w-64 h-64 max-w-full" title="Mã QR" />
            </div>
            <p className="text-ink-soft">
              {link.url.startsWith('tel:')
                ? `Mở máy ảnh trên điện thoại rồi quét mã, hoặc bấm số ${TRUNG_TAM.hotline}.`
                : 'Mở máy ảnh hoặc Zalo trên điện thoại rồi quét mã này.'}
            </p>
            <button type="button" onClick={() => setLink(null)} className={buttonPrimary}>Xong</button>
          </div>
        </Dialog>
      )}
      {mode === 'asking' && (
        <Dialog title={`${CACH_GOI} còn cần hỗ trợ không?`} onClose={keepGoing} width="max-w-md">
          <p className="mb-5">Máy sẽ xóa nội dung vừa hỏi và quay về màn hình chờ sau <strong className="tabular-nums">{Math.max(0, countdown)}</strong> giây.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={keepGoing} className={buttonPrimary}>Tôi còn hỏi tiếp</button>
            <button type="button" onClick={finish} className={buttonSecondary}>Kết thúc</button>
          </div>
        </Dialog>
      )}
    </>
  );
};
