import { useCallback, useState } from 'react';

// [pending, run] — envuelve un handler async; deshabilita el submit mientras corre.
export function usePending() {
  const [pending, setPending] = useState(false);
  const run = useCallback(async (fn) => {
    if (pending) return;
    setPending(true);
    try {
      return await fn();
    } finally {
      setPending(false);
    }
  }, [pending]);
  return [pending, run];
}
