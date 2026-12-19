import { useId, useMemo, type CSSProperties } from "react";
import type { CertificateTemplate } from "@/lib/certificate-data";

/**
 * The certificate itself, drawn as one A4-landscape sheet.
 *
 * Everything is sized in container-query units (1cqw = 1% of the sheet width), so the same
 * markup is pixel-proportional in a dialog, on a phone, and when it is printed at 297 mm wide.
 * Colours are inline on purpose: the app's dark-mode utility remaps must not touch the paper.
 */

export type CertificatePaper = "parchment" | "obsidian";

export const CERTIFICATE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Great+Vibes&display=swap";

let fontsReady: Promise<void> | null = null;

/** Adds the certificate typefaces the first time it is called and resolves once they are usable. */
export function loadCertificateFonts(): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  if (fontsReady) return fontsReady;

  const sheet = new Promise<void>((resolve) => {
    const existing = document.getElementById("certificate-fonts") as HTMLLinkElement | null;
    const link = existing ?? document.createElement("link");
    if (existing?.sheet) return resolve();
    link.addEventListener("load", () => resolve());
    link.addEventListener("error", () => resolve());
    if (!existing) {
      link.id = "certificate-fonts";
      link.rel = "stylesheet";
      link.href = CERTIFICATE_FONTS_HREF;
      document.head.appendChild(link);
    }
  });

  const wanted = [
    '600 1em "Cinzel"',
    '700 1em "Cormorant Garamond"',
    'italic 500 1em "Cormorant Garamond"',
    '1em "Great Vibes"',
  ];
  const loaded = sheet
    .then(() => Promise.all(wanted.map((face) => document.fonts.load(face, "Aa Zz 0123"))))
    .then(() => undefined);
  const giveUp = new Promise<void>((resolve) => setTimeout(resolve, 3500));
  fontsReady = Promise.race([loaded, giveUp]).catch(() => undefined);
  return fontsReady;
}

const FONT = {
  caps: '"Cinzel", "Trajan Pro 3", "Fraunces", Georgia, "Times New Roman", serif',
  serif: '"Cormorant Garamond", "Fraunces", Georgia, "Times New Roman", serif',
  script: '"Great Vibes", "Snell Roundhand", "Segoe Script", "Brush Script MT", cursive',
  sans: '"Inter", ui-sans-serif, system-ui, "Segoe UI", sans-serif',
} as const;

const FOIL =
  "linear-gradient(100deg, #b98a2e 0%, #f6e3a1 22%, #d9a843 46%, #fff4c6 62%, #c8922f 82%, #f0d27a 100%)";

const cq = (n: number) => `${n}cqw`;

interface Palette {
  dark: boolean;
  paper: string;
  vignette: string;
  ink: string;
  soft: string;
  faint: string;
  gold: string;
  goldDeep: string;
  frame: string;
  ribbonA: string;
  ribbonB: string;
  accent: string;
  heading: CSSProperties;
}

function buildPalette(paper: CertificatePaper, t: CertificateTemplate, print: boolean): Palette {
  const { primary, accent } = t.themeColor;
  if (paper === "obsidian") {
    return {
      dark: true,
      paper: "#0b1220",
      vignette: "radial-gradient(ellipse at 50% 40%, #1b2745 0%, #0e1628 52%, #060a13 100%)",
      ink: "#f4eddb",
      soft: "#cdc6b1",
      faint: "#8e95a8",
      gold: "#e8c76f",
      goldDeep: "#b98a2e",
      frame: "#d9a843",
      ribbonA: accent,
      ribbonB: "#b98a2e",
      accent,
      // Gradient-clipped text leaves hairline seams in a printed PDF, so paper copies use solid gold.
      heading: print
        ? { color: "#ecc86a" }
        : {
            backgroundImage: FOIL,
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
            WebkitTextFillColor: "transparent",
          },
    };
  }
  return {
    dark: false,
    paper: "#fbf8f0",
    vignette: "radial-gradient(ellipse at 50% 40%, #fffefb 0%, #fbf8f0 56%, #eee4cc 100%)",
    ink: "#1f2937",
    soft: "#475467",
    faint: "#7b8394",
    gold: "#b3862e",
    goldDeep: "#8a6420",
    frame: primary,
    ribbonA: primary,
    ribbonB: accent,
    accent,
    heading: { color: primary },
  };
}

