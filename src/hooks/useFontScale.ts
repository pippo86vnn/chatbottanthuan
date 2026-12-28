import { useLayoutEffect, useState } from 'react';
import { isKiosk } from '../lib/kiosk';

const STORAGE_KEY = 'tanthuan_co_chu';
// % cỡ chữ gốc; Tailwind tính theo rem nên toàn trang phóng theo. Kiosk đứng đọc từ xa nên chữ to hơn.
const SCALES = isKiosk ? [130, 150, 170] : [100, 115, 130];

function readSavedIndex(): number {
  if (isKiosk) return 0; // người sau không phải chịu cỡ chữ của người trước
  try {
    const index = SCALES.indexOf(Number(window.localStorage.getItem(STORAGE_KEY)));
    return index === -1 ? 0 : index;
  } catch {
    return 0; // trình duyệt chặn localStorage
  }
}

export function useFontScale() {
  const [index, setIndex] = useState(readSavedIndex);

  useLayoutEffect(() => {
    document.documentElement.style.fontSize = `${SCALES[index]}%`;
    if (isKiosk) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(SCALES[index]));
    } catch {
      // không lưu được thì chỉ áp dụng cho lần mở này
    }
  }, [index]);

  return {
    isLargest: index === SCALES.length - 1,
    /** Mỗi lần bấm to thêm một nấc; đang to nhất thì về cỡ thường. */
    changeSize: () => setIndex((i) => (i + 1) % SCALES.length),
  };
}
