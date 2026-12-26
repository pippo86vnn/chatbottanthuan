import React, { useEffect, useRef, useState } from 'react';
import { FileText, Phone, PhoneOff } from 'lucide-react';
import { CallPhase, INITIAL_CALL, LiveCall } from '../lib/liveCall';
import { Slip } from '../lib/procedures';
import { TRUNG_TAM } from '../lib/trungTam';

const TITLES: Record<CallPhase, string> = {
  connecting: 'Đang kết nối…',
  listening: 'Tôi đang nghe',
  thinking: 'Đang tra cứu…',
  speaking: 'Tôi đang trả lời',
  ended: 'Cuộc gọi đã kết thúc',
};

const HINTS: Record<CallPhase, string> = {
  connecting: 'Máy hỏi quyền dùng micro thì bà con bấm Cho phép.',
  listening: 'Bà con cứ nói tự nhiên, ví dụ: “Tôi muốn làm khai sinh cho con”.',
  thinking: 'Bà con chờ tôi một chút.',
  speaking: 'Muốn hỏi thêm, bà con cứ nói chen vào.',
  ended: '',
};

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Màn hình gọi toàn trang. Mở ra là gọi ngay; đóng lại thì trả về các phiếu đã tra được. */
export const LiveVoiceCall: React.FC<{ onClose: (slips: Slip[]) => void }> = ({ onClose }) => {
  const [call, setCall] = useState(INITIAL_CALL);
  const [seconds, setSeconds] = useState(0);
  const [attempt, setAttempt] = useState(1);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const barsRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);
  const { phase, said, reply, notice, startedAt, slips } = call;

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    setCall((previous) => ({ ...INITIAL_CALL, slips: previous.slips }));
    const liveCall = new LiveCall(
      // Gọi lại sau khi rớt vẫn giữ các phiếu của lần gọi trước
      (state) => setCall((previous) => ({ ...state, slips: state.slips.length > 0 ? state.slips : previous.slips })),
      (level) => barsRef.current?.style.setProperty('--level', level.toFixed(2))
    );
    liveCall.start();
    return () => liveCall.dispose();
  }, [attempt]);

  useEffect(() => {
    if (!startedAt || phase === 'ended') return;
    const tick = () => setSeconds(Math.floor((Date.now() - startedAt) / 1000));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [startedAt, phase === 'ended']);

  useEffect(() => {
    captionRef.current?.scrollTo({ top: captionRef.current.scrollHeight });
  }, [said, reply]);

  const hasEnded = phase === 'ended';
  const lastSlip = slips[slips.length - 1];
  const bigButton = 'inline-flex items-center justify-center gap-2.5 min-h-14 px-7 py-3 rounded-full font-bold text-lg leading-snug';

  return (
    <dialog
      ref={dialogRef}
      aria-label="Gọi trợ lý AI"
      data-busy={hasEnded ? undefined : true}
      onClose={() => onClose(slips)} // phím Esc, nút Quay lại của Android
      className="w-full h-dvh max-w-none max-h-none m-0 bg-admin-800 text-white backdrop:bg-admin-800 [--focus-ring:var(--color-gold)]"
    >
      <div className="min-h-full max-w-xl mx-auto px-5 py-6 flex flex-col items-center justify-between gap-6 text-center">
        <p className="text-admin-100">
          Trợ lý AI {TRUNG_TAM.phuong}
          <span className="block tabular-nums">{startedAt ? `Đã gọi ${formatTime(seconds)}, tối đa 5 phút` : '\u00a0'}</span>
        </p>

        <div className="w-full flex flex-col items-center gap-7">
          <div role="status">
            <h2 className="text-[1.75rem] font-bold leading-tight">{TITLES[phase]}</h2>
            <p className="mt-2 text-lg text-admin-100">{hasEnded ? notice : HINTS[phase]}</p>
          </div>

          {!hasEnded && (
            <div ref={barsRef} className="voice-bars" data-phase={phase} aria-hidden="true">
              <i /><i /><i /><i /><i /><i /><i />
            </div>
          )}

          {(said || reply) && (
            <div ref={captionRef} className="w-full max-h-[34dvh] overflow-y-auto rounded-xl bg-admin-900 px-5 py-4 text-left space-y-3 text-lg leading-relaxed">
              {said && <p><span className="block text-sm text-admin-200">Bà con nói</span>{said}</p>}
              {reply && <p><span className="block text-sm text-admin-200">Trợ lý trả lời</span>{reply}</p>}
            </div>
          )}

          {lastSlip && (
            <p className="flex items-start gap-2 text-left">
              <FileText className="w-6 h-6 shrink-0" aria-hidden="true" />
              <span>Đã có phiếu hướng dẫn: <strong className="font-semibold">{lastSlip.name}</strong></span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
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
