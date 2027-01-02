import { useEffect, useRef, type CSSProperties } from "react";

import { useDeckMotion } from "./deck-motion";
import { Scene3D } from "./Scene3D";
import { HERO, HERO_MAX_TILT, heroTilt } from "./scene3d/hero-geometry";

/** A length in scene units. --u is one unit in the current size of the box. */
const u = (units: number) => `calc(${units} * var(--u))`;

const LID_W = HERO.screenW + HERO.bezel * 2;
const LID_H = HERO.screenH + HERO.bezel + HERO.bezelBottom;

const poseTransform = (pitch: number, yaw: number) =>
  `translateZ(${u(HERO.hingeZ)}) rotateX(${(HERO.pitch + pitch).toFixed(3)}deg) rotateY(${(HERO.yaw + yaw).toFixed(3)}deg)`;

const SPACE_STYLE = {
  "--u": `calc(100cqw / ${HERO.boxW})`,
  perspective: u(HERO.eye),
} as CSSProperties;
const PIVOT_STYLE: CSSProperties = {
  top: u(HERO.boxH / 2 - HERO.hingeY),
  transform: poseTransform(0, 0),
};
const LID_STYLE: CSSProperties = {
  left: u(-LID_W / 2),
  width: u(LID_W),
  height: u(LID_H),
  transform: `rotateX(${HERO.lean}deg)`,
};
const SCREEN_STYLE: CSSProperties = {
  left: u(HERO.bezel),
  bottom: u(HERO.bezelBottom),
  width: u(HERO.screenW),
  height: u(HERO.screenH),
};

const clamp = (n: number) => Math.max(-1, Math.min(1, n));

/**
 * A floating laptop. Its screen is HTML, so the preview stays sharp and readable, and the shared 3D
 * canvas above it draws the body, the shadow and the objects in orbit. The laptop leans a few
 * degrees towards the mouse while animations are on.
 */
export function HeroDevice({
  views,
  activeView,
  alt,
  url,
  sceneLabel,
}: {
  views: readonly { id: string; src: string; badge: string }[];
  activeView: string;
  alt: string;
  url: string;
  sceneLabel: string;
}) {
  const { animationsOn } = useDeckMotion();
  const boxRef = useRef<HTMLDivElement>(null);
  const pivotRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const badge = views.find((view) => view.id === activeView)?.badge;

  useEffect(() => {
    const box = boxRef.current;
    const area = box?.closest<HTMLElement>(".s2e-slide-shell");
    const hasMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!box || !area || !animationsOn || !hasMouse) return;

    const target = { pitch: 0, yaw: 0 };
    let frame = 0;
    let last = 0;

    const apply = () => {
      if (pivotRef.current) {
        pivotRef.current.style.transform = poseTransform(heroTilt.pitch, heroTilt.yaw);
      }
      if (sheenRef.current) {
        const shift = (heroTilt.yaw + heroTilt.pitch) * 2.4;
        sheenRef.current.style.transform = `translate3d(${shift.toFixed(2)}%, 0, 0)`;
      }
    };
    const tick = (now: number) => {
      const ease = 1 - Math.exp((-Math.min(50, now - last) / 1000) * 7);
      last = now;
      heroTilt.pitch += (target.pitch - heroTilt.pitch) * ease;
      heroTilt.yaw += (target.yaw - heroTilt.yaw) * ease;
      apply();
      const moving =
        Math.abs(target.pitch - heroTilt.pitch) + Math.abs(target.yaw - heroTilt.yaw) > 0.01;
      frame = moving ? requestAnimationFrame(tick) : 0;
    };
    const start = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      const areaRect = area.getBoundingClientRect();
      const boxRect = box.getBoundingClientRect();
      const x = (e.clientX - (boxRect.left + boxRect.width / 2)) / (areaRect.width / 2);
      const y = (e.clientY - (boxRect.top + boxRect.height / 2)) / (areaRect.height / 2);
      target.yaw = clamp(x) * HERO_MAX_TILT;
      target.pitch = clamp(-y) * HERO_MAX_TILT * 0.6;
      start();
    };
    const onLeave = () => {
      target.yaw = 0;
      target.pitch = 0;
      start();
    };
    area.addEventListener("pointermove", onMove, { passive: true });
    area.addEventListener("pointerleave", onLeave);
    return () => {
      area.removeEventListener("pointermove", onMove);
      area.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(frame);
      heroTilt.pitch = 0;
      heroTilt.yaw = 0;
      apply();
    };
  }, [animationsOn]);

  return (
    <div
      ref={boxRef}
      data-enter="block"
      className="s2e-hero"
      style={{ aspectRatio: `${HERO.boxW} / ${HERO.boxH}` }}
    >
      <div className="s2e-hero-space" style={SPACE_STYLE}>
        <div className="s2e-hero-glow" aria-hidden="true" />

        <div ref={pivotRef} className="s2e-hero-pivot" style={PIVOT_STYLE}>
          <div className="s2e-hero-lid" style={LID_STYLE}>
            <div className="s2e-hero-screen" style={SCREEN_STYLE}>
              <div className="s2e-hero-bar">
                <span className="s2e-hero-dots" aria-hidden="true">
                  <i className="bg-[#DE7A6A]" />
                  <i className="bg-[#DBA01E]" />
                  <i className="bg-[#0F6973]" />
                </span>
                <span className="s2e-hero-url">{url}</span>
                <span className="s2e-hero-badge">{badge}</span>
              </div>
              <div className="s2e-hero-view">
                {views.map((view) => {
                  const on = view.id === activeView;
                  return (
                    <img
                      key={view.id}
                      src={view.src}
                      alt={on ? alt : ""}
                      aria-hidden={on ? undefined : true}
                      decoding="async"
                      style={{ opacity: on ? 1 : 0 }}
                    />
                  );
                })}
              </div>
              <div ref={sheenRef} className="s2e-hero-sheen" aria-hidden="true" />
            </div>
          </div>
        </div>

        <Scene3D kind="cover" label={sceneLabel} className="absolute inset-0 z-10" />
      </div>
    </div>
  );
}
