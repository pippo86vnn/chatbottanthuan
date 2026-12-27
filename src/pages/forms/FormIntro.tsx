import React from 'react';
import { AudioLines, ChevronRight, FileCheck, Keyboard, TriangleAlert } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { buttonPrimary, buttonSecondary, card, sectionTitle } from '../../components/ui';
import { formHref, procedureHref, TAB_HASH } from '../../hooks/useHashRoute';
import { FormInfo } from '../../lib/forms';
import { clearAnswers, useAnswers } from '../../lib/forms/draft';
import { nextStep, REVIEW_STEP } from '../../lib/forms/engine';
import { FormDef } from '../../lib/forms/types';
import { canFillHere, isKiosk } from '../../lib/kiosk';
import { canListen } from '../../lib/listener';
import { canTalk } from '../../lib/liveSession';
import { startTalking, StepLink } from './steps';

const bigButton = 'w-full min-h-14 text-lg';
// Trình duyệt nằm trong Zalo, Facebook thường không cho dùng micro và không tải được tệp về máy
const appName = /Zalo/i.exec(navigator.userAgent) ? 'Zalo' : /FBAN|FBAV/.exec(navigator.userAgent) ? 'Facebook' : null;

export const InAppNotice: React.FC = () =>
  appName && (
    <p className="mt-6 flex gap-2.5 p-4 rounded-xl bg-gold/25">
      <TriangleAlert className="w-6 h-6 shrink-0" aria-hidden="true" />
      <span>Bà con đang mở trang trong {appName} nên có thể không nói được và không tải được tờ khai. Bấm nút ba chấm ở góc màn hình, chọn mở bằng Chrome hoặc Safari.</span>
    </p>
  );

/** Hai cách trả lời: trò chuyện đứng trước, bấm và gõ đứng sau. */
export const WayButton: React.FC<{ Icon: React.ElementType; title: string; note: string; className: string; onClick: () => void }> = ({ Icon, title, note, className, onClick }) => (
  <button type="button" onClick={onClick} className={`${className} w-full gap-3.5 px-5 py-3.5`}>
    <Icon className="w-8 h-8 shrink-0" aria-hidden="true" />
    <span className="flex-1 text-left">
      <span className="block text-lg">{title}</span>
      <span className="block font-normal">{note}</span>
    </span>
  </button>
);

