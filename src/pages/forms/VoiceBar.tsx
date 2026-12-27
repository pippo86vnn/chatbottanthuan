import React from 'react';
import { Hand, Hourglass, Mic, Pause, Volume2 } from 'lucide-react';
import { setWantsVoice } from '../../lib/forms/draft';
import { unlockSpeaker, useVietnameseVoice } from '../../lib/speaker';
import { Talk, TalkPhase } from './useTalk';

const STATUS: Record<TalkPhase, { title: string; Icon: React.ElementType }> = {
  speaking: { title: 'Tôi đang nói', Icon: Volume2 },
  opening: { title: 'Đang mở micro…', Icon: Mic },
  listening: { title: 'Mời bà con nói', Icon: Mic },
  waiting: { title: 'Tôi chờ bà con', Icon: Hand },
  paused: { title: 'Đang tạm dừng', Icon: Pause },
};
const WORKING = { title: 'Bà con chờ tôi một chút', Icon: Hourglass };

// Dưới 17rem là điện thoại nhỏ mà để chữ to: nút xếp hai cột, biểu tượng thu nhỏ, để thanh không che mất câu hỏi
const halfWidth = '@max-[17rem]:basis-[calc(50%-0.25rem)] @max-[17rem]:min-h-12 @max-[17rem]:px-2';
const mainButton = `basis-full sm:basis-auto min-h-14 px-6 py-2 rounded-lg bg-gold text-ink text-lg font-bold leading-snug hover:bg-gold/85 disabled:opacity-60 ${halfWidth}`;
const sideButton = `flex-auto min-h-11 px-3.5 py-1.5 rounded-lg border border-admin-200 font-semibold leading-snug hover:bg-admin-900 ${halfWidth}`;

interface VoiceBarProps {
  talk: Talk;
  /** Lời nhắc khi chờ bà con bấm mà máy chưa nói gì */
  waitingFor?: string;
  /** Máy đang làm việc khác (đọc ảnh thẻ), chưa nói chuyện được */
  isWorking?: boolean;
  /** Bà con phải bấm trên trang: thanh nằm cuối trang chứ không ghim đáy màn hình, kẻo che mất chỗ bấm */
  isAtEnd?: boolean;
  /** Câu này chỉ bấm, không nói được: nút nói lại chỉ để nghe lại câu hỏi */
  isTypedOnly?: boolean;
  /** Bà con muốn gõ riêng câu này */
  onType?: () => void;
}

/** Thanh nói chuyện dưới đáy màn hình: đang tới lượt ai, máy vừa nói gì, nghe được gì, và nút để bà con cầm nhịp. */
export const VoiceBar: React.FC<VoiceBarProps> = ({ talk, waitingFor, isWorking, isAtEnd, isTypedOnly, onType }) => {
  const hasVoice = useVietnameseVoice();
  const { phase, caption, heard, problem } = talk;
  const { title, Icon } = isWorking ? WORKING : STATUS[phase];
  const isActive = phase === 'speaking' || phase === 'opening' || phase === 'listening';
  const resume = () => {
    unlockSpeaker();
    talk.restart();
  };

  const text = !isWorking && {
    speaking: caption,
    opening: 'Máy hỏi quyền dùng micro thì bà con bấm Cho phép.',
    listening: heard ? `“${heard}”` : caption,
    waiting: caption || waitingFor,
    paused: problem ?? 'Khi nào tiếp, bà con bấm “Nói tiếp”.',
  }[phase];

  return (
    <section
      aria-label="Nói chuyện với trợ lý"
      data-busy={isActive || undefined}
      className={`${isAtEnd ? '' : 'sticky bottom-0 z-10'} pb-[env(safe-area-inset-bottom)] bg-admin-800 text-white [--focus-ring:var(--color-gold)]`}
    >
      <div className="@container max-w-2xl [@media(max-height:31rem)]:max-w-none mx-auto px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-2.5">
        <div className="flex-[1_1_15rem] min-w-0 grid grid-cols-[auto_1fr] items-center gap-x-3">
          <span className={`relative grid place-items-center size-12 @max-[17rem]:size-9 rounded-full ${text ? 'row-span-2 @max-[17rem]:row-span-1' : ''} ${phase === 'listening' ? 'bg-gold text-ink' : 'bg-admin-900'}`}>
            {phase === 'listening' && <span className="absolute inset-0 rounded-full bg-gold animate-ping opacity-40 motion-reduce:hidden" aria-hidden="true" />}
            <Icon className="relative w-6 h-6 @max-[17rem]:w-5 @max-[17rem]:h-5" aria-hidden="true" />
          </span>
          <p className="font-bold text-lg leading-snug">{phase === 'speaking' && !hasVoice ? 'Bà con đọc giúp tôi' : title}</p>
          {text && (
            <p
              role={problem ? 'alert' : undefined}
              // Câu dài thì cuộn trong khung; đang nghe thì luôn thấy những chữ mới nhất
              className={`relative flex max-h-24 @max-[17rem]:max-h-[4.2rem] @max-[17rem]:col-span-2 overflow-y-auto leading-snug ${phase === 'listening' && heard ? 'flex-col-reverse text-lg font-medium' : 'flex-col'}`}
            >
              <span className={`wrap-anywhere ${phase === 'listening' && !heard ? 'line-clamp-2' : ''}`}>{text}</span>
            </p>
          )}
        </div>
        {!isWorking && (
          <div className="flex-[1_1_16rem] sm:flex-none flex flex-wrap gap-2">
            {(phase === 'speaking' || phase === 'opening') && <button type="button" onClick={talk.answerNow} disabled={phase === 'opening'} className={mainButton}>Nói ngay</button>}
            {phase === 'listening' && <button type="button" onClick={talk.finish} className={mainButton}>Nói xong</button>}
            {phase === 'paused' && <button type="button" onClick={resume} className={mainButton}>Nói tiếp</button>}
            {isActive && <button type="button" onClick={() => talk.restart()} className={sideButton}>Nghe lại</button>}
            {isActive && <button type="button" onClick={talk.pause} className={sideButton}>Tạm dừng</button>}
            {isActive && onType && <button type="button" onClick={onType} className={sideButton}>Tự gõ</button>}
            {phase === 'waiting' && <button type="button" onClick={resume} className={sideButton}>{isTypedOnly ? 'Nghe lại' : 'Nói tiếp'}</button>}
            {!isActive && <button type="button" onClick={() => setWantsVoice(false)} className={sideButton}>Chuyển sang tự gõ</button>}
          </div>
        )}
      </div>
    </section>
  );
};
