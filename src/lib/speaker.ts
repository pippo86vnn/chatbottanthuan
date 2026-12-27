import { useEffect, useState } from 'react';
import { toSpeech } from './forms/speech';
import { isKiosk } from './kiosk';

// Đọc thành tiếng bằng giọng có sẵn của máy, không gọi dịch vụ nào của Trung tâm.
// Máy không có giọng tiếng Việt thì thôi, chữ trên màn hình vẫn đủ.
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

/** Giọng nằm sẵn trên máy được ưu tiên: nội dung đọc lên không phải gửi đi đâu. Cùng loại thì lấy giọng tự nhiên hơn. */
function findVoice(): SpeechSynthesisVoice | undefined {
  const rank = (voice: SpeechSynthesisVoice) => (voice.localService ? 2 : 0) + (/natural|enhanced|premium/i.test(voice.name) ? 1 : 0);
  return synth?.getVoices().filter((voice) => /^vi(?:[-_]|$)/i.test(voice.lang)).sort((a, b) => rank(b) - rank(a))[0];
}
findVoice(); // trình duyệt chỉ bắt đầu nạp danh sách giọng sau lần hỏi đầu tiên

export const hasVietnameseVoice = () => Boolean(findVoice());

/** Máy có giọng tiếng Việt hay không; danh sách giọng có khi vài giây sau mới nạp xong. */
export function useVietnameseVoice(): boolean {
  const [hasVoice, setHasVoice] = useState(hasVietnameseVoice);
  useEffect(() => {
    const onChange = () => setHasVoice(hasVietnameseVoice());
    onChange();
    synth?.addEventListener?.('voiceschanged', onChange);
    return () => synth?.removeEventListener?.('voiceschanged', onChange);
  }, []);
  return hasVoice;
}

/** Đọc họ tên, ngày sinh... của bà con thành tiếng được không: giọng chạy qua mạng thì chữ bị gửi ra ngoài, còn quanh kiosk có người khác. */
export const canReadBack = () => !isKiosk && Boolean(findVoice()?.localService);

let queue: SpeechSynthesisUtterance[] = []; // giữ lại, không thì Chrome dọn mất và không báo đọc xong
let current: Speaking | undefined;
let stoppedAt = 0;

export interface Speaking {
  /** Đọc xong hoặc đã bị dừng */
  done: Promise<void>;
  stop: () => void;
}

/** Đọc thành tiếng, từng câu một vì có giọng tự ngưng khi đoạn quá dài. Đang đọc dở câu khác thì câu đó dừng. */
export function speak(text: string): Speaking {
  const voice = findVoice();
  if (!synth || !voice) return { done: Promise.resolve(), stop: () => {} };

  let resolve!: () => void;
  const done = new Promise<void>((settle) => { resolve = settle; });
  const timers: ReturnType<typeof setTimeout>[] = [];
  const finish = () => {
    timers.forEach(clearTimeout);
    resolve();
  };

  const utterances = toSpeech(text).replace(/([.!?:])\s+/g, '$1\n').split('\n').map((sentence) => {
    const utterance = new SpeechSynthesisUtterance(sentence);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.95;
    return utterance;
  });
  const last = utterances[utterances.length - 1];
  last.onend = finish;
  last.onerror = finish;

  const start = () => {
    queue = utterances;
    utterances.forEach((utterance) => synth.speak(utterance));
  };
  if (synth.speaking || synth.pending) {
    synth.cancel();
    stoppedAt = Date.now();
  }
  // Vừa dừng mà đọc ngay thì có máy nuốt luôn câu mới
  if (Date.now() - stoppedAt < 100) timers.push(setTimeout(start, 100));
  else start();
  timers.push(setTimeout(finish, 4000 + text.length * 120)); // có máy đọc xong mà không báo

  current = {
    done,
    stop: () => {
      finish();
      if (queue !== utterances) return;
      queue = [];
      synth.cancel();
      stoppedAt = Date.now();
    },
  };
  return current;
}

/** Ngừng câu đang đọc, nếu có: bà con bắt đầu gõ, hoặc đã rời câu hỏi đó. */
export const stopSpeaking = () => current?.stop();

let isUnlocked = false;

/** Gọi ngay trong lúc bấm nút: trình duyệt chỉ cho đọc thành tiếng sau khi bà con chạm vào trang. */
export function unlockSpeaker() {
  isUnlocked = true;
  synth?.speak(new SpeechSynthesisUtterance(' '));
}

/** Trang vừa tải lại thì phải chờ bà con bấm nút rồi mới nói được. */
export const isSpeakerUnlocked = () => isUnlocked;
