/**
 * Original line-and-shape artwork for the themes. Every piece takes its colours from the theme
 * tokens, so a recoloured theme recolours its artwork too. Decorative only: always aria-hidden.
 */
import { memo } from "react";

import type { MotifId } from "@/lib/theme/types";

import {
  Art,
  D1,
  D2,
  D3,
  DBG,
  Daisy,
  Leaf,
  ring,
  starPoints as star,
  type ArtProps,
} from "./art-primitives";
import {
  AdwaArt,
  AxumObeliskArt,
  BouquetArt,
  CampusGateArt,
  CoffeeCeremonyArt,
  DemeraArt,
  EntotoArt,
  HeritageSkylineArt,
  LalibelaArt,
  MesobArt,
  OdaaArt,
  SimienPeaksArt,
  TankwaArt,
  TibebMedallionArt,
  UmbrellasArt,
} from "./ethiopian-art";

export { D1, D2, D3, DBG, Daisy };

function DaisyArt(props: ArtProps) {
  return (
    <Art {...props}>
      <path
        d="M62 150C62 118 70 96 82 76M104 150C102 128 108 112 122 100M44 150C42 134 34 122 28 114"
        stroke={D1}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <Leaf x={66} y={122} angle={-38} size={30} />
      <Leaf x={101} y={132} angle={212} size={26} />
      <Leaf x={60} y={142} angle={196} size={28} />
      <Daisy x={86} y={62} r={34} />
      <Daisy x={126} y={96} r={22} />
      <Daisy x={28} y={108} r={17} />
      <Daisy x={44} y={44} r={11} />
    </Art>
  );
}

function WaterArt(props: ArtProps) {
  return (
    <Art {...props}>
      <circle cx="80" cy="66" r="52" stroke={D2} strokeWidth="1.2" strokeOpacity=".45" />
      <circle cx="80" cy="66" r="37" stroke={D2} strokeWidth="1.6" strokeOpacity=".65" />
      <path d="M80 26c14 21 24 33 24 46a24 24 0 0 1-48 0c0-13 10-25 24-46Z" fill={D1} />
      <path d="M68 72a13 13 0 0 0 10 14" stroke={DBG} strokeWidth="3" strokeLinecap="round" />
      {[118, 134, 150].map((y, i) => (
        <path
          key={y}
          d={`M4 ${y}q19-14 38 0t38 0 38 0 38 0`}
          stroke={i === 1 ? D3 : D1}
          strokeWidth={i === 1 ? 2.4 : 2}
          strokeLinecap="round"
          strokeOpacity={1 - i * 0.18}
        />
      ))}
    </Art>
  );
}

