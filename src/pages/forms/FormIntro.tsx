import React, { useState } from 'react';
import { ChevronRight, FileCheck, Keyboard, Mic, TriangleAlert } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { buttonPrimary, buttonSecondary, card, sectionTitle } from '../../components/ui';
import { formHref, procedureHref, TAB_HASH } from '../../hooks/useHashRoute';
import { FormInfo } from '../../lib/forms';
import { clearAnswers, setWantsVoice, useAnswers, useDrafts } from '../../lib/forms/draft';
import { nextStep, REVIEW_STEP } from '../../lib/forms/engine';
import { FormDef } from '../../lib/forms/types';
import { hasPrinter, isKiosk } from '../../lib/kiosk';
import { askForMic, canListen, MIC_PROBLEMS } from '../../lib/listener';
import { unlockSpeaker, useVietnameseVoice } from '../../lib/speaker';
import { goToStep } from './steps';

const bigButton = 'w-full min-h-14 text-lg';
// Trình duyệt nằm trong Zalo, Facebook thường không cho dùng micro và không tải được tệp về máy
const appName = /Zalo/i.exec(navigator.userAgent) ? 'Zalo' : /FBAN|FBAV/.exec(navigator.userAgent) ? 'Facebook' : null;

const GREETING = 'Chào bà con. Tôi hỏi từng câu, bà con cứ trả lời tự nhiên. Chưa nghe kịp hay không nhớ thì cứ nói vậy.';
const COMMANDS = [
  { say: 'Đọc lại', then: 'nghe lại câu hỏi' },
  { say: 'Bỏ qua', then: 'để trống mục không nhớ' },
  { say: 'Câu trước', then: 'sửa câu vừa trả lời' },
  { say: 'Chờ chút', then: 'tạm dừng để đi lấy giấy tờ' },
  { say: 'Tự gõ', then: 'gõ riêng câu đó' },
];

/** Hai cách trả lời: nói chuyện đứng trước, bấm và gõ đứng sau. */
const WayButton: React.FC<{ Icon: React.ElementType; title: string; note: string; className: string; disabled?: boolean; onClick: () => void }> = ({ Icon, title, note, className, disabled, onClick }) => (
  <button type="button" onClick={onClick} disabled={disabled} className={`${className} w-full gap-3.5 px-5 py-3.5`}>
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
  const { wantsVoice } = useDrafts();
  const hasVoice = useVietnameseVoice();
  const [isAskingMic, setIsAskingMic] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const step = nextStep(form, answers);
  const isStarted = Object.keys(answers).length > 0;
  const fillsHere = !isKiosk || hasPrinter;

  const talk = async () => {
    unlockSpeaker();
    setProblem(null);
    setIsAskingMic(true);
    const micProblem = await askForMic();
    setIsAskingMic(false);
    if (micProblem) {
      setProblem(MIC_PROBLEMS[micProblem]);
      return;
    }
    setWantsVoice(true);
    goToStep(form.id, step, { lead: isStarted ? 'Tôi hỏi tiếp từ chỗ đang ghi dở.' : GREETING });
  };
  const type = () => {
    setWantsVoice(false);
    goToStep(form.id, step);
  };
  const review = () => {
    if (wantsVoice) unlockSpeaker();
    goToStep(form.id, step);
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 lg:py-10">
      <nav aria-label="Vị trí trang" className="flex items-center mb-2 font-medium text-admin-700">
        <a href={TAB_HASH.forms} className="inline-flex items-center min-h-11 underline underline-offset-4 hover:text-admin-800">Điền đơn</a>
        <ChevronRight className="w-5 h-5 mx-1 text-ink-soft" aria-hidden="true" />
      </nav>
      <h1 className="text-2xl sm:text-3xl font-bold leading-tight">{form.title}</h1>
      <p className="mt-2">Tôi hỏi từng câu ngắn, bà con trả lời, tôi ghi vào đúng mẫu để bà con in ra và ký.</p>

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
          {step === REVIEW_STEP ? (
            <button type="button" onClick={review} className={`${buttonPrimary} ${bigButton}`}>
              <FileCheck className="w-6 h-6 shrink-0" aria-hidden="true" /> Xem lại tờ khai
            </button>
          ) : (
            <>
              {canListen && (
                <WayButton
                  Icon={Mic} title={isStarted ? 'Nói chuyện để điền tiếp' : 'Nói chuyện để điền đơn'} note="Tôi hỏi thành tiếng, bà con trả lời, tôi ghi giúp."
                  className={buttonPrimary} disabled={isAskingMic} onClick={talk}
                />
              )}
              {isAskingMic && <p role="status" className="font-medium">Máy hỏi quyền dùng micro thì bà con bấm Cho phép.</p>}
              {problem && <p role="alert" className="font-medium text-alert">{problem} Chưa được thì bà con tự bấm và gõ.</p>}
              <WayButton
                Icon={Keyboard} title={isStarted ? 'Tự bấm và gõ tiếp' : 'Tự bấm và gõ'} note="Bà con chọn và gõ từng câu trên màn hình."
                className={canListen ? buttonSecondary : buttonPrimary} onClick={type}
              />
            </>
          )}
          {isStarted && <button type="button" onClick={() => clearAnswers(form.id)} className={`${buttonSecondary} ${bigButton}`}>Làm lại từ đầu</button>}
          {!canListen && !appName && <p className="text-ink-soft">Trình duyệt này không nghe được tiếng nói. Muốn nói chuyện để điền đơn, bà con mở trang bằng Chrome, Edge hoặc Safari.</p>}
        </div>
      )}

      <section className="mt-8">
        <h2 className={sectionTitle}>Để sẵn bên cạnh</h2>
        <ul className="space-y-1.5 list-disc pl-6">
          {form.prepare.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <a href={procedureHref(info.procedures[0])} className="mt-2 inline-flex items-center min-h-11 font-medium text-admin-700 underline underline-offset-4">Xem đủ giấy tờ phải nộp</a>
      </section>

      {fillsHere && canListen && (
        <section className="mt-8">
          <h2 className={sectionTitle}>Lúc nói chuyện, bà con có thể bảo tôi</h2>
          <ul className="space-y-1.5 list-disc pl-6">
            {COMMANDS.map(({ say, then }) => <li key={say}><strong className="font-semibold">“{say}”</strong>: {then}.</li>)}
          </ul>
          {!hasVoice && <p className="mt-3">Máy này chưa có giọng đọc tiếng Việt: câu hỏi hiện trên màn hình, bà con đọc rồi trả lời bằng lời.</p>}
        </section>
      )}

      {fillsHere && (
        <section className="mt-8">
          <h2 className={sectionTitle}>Thông tin của bà con đi đâu?</h2>
          <ul className="space-y-1.5 list-disc pl-6">
            <li>Câu trả lời chỉ nằm trên máy này. Trung tâm không nhận, không lưu. {isKiosk ? 'Bà con đi khỏi là máy tự xóa.' : 'Đóng trang là mất.'}</li>
            {canListen && <li>Khi bà con nói, trình duyệt nhờ dịch vụ của Google, Apple hoặc Microsoft đổi tiếng nói thành chữ. Không muốn vậy thì bà con gõ.</li>}
            <li>Số căn cước, số điện thoại thì bấm{isKiosk ? '' : ' hoặc quét mã trên thẻ'}, không đọc thành tiếng.</li>
            {canListen && !isKiosk && <li>Tôi đọc lại họ tên, địa chỉ để bà con kiểm tra. Chỗ đông người thì nên tự gõ.</li>}
          </ul>
        </section>
      )}
    </div>
  );
};
