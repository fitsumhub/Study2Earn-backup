/**
 * Background textures, drawn here as tiny SVG tiles so they are original, weigh under 1 KB and
 * take the theme's colour. `patternUrl` returns a CSS `url(...)` safe to place in a stylesheet.
 */
import type { PatternId } from "./types";

type Tile = { w: number; h: number; body: (c: string) => string };

const star8 = (cx: number, cy: number, r: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.62;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
};

const daisy = (cx: number, cy: number, r: number, c: string) => {
  let petals = "";
  for (let i = 0; i < 8; i++) {
    petals += `<ellipse cx="${cx}" cy="${cy - r * 0.62}" rx="${r * 0.22}" ry="${r * 0.42}" transform="rotate(${i * 45} ${cx} ${cy})"/>`;
  }
  return `<g fill="${c}">${petals}</g><circle cx="${cx}" cy="${cy}" r="${r * 0.2}" fill="none" stroke="${c}" stroke-width="1.4"/>`;
};

const bean = (cx: number, cy: number, rot: number, c: string) =>
  `<g transform="rotate(${rot} ${cx} ${cy})"><ellipse cx="${cx}" cy="${cy}" rx="5" ry="7.5" fill="${c}"/><path d="M${cx} ${cy - 7}c-3 4 3 9 0 14" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.3"/></g>`;

const flake = (cx: number, cy: number, r: number, c: string) => {
  let arms = "";
  for (let i = 0; i < 6; i++) {
    arms += `<path d="M${cx} ${cy}v${-r}m0 ${r * 0.35}l${-r * 0.24} ${-r * 0.24}m${r * 0.24} ${r * 0.24}l${r * 0.24} ${-r * 0.24}" transform="rotate(${i * 60} ${cx} ${cy})"/>`;
  }
  return `<g stroke="${c}" stroke-width="1.1" stroke-linecap="round" fill="none">${arms}</g>`;
};

const heart = (x: number, y: number, s: number, c: string) =>
  `<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0 3C-1-1-7-1-7 3.5C-7 7-3 9 0 12C3 9 7 7 7 3.5C7-1 1-1 0 3z"/>`;

const leaf = (x: number, y: number, rot: number, c: string) =>
  `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M0 0C6-9 16-9 22 0C16 9 6 9 0 0z" fill="${c}"/><path d="M0 0H20" stroke="#fff" stroke-opacity=".7" stroke-width=".9" fill="none"/></g>`;