/* ── geometry helpers ─────────────────────────────────────────────────────────────────────── */

/**
 * One braided-band strand as a chain of cubic half-waves (a sine, to within a hair), running from
 * `-lambda` to past `length + lambda` so it can be shifted and clipped. Plain vector curves keep
 * the printed PDF small, unlike a tiled pattern fill.
 */
function waveStrand(length: number, lambda: number, amp: number, centre: number): string {
  const half = lambda / 2;
  const kx = 0.4244 * half; // control-point reach along the band
  const ky = 1.3333 * amp; // control-point height, so the crest lands exactly on `amp`
  const n = Math.ceil((length + 2 * lambda) / half) + 1;
  const f = (v: number) => +v.toFixed(2);
  let d = `M${f(-lambda)} ${f(centre)}`;
  for (let i = 0; i < n; i++) {
    const x0 = -lambda + i * half;
    const dir = i % 2 === 0 ? -1 : 1;
    d += `C${f(x0 + kx)} ${f(centre + dir * ky)} ${f(x0 + half - kx)} ${f(centre + dir * ky)} ${f(x0 + half)} ${f(centre)}`;
  }
  return d;
}

/** A circular guilloche rosette: `count` overlapping circles whose centres sit on a ring. */
function rosette(count: number, ring: number, radius: number) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return {
      cx: +(ring * Math.cos(a)).toFixed(2),
      cy: +(ring * Math.sin(a)).toFixed(2),
      r: radius,
    };
  });
}

