import React, { useEffect, useRef, useState } from 'react';
import type { AuthError, Session } from '@supabase/supabase-js';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { buttonPrimary, card } from '../components/ui';
import { TAB_HASH } from '../hooks/useHashRoute';
import { supabase } from '../lib/supabase';
import { TRUNG_TAM } from '../lib/trungTam';
import { AdminLayout } from './admin/AdminLayout';
import { Field, inputClass, LoadState, Notice } from './admin/adminUi';
import { explainError } from './admin/explainError';
import { AdminRole, isAdminRole, RoleContext } from './admin/role';

function explainLoginError(error: AuthError): string {
  if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)) return 'Email hoặc mật khẩu chưa đúng.';
  if (error.status === 429) return 'Đăng nhập sai quá nhiều lần. Đợi vài phút rồi thử lại.';
  if (error.code === 'email_not_confirmed') return 'Email này chưa được xác nhận. Kỹ thuật viên cần xác nhận tài khoản trong Supabase.';
  return explainError(error);
}

const LoginForm: React.FC<{ problem: string | null; onSubmit: () => void }> = ({ problem, onSubmit }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordShown, setIsPasswordShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit();
    if (!email.trim() || !password) {
      setError('Nhập đủ email và mật khẩu.');
      return;
    }
    setIsBusy(true);
    setError(null);
    const { error: loginError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    // Đăng nhập được thì AdminPanel kiểm tra quyền rồi mới mở trang
    if (loginError) setError(explainLoginError(loginError));
    setIsBusy(false);
  };

  return (
    <div className="relative flex-1 min-h-0 overflow-y-auto bg-paper">
      <div className="min-h-full flex flex-col items-center justify-center px-4 py-8">
        <div className={`${card} w-full max-w-md p-6 sm:p-8`}>
          <img src={TRUNG_TAM.logo} alt="" className="w-14 h-14 object-contain" />
          <h1 className="mt-4 text-2xl font-bold leading-tight">Đăng nhập Quản trị</h1>
          <p className="mt-1 text-ink-soft">Dành cho cán bộ {TRUNG_TAM.ten} {TRUNG_TAM.phuong}.</p>

          <form onSubmit={login} noValidate className="mt-6 space-y-5">
            <Field label="Email">
              <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Mật khẩu">
              <input type={isPasswordShown ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
            </Field>
            <label className="flex items-center gap-2.5 min-h-11 cursor-pointer -mt-3">
              <input type="checkbox" checked={isPasswordShown} onChange={(e) => setIsPasswordShown(e.target.checked)} className="w-5 h-5 accent-admin-700" />
              Hiện mật khẩu
            </label>
            {(error ?? problem) && <Notice kind="error">{error ?? problem}</Notice>}
            <button type="submit" disabled={isBusy} className={`${buttonPrimary} w-full`}>
              {isBusy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
              {isBusy ? 'Đang kiểm tra…' : 'Đăng nhập'}
            </button>
          </form>
        </div>
        <a href={TAB_HASH.chat} className="mt-4 inline-flex items-center gap-2 min-h-11 font-medium text-admin-700 underline underline-offset-4">
          <ArrowLeft className="w-5 h-5" aria-hidden="true" /> Về trang người dân
        </a>
      </div>
    </div>
  );
};

// Đăng nhập được chưa đủ: tài khoản phải có vai trò trong bảng quan_tri_vien (hàm vai_tro_quan_tri trên Supabase).
// Đây chỉ là kiểm tra giao diện; quyền ghi dữ liệu thật sự do RLS trên Supabase quyết định
// (xem hai file trong supabase/migrations).
export const AdminPanel: React.FC<{ path: string[] }> = ({ path }) => {
  const [access, setAccess] = useState<'checking' | 'signedOut' | 'failed' | 'granted'>('checking');
  const [role, setRole] = useState<AdminRole>('lanh_dao');
  const [problem, setProblem] = useState<string | null>(null);
  const grantedUserId = useRef<string | null>(null);

  const check = async (session: Session | null) => {
    if (!session) {
      grantedUserId.current = null;
      setAccess('signedOut');
      return;
    }
    // Supabase báo lại phiên cũ mỗi khi làm mới vé hoặc quay lại tab: không kiểm tra lại, khỏi mất form đang nhập
    if (grantedUserId.current === session.user.id) return;

    const { data, error, status } = await supabase.rpc('vai_tro_quan_tri');
    if (isAdminRole(data)) {
      grantedUserId.current = session.user.id;
      setRole(data);
      setProblem(null);
      setAccess('granted');
      return;
    }
    if (error) console.error('Lỗi kiểm tra quyền quản trị:', error);
    if (error && (status === 0 || status >= 500)) {
      // Mất mạng hoặc máy chủ lỗi, chưa biết có quyền hay không: giữ phiên đăng nhập để thử lại
      setProblem(explainError(error));
      setAccess('failed');
      return;
    }
    setProblem(
      !error
        ? 'Tài khoản này chưa được cấp vai trò. Nhờ quản trị viên chọn vai trò trong mục Tài khoản.'
        : error.code === 'PGRST202' // chưa có hàm vai_tro_quan_tri
          ? 'Chưa cài phân quyền quản trị. Kỹ thuật viên cần chạy file phân quyền trong thư mục supabase/migrations.'
          : explainError(error)
    );
    await supabase.auth.signOut({ scope: 'local' });
  };

  const checkAgain = async () => {
    setAccess('checking');
    const { data } = await supabase.auth.getSession();
    await check(data.session);
  };

  useEffect(() => {
    // Lúc mở trang, Supabase tự báo phiên đang có (hoặc null).
    // Không gọi Supabase trực tiếp trong callback này (supabase-js có thể bị treo), nên đẩy sang setTimeout.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => check(session), 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (access === 'checking') return <p role="status" className="p-6 text-ink-soft">Đang mở trang Quản trị…</p>;
  if (access === 'signedOut') return <LoginForm problem={problem} onSubmit={() => setProblem(null)} />;
  if (access === 'failed') return <div className="p-4 lg:p-8"><LoadState error={problem} onRetry={checkAgain} /></div>;
  // Chỉ thoát trên máy này; các cán bộ khác dùng chung tài khoản không bị đăng xuất theo
  return (
    <RoleContext.Provider value={role}>
      <AdminLayout path={path} onLogout={() => supabase.auth.signOut({ scope: 'local' })} />
    </RoleContext.Provider>
  );
};
