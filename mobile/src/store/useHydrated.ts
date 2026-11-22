import { useEffect, useState } from 'react';
import { useApp } from './app';

export function useHydrated() {
  const [h, setH] = useState(useApp.persist.hasHydrated());
  useEffect(() => {
    const unsub = useApp.persist.onFinishHydration(() => setH(true));
    setH(useApp.persist.hasHydrated());
    return unsub;
  }, []);
  return h;
}
