import { useSyncExternalStore } from "react";

type TimerState = { seconds: number; running: boolean };

const STOPPED: TimerState = { seconds: 0, running: false };

let state: TimerState = STOPPED;
let intervalId: number | null = null;
const listeners = new Set<() => void>();

function update(next: TimerState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function stopTicking() {
  if (intervalId !== null) window.clearInterval(intervalId);
  intervalId = null;
}

/**
 * One presentation timer for the whole deck. The toolbar and the "More" sheet both show it, and it
 * keeps its time when the toolbar changes shape (for example when a phone is rotated).
 */
export const presentationTimer = {
  toggle() {
    stopTicking();
    const running = !state.running;
    update({ ...state, running });
    if (running) {
      intervalId = window.setInterval(() => update({ ...state, seconds: state.seconds + 1 }), 1000);
    }
  },
  reset() {
    stopTicking();
    update(STOPPED);
  },
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePresentationTimer(): TimerState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => STOPPED,
  );
}
