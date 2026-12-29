import React, { useState } from 'react';
import { ChevronDown, CircleCheck, Download, ExternalLink, PenLine, Phone, Play, Share2, Smartphone } from 'lucide-react';
import { formHref, procedureHref } from '../hooks/useHashRoute';
import { useChecklist } from '../lib/checklist';
import { formForProcedure } from '../lib/forms';
import { isKiosk } from '../lib/kiosk';
import { missingInfo, Slip, SlipLink } from '../lib/procedures';
import { CONG_DICH_VU_CONG, TRUNG_TAM } from '../lib/trungTam';
import { buttonPrimary, buttonSecondary, card } from './ui';
import { getYouTubeId, VideoDialog } from './VideoDialog';

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Thông tin dài thì chỉ in đậm phần chính ("03 ngày làm việc"), phần giải thích để chữ thường. */
const Fact: React.FC<{ label: string; text: string; children?: React.ReactNode; className?: string }> = ({ label, text, children, className = '' }) => {
  // "Trực tuyến: 0 đồng. Trực tiếp: 8.000đ" đọc dễ hơn khi mỗi cách nộp một dòng
  const value = capitalize(text.replace(/^-\s*/, '').replace(/\.\s+(?=Trực tiếp:)/, '\n'));
  const isShort = value.length <= 60 || value.startsWith('Trực tuyến:');
  const cut = isShort ? -1 : value.search(/\n|[.;,]\s+(?=[Tt]rường hợp)|\.\s+(?=[A-ZĐ])/);
  const lead = isShort ? value : cut > 0 && cut <= 80 ? value.slice(0, cut) : '';
  const rest = lead ? value.slice(lead.length).replace(/^[\s.;,]+/, '') : value;

  return (
    <div className={`px-4 sm:px-5 py-3.5 ${className}`}>
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="whitespace-pre-line wrap-anywhere">
        {lead && <span className="block font-semibold">{lead}</span>}
        {rest && <span className="block">{capitalize(rest)}</span>}
        {children}
      </dd>
    </div>
  );
};

const Documents: React.FC<{ slip: Slip }> = ({ slip }) => {
  const { checked, toggle } = useChecklist(slip.code);
  const count = slip.documents.filter((doc) => checked.includes(doc)).length;
  const isComplete = count === slip.documents.length;

  return (
    <fieldset className="px-4 sm:px-5 py-4 border-t border-line">
      <legend className="sr-only">Giấy tờ cần chuẩn bị, đánh dấu những thứ đã có</legend>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 mb-1">
        <p className="font-semibold">Giấy tờ cần chuẩn bị</p>
        <p role="status" className={`text-sm font-medium ${count > 0 ? 'text-done' : 'text-ink-soft'}`}>
          {isComplete ? (
            <span className="inline-flex items-center gap-1.5">
              <CircleCheck className="w-5 h-5" aria-hidden="true" /> Đã đủ giấy tờ
            </span>
          ) : (
            `Đã có ${count}/${slip.documents.length}`
          )}
        </p>
      </div>
      {slip.documents.map((doc, index) => (
        <label key={index} className="flex items-start gap-3 min-h-11 py-2.5 cursor-pointer border-t border-gray-100 first-of-type:border-t-0 has-checked:text-done">
          <input
            type="checkbox"
            checked={checked.includes(doc)}
            onChange={() => toggle(doc)}
            className="w-6 h-6 shrink-0 accent-done"
          />
          <span className="wrap-anywhere">{doc}</span>
        </label>
      ))}
    </fieldset>
  );
};

interface ProcedureSlipProps {
  slip: Slip;
  heading?: 'h1' | 'h3';
  /** Xem trước trong trang Quản trị: không có nút bấm */
  preview?: boolean;
}