function starPoints(cx: number, cy: number, outer: number, inner: number, n = 5): string {
  return Array.from({ length: n * 2 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
}

/* ── frame: ruled border, braided bands, corner blocks, watermark rosette ─────────────────── */

const SHEET_W = 297;
const SHEET_H = 210;

function Frame({ p, uid }: { p: Palette; uid: string }) {
  const lambda = 8;
  const strandH = useMemo(() => waveStrand(272, lambda, 1.7, 2.5), []);
  const strandV = useMemo(() => waveStrand(185, lambda, 1.7, 2.5), []);
  const big = useMemo(() => rosette(36, 30, 30), []);
  const mid = useMemo(() => rosette(24, 17, 17), []);
  const chain = useMemo(() => rosette(60, 62, 2.4), []);
  const stroke = p.gold;

  const corner = (x: number, y: number, flipX: boolean, flipY: boolean) => (
    <g transform={`translate(${x} ${y}) scale(${flipX ? -1 : 1} ${flipY ? -1 : 1})`}>
      {/* corner block over the band */}
      <rect x={7.5} y={7.5} width={5} height={5} fill={p.paper} stroke={stroke} strokeWidth={0.3} />
      <path d="M10 8.4 L11.6 10 L10 11.6 L8.4 10 Z" fill="none" stroke={stroke} strokeWidth={0.3} />
      <circle cx={10} cy={10} r={0.7} fill={p.accent} />
      {/* fan of quarter arcs inside the frame */}
      <path d="M14.4 22.4 A8 8 0 0 0 22.4 14.4" fill="none" stroke={stroke} strokeWidth={0.45} />
      <path d="M14.4 19.4 A5 5 0 0 0 19.4 14.4" fill="none" stroke={stroke} strokeWidth={0.25} />
      <path
        d="M14.4 16.6 A2.2 2.2 0 0 0 16.6 14.4"
        fill="none"
        stroke={stroke}
        strokeWidth={0.25}
      />
      <circle cx={14.4} cy={14.4} r={1} fill={stroke} />
    </g>
  );

  return (
    <svg
      viewBox={`0 0 ${SHEET_W} ${SHEET_H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    >
      <defs>
        <path id={`${uid}sh`} d={strandH} fill="none" />
        <path id={`${uid}sv`} d={strandV} fill="none" />
        <clipPath id={`${uid}ch`}>
          <rect width={272} height={5} />
        </clipPath>
        <clipPath id={`${uid}cv`}>
          <rect width={185} height={5} />
        </clipPath>
      </defs>

      {/* engraved rosette watermark */}
      <g
        transform={`translate(${SHEET_W / 2} ${SHEET_H / 2 - 4})`}
        fill="none"
        stroke={p.dark ? p.gold : p.frame}
        strokeWidth={0.16}
        opacity={p.dark ? 0.1 : 0.085}
      >
        {big.map((c, i) => (
          <circle key={`b${i}`} {...c} />
        ))}
        {mid.map((c, i) => (
          <circle key={`m${i}`} {...c} />
        ))}
        {chain.map((c, i) => (
          <circle key={`c${i}`} {...c} />
        ))}
        <circle r={64.6} strokeWidth={0.5} />
        <circle r={5} strokeWidth={0.4} />
      </g>

      {/* braided bands: three strands, a third of a wave apart */}
      <g fill="none" stroke={stroke} strokeWidth={0.22} opacity={0.85}>
        {[
          { t: "translate(12.5 7.5)", id: "sh", clip: "ch" },
          { t: "translate(12.5 197.5)", id: "sh", clip: "ch" },
          { t: "translate(12.5 12.5) rotate(90)", id: "sv", clip: "cv" },
          { t: "translate(289.5 12.5) rotate(90)", id: "sv", clip: "cv" },
        ].map((b) => (
          <g key={b.t} transform={b.t} clipPath={`url(#${uid}${b.clip})`}>
            {[0, 1, 2].map((k) => (
              <use key={k} href={`#${uid}${b.id}`} transform={`translate(${(k * lambda) / 3} 0)`} />
            ))}
          </g>
        ))}
      </g>

      {/* ruled border: heavy outer, fine gold, band edges, fine gold, inner pair */}
      <rect
        x={4}
        y={4}
        width={SHEET_W - 8}
        height={SHEET_H - 8}
        fill="none"
        stroke={p.frame}
        strokeWidth={2}
      />
      <rect
        x={6.1}
        y={6.1}
        width={SHEET_W - 12.2}
        height={SHEET_H - 12.2}
        fill="none"
        stroke={stroke}
        strokeWidth={0.3}
      />
      <rect
        x={7.5}
        y={7.5}
        width={SHEET_W - 15}
        height={SHEET_H - 15}
        fill="none"
        stroke={stroke}
        strokeWidth={0.25}
      />
      <rect
        x={12.5}
        y={12.5}
        width={SHEET_W - 25}
        height={SHEET_H - 25}
        fill="none"
        stroke={stroke}
        strokeWidth={0.25}
      />
      <rect
        x={13.7}
        y={13.7}
        width={SHEET_W - 27.4}
        height={SHEET_H - 27.4}
        fill="none"
        stroke={stroke}
        strokeWidth={0.7}
      />
      <rect
        x={14.6}
        y={14.6}
        width={SHEET_W - 29.2}
        height={SHEET_H - 29.2}
        fill="none"
        stroke={stroke}
        strokeWidth={0.2}
      />

      {corner(0, 0, false, false)}
      {corner(SHEET_W, 0, true, false)}
      {corner(0, SHEET_H, false, true)}
      {corner(SHEET_W, SHEET_H, true, true)}
    </svg>
  );
}

/* ── crest and seal ───────────────────────────────────────────────────────────────────────── */

function Crest({ p, size }: { p: Palette; size: number }) {
  const leaves = useMemo(() => {
    const out: { x: number; y: number; rot: number }[] = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const theta = side * (150 - i * 13.5); // degrees clockwise from 12 o'clock
        const rad = (theta * Math.PI) / 180;
        const r = 32 + (i % 2 ? -2 : 2);
        out.push({
          x: +(50 + r * Math.sin(rad)).toFixed(2),
          y: +(50 - r * Math.cos(rad)).toFixed(2),
          rot: theta + side * (i % 2 ? 24 : -24),
        });
      }
    }
    return out;
  }, []);

  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      style={{ width: cq(size), height: cq(size), display: "block", flex: "none" }}
    >
      <circle cx={50} cy={50} r={47} fill="none" stroke={p.gold} strokeWidth={2.2} />
      <circle cx={50} cy={50} r={42.5} fill="none" stroke={p.gold} strokeWidth={0.7} />
      {leaves.map((l, i) => (
        <ellipse
          key={i}
          cx={l.x}
          cy={l.y}
          rx={6.4}
          ry={2.5}
          fill={p.gold}
          opacity={0.92}
          transform={`rotate(${l.rot} ${l.x} ${l.y})`}
        />
      ))}
      <polygon points={starPoints(50, 40, 11.5, 4.8)} fill={p.gold} />
      <text
        x={50}
        y={68}
        textAnchor="middle"
        fontFamily={FONT.caps}
        fontWeight={700}
        fontSize={15}
        letterSpacing={1}
        fill={p.gold}
      >
        S2E
      </text>
    </svg>
  );
}

