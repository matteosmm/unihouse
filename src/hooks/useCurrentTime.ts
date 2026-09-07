import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Refresh time-sensitive controls while visible and immediately on app resume. */
export const useCurrentTime = () => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 1000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') update();
    });
    return () => { clearInterval(timer); subscription.remove(); };
  }, []);
  return now;
};
