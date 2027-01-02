import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  MathUtils,
  Object3D,
  Path,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type Group,
  type InstancedMesh,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import type { DeckThemeId } from "../deck-theme";
import { HERO, heroTilt } from "./hero-geometry";

/*
 * Slide 1. The laptop's screen is HTML under this canvas. Here the screen area is drawn as a
 * depth-only "holdout": it stays see-through, but hides whatever passes behind it. That is how the
 * orbiting objects go behind the real preview and come back in front of the keyboard.
 */

const rad = MathUtils.degToRad;

type Palette = {
  body: string;
  bodyShade: string;
  bezel: string;
  keys: string;
  paper: string;
  lines: string;
  accents: readonly [string, string, string];
  books: readonly [string, string, string];
  cap: string;
  tassel: string;
  coin: string;
  coinEdge: string;
  ring: string;
  rim: string;
  haze: string;
  shadow: number;
};

const RIFT_VALLEY: Palette = {
  body: "#DCCFC8",
  bodyShade: "#B7A69E",
  bezel: "#0D0706",
  keys: "#2B1D1A",
  paper: "#FAF0EE",
  lines: "#CDBBB5",
  accents: ["#C05343", "#0F6973", "#DBA01E"],
  books: ["#9E3B2E", "#0F6973", "#D4961A"],
  cap: "#8A3327",
  tassel: "#E5AC2C",
  coin: "#E5AC2C",
  coinEdge: "#9A650C",
  ring: "#DBA01E",
  rim: "#F2B45A",
  haze: "#1B100E",
  shadow: 0.85,
};

const PALETTES: Record<DeckThemeId, Palette> = {
  signature: RIFT_VALLEY,
  dark: RIFT_VALLEY,
  white: {
    body: "#D9DEE6",
    bodyShade: "#B3BCC9",
    bezel: "#0F172A",
    keys: "#1E293B",
    paper: "#FFFFFF",
    lines: "#CBD5E1",
    accents: ["#2563EB", "#0EA5E9", "#0F172A"],
    books: ["#1E293B", "#2563EB", "#0EA5E9"],
    cap: "#1E293B",
    tassel: "#2563EB",
    coin: "#F0B429",
    coinEdge: "#A86E08",
    ring: "#2563EB",
    rim: "#DBEAFE",
    haze: "#FFFFFF",
    shadow: 0.34,
  },
  classic: {
    body: "#E0D6C4",
    bodyShade: "#BBAC92",
    bezel: "#221B15",
    keys: "#3B2F26",
    paper: "#FFFDF8",
    lines: "#D6C8B0",
    accents: ["#7A2021", "#2C4A43", "#A67C2E"],
    books: ["#7A2021", "#2C4A43", "#A67C2E"],
    cap: "#6B1C1D",
    tassel: "#B98A33",
    coin: "#CFA243",
    coinEdge: "#7F5C1A",
    ring: "#A67C2E",
    rim: "#F4E3BE",
    haze: "#FAF6EE",
    shadow: 0.36,
  },
  royal: {
    body: "#D8E0EE",
    bodyShade: "#B0BED7",
    bezel: "#0B1B3A",
    keys: "#14213D",
    paper: "#FFFFFF",
    lines: "#CBD6EA",
    accents: ["#1D4ED8", "#F5B301", "#3B82F6"],
    books: ["#1D4ED8", "#14213D", "#F5B301"],
    cap: "#14213D",
    tassel: "#F5B301",
    coin: "#F5B301",
    coinEdge: "#9C6D00",
    ring: "#F5B301",
    rim: "#DCE6FF",
    haze: "#FFFFFF",
    shadow: 0.34,
  },
};

/* ── Drawing helpers ──────────────────────────────────────────────────────── */

