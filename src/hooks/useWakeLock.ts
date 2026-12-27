import { useEffect } from 'react';

/** Giữ màn hình sáng khi đang nói chuyện: bà con không chạm vào máy nên máy dễ tự tắt. */
export function useWakeLock(isActive: boolean) {
  useEffect(() => {
    if (!isActive) return;
    let isCurrent = true;
    let lock: WakeLockSentinel | null | undefined;
    const release = () => lock?.release().catch(() => {});
    navigator.wakeLock?.request('screen').then((granted) => {
      lock = granted;
      if (!isCurrent) release();
    }).catch(() => {}); // máy đang tiết kiệm pin thì thôi
    return () => {
      isCurrent = false;
      release();
    };
  }, [isActive]);
}
