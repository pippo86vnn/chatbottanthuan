import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Eye, Loader2, Printer, Share2 } from 'lucide-react';
import { buttonPrimary, buttonSecondary, card, sectionTitle } from '../../components/ui';
import { procedureHref } from '../../hooks/useHashRoute';
import { FormInfo } from '../../lib/forms';
import { useAnswers, useDrafts } from '../../lib/forms/draft';
import { REVIEW_STEP, summaryOf } from '../../lib/forms/engine';
import { FormDef } from '../../lib/forms/types';
import { hasPrinter, isKiosk } from '../../lib/kiosk';
import { isSpeakerUnlocked, speak } from '../../lib/speaker';
import { CONG_DICH_VU_CONG, TRUNG_TAM } from '../../lib/trungTam';
import { ClearAnswers } from './ReviewStep';
import { StepBar } from './steps';

const bigButton = 'w-full min-h-14 text-lg';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Trình duyệt cũ hoặc trình duyệt trong Zalo: chép theo cách cũ
    const area = document.createElement('textarea');
    area.value = text;
    area.readOnly = true; // không bật bàn phím
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    area.setSelectionRange(0, text.length); // iPhone đời cũ không nhận select() với ô chỉ đọc
    const isCopied = document.execCommand('copy');
    area.remove();
    return isCopied;
  }
}

const removePrintFrame = () => document.getElementById('khung-in')?.remove();

/** In thẳng từ trang, không mở thẻ mới: kiosk mở thẻ khác thì không quay lại được. */
function printFile(url: string) {
  removePrintFrame();
  const frame = document.createElement('iframe');
  frame.id = 'khung-in';
  frame.title = 'Tờ khai để in';
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.src = url;
  frame.onload = () => frame.contentWindow?.print();
  document.body.append(frame);
}

