import { Component, lazy, Suspense, useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { useDeckTheme } from "./deck-theme";
import { disableScenes, useSceneState } from "./scene3d/scene-store";

/** three.js is its own chunk. The server never renders a live scene, so it does not bundle it. */
const Scene3DCanvas = lazy(() => {
  if (import.meta.env.SSR) return new Promise<never>(() => {});
  return import("./scene3d/Scene3DCanvas");
});

const MAX_PIXEL_RATIO = 1.5;

/** If the chunk fails to load or the canvas cannot be created, slides keep their still pictures. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    disableScenes();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * The deck's only WebGL canvas. It lives in a detached element that is moved into whichever slide
 * asks for it, so changing slides never creates or destroys a WebGL context.
 */
export function SharedSceneHost({ scale, paused }: { scale: number; paused: boolean }) {
  const { claim, used, disabled } = useSceneState();
  const { themeId } = useDeckTheme();
  const [host] = useState(() => {
    if (typeof document === "undefined") return null;
    const el = document.createElement("div");
    el.className = "s2e-scene-host";
    return el;
  });
  const slot = claim?.slot ?? null;

  useLayoutEffect(() => {
    if (!host || !slot) return;
    slot.appendChild(host);
    return () => host.remove();
  }, [host, slot]);

  if (!host || !used || disabled) return null;

  // The stage is scaled with CSS, so the canvas needs that many more pixels to look sharp.
  const pixelRatio = Math.max(0.75, Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio * scale));

  return createPortal(
    <SceneBoundary>
      <Suspense fallback={null}>
        <Scene3DCanvas
          claim={claim}
          themeId={themeId}
          pixelRatio={pixelRatio}
          running={!paused && Boolean(claim?.animate && claim.visible)}
        />
      </Suspense>
    </SceneBoundary>,
    host,
  );
}
