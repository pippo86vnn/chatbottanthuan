import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { buttonPrimary, buttonSecondary, card } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { inputClass, LoadState, Notice, PageHeader } from './adminUi';
import { explainError } from './explainError';
import { AdminRole, ROLES } from './role';

interface Account {
  user_id: string;
  email: string;
  vai_tro: AdminRole | null;
  dang_nhap_cuoi: string | null;
  la_minh: boolean;
}

const NO_ROLE = 'Chưa có quyền';
const roleName = (role: AdminRole | null) => (role ? ROLES[role].label : NO_ROLE);
const formatDay = (value: string) => new Date(value).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

const AccountItem: React.FC<{ account: Account; onSaved: (message: string) => void }> = ({ account, onSaved }) => {
  const [role, setRole] = useState(account.vai_tro);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    setIsSaving(true);
    setError(null);
    const { error: saveError } = await supabase.rpc('dat_vai_tro', { tai_khoan: account.user_id, vai_tro_moi: role });
    setIsSaving(false);
    if (saveError) setError(explainError(saveError));
    else onSaved(role ? `${account.email} giờ là ${ROLES[role].label}.` : `Đã bỏ quyền của ${account.email}.`);
  };

  return (
    <li className="px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex-1 min-w-48">
          <p className="font-medium wrap-anywhere">{account.email}</p>
          <p className="text-sm text-ink-soft">{account.dang_nhap_cuoi ? `Đăng nhập gần nhất ${formatDay(account.dang_nhap_cuoi)}` : 'Chưa đăng nhập lần nào'}</p>
        </div>
        {account.la_minh ? (
          <p className="font-medium">{roleName(account.vai_tro)} (bạn)</p>
        ) : (
          <select
            value={role ?? ''}
            onChange={(e) => setRole((e.target.value || null) as AdminRole | null)}
            disabled={isSaving}
            aria-label={`Vai trò của ${account.email}`}
            className={`${inputClass} sm:w-56`}
          >
            <option value="">{NO_ROLE}</option>
            {Object.entries(ROLES).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
          </select>
        )}
      </div>

      {role !== account.vai_tro && (
        <div className="mt-3 rounded-lg bg-paper p-3.5">
          <p>
            Đổi từ {roleName(account.vai_tro)} sang <strong className="font-semibold">{roleName(role)}</strong>.{' '}
            {role ? ROLES[role].description : 'Người này không vào được trang Quản trị nữa.'}
          </p>
          <div className="flex flex-wrap gap-2 mt-3">
            <button type="button" onClick={save} disabled={isSaving} className={buttonPrimary}>
              {isSaving && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
              {isSaving ? 'Đang lưu…' : 'Lưu vai trò'}
            </button>
            <button type="button" onClick={() => setRole(account.vai_tro)} disabled={isSaving} className={buttonSecondary}>Hủy</button>
          </div>
        </div>
      )}
      {error && <Notice kind="error" className="mt-3">{error}</Notice>}
    </li>
  );
};

export const AccountsAdmin: React.FC = () => {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = async () => {
    setLoadError(null);
    const { data, error } = await supabase.rpc('ds_tai_khoan');
    if (error) setLoadError(explainError(error));
    else setAccounts(data);
  };
  useEffect(() => {
    load();
  }, []);

  const finish = (text: string) => {
    setMessage(text);
    load();
  };

  return (
    <>
      <PageHeader title="Tài khoản" description="Chọn vai trò cho từng cán bộ. Chỉ cấp quyền cho email mà bạn biết chắc là của ai." />
      {message && <Notice kind="success" className="mb-4">{message}</Notice>}

      {loadError || !accounts ? (
        <LoadState error={loadError} onRetry={load} />
      ) : (
        <ul className={`${card} divide-y divide-line`}>
          {/* Lưu xong vai trò đổi thì key đổi, ô chọn lấy lại giá trị mới */}
          {accounts.map((account) => <AccountItem key={`${account.user_id} ${account.vai_tro}`} account={account} onSaved={finish} />)}
        </ul>
      )}

      <section className={`${card} mt-4 p-4 sm:p-5`}>
        <h2 className="font-semibold">Ba vai trò</h2>
        <dl className="mt-2 space-y-2.5">
          {Object.entries(ROLES).map(([id, { label, description }]) => (
            <div key={id}>
              <dt className="font-medium">{label}</dt>
              <dd className="text-ink-soft">{description}</dd>
            </div>
          ))}
        </dl>
        <h2 className="mt-5 font-semibold">Thêm cán bộ mới</h2>
        <p className="mt-1 text-ink-soft">
          Tạo tài khoản trong Supabase: mục Authentication, Users, Add user, rồi chọn Create new user. Xong quay lại đây chọn vai trò.
        </p>
      </section>
    </>
  );
};
