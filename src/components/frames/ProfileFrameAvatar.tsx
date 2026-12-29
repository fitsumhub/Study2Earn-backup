// ─── ProfileFrameAvatar ─────────────────────────────────────────────────────
// Ultra-Premium Livestream-Grade 3D Collectible Frame Avatar
// Designed with League of Legends / Genshin / TikTok Live VIP aesthetics:
//  • Radiant multi-layer neon bloom & corona auras (OUTWARD ONLY)
//  • Strict aperture mask — portrait is 100% physically isolated, crystal-clear
//  • Physically plausible dual-beveled 3D metallic chassis
//  • Racing laser comet & counter-rotating energy stream
//  • Spherical 3D cardinal gemstone studs with specular highlights
//  • Floating 3D crest insignia with optical contact shadow
//  • Dual sparkling diamond glints (2 o'clock & 8 o'clock)
//  • 3D mouse/touch parallax tilt (±8°) with spring-back physics
//  • Dynamic holographic rainbow foil sheen on tilt (bezel-only)
//  • Procedural Web Audio API sound synthesis on equip / click
//  • Strict TypeScript & full prefers-reduced-motion compliance

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import {
  getFrameById,
  RARITY_META,
  withHexAlpha,
  type ProfileFrame,
  type Rarity,
} from "@/lib/frame-data";
import { triggerClickBurst } from "@/lib/click-burst";
import { frameAudio } from "@/lib/frame-audio";
import { Education3DIcon } from "@/components/frames/Education3DIcon";
import { DefaultStudentAvatar } from "@/components/frames/DefaultStudentAvatar";
import { cn } from "@/lib/utils";

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_TILT_DEG = 14;
const TILT_PERSPECTIVE = 680;

const HOLO_RARITIES: Rarity[] = ["EPIC", "LEGENDARY", "MYTHIC", "SSR"];
const ORNAMENT_RARITIES: Rarity[] = ["EPIC", "LEGENDARY", "MYTHIC", "SSR"];
const RAINBOW_RARITIES: Rarity[] = ["MYTHIC", "SSR"];

/** Laser comet rotation duration in seconds per rarity */
const COMET_SPEED: Record<Rarity, number> = {
  COMMON: 4.0,
  RARE: 3.0,
  EPIC: 2.4,
  LEGENDARY: 1.8,
  MYTHIC: 1.4,
  SSR: 1.0,
};

// ─── Balanced Size Map ────────────────────────────────────────────────────────
// Carefully proportioned: generous avatar portrait + bold, detailed 3D bezel + room for radiant bloom.

const SIZE_MAP = {
  xs: {
    outer: 52,
    avatar: 34,
    border: 5,
    crestSize: 18,
    crestTop: -10,
    fontSize: "text-[10px]",
  },
  sm: {
    outer: 70,
    avatar: 46,
    border: 6.5,
    crestSize: 24,
    crestTop: -13,
    fontSize: "text-xs",
  },
  md: {
    outer: 104,
    avatar: 68,
    border: 9.5,
    crestSize: 34,
    crestTop: -18,
    fontSize: "text-sm",
  },
  lg: {
    outer: 144,
    avatar: 96,
    border: 13,
    crestSize: 46,
    crestTop: -24,
    fontSize: "text-base",
  },
  xl: {
    outer: 196,
    avatar: 132,
    border: 17,
    crestSize: 62,
    crestTop: -34,
    fontSize: "text-xl",
  },
} as const;

type AvatarSize = keyof typeof SIZE_MAP;
type SizeDef = (typeof SIZE_MAP)[AvatarSize];

// ─── Pre-computed Metrics ─────────────────────────────────────────────────────

interface ComputedMetrics {
  innerRadius: number; // avatar boundary (photo circle)
  outerRadius: number; // outer edge of frame bezel
  midRadius: number; // center-line of the metallic ring
  borderWidth: number; // thickness of the bezel ring
  rivetRadius: number; // radius of cardinal gemstone studs
  center: number; // center coordinates (cx, cy)
  glintTop1: number; // 2 o'clock glint position
  glintRight1: number;
  glintBottom2: number; // 8 o'clock glint position
  glintLeft2: number;
  circumference: number; // 2π * midRadius
  cometLen: number; // dash length of the racing comet
  cometGap: number; // gap length
  particleOrbit: number; // radius for floating particles
}

function computeMetrics(s: SizeDef): ComputedMetrics {
  const innerRadius = s.avatar / 2;
  const outerRadius = innerRadius + s.border;
  const midRadius = (innerRadius + outerRadius) / 2;
  const center = s.outer / 2;
  const circumference = 2 * Math.PI * midRadius;
  const cometLen = circumference * 0.18;
  const cometGap = circumference - cometLen;
  const rivetRadius = Math.max(1.8, s.border * 0.38);

  // 2 o'clock (cos(45°), sin(45°)) on outer lip
  const diagOffset = outerRadius * 0.707;

  return {
    innerRadius,
    outerRadius,
    midRadius,
    borderWidth: s.border,
    rivetRadius,
    center,
    glintTop1: center - diagOffset - 4,
    glintRight1: center - diagOffset - 4,
    glintBottom2: center - diagOffset - 4,
    glintLeft2: center - diagOffset - 4,
    circumference,
    cometLen,
    cometGap,
    particleOrbit: outerRadius + 8,
  };
}

const METRICS_CACHE = Object.fromEntries(
  (Object.keys(SIZE_MAP) as AvatarSize[]).map((k) => [k, computeMetrics(SIZE_MAP[k])]),
) as Record<AvatarSize, ComputedMetrics>;

// ─── Particle Specs per Rarity ────────────────────────────────────────────────

interface ParticleConfig {
  count: number;
  radiusJitter: number;
  behavior: "orbit" | "drift" | "ember";
  minSize: number;
  maxSize: number;
  minDuration: number;
  maxDuration: number;
  glowBlur: number;
}

const PARTICLE_CFG: Partial<Record<Rarity, ParticleConfig>> = {
  EPIC: {
    count: 6,
    radiusJitter: 0.1,
    behavior: "drift",
    minSize: 2.5,
    maxSize: 4,
    minDuration: 2.2,
    maxDuration: 3.5,
    glowBlur: 5,
  },
  LEGENDARY: {
    count: 8,
    radiusJitter: 0.15,
    behavior: "ember",
    minSize: 2,
    maxSize: 5,
    minDuration: 1.8,
    maxDuration: 3.0,
    glowBlur: 6,
  },
  MYTHIC: {
    count: 10,
    radiusJitter: 0.2,
    behavior: "orbit",
    minSize: 2.5,
    maxSize: 4.5,
    minDuration: 2.0,
    maxDuration: 3.8,
    glowBlur: 7,
  },
  SSR: {
    count: 14,
    radiusJitter: 0.25,
    behavior: "orbit",
    minSize: 2,
    maxSize: 5.5,
    minDuration: 1.5,
    maxDuration: 3.5,
    glowBlur: 9,
  },
};

