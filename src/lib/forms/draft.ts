import { useSyncExternalStore } from 'react';
import { isKiosk } from '../kiosk';
import { Answers } from './types';

// Câu trả lời đang điền dở chỉ nằm trên máy của bà con, không gửi đi đâu.
// Dùng sessionStorage: đóng trang là mất, nhưng điện thoại yếu nạp lại trang sau lúc mở máy ảnh thì vẫn còn.
// Kiosk nhiều người dùng chung nên chỉ giữ trong bộ nhớ, hết lượt là xóa.
const STORAGE_KEY = 'tanthuan_to_khai';
const NO_ANSWERS: Answers = {};

interface Drafts {
  /** Bà con chọn trả lời bằng lời: đọc câu hỏi rồi tự mở micro */
  wantsVoice: boolean;
  answers: Record<string, Answers>; // mã mẫu đơn -> câu trả lời
}

const EMPTY: Drafts = { wantsVoice: false, answers: {} };

function read(): Drafts {
  if (isKiosk) return EMPTY;
  try {
    return { ...EMPTY, ...JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? '{}') };
  } catch {
    return EMPTY;
  }
}

let state = read();
const listeners = new Set<() => void>();

function update(next: Drafts) {
  state = next;
  listeners.forEach((listener) => listener());
  if (isKiosk) return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // trình duyệt chặn lưu thì chỉ giữ trong lần mở này
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useDrafts = () => useSyncExternalStore(subscribe, () => state);
export const useAnswers = (formId: string) => useDrafts().answers[formId] ?? NO_ANSWERS;

/** Ghi thêm câu trả lời (undefined là xóa mục đó), trả về toàn bộ để biết hỏi câu nào tiếp. */
export function saveAnswers(formId: string, changes: Record<string, string | undefined>): Answers {
  const merged = Object.entries({ ...state.answers[formId], ...changes });
  const answers = Object.fromEntries(merged.filter((entry): entry is [string, string] => entry[1] !== undefined));
  update({ ...state, answers: { ...state.answers, [formId]: answers } });
  return answers;
}

export function clearAnswers(formId: string) {
  const { [formId]: _, ...answers } = state.answers;
  update({ ...state, answers });
}

export const setWantsVoice = (wantsVoice: boolean) => update({ ...state, wantsVoice });

export const clearDrafts = () => update(EMPTY);
