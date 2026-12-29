import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import { AnswerText } from '../../components/AnswerText';
import { buttonDanger, buttonSecondary, card, Dialog } from '../../components/ui';
import { adminHref } from '../../hooks/useHashRoute';
import { NGUON } from '../../lib/nguonTraLoi';
import { displayName } from '../../lib/procedures';
import { supabase } from '../../lib/supabase';
import { inputClass, LoadState, Notice, PageHeader, SearchInput, warningTag } from './adminUi';
import { explainError } from './explainError';

const PAGE_SIZE = 20;
const TYPING_PAUSE_MS = 400;

// Lọc theo địa chỉ #quan-tri/nhat-ky/<id>, để trang Tổng quan dẫn thẳng tới được
const FILTERS: { id: string; label: string; column?: string; value?: string }[] = [
  { id: '', label: 'Tất cả câu hỏi' },
  { id: 'chua-giup-duoc', label: 'Người dân báo chưa giúp được', column: 'danh_gia', value: 'Dislike' },
  { id: 'co-ich', label: 'Người dân báo có ích', column: 'danh_gia', value: 'Like' },
  { id: 'tra-internet', label: 'Phải tra Internet', column: 'nguon_du_lieu', value: NGUON.internet },
  { id: 'goi-lai', label: 'Yêu cầu gọi lại', column: 'nguon_du_lieu', value: NGUON.goiLai },
  { id: 'nhay-cam', label: 'Nội dung nhạy cảm', column: 'nguon_du_lieu', value: NGUON.nhayCam },
];

interface ChatLog {
  id: number;
  created_at: string;
  cau_hoi: string;
  ai_tra_loi: string;
  danh_gia: string | null;
  nguon_du_lieu: string | null;
}

interface Page {
  logs: ChatLog[];
  total: number;
}

/** Mẫu tìm "có chứa" cho .or() của Supabase: chữ người dùng gõ có dấu phẩy, ngoặc, % vẫn tìm đúng. */
function containsPattern(text: string): string {
  const literal = text.replace(/[\\%_]/g, '\\$&'); // với LIKE
  return `"%${literal.replace(/[\\"]/g, '\\$&')}%"`; // với cú pháp .or()
}

async function loadPage(filterId: string, search: string, page: number): Promise<Page> {
  let query = supabase.from('nhat_ky_chat').select('id, created_at, cau_hoi, ai_tra_loi, danh_gia, nguon_du_lieu', { count: 'exact' });
  const filter = FILTERS.find(({ id }) => id === filterId);
  if (filter?.column) query = query.eq(filter.column, filter.value!);
  if (search) query = query.or(`cau_hoi.ilike.${containsPattern(search)},ai_tra_loi.ilike.${containsPattern(search)}`);
  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
  if (error) throw error;
  return { logs: data, total: count ?? 0 };
}

const formatTime = (value: string) =>
  new Date(value).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const LogDetails: React.FC<{ log: ChatLog }> = ({ log }) => (
  <div className="flex-1 min-w-0">
    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-soft">
      <span className="tabular-nums">{formatTime(log.created_at)}</span>
      {log.nguon_du_lieu && (
        log.nguon_du_lieu === NGUON.internet
          ? <span className={warningTag}>{NGUON.internet}</span>
          : <span className="line-clamp-1">Nguồn: {displayName(log.nguon_du_lieu)}</span>
      )}
      {log.danh_gia === 'Like' && (
        <span className="inline-flex items-center gap-1.5 font-medium text-done"><ThumbsUp className="w-4 h-4" aria-hidden="true" /> Có ích</span>
      )}
      {log.danh_gia === 'Dislike' && (
        <span className="inline-flex items-center gap-1.5 font-medium text-alert"><ThumbsDown className="w-4 h-4" aria-hidden="true" /> Chưa giúp được</span>
      )}
    </p>
    <p className="mt-1 font-medium whitespace-pre-line wrap-anywhere">{log.cau_hoi}</p>
    <details>
      <summary className="inline-flex items-center min-h-11 cursor-pointer text-admin-700 underline underline-offset-4">Xem câu trả lời</summary>
      <div className="mb-2 pl-4 border-l-2 border-line wrap-anywhere">
        <AnswerText text={log.ai_tra_loi} />
      </div>
    </details>
  </div>
);