// ─── High-Fidelity Metallic Gradients ─────────────────────────────────────────

function MetallicGradients({
  rarity,
  gradId,
  rivetId,
}: {
  rarity: Rarity;
  gradId: string;
  rivetId: string;
}) {
  switch (rarity) {
    case "SSR":
      return (
        <>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fffbeb" />
            <stop offset="15%" stopColor="#fde047" />
            <stop offset="35%" stopColor="#f59e0b" />
            <stop offset="55%" stopColor="#06b6d4" />
            <stop offset="75%" stopColor="#a855f7" />
            <stop offset="90%" stopColor="#ec4899" />
            <stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>
          <radialGradient id={rivetId} cx="32%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="30%" stopColor="#fef08a" />
            <stop offset="65%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#78350f" />
          </radialGradient>
        </>
      );
    case "MYTHIC":
      return (
        <>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ecfeff" />
            <stop offset="22%" stopColor="#22d3ee" />
            <stop offset="48%" stopColor="#06b6d4" />
            <stop offset="74%" stopColor="#9333ea" />
            <stop offset="90%" stopColor="#c084fc" />
            <stop offset="100%" stopColor="#06b6d4" />
          </linearGradient>
          <radialGradient id={rivetId} cx="32%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor="#67e8f9" />
            <stop offset="75%" stopColor="#0891b2" />
            <stop offset="100%" stopColor="#164e63" />
          </radialGradient>
        </>
      );
    case "LEGENDARY":
      return (
        <>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fefce8" />
            <stop offset="20%" stopColor="#fef08a" />
            <stop offset="45%" stopColor="#facc15" />
            <stop offset="75%" stopColor="#ca8a04" />
            <stop offset="90%" stopColor="#854d0e" />
            <stop offset="100%" stopColor="#fef08a" />
          </linearGradient>
          <radialGradient id={rivetId} cx="32%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="30%" stopColor="#fef08a" />
            <stop offset="65%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#78350f" />
          </radialGradient>
        </>
      );
    case "EPIC":
      return (
        <>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#faf5ff" />
            <stop offset="25%" stopColor="#e9d5ff" />
            <stop offset="52%" stopColor="#c084fc" />
            <stop offset="80%" stopColor="#7e22ce" />
            <stop offset="100%" stopColor="#e9d5ff" />
          </linearGradient>
          <radialGradient id={rivetId} cx="32%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor="#e9d5ff" />
            <stop offset="70%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#581c87" />
          </radialGradient>
        </>
      );
    case "RARE":
      return (
        <>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f0f9ff" />
            <stop offset="25%" stopColor="#bae6fd" />
            <stop offset="55%" stopColor="#60a5fa" />
            <stop offset="82%" stopColor="#1d4ed8" />
            <stop offset="100%" stopColor="#bfdbfe" />
          </linearGradient>
          <radialGradient id={rivetId} cx="32%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor="#93c5fd" />
            <stop offset="70%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#1e3a8a" />
          </radialGradient>
        </>
      );
    default: // COMMON
      return (
        <>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="30%" stopColor="#e2e8f0" />
            <stop offset="60%" stopColor="#94a3b8" />
            <stop offset="85%" stopColor="#475569" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
          <radialGradient id={rivetId} cx="32%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="40%" stopColor="#cbd5e1" />
            <stop offset="80%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#1e293b" />
          </radialGradient>
        </>
      );
  }
}

// ─── 3D Metallic Frame Bezel (Aperture-Masked, Zero Overlap on Photo) ─────────

interface Metallic3DFrameRingProps {
  instanceId: string;
  size: number;
  metrics: ComputedMetrics;
  rarity: Rarity;
  equipped: boolean;
  reducedMotion: boolean;
  accentGlow?: string;
  accentAura?: string;
}

