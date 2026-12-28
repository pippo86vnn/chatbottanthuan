import React, { useEffect, useRef, useState } from 'react';
import { FileText, PenLine, Phone, PhoneOff } from 'lucide-react';
import { useCallClock } from '../hooks/useCallClock';
import { formHref, talkHref } from '../hooks/useHashRoute';
import { formForProcedure } from '../lib/forms';
import { canFillHere } from '../lib/kiosk';
import { createCall } from '../lib/liveCall';
import { INITIAL_SESSION, prepareAudio, SessionPhase } from '../lib/liveSession';
import { Slip } from '../lib/procedures';
import { TRUNG_TAM } from '../lib/trungTam';
import { VoiceBars } from './VoiceBars';

const TITLES: Record<SessionPhase, string> = {
  connecting: 'Đang kết nối…',
  listening: 'Tôi đang nghe',
  thinking: 'Đang tra cứu…',
  speaking: 'Tôi đang trả lời',
  ended: 'Cuộc gọi đã kết thúc',
};

const HINTS: Record<SessionPhase, string> = {
  connecting: 'Máy hỏi quyền dùng micro thì bấm Cho phép.',
  listening: 'Cứ nói tự nhiên, ví dụ: “Tôi muốn làm khai sinh cho con”.',
  thinking: 'Xin chờ tôi một chút.',
  speaking: 'Muốn hỏi thêm thì cứ nói chen vào.',
  ended: '',
};

/** Màn hình gọi toàn trang. Mở ra là gọi ngay; đóng lại thì trả về các phiếu đã tra được. */
export const LiveVoiceCall: React.FC<{ onClose: (slips: Slip[]) => void }> = ({ onClose }) => {
  const [call, setCall] = useState(INITIAL_SESSION);
  const [slips, setSlips] = useState<Slip[]>([]); // gọi lại sau khi rớt vẫn giữ các phiếu của lần gọi trước
  const [attempt, setAttempt] = useState(1);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const barsRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);
  const { phase, said, reply, notice, startedAt } = call;
  const hasEnded = phase === 'ended';
  const clock = useCallClock(startedAt, !hasEnded);

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    setCall(INITIAL_SESSION);
    const session = createCall({
      onChange: setCall,
      onLevel: (level) => barsRef.current?.style.setProperty('--level', level.toFixed(2)),
      onSlip: (slip) => setSlips((found) => [...found.filter(({ code }) => code !== slip.code), slip]),
    });
    session.start();
    return () => session.dispose();
  }, [attempt]);

  useEffect(() => {
    captionRef.current?.scrollTo({ top: captionRef.current.scrollHeight });
  }, [said, reply]);

  const lastSlip = slips[slips.length - 1];
  const form = lastSlip && formForProcedure(lastSlip.code);
  const bigButton = 'inline-flex items-center justify-center gap-2.5 min-h-14 px-7 py-3 rounded-full font-bold text-lg leading-snug';

  return (
    <dialog
      ref={dialogRef}
      aria-label="Gọi Trợ lý AI"
      data-busy={hasEnded ? undefined : true}
      onClose={() => onClose(slips)} // phím Esc, nút Quay lại của Android
      className="w-full h-dvh max-w-none max-h-none m-0 bg-admin-800 text-white backdrop:bg-admin-800 [--focus-ring:var(--color-gold)]"
    >
      <div className="min-h-full max-w-xl mx-auto px-5 pt-6 flex flex-col items-center justify-between gap-3 text-center">
        <p className="text-admin-100">
          {TRUNG_TAM.troLy}
          <span className="block tabular-nums">{clock ? `Đã gọi ${clock}, tối đa 5 phút` : '\u00a0'}</span>
        </p>

        <div className="w-full flex flex-col items-center gap-7">
          <div role="status">
            <h2 className="text-[1.75rem] font-bold leading-tight">{TITLES[phase]}</h2>
            <p className="mt-2 text-lg text-admin-100">{hasEnded ? notice : HINTS[phase]}</p>
          </div>

          {!hasEnded && <VoiceBars ref={barsRef} phase={phase} className="[@media(max-height:45rem)]:[--size:3rem]" />}

          {(said || reply) && (
            <div ref={captionRef} className="relative w-full max-h-[34dvh] overflow-y-auto rounded-xl bg-admin-900 px-5 py-4 text-left space-y-3 text-lg leading-relaxed">
              {said && <p><span className="block text-sm text-admin-200">Tôi nghe được</span>{said}</p>}
              {reply && <p><span className="block text-sm text-admin-200">Tôi trả lời</span>{reply}</p>}
            </div>
          )}

          {lastSlip && (
            <p className="flex items-start gap-2 text-left">
              <FileText className="w-6 h-6 shrink-0" aria-hidden="true" />
              <span>Đã có phiếu hướng dẫn: <strong className="font-semibold">{lastSlip.name}</strong></span>
            </p>
          )}
        </div>

        {/* Dính ở đáy: điện thoại màn hình thấp vẫn luôn thấy nút kết thúc */}
        <div className="sticky bottom-0 self-stretch -mx-5 px-5 pt-3 pb-6 bg-admin-800 flex flex-wrap justify-center gap-3">
          {form && (
            <button
              type="button"
              onClick={() => {
                if (canFillHere) prepareAudio();
                onClose(slips);
                window.location.hash = canFillHere ? talkHref(form.id) : formHref(form.id);
              }}
              className={`${bigButton} bg-gold text-ink hover:bg-white`}
            >
              <PenLine className="w-6 h-6" aria-hidden="true" /> Điền đơn này
            </button>
          )}
          {hasEnded && (
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className={`${bigButton} border-2 border-white hover:bg-admin-900`}>
              <Phone className="w-6 h-6" aria-hidden="true" /> Gọi lại
            </button>
          )}
          <button type="button" onClick={() => onClose(slips)} className={`${bigButton} bg-white hover:bg-admin-50 ${hasEnded ? 'text-admin-800' : 'text-alert'}`}>
            {!hasEnded && <PhoneOff className="w-6 h-6" aria-hidden="true" />}
            {hasEnded ? (lastSlip ? 'Xem phiếu' : 'Quay lại') : lastSlip ? 'Kết thúc và xem phiếu' : 'Kết thúc cuộc gọi'}
          </button>
        </div>
      </div>
    </dialog>
  );
};
