import { useSyncExternalStore } from 'react';
import { isKiosk } from './kiosk';

// Giấy tờ bà con đánh dấu "đã có", nhớ trên máy theo từng thủ tục và không gửi đi đâu.
// Kiosk nhiều người dùng chung nên chỉ giữ trong bộ nhớ, hết lượt là xóa.
const STORAGE_KEY = 'tanthuan_giay_to_da_co';
const NONE: string[] = [];

type Checklist = Record<string, string[]>; // mã thủ tục -> nội dung các giấy tờ đã có

function read(): Checklist {
  if (isKiosk) return {};
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

let state: Checklist = read();
const listeners = new Set<() => void>();

function update(next: Checklist) {
  state = next;
  listeners.forEach((listener) => listener());
  if (isKiosk) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // trình duyệt chặn lưu thì dấu tích chỉ giữ trong lần mở này
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useChecklist(code: string) {
  const all = useSyncExternalStore(subscribe, () => state);
  const checked = all[code] ?? NONE;
  const toggle = (doc: string) =>
    update({ ...all, [code]: checked.includes(doc) ? checked.filter((item) => item !== doc) : [...checked, doc] });
  return { checked, toggle };
}

export const clearChecklist = () => update({});