function Metallic3DFrameRing({
  instanceId,
  size,
  metrics,
  rarity,
  equipped,
  reducedMotion,
  accentGlow,
  accentAura,
}: Metallic3DFrameRingProps) {
  const {
    innerRadius,
    outerRadius,
    midRadius,
    borderWidth,
    rivetRadius,
    center: c,
    circumference,
    cometLen,
    cometGap,
  } = metrics;

  const meta = RARITY_META[rarity];
  const glowColor = accentGlow ?? meta.glowColor;
  const auraColor = accentAura ?? meta.auraColor;
  const gradId = `mf-grad-${instanceId}`;
  const rivetId = `mf-rivet-${instanceId}`;
  const maskId = `aperture-cutout-${instanceId}`;
  const blurId = `mf-blur-${instanceId}`;
  const speed = COMET_SPEED[rarity];
  const bw = borderWidth;
  const isEpicPlus = ORNAMENT_RARITIES.includes(rarity);

  // Comet tail / head proportions
  const tailLen = cometLen * 1.5;
  const tailGap = circumference - tailLen;
  const headLen = cometLen * 0.45;
  const headGap = circumference - headLen;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="absolute inset-0 pointer-events-none z-20"
      style={{ overflow: "visible" }}
      aria-hidden
    >
      <defs>
        {/* ── 1. The Master Aperture Mask — GUARANTEES portrait is 100% untouched ── */}
        <mask id={maskId} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse">
          {/* Fill entire canvas with white */}
          <rect x="-100" y="-100" width={size + 200} height={size + 200} fill="white" />
          {/* Pure black circle on the avatar aperture: completely transparent! */}
          <circle cx={c} cy={c} r={innerRadius} fill="black" />
        </mask>

        {/* ── 2. SVG Hardware Gaussian Blur Filter (Robust across all engines) ── */}
        <filter id={blurId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation={Math.max(2, bw * 0.35)} />
        </filter>

        <MetallicGradients rarity={rarity} gradId={gradId} rivetId={rivetId} />
      </defs>

      {/* ── ALL Bezel Elements are strictly constrained by the Aperture Mask ── */}
      <g mask={`url(#${maskId})`}>
        {/* ── 1. Outer Radiant Neon Bloom on the outer rim (radiates OUTWARD) ── */}
        <circle
          cx={c}
          cy={c}
          r={outerRadius + bw * 0.25}
          fill="none"
          stroke={glowColor}
          strokeWidth={bw * 1.4}
          opacity={equipped ? 0.9 : 0.7}
          filter={`url(#${blurId})`}
        />

        {/* ── 1b. SSR Starlight Astral Orbit Ring (Outer Precision Halo) ── */}
        {rarity === "SSR" && (
          <g
            style={
              reducedMotion
                ? undefined
                : {
                    transformOrigin: `${c}px ${c}px`,
                    animation: "frameAuraRotate 18s linear infinite",
                  }
            }
          >
            <circle
              cx={c}
              cy={c}
              r={outerRadius + bw * 0.55}
              fill="none"
              stroke={auraColor}
              strokeWidth={Math.max(0.7, bw * 0.09)}
              strokeDasharray="2.5 5.5"
              opacity={0.85}
            />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const rx = c + Math.cos(rad) * (outerRadius + bw * 0.55);
              const ry = c + Math.sin(rad) * (outerRadius + bw * 0.55);
              return (
                <circle
                  key={`ssr-star-${deg}`}
                  cx={rx}
                  cy={ry}
                  r={Math.max(0.9, bw * 0.11)}
                  fill="#ffffff"
                  opacity={deg % 90 === 0 ? 0.95 : 0.65}
                />
              );
            })}
          </g>
        )}

        {/* ── 2. Deep 3D Drop Shadow Ring behind the chassis ── */}
        <circle
          cx={c}
          cy={c + 1.5}
          r={midRadius}
          fill="none"
          stroke="rgba(0,0,0,0.65)"
          strokeWidth={bw + 2}
        />

        {/* ── 3. Primary 3D Metallic Chassis Ring ── */}
        <circle
          cx={c}
          cy={c}
          r={midRadius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={bw}
        />

        {/* ── 4. Concentric Micro-Engraved Groove (livestream luxury bezel feel) ── */}
        <circle
          cx={c}
          cy={c}
          r={midRadius}
          fill="none"
          stroke="rgba(0,0,0,0.3)"
          strokeWidth={bw * 0.32}
        />

        {/* ── 4b. Engraved Precision Dial Ticks & Scholar Runes ── */}
        {Array.from({ length: 12 }).map((_, i) => {
          const angle = (i * 30 * Math.PI) / 180;
          const isCardinal = i % 3 === 0;
          const r1 = midRadius - bw * 0.22;
          const r2 = midRadius + bw * 0.22;
          const x1 = Number((c + Math.cos(angle) * r1).toFixed(2));
          const y1 = Number((c + Math.sin(angle) * r1).toFixed(2));
          const x2 = Number((c + Math.cos(angle) * r2).toFixed(2));
          const y2 = Number((c + Math.sin(angle) * r2).toFixed(2));
          return (
            <line
              key={`tick-${i}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isCardinal ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.25)"}
              strokeWidth={isCardinal ? 0.9 : 0.5}
              strokeLinecap="round"
            />
          );
        })}

        {/* ── 4c. Celestial Glyphs on High-Tier Bezels (SSR & MYTHIC) ── */}
        {(rarity === "SSR" || rarity === "MYTHIC") && bw >= 6 && (
          <g
            className="font-mono text-[6px] font-bold select-none pointer-events-none"
            fill="rgba(255,255,255,0.9)"
            textAnchor="middle"
            dominantBaseline="central"
            style={{ textShadow: "0 0 3px rgba(255,255,255,0.8)" }}
          >
            <text
              x={c + Math.cos((45 * Math.PI) / 180) * midRadius}
              y={c + Math.sin((45 * Math.PI) / 180) * midRadius}
            >
              ✦
            </text>
            <text
              x={c + Math.cos((135 * Math.PI) / 180) * midRadius}
              y={c + Math.sin((135 * Math.PI) / 180) * midRadius}
            >
              ∞
            </text>
            <text
              x={c + Math.cos((225 * Math.PI) / 180) * midRadius}
              y={c + Math.sin((225 * Math.PI) / 180) * midRadius}
            >
              Ω
            </text>
            <text
              x={c + Math.cos((315 * Math.PI) / 180) * midRadius}
              y={c + Math.sin((315 * Math.PI) / 180) * midRadius}
            >
              ∑
            </text>
          </g>
        )}

        {/* ── 5. Outer Edge Polished Specular Lip ── */}
        <circle
          cx={c}
          cy={c}
          r={outerRadius}
          fill="none"
          stroke="rgba(255,255,255,0.75)"
          strokeWidth={0.9}
        />

        {/* ── 5. Top-Left 3D Specular Highlight Arc (10 to 2 o'clock) ── */}
        <path
          d={`M ${c - midRadius} ${c} A ${midRadius} ${midRadius} 0 0 1 ${c} ${c - midRadius}`}
          fill="none"
          stroke="rgba(255,255,255,0.95)"
          strokeWidth={bw * 0.28}
          strokeLinecap="round"
          opacity={0.9}
        />
        {/* Micro sharp specular filament */}
        <path
          d={`M ${c - midRadius * 0.85} ${c - midRadius * 0.52} A ${midRadius} ${midRadius} 0 0 1 ${c - midRadius * 0.52} ${c - midRadius * 0.85}`}
          fill="none"
          stroke="#ffffff"
          strokeWidth={bw * 0.12}
          strokeLinecap="round"
        />

        {/* ── 6. Bottom-Right 3D Deep Chamfer Shadow Arc (4 to 8 o'clock) ── */}
        <path
          d={`M ${c + midRadius} ${c} A ${midRadius} ${midRadius} 0 0 1 ${c} ${c + midRadius}`}
          fill="none"
          stroke="rgba(0,0,0,0.75)"
          strokeWidth={bw * 0.32}
          strokeLinecap="round"
          opacity={0.85}
        />

        {/* ── 7. Inner Beveled Seam Lip (Physical rim separating metal from portrait) ── */}
        <circle
          cx={c}
          cy={c}
          r={innerRadius + 1}
          fill="none"
          stroke="rgba(0,0,0,0.85)"
          strokeWidth={bw * 0.22}
        />
        <circle
          cx={c}
          cy={c}
          r={innerRadius + 0.5}
          fill="none"
          stroke="rgba(255,255,255,0.4)"
          strokeWidth={0.6}
        />

        {/* ── 8. Livestream Racing Laser Comet (Clockwise track along metal groove) ── */}
        {!reducedMotion && (
          <g
            style={{
              transformOrigin: `${c}px ${c}px`,
              animation: `frameBezelLightChase ${speed}s linear infinite`,
            }}
          >
            {/* Luminous tail */}
            <circle
              cx={c}
              cy={c}
              r={midRadius}
              fill="none"
              stroke={glowColor}
              strokeWidth={bw * 0.5}
              strokeDasharray={`${tailLen.toFixed(1)} ${tailGap.toFixed(1)}`}
              strokeLinecap="round"
              opacity={0.85}
              style={{ filter: `drop-shadow(0 0 4px ${glowColor})` }}
            />
            {/* White-hot laser head */}
            <circle
              cx={c}
              cy={c}
              r={midRadius}
              fill="none"
              stroke="#ffffff"
              strokeWidth={bw * 0.32}
              strokeDasharray={`${headLen.toFixed(1)} ${headGap.toFixed(1)}`}
              strokeLinecap="round"
              opacity={1}
            />
          </g>
        )}

        {/* ── 9. Counter-Rotating Secondary Laser Stream for High Tiers ── */}
        {!reducedMotion && isEpicPlus && (
          <g
            style={{
              transformOrigin: `${c}px ${c}px`,
              animation: `frameBezelLightChaseReverse ${(speed * 1.5).toFixed(2)}s linear infinite`,
              animationDelay: `${-(speed * 0.5).toFixed(2)}s`,
            }}
          >
            <circle
              cx={c}
              cy={c}
              r={midRadius}
              fill="none"
              stroke={auraColor}
              strokeWidth={bw * 0.22}
              strokeDasharray={`${(headLen * 0.7).toFixed(1)} ${(headGap + headLen * 0.3).toFixed(1)}`}
              strokeLinecap="round"
              opacity={0.8}
            />
          </g>
        )}

        {/* ── 10. 3D Gemstone Cardinal Studs at 3, 6, 9 o'clock (EPIC+) ── */}
        {isEpicPlus && (
          <>
            {[
              { x: c + midRadius, y: c },
              { x: c, y: c + midRadius },
              { x: c - midRadius, y: c },
            ].map((gem, idx) => (
              <g key={idx}>
                {/* Gem drop shadow */}
                <circle cx={gem.x} cy={gem.y + 1} r={rivetRadius} fill="rgba(0,0,0,0.6)" />
                {/* Gem gold/silver bezel setting */}
                <circle
                  cx={gem.x}
                  cy={gem.y}
                  r={rivetRadius * 1.25}
                  fill="none"
                  stroke="rgba(255,255,255,0.75)"
                  strokeWidth={0.6}
                />
                {/* Gemstone body with spherical radial gradient */}
                <circle
                  cx={gem.x}
                  cy={gem.y}
                  r={rivetRadius}
                  fill={`url(#${rivetId})`}
                  stroke="rgba(255,255,255,0.9)"
                  strokeWidth={0.5}
                />
                {/* Specular glint reflection on top-left of gem */}
                <circle
                  cx={gem.x - rivetRadius * 0.3}
                  cy={gem.y - rivetRadius * 0.3}
                  r={rivetRadius * 0.32}
                  fill="#ffffff"
                  opacity={0.95}
                />
              </g>
            ))}
          </>
        )}

        {/* ── 11. 12 o'clock Apex Gemstone (MYTHIC & SSR) ── */}
        {(rarity === "MYTHIC" || rarity === "SSR") && (
          <g>
            <circle cx={c} cy={c - midRadius + 1} r={rivetRadius * 1.2} fill="rgba(0,0,0,0.6)" />
            <circle
              cx={c}
              cy={c - midRadius}
              r={rivetRadius * 1.4}
              fill="none"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth={0.7}
            />
            <circle
              cx={c}
              cy={c - midRadius}
              r={rivetRadius * 1.15}
              fill={`url(#${rivetId})`}
              stroke="rgba(255,255,255,0.95)"
              strokeWidth={0.6}
            />
            <circle
              cx={c - rivetRadius * 0.35}
              cy={c - midRadius - rivetRadius * 0.35}
              r={rivetRadius * 0.35}
              fill="#ffffff"
              opacity={0.95}
            />
          </g>
        )}
      </g>
    </svg>
  );
}

