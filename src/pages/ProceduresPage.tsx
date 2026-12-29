import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FileDown, Loader2, MessageSquareText, Play, Search, X } from 'lucide-react';
import { FormFillBanner } from '../components/FormFillBanner';
import { ProcedureSlip } from '../components/ProcedureSlip';
import { buttonPrimary, card, sectionTitle, tile } from '../components/ui';
import { getYouTubeId, VideoDialog } from '../components/VideoDialog';
import { fieldHref, isFieldPath, procedureHref, TAB_HASH } from '../hooks/useHashRoute';
import { FaqRow, faqData, procedureData, ProcedureData, useCached } from '../lib/procedureData';
import { buildSlip, byPriority, containsQuery, displayName, procedureField, ProcedureRow, rankProcedures, Slip, SlipLink, toSlug } from '../lib/procedures';
import { TRUNG_TAM } from '../lib/trungTam';

/**
 * Danh sách toàn bộ thủ tục theo lĩnh vực. Đang ẩn trong lúc demo, đổi thành true để hiện lại.
 * Ẩn chỉ cho gọn màn hình, không phải để bảo mật: tìm kiếm và trợ lý vẫn dùng đủ dữ liệu.
 */
const SHOW_ALL_PROCEDURES: boolean = false;
const COMMON_COUNT = 6;
const MAX_RESULTS = 20;
const MAX_RELATED = 6;

interface ProceduresPageProps {
  path: string[];
  /** Chuyển sang khung chat và hỏi trợ lý câu này */
  onAsk: (question: string) => void;
  /** Chuyển sang khung chat, mang theo phiếu đang xem */
  onAskAbout: (slip: Slip) => void;
}

const rowLink = 'flex items-center gap-3 min-h-13 px-4 py-3 text-left hover:bg-admin-50 -outline-offset-2';
const chevron = <ChevronRight className="w-5 h-5 shrink-0 text-admin-600" aria-hidden="true" />;

const ProcedureList: React.FC<{ rows: ProcedureRow[]; showField?: boolean }> = ({ rows, showField = false }) => (
  <ul className={`${card} divide-y divide-line overflow-hidden`}>
    {rows.map((row) => (
      <li key={row.ma_thu_tuc}>
        <a href={procedureHref(row.ma_thu_tuc)} className={rowLink}>
          <span className="flex-1 min-w-0">
            <span className="block font-medium line-clamp-3">{displayName(row.ten_thu_tuc)}</span>
            {showField && <span className="block text-sm text-ink-soft">{procedureField(row)}</span>}
          </span>
          {chevron}
        </a>
      </li>
    ))}
  </ul>
);

const FaqAccordion: React.FC<{ faqs: FaqRow[] }> = ({ faqs }) => (
  <div className={`${card} divide-y divide-line overflow-hidden`}>
    {faqs.map((faq) => (
      <details key={faq.id ?? faq.cau_hoi_goc} className="group">
        <summary className={`${rowLink} list-none cursor-pointer [&::-webkit-details-marker]:hidden`}>
          <span className="flex-1 font-medium">{faq.cau_hoi_goc}</span>
          <ChevronDown className="w-5 h-5 shrink-0 text-admin-600 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <p className="px-4 pb-4 whitespace-pre-wrap wrap-anywhere [tab-size:2]">{faq.cau_tra_loi_can_bo}</p>
      </details>
    ))}
  </div>
);

const VideoGrid: React.FC<{ videos: SlipLink[] }> = ({ videos }) => {
  const [open, setOpen] = useState<{ video: SlipLink; youtubeId: string } | null>(null);
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {videos.map((video) => {
        const youtubeId = getYouTubeId(video.url);
        if (!youtubeId) {
          return (
            <a key={video.url} href={video.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 min-h-11 font-medium text-admin-700 underline underline-offset-4">
              <Play className="w-5 h-5 shrink-0" aria-hidden="true" /> {video.label}
            </a>
          );
        }
        return (
          <button key={video.url} type="button" onClick={() => setOpen({ video, youtubeId })} className="text-left rounded-lg group">
            <span className="relative block aspect-video rounded-lg overflow-hidden bg-admin-950">
              <img src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              <span className="absolute inset-0 grid place-items-center">
                <span className="grid place-items-center w-14 h-14 rounded-full bg-admin-700 text-white group-hover:bg-admin-800">
                  <Play className="w-6 h-6 fill-white translate-x-0.5" aria-hidden="true" />
                </span>
              </span>
            </span>
            <span className="block mt-2 font-medium">{video.label}</span>
          </button>
        );
      })}
      {open && <VideoDialog {...open} onClose={() => setOpen(null)} />}
    </div>
  );
};

