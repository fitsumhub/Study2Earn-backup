/**
 * The homepage hero: rendered 3D characters on layered backgrounds, with floating study objects,
 * pointer parallax and cross-fades between scenes. Colours are set here, so a scene looks the same
 * under every site theme. All motion stops for people who ask their device for less of it.
 */
import { useLiveRates } from "@/hooks/use-live-rates";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";

import ai1000 from "@/assets/hero/ai-1000.webp";
import ai640 from "@/assets/hero/ai-640.webp";
import exam1000 from "@/assets/hero/exam-1000.webp";
import exam640 from "@/assets/hero/exam-640.webp";
import graduation1000 from "@/assets/hero/graduation-1000.webp";
import graduation640 from "@/assets/hero/graduation-640.webp";
import student1000 from "@/assets/hero/student-1000.webp";
import student640 from "@/assets/hero/student-640.webp";
import success1000 from "@/assets/hero/success-1000.webp";
import success640 from "@/assets/hero/success-640.webp";
import type { HeroCard, HeroScene, HeroSceneId } from "@/lib/platform/hero-card";
import { cn } from "@/lib/utils";

const ROTATE_MS = 6500;

type Prop = "cap" | "book" | "diploma" | "spark" | "check";

type Look = {
  art: { small: string; large: string };
  alt: string;
  background: string;
  glow: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  props: [Prop, Prop, Prop, Prop];
};

const LOOKS: Record<HeroSceneId, Look> = {
  student: {
    art: { small: student640, large: student1000 },
    alt: "A university student reading a textbook at a desk with a laptop",
    background: "linear-gradient(165deg,#ffffff,#dbeafe 60%,#eff6ff)",
    glow: "rgba(37,99,235,0.28)",
    text: "#0b1f4d",
    muted: "#33456b",
    accent: "#1d4ed8",
    onAccent: "#ffffff",
    props: ["book", "cap", "spark", "diploma"],
  },
  graduation: {
    art: { small: graduation640, large: graduation1000 },
    alt: "Two graduates in blue gowns celebrating with their diplomas",
    background: "linear-gradient(165deg,#ffffff,#fdf0c4 55%,#e0ecff)",
    glow: "rgba(234,179,8,0.38)",
    text: "#0b1f4d",
    muted: "#3f4a63",
    accent: "#15803d",
    onAccent: "#ffffff",
    props: ["cap", "diploma", "spark", "cap"],
  },
  ai: {
    art: { small: ai640, large: ai1000 },
    alt: "A student learning with a small AI assistant and floating flashcards",
    background: "linear-gradient(165deg,#0a1438,#14286b 60%,#1e3a8a)",
    glow: "rgba(56,189,248,0.42)",
    text: "#f5f9ff",
    muted: "#c5d5f5",
    accent: "#facc15",
    onAccent: "#1a2040",
    props: ["spark", "book", "spark", "cap"],
  },
  exam: {
    art: { small: exam640, large: exam1000 },
    alt: "A student writing an exam beside a trophy and an alarm clock",
    background: "linear-gradient(165deg,#ffffff,#dcfce7 55%,#dbeafe)",
    glow: "rgba(22,163,74,0.28)",
    text: "#0b2b1d",
    muted: "#31493c",
    accent: "#15803d",
    onAccent: "#ffffff",
    props: ["check", "book", "check", "spark"],
  },
  success: {
    art: { small: success640, large: success1000 },
    alt: "A graduate holding a diploma among books, a trophy and gold coins",
    background: "linear-gradient(165deg,#ffffff,#dbeafe 55%,#fef3c7)",
    glow: "rgba(37,99,235,0.3)",
    text: "#0b1f4d",
    muted: "#33456b",
    accent: "#b91c1c",
    onAccent: "#ffffff",
    props: ["cap", "diploma", "book", "spark"],
  },
};

/** Where the four floating objects sit, how deep they are and how fast they drift. */
const SPOTS = [
  { left: "6%", top: "9%", size: 46, depth: 22, time: 6.5, turn: -14 },
  { left: "83%", top: "7%", size: 52, depth: 30, time: 7.5, turn: 12 },
  { left: "4%", top: "47%", size: 30, depth: 14, time: 5.5, turn: 8 },
  { left: "87%", top: "44%", size: 40, depth: 18, time: 8, turn: -10 },
];

