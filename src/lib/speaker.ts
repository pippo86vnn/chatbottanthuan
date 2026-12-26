import { useEffect, useState } from 'react';

// Đọc câu hỏi thành tiếng bằng giọng có sẵn của máy, không gọi dịch vụ nào của Trung tâm.
// Máy không có giọng tiếng Việt thì thôi, chữ trên màn hình vẫn đủ.
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

const findVoice = () => synth?.getVoices().find((voice) => /^vi(?:[-_]|$)/i.test(voice.lang));
findVoice(); // trình duyệt chỉ bắt đầu nạp danh sách giọng sau lần hỏi đầu tiên

/** Máy có giọng tiếng Việt hay không. */
export function useVietnameseVoice(): boolean {
  const [hasVoice, setHasVoice] = useState(() => Boolean(findVoice()));
  useEffect(() => {
    const onChange = () => setHasVoice(Boolean(findVoice()));
    onChange();
    synth?.addEventListener?.('voiceschanged', onChange);
    return () => synth?.removeEventListener?.('voiceschanged', onChange);
  }, []);
  return hasVoice;
}

let current: SpeechSynthesisUtterance | null = null; // giữ lại, không thì Chrome dọn mất và không báo đọc xong

/** Đọc một câu, trả về hàm dừng. onDone chỉ gọi khi đã đọc trọn câu. */
export function speak(text: string, onDone?: () => void): () => void {
  const voice = findVoice();
  if (!synth || !voice) return () => {};
  if (synth.speaking || synth.pending) synth.cancel();

  let isOver = false;
  const finish = (isComplete: boolean) => {
    if (isOver) return;
    isOver = true;
    clearTimeout(guard);
    if (isComplete) onDone?.();
  };
  // Có máy đọc xong mà không báo
  const guard = setTimeout(() => finish(true), 4000 + text.length * 120);

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.95;
  utterance.onend = () => finish(true);
  utterance.onerror = () => finish(false);
  current = utterance;
  synth.speak(utterance);

  return () => {
    finish(false);
    if (current === utterance) synth.cancel();
  };
}

/** iPhone chỉ cho đọc thành tiếng nếu lần đầu gọi ngay trong lúc bấm nút. */
export const unlockSpeaker = () => synth?.speak(new SpeechSynthesisUtterance(' '));