// ─── Dynamic Holographic Foil (Strictly Masked to Bezel Ring) ─────────────────

function HoloFoil({
  holoAngle,
  holoIntensity,
  isInteracting,
  metrics,
}: {
  holoAngle: number;
  holoIntensity: number;
  isInteracting: boolean;
  metrics: ComputedMetrics;
}) {
  const { innerRadius: mi, outerRadius: mo } = metrics;
  return (
    <div
      className="absolute inset-0 rounded-full pointer-events-none z-[22] transition-opacity duration-150"
      style={{
        opacity: isInteracting ? holoIntensity : 0,
        background: `conic-gradient(from ${holoAngle.toFixed(1)}deg,
          rgba(255,   0, 128, 0.55)   0%,
          rgba(255, 154,   0, 0.55)  14%,
          rgba(240, 230,   0, 0.60)  28%,
          rgba(  0, 255, 128, 0.55)  42%,
          rgba(  0, 212, 255, 0.65)  57%,
          rgba(155,   0, 255, 0.60)  71%,
          rgba(255,   0, 180, 0.55)  85%,
          rgba(255,   0, 128, 0.55) 100%
        )`,
        mixBlendMode: "color-dodge",
        maskImage: `radial-gradient(circle, transparent ${mi}px, black ${mi + 0.5}px, black ${mo}px, transparent ${mo + 0.5}px)`,
        WebkitMaskImage: `radial-gradient(circle, transparent ${mi}px, black ${mi + 0.5}px, black ${mo}px, transparent ${mo + 0.5}px)`,
        filter: "brightness(1.4) contrast(1.25) saturate(1.5)",
      }}
    />
  );
}

// ─── Rotating Prismatic Rainbow Ring (MYTHIC / SSR) ───────────────────────────

