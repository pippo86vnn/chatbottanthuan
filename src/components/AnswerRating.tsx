import React, { useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { Danhgia, submitRating } from '../config';
import { TRUNG_TAM } from '../lib/trungTam';
import { buttonPrimary, buttonSecondary } from './ui';

/** Hỏi bà con câu trả lời có ích không. Trả lời "Chưa" thì chỉ ngay cách gặp cán bộ. */
export const AnswerRating: React.FC<{ logId: string | number }> = ({ logId }) => {
  const [rating, setRating] = useState<Danhgia | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  const rate = async (value: Danhgia) => {
    setRating(value);
    setHasFailed(false);
    if (await submitRating({ logId, danhGia: value })) return;
    setHasFailed(true);
    setRating(null);
  };

  if (rating === 'Like') return <p role="status" className="text-ink-soft">Cảm ơn bà con đã góp ý.</p>;

  if (rating === 'Dislike') {
    return (
      <div role="status" className="space-y-3">
        <p>Xin lỗi vì tôi chưa giúp được. Cán bộ Trung tâm sẽ hướng dẫn trực tiếp cho bà con:</p>
        <div className="flex flex-wrap gap-2">
          <a href={TRUNG_TAM.hotlineTel} className={buttonPrimary}>
            <Phone className="w-5 h-5" aria-hidden="true" /> Gọi {TRUNG_TAM.hotline}
          </a>
          <a href={TRUNG_TAM.zalo} target="_blank" rel="noopener noreferrer" className={buttonSecondary}>
            <MessageCircle className="w-5 h-5" aria-hidden="true" /> Nhắn Zalo
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-ink-soft">
      <p className="mr-1">Câu trả lời này có giúp được bà con không?</p>
      <div className="flex gap-2">
        <button type="button" onClick={() => rate('Like')} className={buttonSecondary}>Có</button>
        <button type="button" onClick={() => rate('Dislike')} className={buttonSecondary}>Chưa</button>
      </div>
      {hasFailed && <p role="alert" className="w-full text-alert">Chưa gửi được góp ý, bà con bấm lại giúp tôi.</p>}
    </div>
  );
};