function splitSeal(text: string): [string, string] {
  const parts = text
    .split(/\s*[·•|]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 2) return [parts[0], parts.slice(1).join(" ")];
  if (parts.length === 1) return [parts[0], "STUDY2EARN"];
  return ["STUDY2EARN", "VERIFIED CREDENTIAL"];
}

function Seal({
  p,
  uid,
  sealText,
  size,
}: {
  p: Palette;
  uid: string;
  sealText: string;
  size: number;
}) {
  const teeth = 56;
  const rim = useMemo(
    () =>
      Array.from({ length: teeth * 2 }, (_, i) => {
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const r = i % 2 ? 86.5 : 93;
        return `${(100 + r * Math.sin(a)).toFixed(2)},${(100 - r * Math.cos(a)).toFixed(2)}`;
      }).join(" "),
    [],
  );
  const [top, bottom] = splitSeal(sealText.toUpperCase());
  const fit = (s: string) => Math.min(9.2, 158 / Math.max(1, s.length));
  const ink = "#6b470d";

  return (
    <svg
      viewBox="0 0 200 246"
      aria-hidden="true"
      style={{ width: cq(size), height: cq((size * 246) / 200), display: "block", flex: "none" }}
    >
      <defs>
        <radialGradient id={`${uid}g1`} cx="36%" cy="30%" r="80%">
          <stop offset="0" stopColor="#fff3c2" />
          <stop offset="0.38" stopColor="#ecc25a" />
          <stop offset="0.75" stopColor="#c58f2c" />
          <stop offset="1" stopColor="#855514" />
        </radialGradient>
        <radialGradient id={`${uid}g2`} cx="40%" cy="32%" r="75%">
          <stop offset="0" stopColor="#fff8d9" />
          <stop offset="0.5" stopColor="#f3d27c" />
          <stop offset="1" stopColor="#d3a23a" />
        </radialGradient>
        <path id={`${uid}top`} d="M 35.5,100 A 64.5,64.5 0 0 1 164.5,100" fill="none" />
        <path id={`${uid}bot`} d="M 29,100 A 71,71 0 0 0 171,100" fill="none" />
      </defs>

      {/* ribbon tails */}
      <g transform="rotate(14 100 100)">
        <path d="M68 138 L113 138 L99 240 L86 223 L72 240 Z" fill={p.ribbonA} />
        <path d="M92 142 L85 226" stroke="rgba(255,255,255,0.28)" strokeWidth={1.4} fill="none" />
      </g>
      <g transform="rotate(-14 100 100)">
        <path d="M87 138 L132 138 L128 240 L114 223 L101 240 Z" fill={p.ribbonB} />
        <path d="M108 142 L115 226" stroke="rgba(255,255,255,0.28)" strokeWidth={1.4} fill="none" />
      </g>

      {/* medallion */}
      <circle cx={102.5} cy={104} r={92} fill="rgba(0,0,0,0.22)" />
      <polygon
        points={rim}
        fill={`url(#${uid}g1)`}
        stroke="#8a5a14"
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
      <circle cx={100} cy={100} r={83} fill={`url(#${uid}g1)`} stroke="#8a5a14" strokeWidth={1} />
      <circle
        cx={100}
        cy={100}
        r={79}
        fill="none"
        stroke="#fff0b0"
        strokeWidth={0.9}
        opacity={0.85}
      />
      <circle cx={100} cy={100} r={76.5} fill="none" stroke="#8a5a14" strokeWidth={0.7} />
      <circle cx={100} cy={100} r={59} fill="none" stroke="#8a5a14" strokeWidth={0.8} />
      <circle cx={100} cy={100} r={57} fill={`url(#${uid}g2)`} stroke="#fff0b0" strokeWidth={0.8} />

      {/* ring lettering (light copy underneath gives the embossed look) */}
      {[
        { href: `${uid}top`, text: top, size: fit(top), dy: 0 },
        { href: `${uid}bot`, text: bottom, size: fit(bottom), dy: 0 },
      ].map((t) => (
        <g key={t.href}>
          <text
            fontFamily={FONT.caps}
            fontWeight={700}
            fontSize={t.size}
            letterSpacing={0.8}
            fill="#fff3c2"
            opacity={0.8}
            textAnchor="middle"
            dy={0.7}
          >
            <textPath href={`#${t.href}`} startOffset="50%">
              {t.text}
            </textPath>
          </text>
          <text
            fontFamily={FONT.caps}
            fontWeight={700}
            fontSize={t.size}
            letterSpacing={0.8}
            fill={ink}
            textAnchor="middle"
          >
            <textPath href={`#${t.href}`} startOffset="50%">
              {t.text}
            </textPath>
          </text>
        </g>
      ))}
      <polygon points="30.5,100 35,95.5 39.5,100 35,104.5" fill={ink} />
      <polygon points="160.5,100 165,95.5 169.5,100 165,104.5" fill={ink} />

      {/* centre */}
      <polygon
        points={starPoints(100, 90, 26, 10.8)}
        fill="#fff3c2"
        opacity={0.85}
        transform="translate(0.9 1.1)"
      />
      <polygon points={starPoints(100, 90, 26, 10.8)} fill={ink} />
      <polygon points={starPoints(100, 90, 15, 6.2)} fill={`url(#${uid}g2)`} opacity={0.95} />
      <text
        x={100}
        y={132}
        textAnchor="middle"
        fontFamily={FONT.caps}
        fontWeight={700}
        fontSize={15}
        letterSpacing={2}
        fill={ink}
      >
        S2E
      </text>
    </svg>
  );
}