const CSS = `
.s2eh-scene{transition:opacity .8s ease,transform .8s ease,visibility .8s}
.s2eh-layer{transform:translate3d(calc(var(--mx,0)*var(--d)*1px),calc(var(--my,0)*var(--d)*.6px),0);transition:transform .25s ease-out}
.s2eh-tilt{transform:perspective(900px) rotateY(calc(var(--mx,0)*4deg)) rotateX(calc(var(--my,0)*-3deg));transition:transform .25s ease-out}
.s2eh-drift{animation:s2eh-drift var(--t) ease-in-out infinite alternate;transform-style:preserve-3d}
.s2eh-breathe{animation:s2eh-breathe 7s ease-in-out infinite alternate;transform-origin:50% 100%}
.s2eh-glow{animation:s2eh-glow 9s ease-in-out infinite alternate}
@keyframes s2eh-drift{from{transform:translateY(-7px) rotate(var(--r)) rotateY(-22deg)}to{transform:translateY(9px) rotate(calc(var(--r)*-.5)) rotateY(22deg)}}
@keyframes s2eh-breathe{from{transform:translateY(0) scale(1)}to{transform:translateY(-6px) scale(1.025)}}
@keyframes s2eh-glow{from{opacity:.65;transform:scale(.94)}to{opacity:1;transform:scale(1.08)}}
@media (prefers-reduced-motion:reduce){.s2eh-scene,.s2eh-layer,.s2eh-tilt{transition:none;transform:none!important}.s2eh-drift,.s2eh-breathe,.s2eh-glow{animation:none}}
`;

