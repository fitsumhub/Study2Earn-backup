import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { useDeckMotion } from "./deck-motion";
import { useDeckTheme } from "./deck-theme";
import {
  canRunScenes,
  claimScene,
  releaseScene,
  updateScene,
  useSceneState,
  type SceneKind,
} from "./scene3d/scene-store";

/**
 * A 3D scene on a slide. It contains no text and shows no data. The still picture, a capture of the
 * scene at its starting pose, is there from the start and the live canvas fades in over it. So
 * nothing is missing while three.js loads, without WebGL, on a weak device, or in print. It moves
 * only while the deck's animations are on and the slide is visible.
 */
export function Scene3D({
  kind,
  label,
  className,
}: {
  kind: SceneKind;
  label: string;
  className?: string;
}) {
  const deck = useDeckMotion();
  const { disabled } = useSceneState();
  const slotRef = useRef<HTMLDivElement>(null);
  const claimId = useRef<number | null>(null);
  const [wanted, setWanted] = useState(false);
  const [visible, setVisible] = useState(true);
  const [live, setLive] = useState(false);
  const animate = deck.animationsOn;

  // With motion off the picture is enough, so three.js is not loaded. A scene that is already live
  // stays, and simply stops moving.
  useEffect(() => {
    if (animate && canRunScenes()) setWanted(true);
  }, [animate]);

  useLayoutEffect(() => {
    const slot = slotRef.current;
    if (!slot || !wanted || disabled) return;
    const id = claimScene({
      kind,
      slot,
      animate: false,
      visible: true,
      onFirstFrame: () => setLive(true),
    });
    claimId.current = id;
    return () => {
      claimId.current = null;
      releaseScene(id);
      setLive(false);
    };
  }, [disabled, kind, wanted]);

  useEffect(() => {
    if (claimId.current !== null) updateScene(claimId.current, { animate, visible });
  }, [animate, disabled, visible, wanted]);

  // In flow mode the scene can be scrolled away. It stops drawing until it is back.
  useEffect(() => {
    const slot = slotRef.current;
    if (!slot) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(slot);
    return () => observer.disconnect();
  }, []);

  return (
    <div role="img" aria-label={label} className={cn("pointer-events-none relative", className)}>
      <div className={cn("s2e-scene-still", live && "s2e-scene-still-off")} aria-hidden="true">
        <StillScene kind={kind} />
      </div>
      <div
        ref={slotRef}
        className={cn("s2e-scene-slot", live && "s2e-scene-slot-on")}
        aria-hidden="true"
      />
    </div>
  );
}

/** The cover and the layer stack follow the theme. The two orbits look the same in all of them. */
function StillScene({ kind }: { kind: SceneKind }) {
  const { themeId } = useDeckTheme();
  const themed = kind === "cover" || kind === "stack";
  const name = themed ? `${kind}-${themeId === "dark" ? "signature" : themeId}` : kind;
  return (
    <img src={`/presentation/3d/${name}.webp`} alt="" className="absolute inset-0 size-full" />
  );
}