/* ── type helpers ─────────────────────────────────────────────────────────────────────────── */

const titleSize = (s: string) =>
  s.length <= 26 ? 4.9 : s.length <= 36 ? 4.3 : s.length <= 48 ? 3.7 : 3.2;
const nameSize = (s: string) =>
  s.length <= 16 ? 7.4 : s.length <= 22 ? 6.4 : s.length <= 30 ? 5.3 : s.length <= 40 ? 4.4 : 3.7;

function Rule({ p, width }: { p: Palette; width: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: "block",
        width: cq(width),
        height: "1px",
        background: `linear-gradient(90deg, transparent, ${p.gold}, transparent)`,
      }}
    />
  );
}

function Diamond({ p, size = 0.9 }: { p: Palette; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: "block",
        width: cq(size),
        height: cq(size),
        background: p.gold,
        transform: "rotate(45deg)",
        flex: "none",
      }}
    />
  );
}

function Signatory({ p, name, title }: { p: Palette; name: string; title: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", minWidth: 0 }}>
      <div
        style={{
          fontFamily: FONT.script,
          fontSize: cq(name.length > 22 ? 2.5 : name.length > 17 ? 2.9 : 3.2),
          lineHeight: 1.05,
          color: p.dark ? "#f4eddb" : "#1b2540",
          whiteSpace: "nowrap",
          paddingBottom: cq(0.2),
        }}
      >
        {name}
      </div>
      <span
        aria-hidden="true"
        style={{
          display: "block",
          width: cq(26),
          height: "1px",
          background: p.dark ? "rgba(244,237,219,0.45)" : "rgba(31,41,55,0.55)",
        }}
      />
      <div
        style={{
          marginTop: cq(0.45),
          fontFamily: FONT.serif,
          fontWeight: 700,
          fontSize: cq(1.5),
          lineHeight: 1.1,
          color: p.ink,
          textAlign: "center",
        }}
      >
        {name}
      </div>
      <div
        style={{
          marginTop: cq(0.3),
          maxWidth: cq(27),
          fontFamily: FONT.sans,
          fontWeight: 600,
          fontSize: cq(0.82),
          lineHeight: 1.25,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          color: p.faint,
          textAlign: "center",
        }}
      >
        {title}
      </div>
    </div>
  );
}

/* ── the sheet ────────────────────────────────────────────────────────────────────────────── */

export interface CertificateArtworkProps {
  template: CertificateTemplate;
  paper: CertificatePaper;
  studentName: string;
  university: string;
  issueDate: string;
  metricValue?: string | number;
  serialCode: string;
  verifyLabel: string;
  isClaimed: boolean;
  /** Paper copy: swaps screen-only effects for print-safe equivalents. */
  print?: boolean;
  id?: string;
  className?: string;
  style?: CSSProperties;
}

