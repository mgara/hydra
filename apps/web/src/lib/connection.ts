import { useSyncExternalStore } from 'react';

// Whether the controller is answering, derived from real requests (see api.ts).

export interface ConnectionState {
  status: 'connecting' | 'online' | 'offline';
  /** When the controller last answered, captured as the connection drops. */
  lastSeen: Date | null;
}

let state: ConnectionState = { status: 'connecting', lastSeen: null };
let lastSuccess = 0;
const listeners = new Set<() => void>();

function set(next: ConnectionState) {
  state = next;
  listeners.forEach(l => l());
}

export function reportSuccess(): void {
  lastSuccess = Date.now();
  if (state.status !== 'online') set({ status: 'online', lastSeen: null });
}

/** One slow request is not an outage: ignore it if anything answered since it began. */
export function reportFailure(startedAt: number): void {
  if (lastSuccess > startedAt || state.status === 'offline') return;
  set({ status: 'offline', lastSeen: lastSuccess ? new Date(lastSuccess) : null });
}

export function subscribeConnection(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const getConnection = () => state;

export function useConnection(): ConnectionState {
  return useSyncExternalStore(subscribeConnection, getConnection);
}