/** Từng mục kèm nút Chép, để dán sang mẫu điện tử trên Cổng Dịch vụ công. */
const CopyList: React.FC<{ form: FormDef }> = ({ form }) => {
  const answers = useAnswers(form.id);
  const [last, setLast] = useState<{ id: string; isCopied: boolean } | null>(null);
  // Câu chỉ để rẽ nhánh ("Có ghi tên cha không?") không có chữ nào trên tờ khai
  const groups = summaryOf(form, answers)
    .map(({ rows, ...rest }) => ({ ...rest, rows: rows.filter((row) => row.written) }))
    .filter(({ sameAs, rows }) => sameAs || rows.length > 0);
  return (
    <div className="space-y-6">
      {groups.map(({ group, sameAs, rows }) => (
        <section key={group.id}>
          <h3 className="mb-2 font-semibold text-lg">{group.title}</h3>
          {sameAs && <p className="text-ink-soft">Chép lại phần “{sameAs}”.</p>}
          <ul className={rows.length > 0 ? `${card} divide-y divide-line overflow-hidden` : undefined}>
            {rows.map(({ question, written }) => (
              <li key={question.id} className="flex flex-wrap items-center gap-x-2 pl-4 pr-1.5 py-1.5">
                <span className="flex-[1_1_10rem] min-w-0">
                  <span className="block text-sm text-ink-soft">{question.label}</span>
                  <span className="block font-semibold wrap-anywhere">{written}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Chép ${question.label.toLocaleLowerCase('vi')}`}
                  onClick={async () => setLast({ id: question.id, isCopied: await copyText(written) })}
                  className="inline-flex items-center gap-1.5 min-h-11 px-3 ml-auto rounded-lg font-medium text-admin-700 hover:bg-admin-50"
                >
                  {last?.id === question.id && last.isCopied ? <><Check className="w-5 h-5" aria-hidden="true" /> Đã chép</> : <><Copy className="w-5 h-5" aria-hidden="true" /> Chép</>}
                </button>
                {last?.id === question.id && !last.isCopied && (
                  <span role="alert" className="basis-full pb-2 pr-2.5 text-alert">
                    Máy này không cho chép. Bà con nhấn giữ vào dòng chữ ở trên rồi chọn Sao chép.
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p role="status" className="sr-only">{last?.isCopied ? 'Đã chép' : ''}</p>
    </div>
  );
};

/** Tờ khai đã điền: tạo PDF ngay trên máy, rồi tải, gửi, in hoặc chép sang Cổng. */
export const ResultStep: React.FC<{ form: FormDef; info: FormInfo }> = ({ form, info }) => {
  const answers = useAnswers(form.id);
  const { wantsVoice } = useDrafts();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ file: File; url: string } | 'failed' | null>(null);

  useEffect(() => {
    let isCurrent = true;
    let url = '';
    setResult(null);
    (async () => {
      try {
        // Phần tạo PDF nặng nên chỉ tải khi tới bước này
        const [{ buildPdf }, { loadAsset }] = await Promise.all([import('../../lib/forms/pdf'), import('../../lib/forms/assets')]);
        const bytes = await buildPdf(form, answers, loadAsset);
        if (!isCurrent) return;
        const file = new File([bytes as BlobPart], `to-khai-${form.id}.pdf`, { type: 'application/pdf' });
        url = URL.createObjectURL(file);
        setResult({ file, url });
      } catch (error) {
        console.error('Lỗi tạo tờ khai:', error);
        if (isCurrent) setResult('failed');
      }
    })();
    return () => {
      isCurrent = false;
      removePrintFrame();
      if (url) URL.revokeObjectURL(url);
    };
  }, [form, answers, attempt]);

  // Thử lại tại chỗ trước; vẫn không được thì tải lại cả trang, vì có trình duyệt nhớ luôn lần tải hỏng. Kiosk không lưu bản đang ghi nên không tải lại.
  const retry = () => (attempt > 0 && !isKiosk ? window.location.reload() : setAttempt(attempt + 1));

  const file = result && result !== 'failed' ? result : null;

  // Đang nói chuyện thì báo một câu cho trọn, việc còn lại là bấm nút
  useEffect(() => {
    if (!wantsVoice || !file || !isSpeakerUnlocked()) return;
    return speak(`Tờ khai đã điền xong. Bà con bấm ${hasPrinter ? 'In tờ khai' : 'Tải về máy, rồi in ra'} và ký tên.`).stop;
  }, [wantsVoice, file]);

  const canShare = !isKiosk && file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file.file] });
  const slipLink = <a href={procedureHref(info.procedures[0])} className="font-medium text-admin-700 underline underline-offset-4">phiếu hướng dẫn</a>;

  return (
    <>
      <StepBar formId={form.id} previous={REVIEW_STEP} previousLabel="Sửa lại" progress={1} />
      <div className="max-w-2xl mx-auto px-4 pt-5 pb-8 lg:pt-10">
        <h1 className="text-2xl sm:text-3xl font-bold leading-tight">{file ? 'Tờ khai đã điền xong' : result === 'failed' ? 'Chưa tạo được tờ khai' : 'Đang tạo tờ khai'}</h1>
        <p className="mt-1.5 text-ink-soft">{form.title}</p>

        <div className="mt-5 space-y-3">
          {!result && (
            <p role="status" data-busy className="flex items-center gap-3 py-4 text-lg">
              <Loader2 className="w-7 h-7 shrink-0 text-admin-700 animate-spin" aria-hidden="true" /> Đang điền vào mẫu, bà con chờ một chút…
            </p>
          )}
          {result === 'failed' && (
            <div role="alert" className={`${card} p-5`}>
              <p className="mb-4 font-medium">Bà con kiểm tra lại mạng rồi thử lại. Các câu trả lời vẫn còn trên máy.</p>
              <button type="button" onClick={retry} className={buttonPrimary}>Thử lại</button>
            </div>
          )}
          {file && hasPrinter && (
            <button type="button" onClick={() => printFile(file.url)} className={`${buttonPrimary} ${bigButton}`}>
              <Printer className="w-6 h-6 shrink-0" aria-hidden="true" /> In tờ khai
            </button>
          )}
          {file && !isKiosk && (
            <>
              <a href={file.url} download={file.file.name} className={`${buttonPrimary} ${bigButton}`}>
                <Download className="w-6 h-6 shrink-0" aria-hidden="true" /> Tải về máy
              </a>
              {canShare && (
                <button
                  type="button"
                  // Bấm hủy bảng chia sẻ cũng bị tính là lỗi, bỏ qua
                  onClick={() => navigator.share({ files: [file.file], title: form.title }).catch(() => {})}
                  className={`${buttonSecondary} ${bigButton}`}
                >
                  <Share2 className="w-6 h-6 shrink-0" aria-hidden="true" /> Gửi qua Zalo hoặc ứng dụng khác
                </button>
              )}
              <a href={file.url} target="_blank" rel="noopener" className={`${buttonSecondary} ${bigButton}`}>
                <Eye className="w-6 h-6 shrink-0" aria-hidden="true" /> Xem hoặc in
              </a>
            </>
          )}
        </div>

        <section className="mt-8">
          <h2 className={sectionTitle}>Việc còn lại</h2>
          <ol className="space-y-2 list-decimal pl-6">
            {form.isSubmittedOnline ? (
              <>
                <li>Trung tâm nhận thủ tục này trên Cổng Dịch vụ công. {isKiosk ? 'Bà con cầm tờ khai vừa in, nhờ cán bộ tại quầy chỉ cách nhập.' : 'Bà con mở Cổng, rồi chép từng mục ở danh sách dưới đây sang.'}</li>
                <li>Gửi kèm ảnh các giấy tờ ghi trong {slipLink}.</li>
                <li>Cần nộp giấy thì in tờ khai ra giấy A4, ký tên và ghi ngày ở cuối.</li>
              </>
            ) : (
              <>
                <li>{isKiosk ? 'Bấm “In tờ khai” ở trên, rồi lấy giấy ở máy in.' : 'In tờ khai ra giấy A4. Không có máy in thì gửi tệp cho tiệm in.'}</li>
                <li>Chỗ nào còn chấm thì viết tay vào, rồi ký tên và ghi ngày ở cuối.</li>
                <li>Nộp cùng các giấy tờ ghi trong {slipLink}.</li>
              </>
            )}
            {form.reminder && <li>{form.reminder}</li>}
          </ol>
          <p className="mt-3">Chưa rõ chỗ nào, bà con gọi <a href={TRUNG_TAM.hotlineTel} className="font-medium text-admin-700 underline underline-offset-4 whitespace-nowrap">{TRUNG_TAM.hotline}</a>.</p>
        </section>

        {form.isSubmittedOnline && !isKiosk && (
          <section className="mt-8">
            <h2 className={sectionTitle}>Chép sang Cổng Dịch vụ công</h2>
            <p className="mb-4">
              Bấm Chép, rồi sang Cổng chạm giữ vào ô cần điền và chọn Dán.{' '}
              <a href={CONG_DICH_VU_CONG} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 min-h-11 font-medium text-admin-700 underline underline-offset-4">
                Mở Cổng Dịch vụ công <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            </p>
            <CopyList form={form} />
          </section>
        )}

        <section className="mt-8 pt-6 border-t border-line">
          <p className="mb-3 text-ink-soft">
            {isKiosk
              ? 'In xong, bà con bấm nút dưới đây để người sau không thấy thông tin của mình.'
              : 'Thông tin vừa ghi vẫn còn trên máy này cho tới khi bà con đóng trang. Dùng máy chung với người khác thì xóa đi sau khi xong.'}
          </p>
          <ClearAnswers form={form} />
        </section>
      </div>
    </>
  );
};
