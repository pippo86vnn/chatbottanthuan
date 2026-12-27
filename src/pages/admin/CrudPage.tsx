import React, { useEffect, useState } from 'react';
import { Eye, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { buttonDanger, buttonPrimary, buttonSecondary, card, Dialog, iconButton } from '../../components/ui';
import { clearCaches } from '../../lib/procedureData';
import { containsQuery } from '../../lib/procedures';
import { supabase } from '../../lib/supabase';
import { inputClass, LoadState, Notice, PageHeader, SearchInput } from './adminUi';
import { explainError } from './explainError';
import { useRole } from './role';

// Khung chung cho các trang quản lý nội dung: danh sách, tìm kiếm, thêm, sửa, xóa.
// Lãnh đạo chỉ xem; cán bộ nội dung thêm và sửa; chỉ quản trị viên xóa (xem role.ts).
// Mỗi trang (Thủ tục, Biểu mẫu, Video, Câu hỏi, Thông báo) chỉ khai báo phần riêng của mình.

export interface Row {
  id: number;
}

/** Cán bộ nhập thiếu hoặc sai: thông báo hiện ngay trong form. */
export class FormError extends Error {}

/** Danh sách nhiều dòng trong một ô nhập, bỏ dòng trống và dấu đầu dòng cán bộ dán kèm. */
export const toLines = (text: string) => text.split('\n').map((line) => line.replace(/^\s*[-–•*]\s+/, '').trim()).filter(Boolean);
export const orNull = (text: string) => text.trim() || null;

export function requireText(value: string, label: string): string {
  if (!value.trim()) throw new FormError(`Chưa nhập ${label}.`);
  return value.trim();
}

export function requireLink(value: string, label: string): string {
  const link = requireText(value, label);
  if (!/^https?:\/\/\S+$/i.test(link)) throw new FormError(`${label.charAt(0).toUpperCase()}${label.slice(1)} phải bắt đầu bằng https:// và không có khoảng trắng.`);
  return link;
}

interface CrudPageProps<T extends Row, V extends object> {
  table: string;
  columns?: string;
  title: string;
  description: string;
  /** Tên gọi một mục, vd "thủ tục", dùng trong nút và thông báo */
  noun: string;
  /** Chỉ lấy các dòng thuộc trang này (Biểu mẫu và Video dùng chung một bảng) */
  belongs?: (row: T) => boolean;
  sort: (a: T, b: T) => number;
  nameOf: (row: T) => string;
  searchText: (row: T) => string;
  renderRow: (row: T, rows: T[]) => React.ReactNode;
  /** Lọc theo nhóm, vd lĩnh vực */
  group?: { label: string; of: (row: T) => string };
  /** Nút bật/tắt chỉ hiện các mục cần chú ý */
  flag?: { label: string; test: (row: T) => boolean; initial?: boolean };
  emptyValues: V;
  toValues: (row: T) => V;
  /** Đổi nội dung form thành dữ liệu để lưu; ném FormError nếu nhập thiếu hoặc sai */
  toPayload: (values: V, row: T | null) => object;
  renderFields: (values: V, change: (patch: Partial<V>) => void, rows: T[], row: T | null) => React.ReactNode;
  dialogWidth?: string;
  savedHint?: string;
  deleteWarning?: string;
  /** Dòng còn dùng cho trang khác thì chỉ xóa các cột này, không xóa cả dòng */
  partialDelete?: (row: T) => object | null;
}

export function CrudPage<T extends Row, V extends object>(props: CrudPageProps<T, V>) {
  const { table, columns = '*', noun, belongs, sort, nameOf, searchText, renderRow, group, flag } = props;
  const { canEdit, isAdmin } = useRole();
  const [rows, setRows] = useState<T[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('');
  const [isFlagged, setIsFlagged] = useState(flag?.initial ?? false);
  const [editing, setEditing] = useState<{ row: T | null } | null>(null); // row null là thêm mới
  const [deleting, setDeleting] = useState<T | null>(null);

  const load = async () => {
    setLoadError(null);
    const { data, error } = await supabase.from(table).select(columns);
    if (error) setLoadError(explainError(error));
    else setRows((data as unknown as T[]).filter(belongs ?? (() => true)).sort(sort));
  };
  useEffect(() => {
    load();
  }, []);

  const finish = (text: string) => {
    clearCaches();
    setEditing(null);
    setDeleting(null);
    setMessage(text);
    load();
  };

  if (!rows) {
    return (
      <>
        <PageHeader title={props.title} description={props.description} />
        <LoadState error={loadError} onRetry={load} />
      </>
    );
  }

  const groups: string[] = group ? Array.from(new Set(rows.map(group.of))).sort((a, b) => a.localeCompare(b, 'vi')) : [];
  const flaggedCount = flag ? rows.filter(flag.test).length : 0;
  const visible = rows.filter(
    (row) =>
      (!query.trim() || containsQuery(searchText(row), query)) &&
      (!selectedGroup || group!.of(row) === selectedGroup) &&
      (!isFlagged || flag!.test(row))
  );

  return (
    <>
      <PageHeader title={props.title} description={props.description}>
        {canEdit && (
          <button type="button" onClick={() => setEditing({ row: null })} className={buttonPrimary}>
            <Plus className="w-5 h-5" aria-hidden="true" /> Thêm {noun}
          </button>
        )}
      </PageHeader>

      {message && <Notice kind="success" className="mb-4">{message}</Notice>}
      {loadError && <Notice kind="error" className="mb-4">{loadError}</Notice>}

      <div className="flex flex-wrap items-center gap-2.5 mb-3">
        <SearchInput value={query} onChange={setQuery} label={`Tìm ${noun}`} />
        {group && (
          <select value={selectedGroup} onChange={(e) => setSelectedGroup(e.target.value)} aria-label={group.label} className={`${inputClass} sm:w-auto`}>
            <option value="">Tất cả {group.label.toLowerCase()}</option>
            {groups.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        )}
        {flag && flaggedCount > 0 && (
          <label className="flex items-center gap-2.5 min-h-11 px-1 cursor-pointer">
            <input type="checkbox" checked={isFlagged} onChange={(e) => setIsFlagged(e.target.checked)} className="w-5 h-5 accent-admin-700" />
            {flag.label} ({flaggedCount})
          </label>
        )}
      </div>

      <p role="status" className="mb-2 text-sm text-ink-soft">
        {visible.length === rows.length ? `${rows.length} ${noun}` : `${visible.length} trong ${rows.length} ${noun}`}
      </p>
      {visible.length === 0 ? (
        <p className={`${card} p-6 text-ink-soft`}>{rows.length === 0 ? `Chưa có ${noun} nào.` : `Không có ${noun} nào khớp.`}</p>
      ) : (
        <ul className={`${card} divide-y divide-line`}>
          {visible.map((row) => (
            <li key={row.id} className="flex items-start gap-1 pl-4 pr-2 py-2.5">
              <div className="flex-1 min-w-0 py-1.5">{renderRow(row, rows)}</div>
              <button type="button" onClick={() => setEditing({ row })} aria-label={`${canEdit ? 'Sửa' : 'Xem'} ${nameOf(row)}`} title={canEdit ? 'Sửa' : 'Xem'} className={iconButton}>
                {canEdit ? <Pencil className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
              </button>
              {isAdmin && (
                <button type="button" onClick={() => setDeleting(row)} aria-label={`Xóa ${nameOf(row)}`} title="Xóa" className={`${iconButton} text-alert hover:bg-red-50`}>
                  <Trash2 className="w-5 h-5" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {editing && <EditDialog page={props} rows={rows} row={editing.row} onClose={() => setEditing(null)} onSaved={finish} />}
      {deleting && <DeleteDialog page={props} row={deleting} onClose={() => setDeleting(null)} onDeleted={finish} />}
    </>
  );
}

interface EditDialogProps<T extends Row, V extends object> {
  page: CrudPageProps<T, V>;
  rows: T[];
  row: T | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function EditDialog<T extends Row, V extends object>({ page, rows, row, onClose, onSaved }: EditDialogProps<T, V>) {
  const { canEdit } = useRole();
  const [initial] = useState<V>(() => (row ? page.toValues(row) : page.emptyValues));
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const change = (patch: Partial<V>) => {
    setValues((previous) => ({ ...previous, ...patch }));
    setError(null);
  };

  const confirmClose = () =>
    JSON.stringify(values) === JSON.stringify(initial) || window.confirm('Nội dung vừa sửa chưa được lưu. Đóng và bỏ các thay đổi?');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    let payload: object;
    try {
      payload = page.toPayload(values, row);
    } catch (problem) {
      if (!(problem instanceof FormError)) throw problem;
      setError(problem.message);
      return;
    }

    setIsSaving(true);
    setError(null);
    const query = row ? supabase.from(page.table).update(payload).eq('id', row.id) : supabase.from(page.table).insert(payload);
    const { data, error: saveError } = await query.select('*');
    setIsSaving(false);

    if (saveError) setError(explainError(saveError));
    // RLS chặn thì Supabase không báo lỗi, chỉ trả về danh sách rỗng
    else if (!data?.length) setError(`Chưa lưu được. Tài khoản không có quyền sửa, hoặc ${page.noun} này vừa bị người khác xóa.`);
    else onSaved(`Đã lưu “${page.nameOf(data[0] as T)}”. ${page.savedHint ?? ''}`);
  };

  return (
    <Dialog title={!canEdit ? `Xem ${page.noun}` : row ? `Sửa ${page.noun}` : `Thêm ${page.noun}`} onClose={onClose} width={page.dialogWidth ?? 'max-w-2xl'} confirmClose={confirmClose}>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={!canEdit}>{page.renderFields(values, change, rows, row)}</fieldset>

        <div className="sticky bottom-0 -mx-5 -mb-5 mt-6 px-5 py-3 bg-white border-t border-line">
          {error && <Notice kind="error" className="mb-3">{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <button type="submit" disabled={isSaving} className={buttonPrimary}>
                {isSaving && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                {isSaving ? 'Đang lưu…' : `Lưu ${page.noun}`}
              </button>
            )}
            <button type="button" onClick={() => confirmClose() && onClose()} className={buttonSecondary}>{canEdit ? 'Hủy' : 'Đóng'}</button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

interface DeleteDialogProps<T extends Row, V extends object> {
  page: CrudPageProps<T, V>;
  row: T;
  onClose: () => void;
  onDeleted: (message: string) => void;
}

function DeleteDialog<T extends Row, V extends object>({ page, row, onClose, onDeleted }: DeleteDialogProps<T, V>) {
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const remove = async () => {
    setIsDeleting(true);
    setError(null);
    const emptied = page.partialDelete?.(row);
    const query = emptied ? supabase.from(page.table).update(emptied) : supabase.from(page.table).delete();
    const { data, error: deleteError } = await query.eq('id', row.id).select('id');
    setIsDeleting(false);

    if (deleteError) setError(explainError(deleteError));
    else if (!data?.length) setError('Chưa xóa được. Tài khoản không có quyền xóa, hoặc mục này đã bị xóa trước đó.');
    else onDeleted(`Đã xóa “${page.nameOf(row)}”.`);
  };

  return (
    <Dialog title={`Xóa ${page.noun}?`} onClose={onClose}>
      <p className="font-semibold wrap-anywhere">{page.nameOf(row)}</p>
      <p className="mt-2 text-ink-soft">Xóa rồi không lấy lại được. {page.deleteWarning}</p>
      {error && <Notice kind="error" className="mt-4">{error}</Notice>}
      <div className="flex flex-wrap gap-2 mt-5">
        <button type="button" onClick={remove} disabled={isDeleting} className={buttonDanger}>
          {isDeleting && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
          {isDeleting ? 'Đang xóa…' : `Xóa ${page.noun}`}
        </button>
        <button type="button" onClick={onClose} className={buttonSecondary}>Giữ lại</button>
      </div>
    </Dialog>
  );
}