/** Trước khi điền: trả lời bằng cách nào, cần chuẩn bị gì, thông tin đi đâu. */
export const FormIntro: React.FC<{ form: FormDef; info: FormInfo }> = ({ form, info }) => {
  const answers = useAnswers(form.id);
  const step = nextStep(form, answers);
  const isStarted = Object.keys(answers).length > 0;

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 lg:py-10">
      <nav aria-label="Vị trí trang" className="flex items-center mb-2 font-medium text-admin-700">
        <a href={TAB_HASH.forms} className="inline-flex items-center min-h-11 underline underline-offset-4 hover:text-admin-800">Điền đơn</a>
        <ChevronRight className="w-5 h-5 mx-1 text-ink-soft" aria-hidden="true" />
      </nav>
      <h1 className="text-2xl sm:text-3xl font-bold leading-tight">{form.title}</h1>
      <p className="mt-2">Tôi hỏi từng câu, bà con trả lời, tôi ghi vào đúng mẫu để bà con in ra và ký.</p>

      {isKiosk && (
        <section className={`${card} mt-6 p-5 flex flex-col items-center gap-3 text-center`}>
          <h2 className="font-semibold text-lg">Quét mã để điền trên điện thoại của bà con</h2>
          <QRCodeSVG value={`${window.location.origin}${window.location.pathname}${formHref(form.id)}`} size={224} className="w-56 h-56 max-w-full" title="Mã QR mở trang điền đơn" />
          <p className="text-ink-soft">Mở máy ảnh hoặc Zalo trên điện thoại rồi quét. Điền ở nhà cũng được.</p>
        </section>
      )}

      <InAppNotice />

      {canFillHere && (
        <div className="mt-6 space-y-3">
          {isStarted && <p className="font-medium">{step === REVIEW_STEP ? 'Tờ khai này bà con đã ghi xong, còn xem lại.' : 'Bà con đang điền dở tờ khai này.'}</p>}
          {step === REVIEW_STEP ? (
            <StepLink formId={form.id} step={step} className={`${buttonPrimary} ${bigButton}`}>
              <FileCheck className="w-6 h-6 shrink-0" aria-hidden="true" /> Xem lại tờ khai
            </StepLink>
          ) : (
            <>
              {canTalk && (
                <WayButton
                  Icon={AudioLines} title={isStarted ? 'Trò chuyện để điền tiếp' : 'Trò chuyện để điền đơn'} note="Tôi hỏi bằng giọng nói, bà con cứ trả lời tự nhiên."
                  className={buttonPrimary} onClick={() => startTalking(form.id)}
                />
              )}
              <StepLink formId={form.id} step={step} className={`${canTalk ? buttonSecondary : buttonPrimary} ${bigButton}`}>
                <Keyboard className="w-6 h-6 shrink-0" aria-hidden="true" /> {isStarted ? 'Tự bấm và gõ tiếp' : 'Tự bấm và gõ'}
              </StepLink>
            </>
          )}
          {isStarted && <button type="button" onClick={() => clearAnswers(form.id)} className={`${buttonSecondary} ${bigButton}`}>Làm lại từ đầu</button>}
          {!canTalk && !appName && <p className="text-ink-soft">Trình duyệt này không trò chuyện được. Muốn nói để điền đơn, bà con mở trang bằng Chrome, Edge hoặc Safari.</p>}
        </div>
      )}

      <section className="mt-8">
        <h2 className={sectionTitle}>Để sẵn bên cạnh</h2>
        <ul className="space-y-1.5 list-disc pl-6">
          {form.prepare.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <a href={procedureHref(info.procedures[0])} className="mt-2 inline-flex items-center min-h-11 font-medium text-admin-700 underline underline-offset-4">Xem đủ giấy tờ phải nộp</a>
      </section>

      {canFillHere && canTalk && (
        <section className="mt-8">
          <h2 className={sectionTitle}>Lúc trò chuyện</h2>
          <ul className="space-y-1.5 list-disc pl-6">
            <li>Câu nào không nhớ, bà con cứ nói “bỏ qua”.</li>
            <li>Tôi ghi sai thì bà con nói cho tôi sửa, hoặc bấm Sửa trên màn hình.</li>
            <li>Mỗi lần trò chuyện tối đa 5 phút. Hết giờ thì bấm “Nói tiếp”, những điều đã ghi vẫn còn.</li>
          </ul>
        </section>
      )}

      {canFillHere && (
        <section className="mt-8">
          <h2 className={sectionTitle}>Thông tin của bà con đi đâu?</h2>
          <ul className="space-y-1.5 list-disc pl-6">
            {canTalk && <li>Khi trò chuyện, tiếng nói và điều bà con kể đi qua máy chủ của Trung tâm tới trợ lý AI của Google để nghe và hiểu. Trung tâm không ghi âm, không lưu lại.</li>}
            <li>Số căn cước, số điện thoại thì bà con bấm trên màn hình{isKiosk ? '' : ' hoặc quét mã trên thẻ'}. Các số này{isKiosk ? '' : ' và ảnh thẻ'} không gửi đi đâu.</li>
            <li>Tờ khai chỉ nằm trên máy này. {isKiosk ? 'Bà con đi khỏi là máy tự xóa.' : 'Đóng trang là mất.'}</li>
            <li>
              Tự bấm và gõ thì câu trả lời không rời khỏi máy.
              {canListen && ' Riêng nút “Bấm để nói” nhờ dịch vụ của Google, Apple hoặc Microsoft đổi tiếng nói thành chữ.'}
            </li>
            {canTalk && <li>Chỗ đông người thì bà con nên tự gõ, để người bên cạnh không nghe thấy.</li>}
          </ul>
        </section>
      )}
    </div>
  );
};