const TILES: Record<Exclude<PatternId, "none">, Tile> = {
  tibeb: {
    w: 48,
    h: 48,
    body: (c) =>
      `<g fill="none" stroke="${c}" stroke-width="1.25"><path d="M0 10l6-5 6 5 6-5 6 5 6-5 6 5 6-5 6 5"/><path d="M0 38l6-5 6 5 6-5 6 5 6-5 6 5 6-5 6 5"/><path d="M24 14l10 10-10 10-10-10z"/><path d="M24 18.5l5.5 5.5-5.5 5.5-5.5-5.5z" stroke-width="0.9"/></g><path d="M24 21.5l2.5 2.5-2.5 2.5-2.5-2.5zM0 24l3 3-3 3zM48 24l-3 3 3 3z" fill="${c}"/><g fill="${c}" opacity=".55"><circle cx="12" cy="24" r="1.1"/><circle cx="36" cy="24" r="1.1"/></g>`,
  },
  weave: {
    w: 36,
    h: 36,
    body: (c) =>
      `<g stroke="${c}" stroke-width="2.4" stroke-linecap="round" fill="none"><path d="M4 9h10M22 27h10M9 22v10M27 4v10"/></g><g stroke="${c}" stroke-width=".9" opacity=".5" fill="none"><path d="M18 0v36M0 18h36"/></g><path d="M9 6l3 3-3 3-3-3zM27 24l3 3-3 3-3-3z" fill="${c}"/>`,
  },
  lattice: {
    w: 56,
    h: 56,
    body: (c) =>
      `<g fill="none" stroke="${c}" stroke-width="1.2"><path d="M28 12v32M12 28h32"/><path d="M28 6l4 6-4 6-4-6zM28 38l4 6-4 6-4-6zM6 28l6-4 6 4-6 4zM38 28l6-4 6 4-6 4z"/><circle cx="28" cy="28" r="5"/><path d="M0 0l8 8M56 0l-8 8M0 56l8-8M56 56l-8-8"/></g>`,
  },
  obelisk: {
    w: 64,
    h: 64,
    body: (c) =>
      `<g fill="none" stroke="${c}" stroke-width="1.2"><path d="M24 54V16c0-5 3.5-8 8-8s8 3 8 8v38z"/><circle cx="32" cy="14.5" r="2.3"/><path d="M24 24h16M24 34h16M24 44h16"/><rect x="27" y="18" width="4" height="4" rx=".5"/><rect x="33" y="18" width="4" height="4" rx=".5"/><rect x="27" y="28" width="4" height="4" rx=".5"/><rect x="33" y="28" width="4" height="4" rx=".5"/><rect x="29" y="45" width="6" height="9"/><path d="M8 32l5-5 5 5-5 5zM46 32l5-5 5 5-5 5z"/></g>`,
  },
  daisy: {
    w: 96,
    h: 96,
    body: (c) =>
      daisy(24, 24, 13.5, c) +
      daisy(72, 68, 9.5, c) +
      daisy(78, 18, 5.5, c) +
      `<g fill="${c}" opacity=".55"><circle cx="20" cy="74" r="1.6"/><circle cx="50" cy="48" r="1.3"/></g>`,
  },
  waves: {
    w: 56,
    h: 28,
    body: (c) =>
      `<g fill="none" stroke="${c}" stroke-width="1.15"><path d="M0 28a28 28 0 0 1 56 0M8 28a20 20 0 0 1 40 0M16 28a12 12 0 0 1 24 0"/><path d="M-28 14a28 28 0 0 1 56 0M28 14a28 28 0 0 1 56 0"/></g><path d="M28 21l2.5 2.5-2.5 2.5-2.5-2.5z" fill="${c}" opacity=".55"/>`,
  },
  coffee: {
    w: 88,
    h: 88,
    body: (c) =>
      bean(18, 20, 28, c) +
      bean(62, 34, -34, c) +
      bean(32, 68, 62, c) +
      bean(76, 76, 8, c) +
      `<g opacity=".65">${leaf(38, 18, 24, c)}${leaf(58, 66, -150, c)}</g>`,
  },
  basket: {
    w: 44,
    h: 44,
    body: (c) =>
      `<g fill="none" stroke="${c}" stroke-width="1.2"><path d="M0 22L22 0l22 22-22 22z"/><path d="M7 22L22 7l15 15-15 15z"/><path d="M14 22L22 14l8 8-8 8z" stroke-width=".9"/></g><path d="M22 18l4 4-4 4-4-4z" fill="${c}"/>`,
  },
  snow: {
    w: 100,
    h: 100,
    body: (c) =>
      flake(22, 22, 9, c) +
      flake(70, 48, 6, c) +
      flake(36, 80, 5, c) +
      `<g fill="${c}"><circle cx="84" cy="14" r="1.6"/><circle cx="54" cy="18" r="1.1"/><circle cx="12" cy="56" r="1.3"/><circle cx="82" cy="86" r="1.6"/></g>`,
  },
  pine: {
    w: 80,
    h: 80,
    body: (c) =>
      `<g fill="${c}"><path d="M20 10l9 13h-5l8 11H8l8-11h-5z"/><path d="M19 34h2v6h-2z"/><circle cx="60" cy="56" r="3"/><circle cx="68" cy="62" r="3"/><circle cx="58" cy="65" r="3"/></g><path d="M60 52c2-8 8-11 14-11" fill="none" stroke="${c}" stroke-width="1.2"/>`,
  },
  sparks: {
    w: 110,
    h: 110,
    body: (c) => {
      const burst = (cx: number, cy: number, r: number) => {
        let out = "";
        for (let i = 0; i < 10; i++)
          out += `<path d="M${cx} ${cy - r * 0.45}v${-r * 0.55}" transform="rotate(${i * 36} ${cx} ${cy})"/>`;
        return out;
      };
      return `<g stroke="${c}" stroke-width="1.3" stroke-linecap="round">${burst(28, 30, 16)}${burst(80, 74, 11)}</g><g fill="${c}"><circle cx="84" cy="20" r="1.6"/><circle cx="20" cy="84" r="1.6"/><circle cx="56" cy="56" r="1.2"/></g>`;
    },
  },
  crescent: {
    w: 100,
    h: 100,
    body: (c) =>
      `<g fill="${c}"><path d="M30 12a14 14 0 1 0 12 22a12 12 0 1 1-12-22z"/><polygon points="${star8(70, 30, 6)}"/><polygon points="${star8(24, 76, 4)}"/><polygon points="${star8(78, 78, 8)}"/><circle cx="52" cy="58" r="1.4"/></g>`,
  },
  geometry: {
    w: 60,
    h: 60,
    body: (c) =>
      `<g fill="none" stroke="${c}" stroke-width="1.1"><polygon points="${star8(30, 30, 18)}"/><circle cx="30" cy="30" r="6"/><path d="M0 30h12M48 30h12M30 0v12M30 48v12M0 0l12 12M60 0L48 12M0 60l12-12M60 60L48 48"/></g>`,
  },
  starfield: {
    w: 96,
    h: 96,
    body: (c) =>
      `<g fill="${c}"><polygon points="${star8(24, 24, 5)}"/><polygon points="${star8(72, 68, 4.5)}"/><circle cx="76" cy="18" r="1.4"/><circle cx="16" cy="72" r="1.5"/><circle cx="52" cy="40" r="1.2"/></g><circle cx="24" cy="24" r="11" fill="none" stroke="${c}" stroke-width="0.7" stroke-dasharray="2 3"/>`,
  },
  hearts: {
    w: 84,
    h: 84,
    body: (c) => heart(20, 14, 1.2, c) + heart(62, 46, 0.8, c) + heart(28, 64, 0.6, c),
  },
  laurel: {
    w: 120,
    h: 120,
    body: (c) =>
      `<g fill="${c}" transform="translate(60 60)"><g transform="scale(.7)">${leaf(-34, 0, -60, c)}${leaf(-30, 16, -25, c)}${leaf(34, 0, -120, c)}${leaf(30, 16, -155, c)}</g><circle cy="-4" r="2"/></g>`,
  },
  leaves: {
    w: 90,
    h: 90,
    body: (c) => leaf(10, 20, -28, c) + leaf(52, 52, 38, c) + leaf(20, 76, 196, c),
  },
  dots: { w: 22, h: 22, body: (c) => `<circle cx="3" cy="3" r="1.4" fill="${c}"/>` },
  // Ge'ez manuscript calligraphy; drawn with Ethiopic serif glyphs and Brana hairlines.
  fidel: {
    w: 132,
    h: 132,
    body: (c) => {
      const letters: [string, number, number, number][] = [
        ["ሀ", 18, 26, -6],
        ["ለ", 62, 22, 5],
        ["መ", 108, 34, -4],
        ["ሠ", 34, 62, 8],
        ["ቀ", 78, 68, -8],
        ["በ", 114, 96, 6],
        ["ተ", 18, 108, 5],
        ["አ", 64, 114, -5],
        ["፡", 40, 24, 0],
        ["።", 96, 74, 0],
      ];
      const glyphs = letters
        .map(
          ([ch, x, y, r]) =>
            `<text x="${x}" y="${y}" transform="rotate(${r} ${x} ${y})">${ch}</text>`,
        )
        .join("");
      return `<path d="M0 32h132M0 98h132" stroke="${c}" stroke-opacity=".22" stroke-width=".7" stroke-dasharray="3 6"/><g fill="${c}" font-family="'Noto Serif Ethiopic','Noto Sans Ethiopic',Nyala,'Abyssinica SIL',Ebrima,serif" font-size="18" text-anchor="middle">${glyphs}</g>`;
    },
  },
  cross: {
    w: 72,
    h: 72,
    body: (c) => {
      const cross = (x: number, y: number, s: number) =>
        `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${c}" stroke-width="1.35"><path d="M-2.4-2.4V-10H2.4V-2.4H10V2.4H2.4V10H-2.4V2.4H-10V-2.4Z"/><path d="M0-15.5L3.6-12L0-8.5L-3.6-12ZM15.5 0L12 3.6L8.5 0L12-3.6ZM0 15.5L-3.6 12L0 8.5L3.6 12ZM-15.5 0L-12-3.6L-8.5 0L-12 3.6Z"/><circle cx="0" cy="0" r="2.1"/></g>`;
      return `${cross(18, 18, 1)}${cross(54, 54, 0.72)}<g fill="${c}"><circle cx="54" cy="18" r="1.7"/><circle cx="18" cy="54" r="1.7"/></g>`;
    },
  },
};

/** `color` must be a hex colour; `opacity` 0–1. */
export function patternUrl(id: PatternId, color: string, opacity: number): string {
  if (id === "none" || opacity <= 0) return "none";
  const tile = TILES[id];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tile.w}" height="${tile.h}" viewBox="0 0 ${tile.w} ${tile.h}"><g opacity="${Math.min(1, opacity).toFixed(3)}">${tile.body(color)}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
