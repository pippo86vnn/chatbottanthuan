import { useEffect, useState } from 'react';

// Nút "Nghe câu hỏi" khi bà con tự bấm và gõ: đọc bằng giọng có sẵn của máy, không gọi dịch vụ nào của Trung tâm.
// Máy không có giọng tiếng Việt thì ẩn nút, chữ trên màn hình vẫn đủ.
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

/** Giọng nằm sẵn trên máy đứng trước giọng chạy qua mạng. Cùng loại thì lấy giọng tự nhiên hơn. */
function findVoice(): SpeechSynthesisVoice | undefined {
  const rank = (voice: SpeechSynthesisVoice) => (voice.localService ? 2 : 0) + (/natural|enhanced|premium/i.test(voice.name) ? 1 : 0);
  return synth?.getVoices().filter((voice) => /^vi(?:[-_]|$)/i.test(voice.lang)).sort((a, b) => rank(b) - rank(a))[0];
}
findVoice(); // trình duyệt chỉ bắt đầu nạp danh sách giọng sau lần hỏi đầu tiên

/** Máy có giọng tiếng Việt hay không; danh sách giọng có khi vài giây sau mới nạp xong. */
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

let queue: SpeechSynthesisUtterance[] = []; // giữ lại, không thì Chrome dọn mất giữa chừng
let timer: ReturnType<typeof setTimeout> | undefined;

export function stopSpeaking() {
  clearTimeout(timer);
  synth?.cancel();
}

/** Đọc thành tiếng, từng câu một vì có giọng tự ngưng khi đoạn quá dài. Đang đọc dở câu khác thì câu đó dừng. */
export function speak(text: string) {
  const voice = findVoice();
  if (!synth || !voice) return;
  queue = text.replace(/([.!?:])\s+/g, '$1\n').split('\n').map((sentence) => {
    const utterance = new SpeechSynthesisUtterance(sentence);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.95;
    return utterance;
  });
  const start = () => queue.forEach((utterance) => synth.speak(utterance));
  if (synth.speaking || synth.pending) {
    stopSpeaking();
    timer = setTimeout(start, 100); // vừa dừng mà đọc ngay thì có máy nuốt luôn câu mới
  } else start();
}