function RainbowRing({
  rarity,
  metrics,
  reducedMotion,
  equipped,
}: {
  rarity: Rarity;
  metrics: ComputedMetrics;
  reducedMotion: boolean;
  equipped: boolean;
}) {
  if (reducedMotion) return null;
  const { innerRadius: mi, outerRadius: mo } = metrics;
  const gradient =
    rarity === "SSR"
      ? "conic-gradient(from 0deg, #ff0080, #ff9900, #f0e600, #00ff80, #00d4ff, #9b00ff, #ff0080)"
      : "conic-gradient(from 0deg, #06b6d4, #c084fc, #22d3ee, #9333ea, #06b6d4)";

  return (
    <div
      className="absolute inset-0 rounded-full pointer-events-none z-[21]"
      style={{
        animation: `frameAuraRotate ${(RARITY_META[rarity].rotationSecs * 0.55).toFixed(1)}s linear infinite`,
        background: gradient,
        maskImage: `radial-gradient(circle, transparent ${mi}px, black ${mi + 0.5}px, black ${mo}px, transparent ${mo + 0.5}px)`,
        WebkitMaskImage: `radial-gradient(circle, transparent ${mi}px, black ${mi + 0.5}px, black ${mo}px, transparent ${mo + 0.5}px)`,
        opacity: equipped ? 0.85 : 0.65,
        mixBlendMode: "screen",
      }}
    />
  );
}

// ─── Expanding Shockwave Ring on Equip / Click ────────────────────────────────

function ShockwaveRing({ active, glowColor }: { active: boolean; glowColor: string }) {
  return (
    <div
      className="absolute inset-0 rounded-full pointer-events-none z-[35]"
      style={{
        border: `3px solid ${glowColor}`,
        boxShadow: `0 0 16px 6px ${glowColor}, inset 0 0 10px 2px ${glowColor}`,
        animation: active ? "frameShockwave 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards" : "none",
        opacity: active ? 1 : 0,
      }}
    />
  );
}

// ─── Orbital Energy Particles (Perimeter Space) ───────────────────────────────

interface ParticleSpec {
  id: number;
  x: number;
  y: number;
  size: number;
  duration: number;
  delay: number;
  behavior: ParticleConfig["behavior"];
  colorIdx: number;
}

function buildParticles(rarity: Rarity, containerSize: number, orbit: number): ParticleSpec[] {
  const cfg = PARTICLE_CFG[rarity];
  if (!cfg) return [];
  const half = containerSize / 2;
  return Array.from({ length: cfg.count }, (_, i): ParticleSpec => {
    const fraction = i / cfg.count;
    const angle = fraction * Math.PI * 2;
    const jitter = 1 + Math.sin(i * 2.3) * cfg.radiusJitter;
    const r = orbit * jitter;
    return {
      id: i,
      x: Math.cos(angle) * r + half,
      y: Math.sin(angle) * r + half,
      size: cfg.minSize + (cfg.maxSize - cfg.minSize) * ((i % 3) / 2),
      duration: cfg.minDuration + (cfg.maxDuration - cfg.minDuration) * fraction,
      delay: fraction * cfg.minDuration,
      behavior: cfg.behavior,
      colorIdx: i % 2,
    };
  });
}

function animName(b: ParticleConfig["behavior"]) {
  return b === "orbit"
    ? "frameParticleOrbit"
    : b === "ember"
      ? "frameParticleEmber"
      : "frameParticleFloat";
}

