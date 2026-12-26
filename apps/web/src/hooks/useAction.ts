import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/lib/api';

interface Failure {
  key: string;
  message: string;
  retry: () => void;
}

/**
 * Runs commands so that none can fail silently: tracks what is pending, blocks
 * double submission per key, and keeps the failure (with a retry) until it is
 * dismissed or the same command succeeds.
 *
 * `onSettled` runs after every attempt, retries included; use it to refetch.
 */
export function useAction(onSettled?: () => void) {
  const settled = useRef(onSettled);
  useEffect(() => { settled.current = onSettled; });
  const active = useRef(new Set<string>());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [failure, setFailure] = useState<Failure | null>(null);

  const run = useCallback(async (key: string, consequence: string, action: () => Promise<unknown>): Promise<boolean> => {
    if (active.current.has(key)) return false;
    active.current.add(key);
    setPending(new Set(active.current));
    try {
      await action();
      setFailure(f => (f?.key === key ? null : f));
      return true;
    } catch (e) {
      setFailure({
        key,
        message: `${consequence} ${errorMessage(e)}`,
        retry: () => { void run(key, consequence, action); },
      });
      return false;
    } finally {
      active.current.delete(key);
      setPending(new Set(active.current));
      settled.current?.();
    }
  }, []);

  const clear = useCallback(() => setFailure(null), []);

  return { run, failure, clear, isPending: (key: string) => pending.has(key), busy: pending.size > 0 };
}
