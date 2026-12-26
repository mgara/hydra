import { useOutletContext } from 'react-router-dom';
import * as api from '@/lib/api';
import type { LiveEvent } from '@/lib/live';
import { usePolling } from './useApi';

interface StatusPush {
  masterValve?: api.SystemStatus['masterValve'];
  rainDelay?: { active: boolean; until?: string | null };
}

function applyStatus(status: api.SystemStatus, { type, data }: LiveEvent): api.SystemStatus | undefined {
  if (type === 'flow:reading') return { ...status, flowGpm: (data as { gpm: number }).gpm };
  if (type === 'system:status') {
    const { masterValve = status.masterValve, rainDelay } = data as StatusPush;
    return {
      ...status,
      masterValve,
      ...(rainDelay && { rainDelayActive: rainDelay.active, rainDelayUntil: rainDelay.until ?? null }),
    };
  }
  return undefined;
}

/** The layout owns the one status poll, which doubles as the connection check. */
export function useStatusSource() {
  return usePolling(() => api.getSystemStatus(), 3000, {
    liveMs: 30_000,
    events: ['system:status', 'flow:reading', 'zone:start', 'zone:stop', 'weather:update'],
    apply: applyStatus,
  });
}

export interface StatusContext {
  status: api.SystemStatus | null;
  refetchStatus: () => Promise<void>;
}

/** System status for any page inside the layout. */
export const useStatus = () => useOutletContext<StatusContext>();
