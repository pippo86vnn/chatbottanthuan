import { useEffect, useState } from 'react';

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Đã trò chuyện bao lâu, vd "1:05". Kết thúc thì đồng hồ đứng lại; chưa nối được thì trả null. */
export function useCallClock(startedAt: number | null, isActive: boolean): string | null {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!startedAt || !isActive) return;
    const tick = () => setSeconds(Math.floor((Date.now() - startedAt) / 1000));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [startedAt, isActive]);
  return startedAt ? formatTime(seconds) : null;
}