export function CertificateArtwork({
  template,
  paper,
  studentName,
  university,
  issueDate,
  metricValue,
  serialCode,
  verifyLabel,
  isClaimed,
  print = false,
  id,
  className,
  style,
}: CertificateArtworkProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const p = useMemo(() => buildPalette(paper, template, print), [paper, template, print]);
  const name = (studentName || "").trim() || "Distinguished Scholar";
  const skills = (template.skills ?? []).slice(0, 3);

  const micro: CSSProperties = {
    fontFamily: FONT.sans,
    fontWeight: 600,
    fontSize: cq(0.78),
    letterSpacing: "0.1em",
    textTransform: "uppercase",
    color: p.faint,
    whiteSpace: "nowrap",
  };

  return (
    <div
      id={id}
      role="group"
      aria-label={`${template.title}, awarded to ${name}`}
      className={`cert-artwork${className ? ` ${className}` : ""}`}
      style={{
        position: "relative",
        width: "100%",
        aspectRatio: "297 / 210",
        containerType: "inline-size",
        overflow: "hidden",
        background: p.vignette,
        color: p.ink,
        fontFamily: FONT.serif,
        printColorAdjust: "exact",
        WebkitPrintColorAdjust: "exact",
        userSelect: "none",
        ...style,
      }}
    >
      <Frame p={p} uid={uid} />

      {/* content */}
      <div
        style={{
          position: "absolute",
          top: cq(5.7),
          bottom: cq(5.4),
          left: cq(8),
          right: cq(8),
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
        }}
      >
        {/* issuer */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <Crest p={p} size={3.9} />
          <div
            style={{
              marginTop: cq(0.6),
              fontFamily: FONT.caps,
              fontWeight: 700,
              fontSize: cq(1.25),
              letterSpacing: "0.26em",
              textTransform: "uppercase",
              ...p.heading,
            }}
          >
            Study2Earn Higher Education Academic Alliance
          </div>
          <div style={{ ...micro, marginTop: cq(0.35), letterSpacing: "0.2em" }}>
            Federal Democratic Republic of Ethiopia <span style={{ color: p.gold }}>◆</span>{" "}
            Ministry of Education
          </div>
        </div>

        <div style={{ flex: "1 1 0", minHeight: cq(0.8) }} />

        {/* title block */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            maxWidth: cq(76),
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: cq(1.4) }}>
            <Rule p={p} width={9} />
            <span
              style={{
                fontFamily: FONT.caps,
                fontWeight: 600,
                fontSize: cq(1.45),
                letterSpacing: "0.34em",
                textTransform: "uppercase",
                color: p.dark ? p.gold : p.goldDeep,
                paddingLeft: "0.34em",
              }}
            >
              Certificate of Achievement
            </span>
            <Rule p={p} width={9} />
          </div>
          <h2
            style={{
              margin: `${cq(0.7)} 0 0`,
              fontFamily: FONT.serif,
              fontWeight: 700,
              fontSize: cq(titleSize(template.title)),
              lineHeight: 1.04,
              letterSpacing: "0.005em",
              textWrap: "balance",
              ...p.heading,
            }}
          >
            {template.title}
          </h2>
          <p
            style={{
              margin: `${cq(0.7)} 0 0`,
              fontFamily: FONT.serif,
              fontStyle: "italic",
              fontWeight: 500,
              fontSize: cq(1.6),
              lineHeight: 1.25,
              color: p.soft,
              textWrap: "balance",
            }}
          >
            {template.subtitle}
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: cq(1), marginTop: cq(1.1) }}>
            <Rule p={p} width={14} />
            <Diamond p={p} />
            <span
              style={{
                fontFamily: FONT.caps,
                fontWeight: 600,
                fontSize: cq(0.95),
                letterSpacing: "0.26em",
                textTransform: "uppercase",
                color: p.dark ? p.gold : p.goldDeep,
                paddingLeft: "0.26em",
              }}
            >
              {template.tier}
            </span>
            <Diamond p={p} />
            <Rule p={p} width={14} />
          </div>
        </div>

        <div style={{ flex: "1 1 0", minHeight: cq(0.8) }} />

        {/* recipient */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            maxWidth: cq(80),
          }}
        >
          <div
            style={{
              fontFamily: FONT.serif,
              fontStyle: "italic",
              fontWeight: 500,
              fontSize: cq(1.5),
              color: p.soft,
            }}
          >
            This certificate is proudly presented to
          </div>
          <div
            style={{
              marginTop: cq(0.2),
              padding: `0 ${cq(5)} ${cq(0.15)}`,
              fontFamily: FONT.script,
              fontSize: cq(nameSize(name)),
              lineHeight: 1.08,
              maxWidth: cq(84),
              whiteSpace: "nowrap",
              ...p.heading,
            }}
          >
            {name}
          </div>
          <Rule p={p} width={52} />
          <div
            style={{
              marginTop: cq(0.7),
              fontFamily: FONT.caps,
              fontWeight: 600,
              fontSize: cq(1.1),
              letterSpacing: "0.2em",
              textTransform: "uppercase",
              color: p.soft,
              paddingLeft: "0.2em",
            }}
          >
            {university}
          </div>
        </div>

        <div style={{ flex: "1 1 0", minHeight: cq(0.8) }} />

        {/* citation */}
        <div
          style={{
            maxWidth: cq(64),
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <p
            style={{
              margin: 0,
              fontFamily: FONT.serif,
              fontWeight: 500,
              fontSize: cq(1.5),
              lineHeight: 1.38,
              color: p.soft,
              display: "-webkit-box",
              WebkitLineClamp: 3,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              textWrap: "pretty",
            }}
          >
            {template.citation}
          </p>
          {(metricValue || skills.length > 0) && (
            <div
              style={{
                marginTop: cq(0.8),
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                alignItems: "center",
                gap: `${cq(0.3)} ${cq(1)}`,
                fontFamily: FONT.sans,
                fontWeight: 600,
                fontSize: cq(0.84),
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: p.faint,
              }}
            >
              {metricValue ? (
                <span style={{ color: p.dark ? p.gold : p.goldDeep }}>Verified: {metricValue}</span>
              ) : null}
              {metricValue && skills.length > 0 ? <Diamond p={p} size={0.5} /> : null}
              {skills.length > 0 ? <span>{skills.join("  ·  ")}</span> : null}
            </div>
          )}
        </div>

        <div style={{ flex: "1 1 0", minHeight: cq(0.8) }} />

        {/* signatories + seal */}
        <div
          style={{
            width: "100%",
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr",
            alignItems: "end",
            gap: cq(2),
          }}
        >
          <Signatory p={p} name={template.signatory1.name} title={template.signatory1.title} />
          <Seal p={p} uid={uid} sealText={template.sealText} size={10.8} />
          <Signatory p={p} name={template.signatory2.name} title={template.signatory2.title} />
        </div>

        {/* verification strip */}
        <div
          style={{
            marginTop: cq(1),
            width: `calc(100% - ${cq(7)})`,
            paddingTop: cq(0.7),
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: cq(2),
            borderTop: `1px solid ${p.dark ? "rgba(232,199,111,0.35)" : "rgba(138,100,32,0.35)"}`,
          }}
        >
          <span style={micro}>
            Credential ID <b style={{ color: p.ink, fontWeight: 700 }}>{serialCode}</b>
          </span>
          <span style={micro}>
            Issued <b style={{ color: p.ink, fontWeight: 700 }}>{issueDate}</b>
          </span>
          <span style={{ ...micro, overflow: "hidden", textOverflow: "ellipsis" }}>
            Verify{" "}
            <b
              style={{
                color: p.ink,
                fontWeight: 700,
                textTransform: "none",
                letterSpacing: "0.03em",
              }}
            >
              {verifyLabel}
            </b>
          </span>
        </div>
      </div>

      {/* specimen watermark */}
      {!isClaimed && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            transform: "rotate(-22deg)",
            pointerEvents: "none",
            color: p.dark ? "rgba(255,255,255,0.075)" : "rgba(31,41,55,0.075)",
            fontFamily: FONT.caps,
            fontWeight: 700,
          }}
        >
          <span style={{ fontSize: cq(11), letterSpacing: "0.22em", lineHeight: 1 }}>SPECIMEN</span>
          <span style={{ fontSize: cq(2.1), letterSpacing: "0.5em", marginTop: cq(0.8) }}>
            NOT YET AWARDED
          </span>
        </div>
      )}
    </div>
  );
}
