/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { resetSession } from './config';
import { ChatAssistant, ChatHandle } from './components/ChatAssistant';
import { ContactPage, Footer } from './components/ContactInfo';
import { Header } from './components/Header';
import { BottomNav } from './components/Navigation';
import { TAB_HASH, useHashRoute } from './hooks/useHashRoute';
import { clearChecklist } from './lib/checklist';
import { isKiosk } from './lib/kiosk';
import { ProceduresPage } from './pages/ProceduresPage';

// Người dân không phải tải phần của cán bộ và của kiosk
const AdminPanel = lazy(() => import('./pages/AdminPanel').then((module) => ({ default: module.AdminPanel })));
const KioskMode = lazy(() => import('./components/KioskMode').then((module) => ({ default: module.KioskMode })));

const KIOSK_REFRESH_MS = 12 * 60 * 60 * 1000;

/** Khung cuộn của từng trang. Bấm Quay lại thì về đúng chỗ đang đọc, mở trang mới thì về đầu trang. */
const PageScroll: React.FC<{ routeKey: string; children: React.ReactNode }> = ({ routeKey, children }) => {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    ref.current!.scrollTop = window.history.state?.scroll ?? 0;
  }, [routeKey]);

  return (
    <div
      ref={ref}
      className="relative flex-1 min-h-0 overflow-y-auto"
      onClickCapture={(event) => {
        // Sắp sang trang khác: ghi lại chỗ đang đọc vào lịch sử của trang này
        if ((event.target as Element).closest('a[href^="#"]')) {
          window.history.replaceState({ ...window.history.state, scroll: ref.current!.scrollTop }, '');
        }
      }}
    >
      {children}
    </div>
  );
};

const Shell: React.FC = () => {
  const { tab, path } = useHashRoute();
  const chat = useRef<ChatHandle>(null);
  const isAdmin = tab === 'admin';

  const openChat = (action: (handle: ChatHandle) => void) => {
    if (chat.current) action(chat.current);
    window.location.hash = TAB_HASH.chat;
  };

  return (
    <div className="h-dvh flex flex-col bg-white text-ink overflow-hidden">
      {!isAdmin && <Header activeTab={tab} />}

      <main className="flex-1 min-h-0 flex flex-col">
        {/* Luôn giữ khung chat trong trang (chỉ ẩn đi) để không mất hội thoại khi xem mục khác */}
        <ChatAssistant ref={chat} isVisible={tab === 'chat'} />

        {(tab === 'procedures' || tab === 'contact') && (
          <PageScroll routeKey={[tab, ...path].join('/')}>
            {tab === 'procedures' && (
              <ProceduresPage
                path={path}
                onAsk={(question) => openChat((handle) => handle.ask(question))}
                onAskAbout={(slip) => openChat((handle) => handle.showSlip(slip))}
              />
            )}
            {tab === 'contact' && <ContactPage />}
          </PageScroll>
        )}

        {isAdmin && (
          <Suspense fallback={<p role="status" className="p-6 text-ink-soft">Đang mở trang Quản trị…</p>}>
            <AdminPanel path={path} />
          </Suspense>
        )}
      </main>

      {!isAdmin && <BottomNav activeTab={tab} />}
      {!isAdmin && <Footer />}
    </div>
  );
};

export default function App() {
  const [visitor, setVisitor] = useState(0); // kiosk: mỗi người dùng một lượt, đổi key là xóa sạch nội dung cũ

  const startNextVisitor = () => {
    resetSession();
    clearChecklist();
    window.location.replace(TAB_HASH.chat);
    setVisitor((n) => n + 1);
    // Kiosk mở trang nhiều ngày liền: giữa hai lượt, nếu trang đã cũ thì tải lại để nhận bản cập nhật
    if (performance.now() > KIOSK_REFRESH_MS) {
      fetch('/', { method: 'HEAD', cache: 'no-store' }).then((res) => res.ok && window.location.reload()).catch(() => {});
    }
  };

  return (
    <>
      <Shell key={visitor} />
      {isKiosk && (
        <Suspense fallback={null}>
          <KioskMode onReset={startNextVisitor} />
        </Suspense>
      )}
    </>
  );
}