function Blossom({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) {
  return (
    <g>
      {ring(5, (a, i) => (
        <circle
          key={i}
          cx={x}
          cy={y - r * 0.55}
          r={r * 0.46}
          fill={fill}
          transform={`rotate(${a} ${x} ${y})`}
        />
      ))}
      <circle cx={x} cy={y} r={r * 0.28} fill={D3} />
    </g>
  );
}

function EasterArt(props: ArtProps) {
  return (
    <Art {...props}>
      <path
        d="M10 150C44 126 66 98 82 62S118 22 150 14"
        stroke={D1}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M82 66C100 74 118 76 138 68M56 110C50 92 40 82 22 76"
        stroke={D1}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <Leaf x={66} y={96} angle={20} />
      <Leaf x={106} y={38} angle={-160} size={22} />
      <Leaf x={38} y={134} angle={-96} size={24} />
      <Blossom x={146} y={20} r={17} fill={D2} />
      <Blossom x={96} y={46} r={20} fill={D2} />
      <Blossom x={134} y={70} r={13} fill={D2} />
      <Blossom x={24} y={74} r={16} fill={D2} />
      <Blossom x={62} y={118} r={12} fill={D2} />
    </Art>
  );
}

function HollyLeaf({ x, y, angle }: { x: number; y: number; angle: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path
        d="M0 0C6-4 8-14 14-10c4-6 10-14 16-8c6-6 12-4 16 2c8-2 12 6 20 10c-8 4-12 12-20 10c-4 6-10 8-16 2c-6 6-12-2-16-8c-6 4-8-4-14 2Z"
        fill={D1}
        transform="translate(0 4)"
      />
      <path d="M2 4H58" stroke={DBG} strokeWidth="1.4" strokeOpacity=".7" />
    </g>
  );
}

function HollyArt(props: ArtProps) {
  return (
    <Art {...props}>
      <HollyLeaf x={72} y={60} angle={-34} />
      <HollyLeaf x={74} y={60} angle={214} />
      <HollyLeaf x={74} y={64} angle={88} />
      <circle cx="70" cy="56" r="10" fill={D2} />
      <circle cx="86" cy="60" r="9" fill={D2} />
      <circle cx="76" cy="73" r="9" fill={D2} />
      <circle cx="67" cy="52" r="2.4" fill={DBG} />
      <circle cx="83" cy="57" r="2.2" fill={DBG} />
      <path d="M124 8v70" stroke={D3} strokeWidth="1.6" />
      <circle cx="124" cy="98" r="21" fill={D2} />
      <rect x="119" y="72" width="10" height="7" rx="2" fill={D3} />
      <path d="M103 96q21 10 42 0" stroke={D3} strokeWidth="3" />
      <polygon points={star(30, 122, 16, 7, 5)} fill={D3} />
    </Art>
  );
}

function Burst({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  return (
    <g stroke={color} strokeWidth="2.4" strokeLinecap="round">
      {ring(12, (a, i) => (
        <g key={i} transform={`rotate(${a} ${x} ${y})`}>
          <path d={`M${x} ${y - r * 0.42}V${y - r * (i % 2 ? 0.78 : 1)}`} />
          {i % 2 === 0 && <circle cx={x} cy={y - r * 1.18} r="1.6" fill={color} stroke="none" />}
        </g>
      ))}
    </g>
  );
}

function FireworksArt(props: ArtProps) {
  return (
    <Art {...props}>
      <Burst x={58} y={56} r={40} color={D3} />
      <Burst x={116} y={96} r={30} color={D2} />
      <Burst x={44} y={122} r={18} color={D1} />
      <path
        d="M58 100q-6 24-2 52M116 132q4 14 0 24"
        stroke={D3}
        strokeWidth="1.4"
        strokeDasharray="2 6"
        strokeLinecap="round"
      />
      <polygon points={star(128, 30, 9, 4, 4)} fill={D3} />
    </Art>
  );
}

export function Lantern({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle cx="0" cy="3" r="3.4" stroke={D3} strokeWidth="1.8" />
      <path d="M-11 16Q0 0 11 16Z" fill={D3} />
      <path d="M-13 16h26l-4 30h-18Z" fill={D1} />
      <path d="M-6 16l2 30M6 16l-2 30" stroke={D3} strokeWidth="1.6" />
      <path d="M-4 24q4-6 8 0v10q-4 5-8 0Z" fill={D3} />
      <path d="M-11 46h22l-5 9h-12Z" fill={D3} />
    </g>
  );
}

function LanternArt(props: ArtProps) {
  return (
    <Art {...props}>
      <path d="M40 0v30M118 0v58" stroke={D3} strokeWidth="1.4" />
      <Lantern x={40} y={28} s={1.5} />
      <Lantern x={118} y={56} />
      <path d="M86 92a30 30 0 1 0 30 46a25 25 0 1 1-30-46Z" fill={D3} />
      <polygon points={star(120, 134, 9, 4, 5)} fill={D2} />
      <polygon points={star(32, 118, 6, 2.6, 5)} fill={D3} />
      <circle cx="56" cy="140" r="2" fill={D2} />
    </Art>
  );
}

function KhatamArt(props: ArtProps) {
  return (
    <Art {...props}>
      <polygon
        points={star(80, 80, 70, 54, 8)}
        stroke={D1}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <rect x="45" y="45" width="70" height="70" stroke={D3} strokeWidth="2" />
      <rect
        x="45"
        y="45"
        width="70"
        height="70"
        stroke={D3}
        strokeWidth="2"
        transform="rotate(45 80 80)"
      />
      <circle cx="80" cy="80" r="27" fill={D1} />
      <polygon points={star(80, 80, 21, 11, 8)} fill={D3} />
      <circle cx="80" cy="80" r="5" fill={DBG} />
      {ring(8, (a, i) => (
        <circle key={i} cx="80" cy="6" r="3" fill={D3} transform={`rotate(${a + 22.5} 80 80)`} />
      ))}
    </Art>
  );
}

export const heartPath = "M0 6C-2-2-14-2-14 7C-14 14-6 18 0 24C6 18 14 14 14 7C14-2 2-2 0 6Z";

function HeartArt(props: ArtProps) {
  return (
    <Art {...props}>
      <path d={heartPath} transform="translate(86 36) scale(2.5)" fill={D1} />
      <path d={heartPath} transform="translate(40 74) scale(1.35) rotate(-14)" fill={D2} />
      <path d={heartPath} transform="translate(128 104) scale(.9) rotate(16)" fill={D2} />
      <path d={heartPath} transform="translate(64 118) scale(.7)" stroke={D1} strokeWidth="2.6" />
      <path
        d="M6 140c34-26 46 12 76-6s30-32 70-34"
        stroke={D3}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </Art>
  );
}

function LaurelArt(props: ArtProps) {
  const sprigs = [132, 154, 176, 198, 220];
  return (
    <Art {...props}>
      {[1, -1].map((side) => (
        <g key={side} transform={side === -1 ? "translate(160 0) scale(-1 1)" : undefined}>
          <path
            d="M76 138C38 132 20 100 28 44"
            stroke={D3}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {sprigs.map((deg, i) => {
            const x = [66, 47, 34, 28, 28][i];
            const y = [136, 127, 110, 90, 66][i];
            return (
              <g key={deg}>
                <Leaf x={x} y={y} angle={deg + 30} size={21} fill={D3} />
                <Leaf x={x} y={y} angle={deg + 112} size={19} fill={D3} />
              </g>
            );
          })}
        </g>
      ))}
      <path d="M80 54l36 16-36 16-36-16Z" fill={D1} />
      <path d="M60 80v18c8 8 32 8 40 0V80L80 89Z" fill={D1} />
      <path d="M112 72v24" stroke={D3} strokeWidth="2.4" />
      <circle cx="112" cy="100" r="4" fill={D3} />
    </Art>
  );
}

function LeafArt(props: ArtProps) {
  return (
    <Art {...props}>
      <path d="M24 152C46 112 60 82 118 28" stroke={D2} strokeWidth="2.6" strokeLinecap="round" />
      <Leaf x={45} y={112} angle={-10} size={42} />
      <Leaf x={45} y={112} angle={-128} size={36} />
      <Leaf x={70} y={78} angle={2} size={40} fill={D2} />
      <Leaf x={70} y={78} angle={-118} size={34} />
      <Leaf x={97} y={48} angle={10} size={34} />
      <Leaf x={97} y={48} angle={-112} size={28} fill={D2} />
      <Leaf x={118} y={28} angle={-44} size={30} />
      <circle cx="132" cy="112" r="5" fill={D3} />
      <circle cx="116" cy="132" r="3" fill={D3} />
    </Art>
  );
}

function MoonArt(props: ArtProps) {
  return (
    <Art {...props}>
      <path d="M92 24a58 58 0 1 0 44 92a48 48 0 1 1-44-92Z" fill={D2} />
      <polygon points={star(122, 44, 13, 4, 4)} fill={D3} />
      <polygon points={star(140, 78, 7, 2.4, 4)} fill={D3} />
      <polygon points={star(40, 26, 8, 2.8, 4)} fill={D1} />
      <circle cx="26" cy="134" r="2" fill={D3} />
      <circle cx="146" cy="24" r="1.8" fill={D1} />
    </Art>
  );
}

function StemOrbitalArt(props: ArtProps) {
  return (
    <Art {...props}>
      {[0, 60, 120].map((deg) => (
        <ellipse
          key={deg}
          cx="80"
          cy="80"
          rx="58"
          ry="22"
          stroke={deg === 60 ? D2 : D1}
          strokeWidth="2.4"
          transform={`rotate(${deg} 80 80)`}
        />
      ))}
      <circle cx="80" cy="80" r="12" fill={D3} />
      <circle cx="80" cy="80" r="5" fill={DBG} />
      <circle cx="132" cy="54" r="4.5" fill={D2} />
      <circle cx="32" cy="108" r="4.5" fill={D1} />
      <circle cx="84" cy="22" r="4" fill={D3} />
    </Art>
  );
}

function MedicalShieldArt(props: ArtProps) {
  return (
    <Art {...props}>
      <path d="M80 18l48 18v40c0 32-20 54-48 66c-28-12-48-34-48-66V36Z" fill={D1} opacity=".92" />
      <path
        d="M80 26l40 15v35c0 27-16 45-40 56c-24-11-40-29-40-56V41Z"
        stroke={D3}
        strokeWidth="2"
      />
      <path d="M71 54h18v17h17v18H89v17H71V89H54V71h17Z" fill="#fff" />
      <path d="M56 128q24 8 48 0" stroke={D3} strokeWidth="2.4" strokeLinecap="round" />
    </Art>
  );
}

const MOTIFS: Record<Exclude<MotifId, "none">, (p: ArtProps) => React.ReactElement> = {
  daisy: DaisyArt,
  "meskel-cross": DemeraArt,
  genna: LalibelaArt,
  water: WaterArt,
  easter: EasterArt,
  coffee: CoffeeCeremonyArt,
  heritage: HeritageSkylineArt,
  umbrellas: UmbrellasArt,
  mesob: MesobArt,
  bouquet: BouquetArt,
  tibeb: TibebMedallionArt,
  odaa: OdaaArt,
  adwa: AdwaArt,
  axum: AxumObeliskArt,
  tankwa: TankwaArt,
  entoto: EntotoArt,
  campus: CampusGateArt,
  simien: SimienPeaksArt,
  stem: StemOrbitalArt,
  medical: MedicalShieldArt,
  holly: HollyArt,
  fireworks: FireworksArt,
  lantern: LanternArt,
  khatam: KhatamArt,
  heart: HeartArt,
  laurel: LaurelArt,
  leaf: LeafArt,
  moon: MoonArt,
};

export const MOTIF_LABELS: Record<MotifId, string> = {
  none: "No illustration",
  daisy: "Meskel daisies",
  "meskel-cross": "Meskel Demera and cross",
  genna: "Lalibela church and star",
  water: "Water and ripples",
  easter: "Spring blossoms",
  coffee: "Coffee ceremony",
  heritage: "Axum and Gondar",
  umbrellas: "Timkat umbrellas",
  mesob: "Mesob and candle",
  bouquet: "Adey Abeba bouquet",
  tibeb: "Tibeb medallion",
  odaa: "Odaa tree (Irreecha)",
  adwa: "Adwa shield and spears",
  axum: "Axum great stele",
  tankwa: "Lake Tana tankwa boat",
  entoto: "Entoto sunrise",
  campus: "Ethiopian campus arch",
  simien: "Simien mountain peaks",
  stem: "Science & STEM orbit",
  medical: "Health & medical crest",
  holly: "Holly and baubles",
  fireworks: "Fireworks",
  lantern: "Lanterns and crescent",
  khatam: "Eight-point star",
  heart: "Hearts",
  laurel: "Academic laurel",
  leaf: "Leaves",
  moon: "Moon and stars",
};

export const Motif = memo(function Motif({ id, ...props }: { id: MotifId } & ArtProps) {
  if (id === "none") return null;
  const Piece = MOTIFS[id];
  return <Piece {...props} />;
});