function roundedRect<T extends Path>(path: T, w: number, h: number, r: number, y0 = -h / 2): T {
  const x0 = -w / 2;
  path.moveTo(x0 + r, y0);
  path.lineTo(x0 + w - r, y0);
  path.absarc(x0 + w - r, y0 + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x0 + w, y0 + h - r);
  path.absarc(x0 + w - r, y0 + h - r, r, 0, Math.PI / 2, false);
  path.lineTo(x0 + r, y0 + h);
  path.absarc(x0 + r, y0 + h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x0, y0 + r);
  path.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

/** Textures are drawn in the browser, so the scene needs no image files. */
function drawTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function cardTexture(p: Palette, accent: string) {
  return drawTexture(256, 176, (ctx) => {
    ctx.fillStyle = p.paper;
    ctx.fillRect(0, 0, 256, 176);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 256, 44);
    ctx.fillStyle = p.paper;
    ctx.beginPath();
    ctx.arc(28, 22, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(48, 17, 92, 10);
    ctx.fillStyle = p.lines;
    for (const [y, w] of [
      [68, 208],
      [92, 176],
      [116, 128],
    ]) {
      ctx.beginPath();
      ctx.roundRect(22, y, w, 11, 5);
      ctx.fill();
    }
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(216, 138, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.paper;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(208, 138);
    ctx.lineTo(214, 145);
    ctx.lineTo(225, 131);
    ctx.stroke();
  });
}

function coinTexture(p: Palette) {
  return drawTexture(160, 160, (ctx) => {
    ctx.fillStyle = p.coin;
    ctx.fillRect(0, 0, 160, 160);
    ctx.strokeStyle = p.coinEdge;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(80, 80, 66, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = p.coinEdge;
    ctx.font = "bold 68px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("XP", 80, 84);
  });
}

function shadowTexture() {
  return drawTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(0,0,0,0.9)");
    g.addColorStop(0.45, "rgba(0,0,0,0.5)");
    g.addColorStop(0.75, "rgba(0,0,0,0.14)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/** Frees everything made with `make` when the scene closes or its inputs change. */
function useDisposable<T extends Record<string, { dispose: () => void }>>(
  make: () => T,
  deps: readonly unknown[],
): T {
  // The caller lists the inputs of `make`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const made = useMemo(make, deps);
  useEffect(() => () => Object.values(made).forEach((item) => item.dispose()), [made]);
  return made;
}

/* ── Laptop ───────────────────────────────────────────────────────────────── */

const LID_W = HERO.screenW + HERO.bezel * 2;
const LID_H = HERO.screenH + HERO.bezel + HERO.bezelBottom;
const KEY_COLS = 13;
const KEY_ROWS = 5;

function Laptop({ palette }: { palette: Palette }) {
  const keys = useRef<InstancedMesh>(null);
  const shapes = useDisposable(() => {
    // The opening is a hair smaller than the HTML screen, so no gap can show around it.
    const openW = HERO.screenW - 0.02;
    const openH = HERO.screenH - 0.02;
    const openY = HERO.bezelBottom + 0.01;
    const frame = roundedRect(new Shape(), LID_W, LID_H, HERO.cornerRadius, 0);
    frame.holes.push(roundedRect(new Path(), openW, openH, 0.05, openY));
    return {
      frame: new ExtrudeGeometry(frame, {
        depth: HERO.lidDepth,
        bevelEnabled: false,
        curveSegments: 10,
      }),
      screen: new ShapeGeometry(roundedRect(new Shape(), openW + 0.02, openH + 0.02, 0.05, openY)),
    };
  }, []);

  useLayoutEffect(() => {
    const mesh = keys.current;
    if (!mesh) return;
    const at = new Object3D();
    for (let row = 0; row < KEY_ROWS; row++) {
      for (let col = 0; col < KEY_COLS; col++) {
        at.position.set((col - (KEY_COLS - 1) / 2) * 0.305, 0.018, 0.5 + row * 0.25);
        at.updateMatrix();
        mesh.setMatrixAt(row * KEY_COLS + col, at.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <>
      <group rotation={[-rad(HERO.lean), 0, 0]}>
        <mesh geometry={shapes.screen} renderOrder={-1}>
          <meshBasicMaterial colorWrite={false} />
        </mesh>
        <mesh geometry={shapes.frame} position={[0, 0, 0.006 - HERO.lidDepth]}>
          <meshStandardMaterial color={palette.bezel} roughness={0.35} metalness={0.2} />
        </mesh>
      </group>

      <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0.015, 0.02]}>
        <cylinderGeometry args={[0.055, 0.055, 2.9, 16]} />
        <meshStandardMaterial color={palette.bezel} roughness={0.5} />
      </mesh>

      <RoundedBox
        args={[LID_W + 0.04, HERO.baseHeight, HERO.baseDepth]}
        radius={0.055}
        smoothness={3}
        position={[0, -HERO.baseHeight / 2, HERO.baseDepth / 2 + 0.03]}
      >
        <meshStandardMaterial color={palette.body} roughness={0.42} metalness={0.15} />
      </RoundedBox>
      <mesh position={[0, 0.002, 1]}>
        <boxGeometry args={[KEY_COLS * 0.305 + 0.14, 0.006, KEY_ROWS * 0.25 + 0.12]} />
        <meshStandardMaterial color={palette.bodyShade} roughness={0.7} />
      </mesh>
      <instancedMesh ref={keys} args={[undefined, undefined, KEY_COLS * KEY_ROWS]}>
        <boxGeometry args={[0.265, 0.03, 0.205]} />
        <meshStandardMaterial color={palette.keys} roughness={0.55} />
      </instancedMesh>
      <mesh position={[0, 0.002, 2.3]}>
        <boxGeometry args={[1.5, 0.006, 0.92]} />
        <meshStandardMaterial color={palette.bodyShade} roughness={0.35} />
      </mesh>
    </>
  );
}

/* ── Objects in orbit ─────────────────────────────────────────────────────── */

type ItemKind = "card" | "book" | "cap" | "coin";
type Item = {
  kind: ItemKind;
  /** Picks one of the three accent colours. */
  tone: 0 | 1 | 2;
  /** Place on the ring in degrees: 0 right, 90 front, 180 left, 270 back. */
  at: number;
  scale: number;
  turn: readonly [number, number, number];
};

const SECONDS_PER_TURN = 84;

/**
 * A point on the ring. It rises behind the lid, so objects at the back show above the laptop, and
 * stays above the keyboard in front, so nothing cuts through the base.
 */
function orbitPoint(angle: number, to: Vector3) {
  const x = Math.cos(angle) * 2.58;
  const s = Math.sin(angle);
  return to.set(x, 0.42 - 1.88 * s + 0.37 * s * s - 0.13 * x, -0.35 + 1.95 * s);
}

/** The thin line of the ring, a little further back than the objects, so it never crosses them. */
function ringGeometry() {
  const points = Array.from({ length: 72 }, (_, i) => {
    const point = orbitPoint((i / 72) * Math.PI * 2, new Vector3());
    point.z -= 0.34;
    return point;
  });
  return new TubeGeometry(new CatmullRomCurve3(points, true), 180, 0.008, 6, true);
}

const ITEMS: readonly Item[] = [
  { kind: "cap", tone: 0, at: 240, scale: 1.12, turn: [0.5, 0.35, 0.1] },
  { kind: "card", tone: 2, at: 271, scale: 0.98, turn: [0.05, 0.3, -0.1] },
  { kind: "coin", tone: 0, at: 301, scale: 1, turn: [0, -0.5, 0] },
  { kind: "book", tone: 2, at: 332, scale: 0.95, turn: [0.1, -0.5, -0.14] },
  { kind: "card", tone: 0, at: 6, scale: 1, turn: [-0.12, -0.45, 0.12] },
  { kind: "coin", tone: 0, at: 38, scale: 1, turn: [0.1, 0, 0] },
  { kind: "book", tone: 1, at: 70, scale: 0.9, turn: [-0.2, 0.5, -0.16] },
  { kind: "coin", tone: 0, at: 104, scale: 0.95, turn: [0.1, 0.8, 0] },
  { kind: "card", tone: 1, at: 138, scale: 0.94, turn: [-0.15, 0.4, -0.1] },
  { kind: "book", tone: 0, at: 173, scale: 0.94, turn: [-0.15, -0.6, 0.16] },
  { kind: "coin", tone: 0, at: 206, scale: 1, turn: [0, 0.4, 0.1] },
];

const CARD_W = 0.94;
const CARD_H = 0.65;

/** Box at a position, for merging several parts of one colour into a single draw. */
function part(w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry {
  return new BoxGeometry(w, h, d).translate(x, y, z);
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  parts.forEach((g) => g.dispose());
  return merged;
}

function useItemAssets(palette: Palette) {
  const geometry = useDisposable(() => {
    const cardFace = new ShapeGeometry(roundedRect(new Shape(), CARD_W, CARD_H, 0.06), 6);
    const uv = cardFace.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) / CARD_W + 0.5, uv.getY(i) / CARD_H + 0.5);
    }
    const capBoard = new BoxGeometry(1, 0.05, 1).rotateY(Math.PI / 4);
    const capBand = new CylinderGeometry(0.33, 0.37, 0.27, 28).translate(0, -0.15, 0);
    return {
      cardBody: new ExtrudeGeometry(roundedRect(new Shape(), CARD_W, CARD_H, 0.06), {
        depth: 0.04,
        bevelEnabled: false,
        curveSegments: 6,
      }).translate(0, 0, -0.02),
      cardFace,
      bookCover: merge([
        part(0.64, 0.86, 0.026, 0, 0, 0.085),
        part(0.64, 0.86, 0.026, 0, 0, -0.085),
        part(0.03, 0.86, 0.196, -0.305, 0, 0),
      ]),
      bookPages: part(0.57, 0.79, 0.145, -0.005, 0, 0),
      bookTitle: merge([
        part(0.36, 0.06, 0.004, 0.02, 0.2, 0.1),
        part(0.24, 0.035, 0.004, -0.04, 0.11, 0.1),
      ]),
      cap: merge([capBoard, capBand]),
      capTassel: merge([
        new SphereGeometry(0.045, 12, 8).translate(0, 0.045, 0),
        part(0.5, 0.014, 0.02, 0.27, 0.034, 0),
        part(0.016, 0.3, 0.016, 0.52, -0.11, 0),
        new ConeGeometry(0.06, 0.2, 12).translate(0.52, -0.33, 0),
      ]),
      coinEdge: new CylinderGeometry(0.27, 0.27, 0.06, 40, 1, true).rotateX(Math.PI / 2),
      coinFaces: merge([
        new CircleGeometry(0.27, 40).translate(0, 0, 0.03),
        new CircleGeometry(0.27, 40).rotateY(Math.PI).translate(0, 0, -0.03),
      ]),
    };
  }, []);

  const textures = useDisposable(
    () => ({
      card0: cardTexture(palette, palette.accents[0]),
      card1: cardTexture(palette, palette.accents[1]),
      card2: cardTexture(palette, palette.accents[2]),
      coin: coinTexture(palette),
    }),
    [palette],
  );
  return { geometry, textures };
}

type ItemAssets = ReturnType<typeof useItemAssets>;

function OrbitItem({
  item,
  palette,
  assets: { geometry, textures },
}: {
  item: Item;
  palette: Palette;
  assets: ItemAssets;
}) {
  if (item.kind === "card") {
    const face = textures[`card${item.tone}`];
    return (
      <>
        <mesh geometry={geometry.cardBody}>
          <meshStandardMaterial color={palette.paper} roughness={0.6} />
        </mesh>
        <mesh geometry={geometry.cardFace} position={[0, 0, 0.0215]}>
          <meshStandardMaterial map={face} roughness={0.55} />
        </mesh>
        <mesh geometry={geometry.cardFace} position={[0, 0, -0.0215]} rotation={[0, Math.PI, 0]}>
          <meshStandardMaterial map={face} roughness={0.55} />
        </mesh>
      </>
    );
  }
  if (item.kind === "book") {
    return (
      <>
        <mesh geometry={geometry.bookCover}>
          <meshStandardMaterial color={palette.books[item.tone]} roughness={0.5} />
        </mesh>
        <mesh geometry={geometry.bookPages}>
          <meshStandardMaterial color={palette.paper} roughness={0.85} />
        </mesh>
        <mesh geometry={geometry.bookTitle}>
          <meshStandardMaterial color={palette.paper} roughness={0.5} />
        </mesh>
      </>
    );
  }
  if (item.kind === "cap") {
    return (
      <>
        <mesh geometry={geometry.cap}>
          <meshStandardMaterial color={palette.cap} roughness={0.6} />
        </mesh>
        <mesh geometry={geometry.capTassel}>
          <meshStandardMaterial color={palette.tassel} roughness={0.4} metalness={0.2} />
        </mesh>
      </>
    );
  }
  return (
    <>
      <mesh geometry={geometry.coinEdge}>
        <meshStandardMaterial color={palette.coinEdge} roughness={0.35} metalness={0.3} />
      </mesh>
      <mesh geometry={geometry.coinFaces}>
        <meshStandardMaterial map={textures.coin} roughness={0.35} />
      </mesh>
    </>
  );
}

/* ── Scene ────────────────────────────────────────────────────────────────── */

export function CoverScene({ themeId, running }: { themeId: DeckThemeId; running: boolean }) {
  const palette = PALETTES[themeId];
  const assets = useItemAssets(palette);
  const { shadow, ring } = useDisposable(
    () => ({ shadow: shadowTexture(), ring: ringGeometry() }),
    [],
  );
  const laptop = useRef<Group>(null);
  const items = useRef<(Group | null)[]>([]);
  const time = useRef(0);

  useFrame((_, delta) => {
    if (running) time.current += Math.min(delta, 0.1);
    const t = time.current;

    laptop.current?.rotation.set(
      -rad(HERO.pitch + heroTilt.pitch),
      rad(HERO.yaw + heroTilt.yaw),
      0,
    );

    ITEMS.forEach((item, i) => {
      const group = items.current[i];
      if (!group) return;
      orbitPoint(rad(item.at) + (t / SECONDS_PER_TURN) * Math.PI * 2, group.position);
      const sway = Math.sin(t * 0.55 + i * 1.7);
      const [rx, ry, rz] = item.turn;
      if (item.kind === "coin") group.rotation.set(rx, ry + t * 0.9, rz);
      else if (item.kind === "book") group.rotation.set(rx, ry + sway * 0.4, rz + sway * 0.05);
      else group.rotation.set(rx + sway * 0.06, ry + sway * 0.22, rz);
    });
  });

  return (
    <>
      <fog attach="fog" args={[palette.haze, 12.6, 21]} />
      <hemisphereLight args={["#FFFFFF", palette.bodyShade, 1.7]} />
      <directionalLight position={[-3.5, 5, 6]} intensity={2} />
      <directionalLight position={[5, 3, -3]} intensity={1.5} color={palette.rim} />

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, HERO.hingeY - HERO.baseHeight - 0.62, HERO.hingeZ + 1.9]}
        renderOrder={-2}
      >
        <planeGeometry args={[7, 5]} />
        <meshBasicMaterial
          map={shadow}
          transparent
          opacity={palette.shadow}
          depthWrite={false}
          fog={false}
        />
      </mesh>

      <group position={[0, HERO.hingeY, HERO.hingeZ]} ref={laptop}>
        <Laptop palette={palette} />
      </group>

      <mesh geometry={ring}>
        <meshBasicMaterial color={palette.ring} transparent opacity={0.5} />
      </mesh>

      {ITEMS.map((item, i) => (
        <group
          key={i}
          ref={(group) => {
            items.current[i] = group;
          }}
          scale={item.scale}
        >
          <OrbitItem item={item} palette={palette} assets={assets} />
        </group>
      ))}
    </>
  );
}
