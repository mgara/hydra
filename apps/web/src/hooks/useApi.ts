import { useState, useEffect, useCallback, useRef } from 'react';
import { getConnection, subscribeConnection } from '@/lib/connection';
import { errorMessage } from '@/lib/api';
import { subscribeLive, useLive, type LiveEvent } from '@/lib/live';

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

  /** Take pushed data. Any request still in flight is older, so its answer is dropped. */
  const accept = useCallback((next: T) => {
    latest.current++;
    setData(next);
    setError(null);
    setLoading(false);
  }, []);

  // Refresh as soon as the controller is back.
  useEffect(() => {
    let previous = getConnection().status;
    return subscribeConnection(() => {
      const { status } = getConnection();
      if (previous === 'offline' && status === 'online') void refetch();
      previous = status;
    });
  }, [refetch]);

  return { data, loading, error, refetch, inFlight, accept };
}

export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = []): UseApiResult<T> {
  const { data, loading, error, refetch } = useFetcher(fetcher, deps);
  return { data, loading, error, refetch };
}

interface PollingOptions<T> {
  /** Poll interval while the live connection is up and pushing changes. */
  liveMs?: number;
  /** Pushed events that affect this data. */
  events?: string[];
  /** Work the new value out from an event. Without it, or on undefined, the data is re-read. */
  apply?: (current: T, event: LiveEvent) => T | undefined;
  enabled?: boolean;
}

/** Several events often arrive together, e.g. one per zone when everything stops. */
const EVENT_SETTLE_MS = 250;

export function usePolling<T>(fetcher: () => Promise<T>, intervalMs: number, options: PollingOptions<T> = {}): UseApiResult<T> {
  const { liveMs = intervalMs, enabled = true } = options;
  const { data, loading, error, refetch, inFlight, accept } = useFetcher<T | null>(
    () => enabled ? fetcher() : Promise.resolve(null), [enabled]);
  const { live, active, epoch } = useLive();
  const current = useRef({ data, options });
  current.current = { data, options };

  useEffect(() => {
    if (!active || !enabled) return;
    // Skip a tick rather than pile requests onto a slow controller.
    const id = setInterval(() => { if (inFlight.current === 0) void refetch(); }, live ? liveMs : intervalMs);
    return () => clearInterval(id);
  }, [active, enabled, live, liveMs, intervalMs, refetch, inFlight]);

  const seenEpoch = useRef(epoch);
  useEffect(() => {
    if (seenEpoch.current === epoch) return;
    seenEpoch.current = epoch;
    if (enabled) void refetch();
  }, [epoch, enabled, refetch]);

  useEffect(() => {
    if (!enabled) return;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeLive((event) => {
      const { data: value, options: { events, apply } } = current.current;
      if (!events?.includes(event.type)) return;
      const next = value !== null ? apply?.(value, event) : undefined;
      if (next !== undefined) {
        current.current.data = next;
        if (next !== value) accept(next);
        return;
      }
      clearTimeout(settle);
      settle = setTimeout(() => { void refetch(); }, EVENT_SETTLE_MS);
    });
    return () => { clearTimeout(settle); unsubscribe(); };
  }, [enabled, refetch, accept]);

  return { data, loading, error, refetch };
}