function Floating({ kind }: { kind: Prop }) {
  return (
    <svg viewBox="0 0 48 48" className="size-full drop-shadow-lg" aria-hidden="true">
      {kind === "cap" && (
        <>
          <path d="M24 8 46 18 24 28 2 18Z" fill="#1e3a8a" />
          <path d="M12 23v10c0 3 5 6 12 6s12-3 12-6V23l-12 5.5Z" fill="#1e40af" />
          <path d="M39 21v13" stroke="#facc15" strokeWidth="2.5" />
          <circle cx="39" cy="36" r="3" fill="#facc15" />
        </>
      )}
      {kind === "book" && (
        <>
          <path d="M8 9h28a4 4 0 0 1 4 4v26H12a4 4 0 0 1-4-4Z" fill="#2563eb" />
          <path d="M12 35h28v6H12a3 3 0 0 1 0-6Z" fill="#fef3c7" />
          <path d="M16 16h16M16 22h11" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
      {kind === "diploma" && (
        <>
          <rect x="4" y="17" width="40" height="13" rx="6.5" fill="#fff7e0" stroke="#d6b26b" />
          <rect x="21" y="16" width="6" height="15" rx="1.5" fill="#dc2626" />
          <path d="m22 31-3 10 5-4 5 4-3-10Z" fill="#b91c1c" />
        </>
      )}
      {kind === "spark" && (
        <path
          d="M24 4c2 12 8 18 20 20-12 2-18 8-20 20-2-12-8-18-20-20 12-2 18-8 20-20Z"
          fill="#fbbf24"
        />
      )}
      {kind === "check" && (
        <>
          <circle cx="24" cy="24" r="19" fill="#16a34a" />
          <path
            d="m14 25 7 7 14-15"
            stroke="#fff"
            strokeWidth="5"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

function Scene({
  scene,
  active,
  first,
  framed,
}: {
  scene: HeroScene;
  active: boolean;
  first: boolean;
  framed: boolean;
}) {
  const rates = useLiveRates();
  const look = LOOKS[scene.id];
  // With no background the words sit on the page, so they follow its light or dark colours.
  const accent = framed ? look.accent : accentOnPage(scene.id);
  return (
    <div
      aria-hidden={!active}
      className={cn(
        "s2eh-scene absolute inset-0 flex flex-col overflow-hidden text-left",
        active ? "visible scale-100 opacity-100" : "invisible scale-[1.04] opacity-0",
        !framed && "text-slate-900 dark:text-slate-100",
      )}
      style={framed ? { background: look.background, color: look.text } : undefined}
    >
      <div className="relative min-h-0 flex-1">
        {framed && (
          <div
            className="s2eh-layer absolute inset-0 grid place-items-center"
            style={{ "--d": -10 } as CSSProperties}
          >
            <div
              className="s2eh-glow aspect-square h-[92%] max-w-full rounded-full"
              style={{ background: `radial-gradient(circle,${look.glow},transparent 68%)` }}
            />
          </div>
        )}

        {SPOTS.map((spot, i) => (
          <div
            key={i}
            className="s2eh-layer absolute"
            style={
              {
                "--d": spot.depth,
                left: spot.left,
                top: spot.top,
                width: spot.size,
                height: spot.size,
              } as CSSProperties
            }
          >
            <div
              className="s2eh-drift size-full"
              style={{ "--t": `${spot.time}s`, "--r": `${spot.turn}deg` } as CSSProperties}
            >
              <Floating kind={look.props[i]} />
            </div>
          </div>
        ))}

        <div
          className="s2eh-layer absolute inset-x-2 bottom-0 top-3"
          style={{ "--d": 9 } as CSSProperties}
        >
          <div className="s2eh-tilt size-full">
            <img
              src={scene.imageUrl || look.art.large}
              srcSet={
                scene.imageUrl ? undefined : `${look.art.small} 640w, ${look.art.large} 1000w`
              }
              sizes="(min-width: 1024px) 420px, 90vw"
              alt={look.alt}
              width={1000}
              height={1000}
              fetchPriority={first ? "high" : "auto"}
              decoding="async"
              className="s2eh-breathe size-full object-contain object-bottom drop-shadow-[0_18px_22px_rgba(8,15,40,0.28)]"
            />
          </div>
        </div>
      </div>

      <div className="relative flex flex-col gap-2 px-5 pb-11 pt-3 xl:gap-2.5 xl:px-7">
        <div>
          <p
            lang="am"
            className={cn("text-sm font-bold", !framed && "dark:brightness-175")}
            style={{ color: accent }}
          >
            {scene.titleAm}
          </p>
          <h2 className="mt-0.5 font-serif text-xl font-bold leading-tight xl:text-2xl">
            {scene.title}
          </h2>
        </div>
        <ul className="space-y-1.5">
          {scene.points.map((point, i) => (
            <li key={i} className="flex items-start gap-2.5 text-xs leading-snug sm:text-sm">
              <span
                aria-hidden="true"
                className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[10px] font-black"
                style={{ background: accent, color: framed ? look.onAccent : "#ffffff" }}
              >
                ✓
              </span>
              <span
                className={cn(!framed && "text-slate-600 dark:text-slate-300")}
                style={framed ? { color: look.muted } : undefined}
              >
                {rates.text(point)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The AI scene's yellow is made for its navy background; on the page it needs a darker blue. */
const accentOnPage = (id: HeroSceneId) => (id === "ai" ? "#1d4ed8" : LOOKS[id].accent);

export function HeroStage({ hero, className }: { hero: HeroCard; className?: string }) {
  const rotating = hero.showcase === "rotate";
  const count = hero.scenes.length;
  const [turn, setTurn] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [held, setHeld] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const seen = useRef(new Set<number>());

  const fixed = hero.scenes.findIndex((s) => s.id === hero.showcase);
  const index = rotating ? turn % count : Math.max(fixed, 0);
  // Load a scene's artwork only when it is on screen or next in line.
  seen.current.add(index);
  if (rotating) seen.current.add((index + 1) % count);

  useEffect(() => {
    if (!rotating || stopped || held) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setTurn((t) => (t + 1) % count), ROTATE_MS);
    return () => clearTimeout(timer);
  }, [rotating, stopped, held, count, turn]);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !root.current) return;
    const box = root.current.getBoundingClientRect();
    root.current.style.setProperty(
      "--mx",
      (((e.clientX - box.left) / box.width) * 2 - 1).toFixed(3),
    );
    root.current.style.setProperty(
      "--my",
      (((e.clientY - box.top) / box.height) * 2 - 1).toFixed(3),
    );
  };
  const rest = () => {
    setHeld(false);
    root.current?.style.setProperty("--mx", "0");
    root.current?.style.setProperty("--my", "0");
  };

  const id = hero.scenes[index].id;
  const accent = hero.background ? LOOKS[id].accent : accentOnPage(id);

  return (
    <div
      ref={root}
      role="region"
      aria-roledescription="carousel"
      aria-label="Student life and achievement on Study2Earn"
      onPointerMove={move}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
      onPointerLeave={rest}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className={cn("relative h-[540px] w-full overflow-hidden sm:h-[600px]", className)}
    >
      <style>{CSS}</style>
      {hero.scenes.map(
        (scene, i) =>
          seen.current.has(i) && (
            <Scene
              key={scene.id}
              scene={scene}
              active={i === index}
              first={i === 0}
              framed={hero.background}
            />
          ),
      )}
      {rotating && (
        <div className="absolute bottom-3 left-5 right-4 flex items-center justify-end gap-1 xl:left-7">
          {hero.scenes.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setTurn(i)}
              aria-label={`Show: ${s.title}`}
              aria-current={i === index}
              className="grid h-6 min-w-4 place-items-center"
            >
              <span
                className={cn(
                  "block h-1.5 rounded-full transition-all",
                  i === index ? "w-6" : "w-1.5 opacity-40",
                )}
                style={{ background: accent }}
              />
            </button>
          ))}
          <button
            type="button"
            onClick={() => setStopped((v) => !v)}
            aria-label={stopped ? "Play the slideshow" : "Pause the slideshow"}
            className="ml-1 grid size-6 place-items-center rounded-full"
            style={{ color: accent }}
          >
            {stopped ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
          </button>
        </div>
      )}
    </div>
  );
}
