import { useSyncExternalStore } from 'react';
import { reportSuccess } from './connection';

// One WebSocket to the controller, shared by every polling hook (see useApi.ts).
// While it is up, changes are pushed and polling slows to a safety net. When it
// isn't, polling carries on at full speed, so nothing depends on the socket.

export interface LiveEvent {
  type: string;
  data: unknown;
}

interface LiveState {
  live: boolean;
  /** False once the tab has been hidden for a while; nothing polls then. */
  active: boolean;
  /** Changes whenever pushes may have been missed and data should be re-read. */
  epoch: number;
}

/** The server sends something every 2s, so this much silence means a dead link. */
const SILENCE_MS = 5_000;
const HIDDEN_GRACE_MS = 30_000;
const MAX_RETRY_MS = 30_000;

let state: LiveState = { live: false, active: true, epoch: 0 };
const stateListeners = new Set<() => void>();
const eventListeners = new Set<(event: LiveEvent) => void>();

let socket: WebSocket | null = null;
let watchdog: ReturnType<typeof setTimeout> | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;
let hideTimer: ReturnType<typeof setTimeout> | undefined;
let attempts = 0;
let dropped = false;

function set(patch: Partial<LiveState>) {
  state = { ...state, ...patch };
  stateListeners.forEach(l => l());
}

function connect() {
  clearTimeout(retry);
  if (socket || !state.active || eventListeners.size === 0) return;
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  socket = ws;

  const lost = () => {
    if (socket !== ws) return;
    disconnect();
    if (state.live) {
      dropped = true;
      // Re-reading right away is also what notices that the controller is gone.
      set({ live: false, epoch: state.epoch + 1 });
    }
    retry = setTimeout(connect, Math.min(1000 * 2 ** attempts++, MAX_RETRY_MS));
  };
  const expectMore = () => {
    clearTimeout(watchdog);
    watchdog = setTimeout(lost, SILENCE_MS);
  };

  expectMore();
  ws.onclose = lost;
  ws.onmessage = ({ data }) => {
    if (socket !== ws) return;
    let event: LiveEvent;
    try { event = JSON.parse(String(data)) as LiveEvent; } catch { return; }
    expectMore();
    reportSuccess();
    if (!state.live) {
      attempts = 0;
      set({ live: true, epoch: dropped ? state.epoch + 1 : state.epoch });
      dropped = false;
    }
    eventListeners.forEach(l => l(event));
  };
}

function disconnect() {
  clearTimeout(watchdog);
  clearTimeout(retry);
  const ws = socket;
  socket = null;
  ws?.close();
}

document.addEventListener('visibilitychange', () => {
  clearTimeout(hideTimer);
  if (document.visibilityState === 'hidden') {
    hideTimer = setTimeout(() => {
      disconnect();
      set({ live: false, active: false });
    }, HIDDEN_GRACE_MS);
  } else if (!state.active) {
    attempts = 0;
    set({ active: true, epoch: state.epoch + 1 });
    connect();
  }
});

export function subscribeLive(listener: (event: LiveEvent) => void): () => void {
  eventListeners.add(listener);
  connect();
  return () => {
    eventListeners.delete(listener);
    // Moving between pages swaps listeners; only close if none come back.
    setTimeout(() => {
      if (eventListeners.size > 0) return;
      disconnect();
      if (state.live) set({ live: false });
    }, 0);
  };
}

const subscribeState = (listener: () => void) => {
  stateListeners.add(listener);
  return () => { stateListeners.delete(listener); };
};
const getState = () => state;

export function useLive(): LiveState {
  return useSyncExternalStore(subscribeState, getState);
}
