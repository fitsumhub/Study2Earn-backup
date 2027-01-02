import { useSyncExternalStore } from "react";

export type SceneKind = "cover" | "core" | "stack" | "closing";

/** A slide's request for the shared canvas. */
export type SceneClaim = {
  id: number;
  kind: SceneKind;
  /** Element on the slide that the canvas is moved into. */
  slot: HTMLElement;
  animate: boolean;
  /** False while the slot is scrolled out of view. */
  visible: boolean;
  onFirstFrame: () => void;
};

type SceneState = {
  claim: SceneClaim | null;
  /** True once a slide has asked for 3D, so the canvas (and three.js) is not loaded before that. */
  used: boolean;
  /** True when 3D turned out to be unavailable or too slow here: every slide shows its picture. */
  disabled: boolean;
};

const INITIAL: SceneState = { claim: null, used: false, disabled: false };

let state: SceneState = INITIAL;
let nextId = 1;
const listeners = new Set<() => void>();

function update(next: SceneState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function claimScene(claim: Omit<SceneClaim, "id">): number {
  const id = nextId++;
  update({ ...state, used: true, claim: { ...claim, id } });
  return id;
}

export function updateScene(id: number, change: Partial<Pick<SceneClaim, "animate" | "visible">>) {
  if (state.claim?.id !== id) return;
  update({ ...state, claim: { ...state.claim, ...change } });
}

/** Does nothing when another slide has taken the canvas in the meantime. */
export function releaseScene(id: number) {
  if (state.claim?.id === id) update({ ...state, claim: null });
}

export function disableScenes() {
  if (!state.disabled) update({ ...state, claim: null, disabled: true });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSceneState(): SceneState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => INITIAL,
  );
}

let canRun: boolean | null = null;

/**
 * Whether this device should run live 3D. Checked once with a throwaway canvas, which is released
 * at once because browsers allow only a few WebGL contexts. Software rendering counts as "no".
 * Slow hardware that passes is caught later by the frame-rate guard in Scene3DCanvas.
 */
export function canRunScenes(): boolean {
  if (canRun !== null) return canRun;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const weak =
    (nav.deviceMemory ?? 8) <= 1 ||
    (nav.hardwareConcurrency ?? 8) <= 2 ||
    nav.connection?.saveData === true;
  if (weak) {
    canRun = false;
    return canRun;
  }
  try {
    const options = { failIfMajorPerformanceCaveat: true };
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", options) as WebGL2RenderingContext | null;
    canRun = gl !== null;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    canRun = false;
  }
  return canRun;
}
