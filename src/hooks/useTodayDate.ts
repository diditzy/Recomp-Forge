import { useEffect, useState } from 'react';
import { getLocalDateString } from '../lib/date';

/** Reactive YYYY-MM-DD local date that updates after midnight or when returning to foreground */
export function useTodayDate(): string {
  const [todayStr, setTodayStr] = useState(() => getLocalDateString());

  useEffect(() => {
    const syncToday = () => {
      const next = getLocalDateString();
      setTodayStr((prev) => (prev === next ? prev : next));
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncToday();
    };

    const intervalId = window.setInterval(syncToday, 60_000);
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return todayStr;
}