const AskAssistant: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
  <button type="button" onClick={onClick} className={`${buttonPrimary} w-full sm:w-auto`}>
    <MessageSquareText className="w-5 h-5 shrink-0" aria-hidden="true" /> <span className="min-w-0 wrap-anywhere">{label}</span>
  </button>
);

const Breadcrumb: React.FC<{ field?: string }> = ({ field }) => (
  <nav aria-label="Vị trí trang" className="flex flex-wrap items-center text-admin-700 font-medium mb-2">
    <a href={TAB_HASH.procedures} className="inline-flex items-center min-h-11 underline underline-offset-4 hover:text-admin-800">Thủ tục</a>
    {SHOW_ALL_PROCEDURES && field && (
      <>
        <ChevronRight className="w-5 h-5 mx-1 text-ink-soft" aria-hidden="true" />
        <a href={fieldHref(field)} className="inline-flex items-center min-h-11 underline underline-offset-4 hover:text-admin-800">{field}</a>
      </>
    )}
  </nav>
);

const Landing: React.FC<{ data: ProcedureData; onAsk: (question: string) => void }> = ({ data, onAsk }) => {
  const { data: faqs } = useCached(faqData);
  // Từ khóa nằm trong lịch sử trang: xem một thủ tục rồi bấm Quay lại thì kết quả tìm vẫn còn
  const [query, setQuery] = useState<string>(() => window.history.state?.query ?? '');
  const changeQuery = (value: string) => {
    setQuery(value);
    window.history.replaceState({ ...window.history.state, query: value }, '');
  };
  const isSearching = query.trim() !== '';

  const fields = useMemo(() => {
    const counts = new Map<string, number>();
    data.procedures.forEach((row) => counts.set(procedureField(row), (counts.get(procedureField(row)) ?? 0) + 1));
    return Array.from(counts).sort((a, b) => b[1] - a[1]);
  }, [data]);
  const common = useMemo(() => [...data.procedures].sort(byPriority).slice(0, COMMON_COUNT), [data]);
  const videos = useMemo<SlipLink[]>(
    () => data.forms.filter((form) => form.link_video).map((form) => ({ url: form.link_video!, label: form.tieu_de_video || form.ten_bieu_mau || 'Video hướng dẫn' })),
    [data]
  );
  // Mẫu đơn gắn với thủ tục thì nằm trong phiếu của thủ tục đó
  const otherForms = useMemo(() => {
    const codes = new Set(data.procedures.map((row) => row.ma_thu_tuc));
    return data.forms.filter((form) => form.link_tai && !codes.has(form.ma_thu_tuc ?? ''));
  }, [data]);

  const results = useMemo(() => (isSearching ? rankProcedures(data.procedures, query, true) : []), [data, query, isSearching]);
  const exact = results.filter((result) => result.coverage > 0.99).map((result) => result.row);
  const related = exact.length >= 3 ? [] : results.filter((result) => result.coverage >= 0.5 && result.coverage <= 0.99).slice(0, MAX_RELATED).map((result) => result.row);
  const matchedFaqs = isSearching ? (faqs ?? []).filter((faq) => containsQuery(faq.cau_hoi_goc, query)) : [];

  return (
    <>
      <h1 className="text-2xl sm:text-3xl font-bold leading-tight">Thủ tục và biểu mẫu</h1>
      <p className="text-ink-soft mt-1.5 mb-4">Xem giấy tờ cần chuẩn bị, thời gian, lệ phí và tải mẫu đơn.</p>

      <div className="flex items-center gap-1 mb-6 bg-white border-2 border-admin-500 rounded-xl p-1 pl-3 focus-within:border-admin-700 focus-within:ring-4 focus-within:ring-admin-100">
        <Search className="w-5 h-5 text-admin-700 shrink-0" aria-hidden="true" />
        <input
          type="text"
          value={query}
          onChange={(e) => changeQuery(e.target.value)}
          aria-label="Tìm thủ tục"
          placeholder="VD: khai sinh"
          autoComplete="off"
          enterKeyHint="search"
          className="flex-1 min-w-0 min-h-11 px-2 text-base bg-transparent outline-none placeholder:text-gray-500"
        />
        {query && (
          <button type="button" onClick={() => changeQuery('')} aria-label="Xóa từ khóa" className="grid place-items-center min-w-11 min-h-11 rounded-lg text-ink-soft hover:bg-admin-50">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {isSearching ? (
        <div className="space-y-8">
          <section>
            <h2 role="status" className={sectionTitle}>
              {exact.length > 0 ? `${exact.length} thủ tục phù hợp` : 'Chưa thấy thủ tục đúng như vậy'}
            </h2>
            {exact.length > 0 && <ProcedureList rows={exact.slice(0, MAX_RESULTS)} showField />}
            {exact.length > MAX_RESULTS && <p className="mt-2 text-ink-soft">Còn {exact.length - MAX_RESULTS} thủ tục nữa, gõ thêm chữ để thu hẹp.</p>}
          </section>
          {related.length > 0 && (
            <section>
              <h2 className={sectionTitle}>Có thể liên quan</h2>
              <ProcedureList rows={related} showField />
            </section>
          )}
          {matchedFaqs.length > 0 && (
            <section>
              <h2 className={sectionTitle}>Câu hỏi thường gặp</h2>
              <FaqAccordion faqs={matchedFaqs} />
            </section>
          )}
          <section className={`${card} p-5`}>
            <p className="mb-3">
              Không thấy thủ tục cần tìm? Hãy hỏi thẳng trợ lý, hoặc gọi <span className="whitespace-nowrap">{TRUNG_TAM.hotline}</span>.
            </p>
            <AskAssistant label={`Hỏi trợ lý: “${query.trim()}”`} onClick={() => onAsk(query.trim())} />
          </section>
        </div>
      ) : (
        <div className="space-y-8">
          <FormFillBanner />

          <section>
            <h2 className={sectionTitle}>Thủ tục thường gặp</h2>
            <ProcedureList rows={common} />
          </section>

          {SHOW_ALL_PROCEDURES && (
            <section>
              <h2 className={sectionTitle}>Tất cả {data.procedures.length} thủ tục theo lĩnh vực</h2>
              <ul className="grid sm:grid-cols-2 gap-2.5">
                {fields.map(([field, count]) => (
                  <li key={field}>
                    <a href={fieldHref(field)} className={`${tile} flex items-center gap-3 min-h-16 h-full px-4 py-3`}>
                      <span className="flex-1 min-w-0">
                        <span className="block font-semibold">{field}</span>
                        <span className="block text-sm text-ink-soft">{count} thủ tục</span>
                      </span>
                      {chevron}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {faqs && faqs.length > 0 && (
            <section>
              <h2 className={sectionTitle}>Câu hỏi thường gặp</h2>
              <FaqAccordion faqs={faqs} />
            </section>
          )}

          {otherForms.length > 0 && (
            <section>
              <h2 className={sectionTitle}>Mẫu đơn khác</h2>
              <ul className={`${card} divide-y divide-line overflow-hidden`}>
                {otherForms.map((form) => (
                  <li key={form.id}>
                    <a href={form.link_tai!} target="_blank" rel="noopener noreferrer" className={rowLink}>
                      <FileDown className="w-5 h-5 shrink-0 text-admin-700" aria-hidden="true" />
                      <span className="flex-1 font-medium wrap-anywhere">{displayName(form.ten_bieu_mau) || 'Mẫu đơn'}</span>
                      {form.dinh_dang && <span className="text-sm text-ink-soft">{form.dinh_dang}</span>}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {videos.length > 0 && (
            <section>
              <h2 className={sectionTitle}>Video hướng dẫn</h2>
              <VideoGrid videos={videos} />
            </section>
          )}
        </div>
      )}
    </>
  );
};

const FieldView: React.FC<{ data: ProcedureData; slug: string }> = ({ data, slug }) => {
  const rows = data.procedures.filter((row) => toSlug(procedureField(row)) === slug).sort(byPriority);
  if (rows.length === 0) return <NotFound title="Không tìm thấy nhóm thủ tục này" />;
  return (
    <>
      <Breadcrumb />
      <h1 className="text-2xl sm:text-3xl font-bold leading-tight">{procedureField(rows[0])}</h1>
      <p className="text-ink-soft mt-1.5 mb-5">{rows.length} thủ tục. Bấm vào thủ tục để xem phiếu hướng dẫn.</p>
      <ProcedureList rows={rows} />
    </>
  );
};

const DetailView: React.FC<{ data: ProcedureData; code: string; onAskAbout: (slip: Slip) => void }> = ({ data, code, onAskAbout }) => {
  const row = data.procedures.find((item) => item.ma_thu_tuc === code);
  const slip = useMemo(() => (row ? buildSlip(row, data.forms) : null), [row, data]);

  useEffect(() => {
    if (!slip) return;
    const siteTitle = document.title;
    document.title = `${slip.name} – ${TRUNG_TAM.troLy}`;
    return () => {
      document.title = siteTitle;
    };
  }, [slip]);

  if (!slip) return <NotFound title="Không tìm thấy thủ tục này" />;
  return (
    <>
      <Breadcrumb field={slip.field} />
      <ProcedureSlip slip={slip} heading="h1" />
      <div className="mt-5">
        <p className="mb-3 text-ink-soft">Còn chỗ chưa rõ về thủ tục này?</p>
        <AskAssistant label="Hỏi trợ lý về thủ tục này" onClick={() => onAskAbout(slip)} />
      </div>
    </>
  );
};

const NotFound: React.FC<{ title: string }> = ({ title }) => (
  <>
    <Breadcrumb />
    <h1 className="text-2xl font-bold leading-tight">{title}</h1>
    <p className="mt-2 mb-4 text-ink-soft">Trung tâm có thể đã sắp xếp lại danh sách. Vui lòng tìm lại theo tên thủ tục.</p>
    <a href={TAB_HASH.procedures} className={buttonPrimary}>Tìm thủ tục</a>
  </>
);

export const ProceduresPage: React.FC<ProceduresPageProps> = ({ path, onAsk, onAskAbout }) => {
  const { data, hasFailed, reload } = useCached(procedureData);

  let content: React.ReactNode;
  if (!data) {
    content = hasFailed ? (
      <div role="alert" className={`${card} p-5`}>
        <p className="font-medium mb-4">Chưa tải được danh sách thủ tục. Vui lòng kiểm tra lại mạng rồi thử lại, hoặc gọi hotline {TRUNG_TAM.hotline}.</p>
        <button type="button" onClick={reload} className={buttonPrimary}>Thử lại</button>
      </div>
    ) : (
      <p role="status" className="flex items-center gap-3 py-8 text-ink-soft">
        <Loader2 className="w-6 h-6 text-admin-700 animate-spin" aria-hidden="true" /> Đang tải danh sách thủ tục…
      </p>
    );
  } else if (SHOW_ALL_PROCEDURES && isFieldPath(path)) {
    content = <FieldView data={data} slug={path[1] ?? ''} />;
  } else if (path[0] && !isFieldPath(path)) {
    content = <DetailView key={path[0]} data={data} code={path[0]} onAskAbout={onAskAbout} />;
  } else {
    content = <Landing data={data} onAsk={onAsk} />;
  }

  return <div className="max-w-3xl mx-auto px-4 py-6 lg:py-10">{content}</div>;
};
