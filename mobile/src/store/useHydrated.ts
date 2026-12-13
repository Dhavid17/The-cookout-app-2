import { useEffect, useState } from 'react';
import { hydrationSettled, onHydrationSettled } from './app';

/** Waits for saved data, but never forever: after 4 seconds the app goes on with what it has. */
export function useHydrated() {
  const [h, setH] = useState(hydrationSettled());
  useEffect(() => {
    const off = onHydrationSettled(() => setH(true));
    setH(hydrationSettled());
    const t = setTimeout(() => setH(true), 4000);
    return () => { off(); clearTimeout(t); };
  }, []);
  return h;
}
