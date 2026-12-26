import React from 'react';
import { ChevronRight, Keyboard, Mic, TriangleAlert } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { buttonPrimary, buttonSecondary, card, sectionTitle } from '../../components/ui';
import { formHref, procedureHref, TAB_HASH } from '../../hooks/useHashRoute';
import { FormInfo } from '../../lib/forms';
import { clearAnswers, setWantsVoice, useAnswers } from '../../lib/forms/draft';
import { nextStep, REVIEW_STEP } from '../../lib/forms/engine';
import { FormDef } from '../../lib/forms/types';
import { hasPrinter, isKiosk } from '../../lib/kiosk';
import { unlockSpeaker } from '../../lib/speaker';
import { goToStep } from './steps';

const bigButton = 'w-full min-h-14 text-lg';
const canDictate = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
// Trình duyệt nằm trong Zalo, Facebook thường không cho dùng micro và không tải được tệp về máy
const appName = /Zalo/i.exec(navigator.userAgent) ? 'Zalo' : /FBAN|FBAV/.exec(navigator.userAgent) ? 'Facebook' : null;

/** Trước khi điền: cần chuẩn bị gì, thông tin đi đâu, trả lời bằng cách nào. */
export const FormIntro: React.FC<{ form: FormDef; info: FormInfo }> = ({ form, info }) => {
  const answers = useAnswers(form.id);
  const step = nextStep(form, answers);
  const isStarted = Object.keys(answers).length > 0;
  const fillsHere = !isKiosk || hasPrinter;

  const start = (wantsVoice: boolean) => {
    if (wantsVoice) unlockSpeaker();
    setWantsVoice(wantsVoice);
    goToStep(form.id, step);
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 lg:py-10">
      <nav aria-label="Vị trí trang" className="flex items-center mb-2 font-medium text-admin-700">
        <a href={TAB_HASH.forms} className="inline-flex items-center min-h-11 underline underline-offset-4 hover:text-admin-800">Điền đơn</a>
        <ChevronRight className="w-5 h-5 mx-1 text-ink-soft" aria-hidden="true" />
      </nav>
      <h1 className="text-2xl sm:text-3xl font-bold leading-tight">{form.title}</h1>
      <p className="mt-2">Tôi hỏi từng câu ngắn, bà con nói hoặc gõ để trả lời. Xong tôi điền vào đúng mẫu để bà con in ra và ký.</p>

      {isKiosk && (
        <section className={`${card} mt-6 p-5 flex flex-col items-center gap-3 text-center`}>
          <h2 className="font-semibold text-lg">Quét mã để điền trên điện thoại của bà con</h2>
          <QRCodeSVG value={`${window.location.origin}${window.location.pathname}${formHref(form.id)}`} size={224} className="w-56 h-56 max-w-full" title="Mã QR mở trang điền đơn" />
          <p className="text-ink-soft">Mở máy ảnh hoặc Zalo trên điện thoại rồi quét. Điền ở nhà cũng được.</p>
        </section>
      )}

      {appName && (
        <p className="mt-6 flex gap-2.5 p-4 rounded-xl bg-gold/25">
          <TriangleAlert className="w-6 h-6 shrink-0" aria-hidden="true" />
          <span>Bà con đang mở trang trong {appName} nên có thể không nói được và không tải được tờ khai. Bấm nút ba chấm ở góc màn hình, chọn mở bằng Chrome hoặc Safari.</span>
        </p>
      )}

      {fillsHere && (
        <div className="mt-6 space-y-3">
          {isStarted && <p className="font-medium">{step === REVIEW_STEP ? 'Tờ khai này bà con đã ghi xong, còn xem lại.' : 'Bà con đang điền dở tờ khai này.'}</p>}
          {canDictate && step !== REVIEW_STEP && (
            <button type="button" onClick={() => start(true)} className={`${buttonPrimary} ${bigButton}`}>
              <Mic className="w-6 h-6 shrink-0" aria-hidden="true" /> {isStarted ? 'Điền tiếp bằng giọng nói' : 'Trả lời bằng giọng nói'}
            </button>
          )}
          <button type="button" onClick={() => start(false)} className={`${canDictate && step !== REVIEW_STEP ? buttonSecondary : buttonPrimary} ${bigButton}`}>
            {step === REVIEW_STEP ? 'Xem lại tờ khai' : <><Keyboard className="w-6 h-6 shrink-0" aria-hidden="true" /> {isStarted ? 'Gõ tiếp' : 'Tôi muốn tự gõ'}</>}
          </button>
          {isStarted && <button type="button" onClick={() => clearAnswers(form.id)} className={`${buttonSecondary} ${bigButton}`}>Làm lại từ đầu</button>}
        </div>
      )}

      <section className="mt-8">
        <h2 className={sectionTitle}>Để sẵn bên cạnh</h2>
        <ul className="space-y-1.5 list-disc pl-6">
          {form.prepare.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <a href={procedureHref(info.procedures[0])} className="mt-2 inline-flex items-center min-h-11 font-medium text-admin-700 underline underline-offset-4">Xem đủ giấy tờ phải nộp</a>
      </section>

      {fillsHere && (
        <section className="mt-8">
          <h2 className={sectionTitle}>Thông tin của bà con đi đâu?</h2>
          <ul className="space-y-1.5 list-disc pl-6">
            <li>Câu trả lời chỉ nằm trên máy này. Trung tâm không nhận, không lưu. {isKiosk ? 'Bà con đi khỏi là máy tự xóa.' : 'Đóng trang là mất.'}</li>
            {canDictate && <li>Khi bà con nói, giọng nói được dịch vụ của Google hoặc Apple trên máy đổi thành chữ. Không muốn vậy thì bà con gõ.</li>}
            <li>Số căn cước, số điện thoại thì bấm{isKiosk ? '' : ' hoặc quét mã trên thẻ'}, không đọc thành tiếng.</li>
          </ul>
        </section>
      )}
    </div>
  );
};