function FrameParticles({
  rarity,
  glowColor,
  auraColor,
  containerSize,
  orbit,
}: {
  rarity: Rarity;
  glowColor: string;
  auraColor: string;
  containerSize: number;
  orbit: number;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const specs = useMemo(
    () => buildParticles(rarity, containerSize, orbit),
    [rarity, containerSize, orbit],
  );
  const cfg = PARTICLE_CFG[rarity];
  if (!mounted || !cfg || !specs.length) return null;
  const colors = [glowColor, auraColor];

  return (
    <>
      {specs.map((p) => (
        <div
          key={p.id}
          className="absolute rounded-full pointer-events-none"
          style={{
            width: `${Number(p.size.toFixed(2))}px`,
            height: `${Number(p.size.toFixed(2))}px`,
            left: `${p.x.toFixed(2)}px`,
            top: `${p.y.toFixed(2)}px`,
            backgroundColor: colors[p.colorIdx],
            transform: "translate(-50%, -50%)",
            animationName: animName(p.behavior),
            animationDuration: `${p.duration.toFixed(2)}s`,
            animationTimingFunction: "ease-in-out",
            animationIterationCount: "infinite",
            animationDelay: `${p.delay.toFixed(2)}s`,
            filter: `blur(${p.size > 3.5 ? 0.7 : 0}px)`,
            boxShadow: `0 0 ${cfg.glowBlur}px ${glowColor}`,
            willChange: "transform, opacity",
          }}
        />
      ))}
    </>
  );
}

// ─── Corner Laurel Ornaments (EPIC+) ──────────────────────────────────────────

function CornerDecorations({
  size,
  rarity,
  color,
}: {
  size: number;
  rarity: Rarity;
  color: string;
}) {
  const decorSize = Math.max(12, size * 0.17);
  const offset = -decorSize * 0.25;
  const opacity = rarity === "SSR" ? 1 : rarity === "MYTHIC" ? 0.9 : 0.75;

  return (
    <>
      {(["top-left", "top-right", "bottom-left", "bottom-right"] as const).map((corner) => {
        const isTop = corner.startsWith("top");
        const isLeft = corner.endsWith("left");
        const deg = isTop && isLeft ? 0 : isTop && !isLeft ? 90 : !isTop && isLeft ? 270 : 180;
        return (
          <svg
            key={corner}
            width={decorSize}
            height={decorSize}
            viewBox="0 0 16 16"
            className="absolute pointer-events-none z-20"
            style={{
              top: isTop ? offset : undefined,
              bottom: !isTop ? offset : undefined,
              left: isLeft ? offset : undefined,
              right: !isLeft ? offset : undefined,
              opacity,
              filter: `drop-shadow(0 0 5px ${color})`,
              transform: `rotate(${deg}deg)`,
            }}
            fill={color}
          >
            <path d="M8 0 C12 2 15 6 15 12 C10 10 6 7 8 0 Z" />
            <circle cx="8" cy="14" r="1.5" />
          </svg>
        );
      })}
    </>
  );
}

// ─── Tilt State ───────────────────────────────────────────────────────────────

interface TiltState {
  x: number;
  y: number;
  holoAngle: number;
  holoIntensity: number;
}
const TILT_REST: TiltState = { x: 0, y: 0, holoAngle: 0, holoIntensity: 0 };

// ─── Component Props ──────────────────────────────────────────────────────────

export interface ProfileFrameAvatarProps {
  initials: string;
  avatarUrl?: string;
  frameId?: string | null;
  /** Optional live frame override used by Admin Studio & previews without mutating catalog state. */
  previewFrame?: Partial<ProfileFrame> | null;
  size?: AvatarSize;
  className?: string;
  avatarClassName?: string;
  equipped?: boolean;
  onActivate?: () => void;
}

// ─── ProfileFrameAvatar Component ─────────────────────────────────────────────

export function ProfileFrameAvatar({
  initials,
  avatarUrl,
  frameId,
  previewFrame,
  size = "md",
  className,
  avatarClassName,
  equipped = false,
  onActivate,
}: ProfileFrameAvatarProps) {
  const rawId = useId();
  const instanceId = useMemo(() => `pfa-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`, [rawId]);

  const storedFrame = frameId ? getFrameById(frameId) : null;
  const frame: Partial<ProfileFrame> | null = previewFrame
    ? { ...(storedFrame ?? {}), ...previewFrame }
    : (storedFrame ?? null);
  const rarity = frame?.rarity ?? null;
  const meta = rarity ? RARITY_META[rarity] : null;
  const s = SIZE_MAP[size];
  const m = METRICS_CACHE[size];
  const hasFrame = !!(frame && meta);
  const isEpicPlus = hasFrame && HOLO_RARITIES.includes(rarity!);
  const isRainbow = hasFrame && RAINBOW_RARITIES.includes(rarity!);

  // Per-frame accent color lighting (harmonizes with rarity metal & falls back cleanly)
  const glowColor = meta ? withHexAlpha(frame?.accentHex, 0.94, meta.glowColor) : "";
  const auraColor = meta ? withHexAlpha(frame?.accentHex, 0.74, meta.auraColor) : "";
  const haloColor = meta ? withHexAlpha(frame?.accentHex, 0.48, meta.haloColor) : "";

  // ── prefers-reduced-motion Detection ──────────────────────────────────────
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const h = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);

  // ── 3D Parallax Tilt Physics ──────────────────────────────────────────────
  const containerRef = useRef<HTMLDivElement>(null);
  const rafId = useRef<number | null>(null);
  const [tilt, setTilt] = useState<TiltState>(TILT_REST);
  const [interacting, setIn] = useState(false);

  const onPointer = useCallback(
    (cx: number, cy: number) => {
      if (reducedMotion || !containerRef.current) return;
      if (rafId.current !== null) cancelAnimationFrame(rafId.current);
      rafId.current = requestAnimationFrame(() => {
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const nx = Math.max(
          -1,
          Math.min(1, (cx - (rect.left + rect.width / 2)) / (rect.width / 2)),
        );
        const ny = Math.max(
          -1,
          Math.min(1, (cy - (rect.top + rect.height / 2)) / (rect.height / 2)),
        );
        setTilt({
          x: -ny * MAX_TILT_DEG,
          y: nx * MAX_TILT_DEG,
          holoAngle: (Math.atan2(ny, nx) * 180) / Math.PI + 90,
          holoIntensity: Math.min(0.9, Math.hypot(nx, ny) * 1.05),
        });
        setIn(true);
      });
    },
    [reducedMotion],
  );

  const onMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => onPointer(e.clientX, e.clientY),
    [onPointer],
  );
  const onTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (e.touches[0]) onPointer(e.touches[0].clientX, e.touches[0].clientY);
    },
    [onPointer],
  );
  const onLeave = useCallback(() => {
    if (rafId.current !== null) {
      cancelAnimationFrame(rafId.current);
      rafId.current = null;
    }
    setIn(false);
    setTilt(TILT_REST);
  }, []);

  // ── Shockwave Ring on Equip ───────────────────────────────────────────────
  const [shockwave, setShock] = useState(false);
  const prevEquipped = useRef(equipped);
  useEffect(() => {
    if (equipped && !prevEquipped.current && hasFrame && !reducedMotion) {
      setShock(true);
      frameAudio.playEquipFanfare();
      const t = setTimeout(() => setShock(false), 720);
      return () => clearTimeout(t);
    }
    prevEquipped.current = equipped;
  }, [equipped, hasFrame, reducedMotion]);

  // ── Memoized Styles ───────────────────────────────────────────────────────
  const auraStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!hasFrame) return undefined;
    const speed = interacting ? meta!.rotationSecs * 0.55 : meta!.rotationSecs;
    return {
      animation: `frameAuraRotate ${speed.toFixed(2)}s linear infinite`,
      background: `conic-gradient(from 0deg, transparent 0%, ${auraColor} 25%, transparent 50%, ${glowColor} 75%, transparent 100%)`,
    };
  }, [hasFrame, meta, auraColor, glowColor, interacting]);

  const tiltStyle = useMemo<React.CSSProperties>(() => {
    if (reducedMotion) return { width: "100%", height: "100%" };
    return {
      width: "100%",
      height: "100%",
      transform: interacting
        ? `perspective(${TILT_PERSPECTIVE}px) rotateX(${tilt.x.toFixed(2)}deg) rotateY(${tilt.y.toFixed(2)}deg) scale3d(1.06, 1.06, 1.06)`
        : `perspective(${TILT_PERSPECTIVE}px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`,
      transition: interacting
        ? "transform 75ms ease-out"
        : "transform 680ms cubic-bezier(0.34, 1.56, 0.64, 1)",
      transformStyle: "preserve-3d",
      willChange: "transform",
    };
  }, [reducedMotion, interacting, tilt.x, tilt.y]);

  const depthTransition = interacting
    ? "transform 110ms ease-out, opacity 180ms ease"
    : "transform 580ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 300ms ease";

  const glareX = 50 + (tilt.y / MAX_TILT_DEG) * 42;
  const glareY = 50 - (tilt.x / MAX_TILT_DEG) * 42;

  const handleClick = useCallback(
    (e?: React.MouseEvent<HTMLDivElement>) => {
      if (hasFrame && rarity) {
        frameAudio.playChime(rarity);
        if (e) triggerClickBurst(e, glowColor || meta!.glowColor, { sparkCount: 8, radius: 58 });
      }
      if (onActivate) onActivate();
    },
    [hasFrame, rarity, glowColor, meta, onActivate],
  );

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div
      ref={containerRef}
      onMouseMove={onMouseMove}
      onMouseEnter={onMouseMove}
      onMouseLeave={onLeave}
      onTouchMove={onTouchMove}
      onTouchEnd={onLeave}
      onTouchCancel={onLeave}
      onClick={handleClick}
      className={cn(
        "relative inline-flex items-center justify-center select-none cursor-pointer",
        className,
      )}
      style={{ width: s.outer, height: s.outer }}
      role="button"
      tabIndex={0}
      aria-label={frame ? `${frame.name} (${rarity}) frame` : "Profile avatar"}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") handleClick();
      }}
    >
      <div
        className="relative flex items-center justify-center size-full pointer-events-auto"
        style={tiltStyle}
      >
        {/* ── 1. Deep Livestream Ambient Bloom (Outward Only, Recedes in 3D on Hover) ── */}
        {hasFrame && (
          <div
            className="absolute rounded-full pointer-events-none z-0"
            style={{
              inset: -s.border * 1.5,
              background: `radial-gradient(circle, ${glowColor} 0%, ${auraColor} 45%, ${haloColor} 70%, transparent 100%)`,
              opacity: interacting ? 1 : equipped ? 0.95 : 0.75,
              filter: `blur(${Math.max(6, s.border * (interacting ? 1.05 : 0.85))}px)`,
              transform: reducedMotion
                ? undefined
                : interacting
                  ? "translateZ(-10px) scale(1.12)"
                  : "translateZ(0px) scale(1)",
              transition: depthTransition,
              animation: reducedMotion
                ? undefined
                : "frameHaloPulse 3s cubic-bezier(0.4, 0, 0.2, 1) infinite",
              maskImage: `radial-gradient(circle, transparent ${m.innerRadius - 1}px, black ${m.innerRadius + 1}px)`,
              WebkitMaskImage: `radial-gradient(circle, transparent ${m.innerRadius - 1}px, black ${m.innerRadius + 1}px)`,
              willChange: "transform, opacity",
            }}
          />
        )}

        {/* ── 1b. Solar Flare Rays for SSR Tier ── */}
        {rarity === "SSR" && !reducedMotion && (
          <div
            className="absolute rounded-full pointer-events-none z-0"
            style={{
              inset: -s.border * 2.2,
              background:
                "conic-gradient(from 0deg, transparent 0%, rgba(245,158,11,0.3) 5%, transparent 10%, rgba(6,182,212,0.3) 15%, transparent 20%, rgba(251,191,36,0.3) 25%, transparent 30%, rgba(236,72,153,0.3) 35%, transparent 40%, rgba(245,158,11,0.3) 45%, transparent 50%, rgba(6,182,212,0.3) 55%, transparent 60%, rgba(251,191,36,0.3) 65%, transparent 70%, rgba(236,72,153,0.3) 75%, transparent 80%, rgba(245,158,11,0.3) 85%, transparent 90%, rgba(6,182,212,0.3) 95%, transparent 100%)",
              animation: `frameAuraRotate ${(meta!.rotationSecs * 2.2).toFixed(1)}s linear infinite`,
              maskImage: `radial-gradient(circle, transparent ${m.outerRadius}px, black ${m.outerRadius + 3}px)`,
              WebkitMaskImage: `radial-gradient(circle, transparent ${m.outerRadius}px, black ${m.outerRadius + 3}px)`,
              filter: "blur(2px)",
              opacity: equipped ? 0.95 : 0.75,
            }}
          />
        )}

        {/* ── 2. Concentric Neon Corona Aura Ring (Outside Avatar) ── */}
        {hasFrame && (
          <div
            className="absolute rounded-full pointer-events-none z-[1]"
            style={{
              inset: -s.border * 0.85,
              ...auraStyle,
              opacity: equipped ? 1 : 0.85,
              filter: "blur(1.5px)",
              maskImage: `radial-gradient(circle, transparent ${m.innerRadius - 1}px, black ${m.innerRadius + 1}px)`,
              WebkitMaskImage: `radial-gradient(circle, transparent ${m.innerRadius - 1}px, black ${m.innerRadius + 1}px)`,
              willChange: "transform",
            }}
          />
        )}

        {/* ── 3. Counter-Rotating Inner Vortex (LEGENDARY / MYTHIC / SSR) ── */}
        {hasFrame && (rarity === "MYTHIC" || rarity === "SSR" || rarity === "LEGENDARY") && (
          <div
            className="absolute rounded-full pointer-events-none z-[1]"
            style={{
              inset: -s.border * 0.45,
              background: `conic-gradient(from 180deg, transparent 0%, ${glowColor} 25%, transparent 55%, ${auraColor} 75%, transparent 100%)`,
              animation: reducedMotion
                ? undefined
                : `frameAuraRotateReverse ${(meta!.rotationSecs * 1.4).toFixed(1)}s linear infinite`,
              opacity: 0.8,
              filter: "blur(1px)",
              maskImage: `radial-gradient(circle, transparent ${m.innerRadius - 1}px, black ${m.innerRadius + 1}px)`,
              WebkitMaskImage: `radial-gradient(circle, transparent ${m.innerRadius - 1}px, black ${m.innerRadius + 1}px)`,
              willChange: "transform",
            }}
          />
        )}

        {/* ── 4. Rotating Prismatic Rainbow Ring (MYTHIC / SSR) — bezel-masked ── */}
        {isRainbow && (
          <RainbowRing
            rarity={rarity!}
            metrics={m}
            reducedMotion={reducedMotion}
            equipped={equipped}
          />
        )}

        {/* ── 5. Pristine Profile Picture Portlet (z-10, Physically Isolated) ── */}
        <div
          className={cn(
            "relative z-10 flex items-center justify-center rounded-full overflow-hidden font-bold text-white shrink-0",
            avatarUrl
              ? "bg-slate-950"
              : "bg-gradient-to-br from-brand-navy via-slate-900 to-indigo-950",
            s.fontSize,
            avatarClassName,
          )}
          style={{
            width: s.avatar,
            height: s.avatar,
            transform: reducedMotion
              ? undefined
              : interacting
                ? "translateZ(6px)"
                : "translateZ(0px)",
            transition: depthTransition,
            boxShadow:
              "inset 0 2px 6px rgba(0,0,0,0.85), inset 0 -1px 2px rgba(255,255,255,0.25), 0 0 0 1px rgba(0,0,0,0.7)",
          }}
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt="Profile"
              className="size-full object-cover select-none pointer-events-none"
              draggable={false}
            />
          ) : (
            <DefaultStudentAvatar
              initials={initials}
              showInitials={size === "lg" || size === "xl"}
              className="size-full"
            />
          )}
        </div>

        {/* ── 6. 3D Metallic SVG Bezel Chassis (Pops Forward on Hover) ── */}
        {hasFrame && (
          <div
            className="absolute inset-0 pointer-events-none z-20"
            style={{
              transform: reducedMotion
                ? undefined
                : interacting
                  ? "translateZ(14px)"
                  : "translateZ(0px)",
              transition: depthTransition,
            }}
          >
            <Metallic3DFrameRing
              instanceId={instanceId}
              size={s.outer}
              metrics={m}
              rarity={rarity!}
              equipped={equipped}
              reducedMotion={reducedMotion}
              accentGlow={glowColor}
              accentAura={auraColor}
            />
          </div>
        )}

        {/* ── 7. Dynamic Holographic Foil (EPIC+, Bezel Ring Only) ── */}
        {isEpicPlus && !reducedMotion && (
          <HoloFoil
            holoAngle={tilt.holoAngle}
            holoIntensity={tilt.holoIntensity}
            isInteracting={interacting}
            metrics={m}
          />
        )}

        {/* ── 7b. Interactive Cursor Specular Glass Glare (Bezel Ring Only) ── */}
        {hasFrame && !reducedMotion && (
          <div
            className="absolute inset-0 rounded-full pointer-events-none z-[23]"
            style={{
              opacity: interacting ? 0.9 : 0,
              background: `radial-gradient(circle at ${glareX.toFixed(1)}% ${glareY.toFixed(1)}%, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.22) 26%, transparent 56%)`,
              mixBlendMode: "overlay",
              maskImage: `radial-gradient(circle, transparent ${m.innerRadius}px, black ${m.innerRadius + 0.5}px, black ${m.outerRadius}px, transparent ${m.outerRadius + 0.5}px)`,
              WebkitMaskImage: `radial-gradient(circle, transparent ${m.innerRadius}px, black ${m.innerRadius + 0.5}px, black ${m.outerRadius}px, transparent ${m.outerRadius + 0.5}px)`,
              transition: interacting ? "opacity 120ms ease" : "opacity 320ms ease",
              transform: interacting ? "translateZ(16px)" : "translateZ(0px)",
            }}
          />
        )}

        {/* ── 8. Primary 3D Specular Glint Star at 2 o'clock ── */}
        {hasFrame && !reducedMotion && (
          <div
            className="absolute pointer-events-none z-[25]"
            style={{
              top: m.glintTop1,
              right: m.glintRight1,
              animation: "frameGlintStar 3.8s cubic-bezier(0.4, 0, 0.2, 1) infinite",
              animationDelay: "1.2s",
              filter: `drop-shadow(0 0 8px rgba(255,255,255,1)) drop-shadow(0 0 14px ${glowColor})`,
              willChange: "transform, opacity",
            }}
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="white">
              <path d="M8 0 L9.6 6.4 L16 8 L9.6 9.6 L8 16 L6.4 9.6 L0 8 L6.4 6.4 Z" />
            </svg>
          </div>
        )}

        {/* ── 9. Secondary Glint Star at 8 o'clock for High Tiers (SSR / MYTHIC) ── */}
        {(rarity === "SSR" || rarity === "MYTHIC") && !reducedMotion && (
          <div
            className="absolute pointer-events-none z-[25]"
            style={{
              bottom: m.glintBottom2,
              left: m.glintLeft2,
              animation: "frameGlintStar 3.8s cubic-bezier(0.4, 0, 0.2, 1) infinite",
              animationDelay: "3.1s",
              filter: `drop-shadow(0 0 8px rgba(255,255,255,1)) drop-shadow(0 0 14px ${auraColor})`,
              willChange: "transform, opacity",
            }}
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="white">
              <path d="M8 0 L9.6 6.4 L16 8 L9.6 9.6 L8 16 L6.4 9.6 L0 8 L6.4 6.4 Z" />
            </svg>
          </div>
        )}

        {/* ── 10. 3D Floating Crest Insignia (Leaps Forward in 3D on Hover) ── */}
        {hasFrame && frame!.theme && (
          <div
            className="absolute z-30 pointer-events-none flex flex-col items-center"
            style={{
              top: s.crestTop,
              transform: reducedMotion
                ? undefined
                : interacting
                  ? "translateZ(28px) translateY(-3px) scale(1.12)"
                  : "translateZ(0px) translateY(0px) scale(1)",
              transition: depthTransition,
            }}
          >
            <div
              style={{
                animation: reducedMotion
                  ? undefined
                  : "frameCrestLevitate 3.2s cubic-bezier(0.4, 0, 0.2, 1) infinite",
                filter: `drop-shadow(0 0 ${equipped ? 14 : 8}px ${glowColor}) drop-shadow(0 4px 6px rgba(0,0,0,0.5))`,
                willChange: "transform",
              }}
            >
              <Education3DIcon theme={frame!.theme} size={s.crestSize} />
            </div>
            {/* Sculpted mount pedestal socket connecting crest to bezel rim */}
            <div
              className="rounded-full shadow-xs"
              style={{
                width: Math.max(12, s.crestSize * 0.48),
                height: 2.5,
                marginTop: -1,
                background: glowColor,
                boxShadow: `0 0 6px ${glowColor}`,
                border: "0.5px solid rgba(255,255,255,0.8)",
              }}
            />
          </div>
        )}

        {/* ── 11. Corner Laurel Ornaments (EPIC+) ── */}
        {hasFrame && ORNAMENT_RARITIES.includes(rarity!) && (
          <CornerDecorations size={s.outer} rarity={rarity!} color={glowColor} />
        )}

        {/* ── 12. Orbital Energy Particle Engine (Perimeter Only) ── */}
        {hasFrame && meta!.particles && !reducedMotion && (
          <FrameParticles
            rarity={rarity!}
            glowColor={glowColor}
            auraColor={auraColor}
            containerSize={s.outer}
            orbit={m.particleOrbit}
          />
        )}

        {/* ── 13. Equipped Radiant Pulse Ring ── */}
        {equipped && hasFrame && (
          <div
            className="absolute inset-0 rounded-full pointer-events-none z-[1]"
            style={{
              border: `3px solid ${glowColor}`,
              boxShadow: `0 0 18px 6px ${glowColor}, inset 0 0 10px 2px ${glowColor}`,
              animation: reducedMotion
                ? undefined
                : "frameEquippedPulse 2s cubic-bezier(0.4, 0, 0.2, 1) infinite",
              willChange: "transform, opacity",
            }}
          />
        )}

        {/* ── 14. Equip Shockwave Ring ── */}
        {hasFrame && <ShockwaveRing active={shockwave} glowColor={glowColor} />}
      </div>
    </div>
  );
}