export const ProcedureSlip: React.FC<ProcedureSlipProps> = ({ slip, heading: Heading = 'h3', preview = false }) => {
  const [openVideo, setOpenVideo] = useState<{ video: SlipLink; youtubeId: string } | null>(null);
  const missing = missingInfo(slip);
  const fillable = formForProcedure(slip.code);
  const url = `${window.location.origin}${window.location.pathname}${procedureHref(slip.code)}`;
  const canShare = !isKiosk && typeof navigator.share === 'function';

  return (
    <article className={`${card} overflow-hidden`}>
      <header className="px-4 sm:px-5 py-4 bg-admin-50 border-t-4 border-admin-500">
        <p className="text-sm font-semibold text-admin-800">Phiếu hướng dẫn</p>
        <Heading className="font-bold leading-snug text-xl wrap-anywhere">{slip.name}</Heading>
        {fillable && !preview && (
          <a href={formHref(fillable.id)} className={`${buttonPrimary} mt-3 w-full sm:w-auto`}>
            <PenLine className="w-5 h-5 shrink-0" aria-hidden="true" /> Điền đơn giúp tôi
          </a>
        )}
      </header>

      <dl className="grid sm:grid-cols-2 divide-y divide-line sm:divide-y-0">
        {slip.duration && <Fact label="Thời gian giải quyết" text={slip.duration} className="sm:border-r sm:border-line last:border-r-0" />}
        {slip.fee && <Fact label="Lệ phí" text={slip.fee} />}
        {slip.submit && (
          <Fact label="Nơi nộp" text={slip.submit} className="sm:col-span-2 sm:border-t sm:border-line sm:first:border-t-0">
            {/dịch vụ công/i.test(slip.submit) && !preview && (
              <a href={CONG_DICH_VU_CONG} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 min-h-11 font-medium text-admin-700 underline underline-offset-4">
                Mở Cổng Dịch vụ công <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            )}
          </Fact>
        )}
      </dl>

      {slip.documents.length > 0 && <Documents slip={slip} />}

      {(slip.notes.length > 0 || missing.length > 0) && (
        <div className="px-4 sm:px-5 pb-4 space-y-1.5 text-ink-soft">
          {slip.notes.map((note, index) => <p key={index}>{note}</p>)}
          {missing.length > 0 && (
            <p>Phiếu chưa có thông tin về {missing.join(', ')}. Vui lòng hỏi cán bộ trước khi đi nộp.</p>
          )}
        </div>
      )}

      {!preview && (
        <div className="flex flex-wrap gap-2 px-4 sm:px-5 pb-5">
          {slip.forms.map((form, index) => (
            <a key={form.url} href={form.url} target="_blank" rel="noopener noreferrer" className={index === 0 && !fillable ? buttonPrimary : buttonSecondary}>
              <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
              {slip.forms.length === 1 ? 'Tải mẫu đơn' : `Tải ${form.label.charAt(0).toLowerCase()}${form.label.slice(1)}`}
            </a>
          ))}
          {slip.videos.map((video) => {
            const youtubeId = getYouTubeId(video.url);
            const label = <><Play className="w-5 h-5 shrink-0" aria-hidden="true" /> {slip.videos.length === 1 ? 'Xem video hướng dẫn' : video.label}</>;
            return youtubeId ? (
              <button key={video.url} type="button" onClick={() => setOpenVideo({ video, youtubeId })} className={buttonSecondary}>{label}</button>
            ) : (
              <a key={video.url} href={video.url} target="_blank" rel="noopener noreferrer" className={buttonSecondary}>{label}</a>
            );
          })}
          {isKiosk && (
            <a href={url} className={slip.forms.length === 0 && !fillable ? buttonPrimary : buttonSecondary}>
              <Smartphone className="w-5 h-5 shrink-0" aria-hidden="true" /> Lấy phiếu về điện thoại
            </a>
          )}
          <a href={TRUNG_TAM.hotlineTel} className={buttonSecondary}>
            <Phone className="w-5 h-5 shrink-0" aria-hidden="true" /> Hỏi cán bộ {TRUNG_TAM.hotline}
          </a>
          {canShare && (
            <button
              type="button"
              // Người dùng bấm hủy bảng chia sẻ cũng bị tính là lỗi, bỏ qua
              onClick={() => navigator.share({ title: slip.name, text: `Phiếu hướng dẫn: ${slip.name}`, url }).catch(() => {})}
              className={buttonSecondary}
            >
              <Share2 className="w-5 h-5 shrink-0" aria-hidden="true" /> Gửi cho người nhà
            </button>
          )}
        </div>
      )}

      {slip.legalBasis && (
        <details className="group border-t border-line">
          <summary className="flex items-center justify-between min-h-11 px-4 sm:px-5 text-sm font-medium text-ink-soft cursor-pointer hover:text-ink -outline-offset-2">
            Căn cứ pháp lý
            <ChevronDown className="w-5 h-5 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <p className="px-4 sm:px-5 pb-4 text-sm text-ink-soft whitespace-pre-line wrap-anywhere">{slip.legalBasis}</p>
        </details>
      )}

      {openVideo && <VideoDialog {...openVideo} onClose={() => setOpenVideo(null)} />}
    </article>
  );
};