export const ChatLogsAdmin: React.FC<{ view?: string }> = ({ view }) => {
  const filterId = FILTERS.some(({ id }) => id === view) ? view! : '';
  const [searchText, setSearchText] = useState('');
  const [request, setRequest] = useState({ filterId, search: '', page: 0 });
  const [result, setResult] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selected, setSelected] = useState<number[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Đổi bộ lọc hoặc nội dung tìm thì về trang đầu; gõ xong một nhịp mới tìm để không gọi máy chủ từng chữ
  useEffect(() => {
    const search = searchText.trim();
    const timer = setTimeout(
      () => setRequest((current) => (current.filterId === filterId && current.search === search ? current : { filterId, search, page: 0 })),
      search ? TYPING_PAUSE_MS : 0
    );
    return () => clearTimeout(timer);
  }, [filterId, searchText]);

  useEffect(() => {
    let isCurrent = true;
    setIsLoading(true);
    setError(null);
    setSelected([]);
    loadPage(request.filterId, request.search, request.page)
      .then(
        (page) => isCurrent && setResult(page),
        (problem) => isCurrent && setError(explainError(problem))
      )
      .finally(() => isCurrent && setIsLoading(false));
    return () => {
      isCurrent = false;
    };
  }, [request]);

  const logs = result?.logs ?? [];
  const total = result?.total ?? 0;
  const first = request.page * PAGE_SIZE;
  const isAllSelected = logs.length > 0 && selected.length === logs.length;

  const finishDelete = (count: number) => {
    setIsDeleting(false);
    setMessage(`Đã xóa ${count} câu khỏi nhật ký.`);
    // Xóa hết trang cuối thì lùi về trang trước
    setRequest((current) => ({ ...current, page: isAllSelected && first + logs.length >= total ? Math.max(0, current.page - 1) : current.page }));
  };

  return (
    <>
      <PageHeader title="Nhật ký hỏi đáp" description="Câu hỏi có thể chứa chuyện riêng của người dân. Chỉ xem để cải thiện câu trả lời." />
      {message && <Notice kind="success" className="mb-4">{message}</Notice>}

      <div className="flex flex-wrap gap-2.5 mb-3">
        <SearchInput value={searchText} onChange={setSearchText} label="Tìm trong nhật ký" />
        <select
          value={filterId}
          onChange={(e) => (window.location.hash = adminHref(e.target.value ? `nhat-ky/${e.target.value}` : 'nhat-ky'))}
          aria-label="Lọc nhật ký"
          className={`${inputClass} sm:w-auto`}
        >
          {FILTERS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>

      {error || !result ? (
        <LoadState error={error} onRetry={() => setRequest({ ...request })} />
      ) : total === 0 ? (
        <p role="status" className={`${card} p-6 text-ink-soft`}>
          {request.filterId || request.search ? 'Không có câu hỏi nào khớp.' : 'Chưa có câu hỏi nào trong nhật ký.'}
        </p>
      ) : (
        <div aria-busy={isLoading} className={isLoading ? 'opacity-50' : undefined}>
          <div className="flex flex-wrap items-center gap-x-4 min-h-12">
            <label className="flex items-center gap-2.5 min-h-11 pl-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isAllSelected}
                onChange={() => setSelected(isAllSelected ? [] : logs.map((log) => log.id))}
                className="w-5 h-5 accent-admin-700"
              />
              Chọn cả trang
            </label>
            {selected.length > 0 && (
              <button type="button" onClick={() => setIsDeleting(true)} className="inline-flex items-center gap-2 min-h-11 px-3 rounded-lg font-semibold text-alert hover:bg-red-50">
                <Trash2 className="w-5 h-5" aria-hidden="true" /> Xóa {selected.length} câu đã chọn
              </button>
            )}
          </div>

          <ul className={`${card} divide-y divide-line`}>
            {logs.map((log) => (
              <li key={log.id} className="flex items-start gap-1 pl-1 pr-4 pt-3 pb-1">
                <label className="grid place-items-center min-w-11 min-h-11 -mt-2.5 shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    aria-label={`Chọn câu hỏi: ${log.cau_hoi}`}
                    checked={selected.includes(log.id)}
                    onChange={() => setSelected((ids) => (ids.includes(log.id) ? ids.filter((id) => id !== log.id) : [...ids, log.id]))}
                    className="w-5 h-5 accent-admin-700"
                  />
                </label>
                <LogDetails log={log} />
              </li>
            ))}
          </ul>

          <nav aria-label="Chuyển trang" className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" disabled={request.page === 0} onClick={() => setRequest({ ...request, page: request.page - 1 })} className={buttonSecondary}>
              <ChevronLeft className="w-5 h-5" aria-hidden="true" /> Mới hơn
            </button>
            <button type="button" disabled={first + PAGE_SIZE >= total} onClick={() => setRequest({ ...request, page: request.page + 1 })} className={buttonSecondary}>
              Cũ hơn <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
            <p role="status" className="ml-1 text-ink-soft">
              {first + 1}–{first + logs.length} trong {total.toLocaleString('vi-VN')} câu
            </p>
          </nav>
        </div>
      )}

      {isDeleting && <DeleteLogsDialog ids={selected} onClose={() => setIsDeleting(false)} onDeleted={finishDelete} />}
    </>
  );
};

const DeleteLogsDialog: React.FC<{ ids: number[]; onClose: () => void; onDeleted: (count: number) => void }> = ({ ids, onClose, onDeleted }) => {
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const remove = async () => {
    setIsBusy(true);
    setError(null);
    const { data, error: deleteError } = await supabase.from('nhat_ky_chat').delete().in('id', ids).select('id');
    setIsBusy(false);
    if (deleteError) setError(explainError(deleteError));
    else if (!data?.length) setError('Chưa xóa được. Tài khoản không có quyền xóa, hoặc các câu này đã bị xóa trước đó.');
    else onDeleted(data.length);
  };

  return (
    <Dialog title={`Xóa ${ids.length} câu khỏi nhật ký?`} onClose={onClose}>
      <p className="text-ink-soft">Câu hỏi, câu trả lời và đánh giá đi kèm bị xóa hẳn, không lấy lại được. Số liệu ở trang Tổng quan cũng giảm theo.</p>
      {error && <Notice kind="error" className="mt-4">{error}</Notice>}
      <div className="flex flex-wrap gap-2 mt-5">
        <button type="button" onClick={remove} disabled={isBusy} className={buttonDanger}>
          {isBusy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
          {isBusy ? 'Đang xóa…' : `Xóa ${ids.length} câu`}
        </button>
        <button type="button" onClick={onClose} className={buttonSecondary}>Giữ lại</button>
      </div>
    </Dialog>
  );
};
