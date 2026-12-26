import { useState, useEffect, useCallback, useRef } from 'react';
import { getConnection, subscribeConnection } from '@/lib/connection';
import { errorMessage } from '@/lib/api';

interface UseApiResult<T> {
  data: T | null;
  loading: boolean;
  /** Set when the latest request failed. `data` keeps the last good value. */
  error: string | null;
  refetch: () => Promise<void>;
}

function useFetcher<T>(fetcher: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const inFlight = useRef(0);

  const refetch = useCallback(async () => {
    const id = ++latest.current;
    inFlight.current++;
    setLoading(true);
    try {
      const result = await fetcher();
      // Ignore answers that arrive after a newer request started.
      if (id !== latest.current) return;
      setData(result);
      setError(null);
    } catch (e) {
      if (id === latest.current) setError(errorMessage(e));
    } finally {
      inFlight.current--;
      if (id === latest.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    void refetch();
    return () => { latest.current++; };
  }, [refetch]);

  // Refresh as soon as the controller is back.
  useEffect(() => {
    let previous = getConnection().status;
    return subscribeConnection(() => {
      const { status } = getConnection();
      if (previous === 'offline' && status === 'online') void refetch();
      previous = status;
    });
  }, [refetch]);

  return { data, loading, error, refetch, inFlight };
}

export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = []): UseApiResult<T> {
  const { data, loading, error, refetch } = useFetcher(fetcher, deps);
  return { data, loading, error, refetch };
}

export function usePolling<T>(fetcher: () => Promise<T>, intervalMs: number): UseApiResult<T> {
  const { data, loading, error, refetch, inFlight } = useFetcher(fetcher, []);

  useEffect(() => {
    // Skip a tick rather than pile requests onto a slow controller.
    const id = setInterval(() => { if (inFlight.current === 0) void refetch(); }, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, refetch, inFlight]);

  return { data, loading, error, refetch };
}
