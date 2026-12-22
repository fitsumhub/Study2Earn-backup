import type { SVGProps } from "react";
import type { BookThemeKey } from "@/lib/book-thumbnails";
import { cn } from "@/lib/utils";

interface BookCoverArtProps extends SVGProps<SVGSVGElement> {
  themeKey: BookThemeKey;
  size?: "sm" | "md" | "lg";
  accentColor?: string;
  foilColor?: string;
  className?: string;
}

/**
 * High-fidelity academic & literary SVG centerpieces for textbook covers.
 * Provides authentic, subject-specific visual identities for Ethiopian university
 * curriculum textbooks, national entrance guides, and classic Ethiopian literature.
 */
export function BookCoverArt({
  themeKey,
  size = "md",
  accentColor = "#fbbf24",
  foilColor = "#fef08a",
  className,
  ...props
}: BookCoverArtProps) {
  const pixelSize = size === "sm" ? 48 : size === "lg" ? 96 : 72;

  switch (themeKey) {
    // ── 1. Ethiopian Entrance Exam & Demo Guide ──
    case "demo-entrance":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_12px_rgba(245,158,11,0.45)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="30%" stopColor="#fde047" />
              <stop offset="70%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
            <radialGradient id="sunburstGold" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(253,224,71,0.3)" />
              <stop offset="100%" stopColor="transparent" />
            </radialGradient>
          </defs>
          {/* Ambient sunburst */}
          <circle cx="50" cy="50" r="46" fill="url(#sunburstGold)" />
          {/* Double outer ring */}
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke="url(#goldGrad)"
            strokeWidth="1"
            strokeDasharray="2 3"
            opacity="0.6"
          />
          <circle cx="50" cy="50" r="40" fill="none" stroke="url(#goldGrad)" strokeWidth="1.5" />
          {/* Symmetrical Laurel branches */}
          <path
            d="M26 68 C22 56 24 40 32 30 C34 38 31 52 26 68 Z M32 30 C30 24 38 20 44 26 C40 32 34 34 32 30 Z"
            fill="url(#goldGrad)"
            opacity="0.85"
          />
          <path
            d="M74 68 C78 56 76 40 68 30 C66 38 69 52 74 68 Z M68 30 C70 24 62 20 56 26 C60 32 66 34 68 30 Z"
            fill="url(#goldGrad)"
            opacity="0.85"
          />
          {/* Central Graduation Cap */}
          <polygon points="50,32 72,42 50,52 28,42" fill="url(#goldGrad)" />
          <polygon
            points="36,46 50,53 64,46 64,52 50,59 36,52"
            fill="url(#goldGrad)"
            opacity="0.9"
          />
          {/* Cap button & golden tassel */}
          <circle cx="50" cy="42" r="2" fill="#ffffff" />
          <path
            d="M50 42 C56 44 66 48 68 56"
            fill="none"
            stroke="url(#goldGrad)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="68" cy="56" r="2.5" fill="url(#goldGrad)" />
          {/* Open Book of Knowledge below */}
          <path
            d="M32 64 C40 60 48 62 50 66 C52 62 60 60 68 64 L68 76 C60 72 52 74 50 78 C48 74 40 72 32 76 Z"
            fill="none"
            stroke="url(#goldGrad)"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <line x1="50" y1="66" x2="50" y2="78" stroke="url(#goldGrad)" strokeWidth="1.5" />
          {/* Ethiopian flag tri-color ribbon accent at bottom */}
          <path d="M42 84 L58 84" stroke="#10b981" strokeWidth="2" strokeLinecap="round" />
          <path d="M44 87 L56 87" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
          <path d="M46 90 L54 90" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    // ── 2. Freshman Mathematics (Calculus, Golden Ratio & Polyhedra) ──
    case "maths":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(168,85,247,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="mathPurple" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f3e8ff" />
              <stop offset="30%" stopColor="#c084fc" />
              <stop offset="70%" stopColor="#9333ea" />
              <stop offset="100%" stopColor="#581c87" />
            </linearGradient>
            <linearGradient id="mathGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#eab308" />
            </linearGradient>
          </defs>
          {/* Coordinate axes */}
          <line
            x1="14"
            y1="50"
            x2="86"
            y2="50"
            stroke="rgba(255,255,255,0.25)"
            strokeWidth="0.8"
            strokeDasharray="3 3"
          />
          <line
            x1="50"
            y1="14"
            x2="50"
            y2="86"
            stroke="rgba(255,255,255,0.25)"
            strokeWidth="0.8"
            strokeDasharray="3 3"
          />
          {/* Concentric coordinate circles */}
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            stroke="rgba(192,132,252,0.3)"
            strokeWidth="0.8"
          />
          <circle
            cx="50"
            cy="50"
            r="30"
            fill="none"
            stroke="rgba(192,132,252,0.4)"
            strokeWidth="0.8"
          />
          {/* 3D Wireframe Icosahedron Geometry */}
          <polygon
            points="50,18 78,34 78,66 50,82 22,66 22,34"
            fill="none"
            stroke="url(#mathPurple)"
            strokeWidth="1.8"
          />
          <polygon
            points="50,30 68,40 68,60 50,70 32,60 32,40"
            fill="none"
            stroke="url(#mathGold)"
            strokeWidth="1.2"
            opacity="0.9"
          />
          {/* Internal diagonal projection vertices */}
          <line x1="50" y1="18" x2="50" y2="30" stroke="url(#mathPurple)" strokeWidth="1.2" />
          <line x1="78" y1="34" x2="68" y2="40" stroke="url(#mathPurple)" strokeWidth="1.2" />
          <line x1="78" y1="66" x2="68" y2="60" stroke="url(#mathPurple)" strokeWidth="1.2" />
          <line x1="50" y1="82" x2="50" y2="70" stroke="url(#mathPurple)" strokeWidth="1.2" />
          <line x1="22" y1="66" x2="32" y2="60" stroke="url(#mathPurple)" strokeWidth="1.2" />
          <line x1="22" y1="34" x2="32" y2="40" stroke="url(#mathPurple)" strokeWidth="1.2" />
          {/* Central Golden Ratio Spiral */}
          <path
            d="M50 50 A2 2 0 0 1 52 50 A4 4 0 0 1 48 50 A8 8 0 0 1 56 50 A14 14 0 0 1 42 50 A22 22 0 0 1 64 50"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.9"
          />
          {/* Mathematical Integral & Summation Symbols */}
          <text
            x="24"
            y="28"
            fill="#fde047"
            fontSize="13"
            fontFamily="serif"
            fontStyle="italic"
            opacity="0.85"
          >
            ∫
          </text>
          <text
            x="68"
            y="28"
            fill="#fde047"
            fontSize="12"
            fontFamily="serif"
            fontWeight="bold"
            opacity="0.85"
          >
            ∑
          </text>
          <text
            x="22"
            y="80"
            fill="#fde047"
            fontSize="10"
            fontFamily="serif"
            fontStyle="italic"
            opacity="0.8"
          >
            π
          </text>
          <text
            x="68"
            y="80"
            fill="#fde047"
            fontSize="10"
            fontFamily="serif"
            fontStyle="italic"
            opacity="0.8"
          >
            ∞
          </text>
        </svg>
      );

    // ── 3. General Physics (Quantum Bohr Orbitals & Optics) ──
    case "physics":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(56,189,248,0.55)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="physBlue" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="35%" stopColor="#38bdf8" />
              <stop offset="70%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#082f49" />
            </linearGradient>
            <radialGradient id="nucleusGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="40%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="transparent" />
            </radialGradient>
          </defs>
          {/* Orbital Plane 1 (horizontal ellipse) */}
          <ellipse
            cx="50"
            cy="50"
            rx="42"
            ry="16"
            fill="none"
            stroke="url(#physBlue)"
            strokeWidth="1.6"
            opacity="0.85"
          />
          {/* Orbital Plane 2 (tilted 60 deg) */}
          <g transform="rotate(60 50 50)">
            <ellipse
              cx="50"
              cy="50"
              rx="42"
              ry="16"
              fill="none"
              stroke="url(#physBlue)"
              strokeWidth="1.6"
              opacity="0.85"
            />
            <circle cx="92" cy="50" r="3.5" fill="#fde047" />
          </g>
          {/* Orbital Plane 3 (tilted -60 deg) */}
          <g transform="rotate(-60 50 50)">
            <ellipse
              cx="50"
              cy="50"
              rx="42"
              ry="16"
              fill="none"
              stroke="url(#physBlue)"
              strokeWidth="1.6"
              opacity="0.85"
            />
            <circle cx="8" cy="50" r="3.5" fill="#38bdf8" />
          </g>
          {/* Electron 1 on horizontal track */}
          <circle cx="92" cy="50" r="3" fill="#ffffff" />
          {/* Central Glowing Quantum Nucleus */}
          <circle cx="50" cy="50" r="14" fill="url(#nucleusGlow)" opacity="0.6" />
          <circle cx="47" cy="48" r="4.5" fill="#38bdf8" />
          <circle cx="53" cy="49" r="4.5" fill="#fde047" />
          <circle cx="50" cy="54" r="4.5" fill="#0284c7" />
          {/* Wave ripple & energy equation */}
          <path
            d="M16 86 Q30 76 44 86 T72 86 T100 86"
            fill="none"
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="1.2"
          />
          <text
            x="18"
            y="24"
            fill="#bae6fd"
            fontSize="9"
            fontFamily="serif"
            fontStyle="italic"
            opacity="0.8"
          >
            E = mc²
          </text>
        </svg>
      );

    // ── 4. Fikir Iske Mekabir (ፍቅር እስከ መቃብር / Haddis Alemayehu) ──
    case "fikir":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(16,185,129,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="fikirGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
          </defs>
          {/* Traditional Ethiopian Ge'ez Illuminated Manuscript Frame */}
          <rect
            x="14"
            y="14"
            width="72"
            height="72"
            rx="4"
            fill="none"
            stroke="url(#fikirGold)"
            strokeWidth="1.5"
          />
          <rect
            x="18"
            y="18"
            width="64"
            height="64"
            rx="2"
            fill="none"
            stroke="url(#fikirGold)"
            strokeWidth="0.8"
            strokeDasharray="3 2"
            opacity="0.7"
          />
          {/* Corner Ethiopian Cross Knots */}
          {[
            { x: 14, y: 14 },
            { x: 86, y: 14 },
            { x: 14, y: 86 },
            { x: 86, y: 86 },
          ].map((c, i) => (
            <g key={i} transform={`translate(${c.x - 5}, ${c.y - 5})`}>
              <path
                d="M5 1 L5 9 M1 5 L9 5"
                stroke="url(#fikirGold)"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <circle cx="5" cy="5" r="1.5" fill="url(#fikirGold)" />
            </g>
          ))}
          {/* Antique Manuscript Ink Quill & Scroll */}
          <path
            d="M32 68 Q50 64 68 68 L68 76 Q50 72 32 76 Z"
            fill="none"
            stroke="url(#fikirGold)"
            strokeWidth="1.2"
          />
          {/* Feather Quill */}
          <path
            d="M40 70 C42 56 52 38 68 24 C64 34 60 48 50 60 L48 70 Z"
            fill="url(#fikirGold)"
            opacity="0.9"
          />
          <line x1="48" y1="70" x2="68" y2="24" stroke="#ffffff" strokeWidth="0.8" opacity="0.8" />
          {/* Wax seal heart motif */}
          <circle cx="36" cy="42" r="8" fill="url(#fikirGold)" opacity="0.25" />
          <circle cx="36" cy="42" r="6" fill="none" stroke="url(#fikirGold)" strokeWidth="1.2" />
          <path
            d="M36 45 C33 42 32 40 32 38 C32 36 34 35 36 37 C38 35 40 36 40 38 C40 40 39 42 36 45 Z"
            fill="url(#fikirGold)"
          />
        </svg>
      );

    // ── 5. Oromay (ኦሮማይ / Baalu Girma) ──
    case "oromay":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(20,184,166,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="oromayTeal" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ccfbf1" />
              <stop offset="40%" stopColor="#2dd4bf" />
              <stop offset="80%" stopColor="#0f766e" />
              <stop offset="100%" stopColor="#134e4a" />
            </linearGradient>
          </defs>
          {/* Classical Literary Oval Medallion */}
          <ellipse
            cx="50"
            cy="50"
            rx="38"
            ry="42"
            fill="none"
            stroke="url(#oromayTeal)"
            strokeWidth="1.8"
          />
          <ellipse
            cx="50"
            cy="50"
            rx="34"
            ry="38"
            fill="none"
            stroke="#fde047"
            strokeWidth="0.8"
            strokeDasharray="3 3"
            opacity="0.8"
          />
          {/* Dramatic Silhouette: Journalist Typewriter Key & Red Star Motif */}
          <polygon
            points="50,22 54,34 66,34 56,42 60,54 50,46 40,54 44,42 34,34 46,34"
            fill="#f59e0b"
            opacity="0.9"
          />
          {/* Horizontal Manuscript / Document Ruling Lines */}
          <line x1="28" y1="62" x2="72" y2="62" stroke="url(#oromayTeal)" strokeWidth="1.2" />
          <line x1="32" y1="68" x2="68" y2="68" stroke="url(#oromayTeal)" strokeWidth="1.2" />
          <line x1="36" y1="74" x2="64" y2="74" stroke="url(#oromayTeal)" strokeWidth="1.2" />
          {/* Ink Drop highlight */}
          <circle cx="50" cy="80" r="2" fill="#fde047" />
        </svg>
      );

    // ── 6. General Biology (DNA Helix & Cellular Botany) ──
    case "biology":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(34,197,94,0.55)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="bioGreen" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#bbf7d0" />
              <stop offset="40%" stopColor="#22c55e" />
              <stop offset="80%" stopColor="#15803d" />
              <stop offset="100%" stopColor="#052e16" />
            </linearGradient>
          </defs>
          {/* Vertical Double Helix DNA Strand */}
          <path
            d="M36 14 Q50 28 64 42 Q50 56 36 70 Q50 84 64 94"
            fill="none"
            stroke="url(#bioGreen)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M64 14 Q50 28 36 42 Q50 56 64 70 Q50 84 36 94"
            fill="none"
            stroke="#fde047"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.9"
          />
          {/* Horizontal base pair bonds connecting strands */}
          {[22, 34, 48, 62, 76, 88].map((y, i) => (
            <line
              key={i}
              x1="40"
              y1={y}
              x2="60"
              y2={y}
              stroke="rgba(255,255,255,0.7)"
              strokeWidth="1.5"
              strokeDasharray="2 2"
            />
          ))}
          {/* Hexagonal molecular benzene ring in corner */}
          <polygon
            points="76,20 84,25 84,35 76,40 68,35 68,25"
            fill="none"
            stroke="url(#bioGreen)"
            strokeWidth="1.2"
          />
          <circle cx="76" cy="30" r="3.5" fill="none" stroke="#fde047" strokeWidth="1" />
        </svg>
      );

    // ── 7. Logic & Critical Thinking (Doric Pillars & Balanced Scales) ──
    case "logic":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(16,185,129,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="logicGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
          </defs>
          {/* Pediment & Neoclassical arch */}
          <polygon
            points="50,18 20,32 80,32"
            fill="none"
            stroke="url(#logicGold)"
            strokeWidth="1.8"
          />
          <line x1="16" y1="34" x2="84" y2="34" stroke="url(#logicGold)" strokeWidth="2" />
          {/* Central Scales of Justice Pillar */}
          <line x1="50" y1="34" x2="50" y2="76" stroke="url(#logicGold)" strokeWidth="2.5" />
          <polygon points="36,78 64,78 58,74 42,74" fill="url(#logicGold)" />
          {/* Balance beam */}
          <line
            x1="28"
            y1="44"
            x2="72"
            y2="44"
            stroke="url(#logicGold)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="50" cy="44" r="3" fill="#ffffff" />
          {/* Left Pan */}
          <line x1="28" y1="44" x2="22" y2="58" stroke="url(#logicGold)" strokeWidth="1" />
          <line x1="28" y1="44" x2="34" y2="58" stroke="url(#logicGold)" strokeWidth="1" />
          <path d="M18 58 Q28 66 38 58 Z" fill="url(#logicGold)" opacity="0.85" />
          {/* Right Pan */}
          <line x1="72" y1="44" x2="66" y2="58" stroke="url(#logicGold)" strokeWidth="1" />
          <line x1="72" y1="44" x2="78" y2="58" stroke="url(#logicGold)" strokeWidth="1" />
          <path d="M62 58 Q72 66 82 58 Z" fill="url(#logicGold)" opacity="0.85" />
          {/* Venn Diagram interlocking circles at base */}
          <circle
            cx="44"
            cy="74"
            r="10"
            fill="none"
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="0.8"
          />
          <circle
            cx="56"
            cy="74"
            r="10"
            fill="none"
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="0.8"
          />
        </svg>
      );

    // ── 8. English Skills & Literature ──
    case "english":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(245,158,11,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="engGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          {/* Open Leather Codex */}
          <path
            d="M20 34 C35 28 48 30 50 36 C52 30 65 28 80 34 L80 72 C65 66 52 68 50 74 C48 68 35 66 20 72 Z"
            fill="none"
            stroke="url(#engGold)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="50" y1="36" x2="50" y2="74" stroke="url(#engGold)" strokeWidth="1.8" />
          {/* Flourish calligraphy pen nib */}
          <path d="M50 20 L44 32 L56 32 Z" fill="url(#engGold)" />
          <line x1="50" y1="20" x2="50" y2="28" stroke="#ffffff" strokeWidth="1" />
          {/* Rhetoric speech wave arcs */}
          <path
            d="M26 44 Q38 40 46 44"
            fill="none"
            stroke="rgba(255,255,255,0.5)"
            strokeWidth="1"
          />
          <path
            d="M26 52 Q38 48 46 52"
            fill="none"
            stroke="rgba(255,255,255,0.5)"
            strokeWidth="1"
          />
          <path
            d="M54 44 Q62 40 74 44"
            fill="none"
            stroke="rgba(255,255,255,0.5)"
            strokeWidth="1"
          />
          <path
            d="M54 52 Q62 48 74 52"
            fill="none"
            stroke="rgba(255,255,255,0.5)"
            strokeWidth="1"
          />
        </svg>
      );

    // ── 9. Intro to Psychology (Cognitive Brain Constellation) ──
    case "psych":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(244,63,94,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="psychRose" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffe4e6" />
              <stop offset="40%" stopColor="#fb7185" />
              <stop offset="80%" stopColor="#e11d48" />
              <stop offset="100%" stopColor="#881337" />
            </linearGradient>
          </defs>
          {/* Dual Hemisphere Brain Contours */}
          <path
            d="M50 20 C42 18 30 22 26 32 C22 40 24 50 28 58 C32 66 40 76 50 82 C60 76 68 66 72 58 C76 50 78 40 74 32 C70 22 58 18 50 20 Z"
            fill="none"
            stroke="url(#psychRose)"
            strokeWidth="1.8"
          />
          <line
            x1="50"
            y1="20"
            x2="50"
            y2="82"
            stroke="url(#psychRose)"
            strokeWidth="1.2"
            strokeDasharray="3 2"
          />
          {/* Synapse nodes & connecting neural constellations */}
          {[
            { x: 38, y: 34 },
            { x: 34, y: 46 },
            { x: 42, y: 56 },
            { x: 62, y: 34 },
            { x: 66, y: 46 },
            { x: 58, y: 56 },
          ].map((pt, i) => (
            <circle key={i} cx={pt.x} cy={pt.y} r="2.5" fill="#fde047" />
          ))}
          <line x1="38" y1="34" x2="34" y2="46" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
          <line x1="34" y1="46" x2="42" y2="56" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
          <line x1="62" y1="34" x2="66" y2="46" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
          <line x1="66" y1="46" x2="58" y2="56" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
          <line
            x1="42"
            y1="56"
            x2="58"
            y2="56"
            stroke="#fde047"
            strokeWidth="1.2"
            strokeDasharray="2 2"
          />
        </svg>
      );

    // ── 10. Geography of Ethiopia & the Horn ──
    case "geo":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(234,179,8,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="geoGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#713f12" />
            </linearGradient>
          </defs>
          {/* Topographic Contour Rings */}
          <ellipse
            cx="50"
            cy="50"
            rx="40"
            ry="34"
            fill="none"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth="0.8"
          />
          <ellipse
            cx="50"
            cy="50"
            rx="30"
            ry="24"
            fill="none"
            stroke="rgba(255,255,255,0.3)"
            strokeWidth="0.8"
          />
          <ellipse
            cx="50"
            cy="50"
            rx="20"
            ry="16"
            fill="none"
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="0.8"
          />
          {/* 8-Point Nautical Compass Rose */}
          <polygon points="50,14 53,44 50,50 47,44" fill="url(#geoGold)" />
          <polygon points="50,86 53,56 50,50 47,56" fill="url(#geoGold)" />
          <polygon points="86,50 56,53 50,50 56,47" fill="url(#geoGold)" />
          <polygon points="14,50 44,53 50,50 44,47" fill="url(#geoGold)" />
          {/* North Star pointer */}
          <circle cx="50" cy="50" r="3.5" fill="#ffffff" />
          <text x="47" y="10" fill="#fde047" fontSize="9" fontWeight="bold">
            N
          </text>
        </svg>
      );

    // ── 11. Entrepreneurship & Business ──
    case "entrep":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(99,102,241,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="entrepIndigo" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e0e7ff" />
              <stop offset="40%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#3730a3" />
            </linearGradient>
          </defs>
          {/* Ascending Market Bar Graph */}
          <rect
            x="22"
            y="62"
            width="10"
            height="20"
            rx="2"
            fill="url(#entrepIndigo)"
            opacity="0.7"
          />
          <rect
            x="36"
            y="50"
            width="10"
            height="32"
            rx="2"
            fill="url(#entrepIndigo)"
            opacity="0.8"
          />
          <rect
            x="50"
            y="38"
            width="10"
            height="44"
            rx="2"
            fill="url(#entrepIndigo)"
            opacity="0.9"
          />
          <rect x="64" y="24" width="10" height="58" rx="2" fill="#f59e0b" />
          {/* Exponential Growth Trend Vector Arrow */}
          <path
            d="M20 70 Q45 55 70 20"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <polygon points="76,14 66,22 74,28" fill="#ffffff" />
        </svg>
      );

    // ── 12. Engineering & Structural Mechanics ──
    case "structural":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(148,163,184,0.5)]", className)}
          {...props}
        >
          {/* Blueprint Technical Grid */}
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            stroke="rgba(255,255,255,0.3)"
            strokeWidth="1"
            strokeDasharray="4 2"
          />
          {/* Suspension Bridge Truss Structure */}
          <line x1="16" y1="68" x2="84" y2="68" stroke="#ffffff" strokeWidth="2.5" />
          <line x1="30" y1="68" x2="30" y2="28" stroke="#fde047" strokeWidth="2.5" />
          <line x1="70" y1="68" x2="70" y2="28" stroke="#fde047" strokeWidth="2.5" />
          {/* Parabolic suspension cable */}
          <path d="M16 46 Q30 28 50 56 Q70 28 84 46" fill="none" stroke="#fde047" strokeWidth="2" />
          {/* Vertical stay cables */}
          {[22, 38, 44, 56, 62, 78].map((x, i) => (
            <line
              key={i}
              x1={x}
              y1="46"
              x2={x}
              y2="68"
              stroke="rgba(255,255,255,0.6)"
              strokeWidth="1"
            />
          ))}
        </svg>
      );

    // ── 13. Human Anatomy & Health ──
    case "anatomy":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(239,68,68,0.55)]", className)}
          {...props}
        >
          {/* Rod of Asclepius with coiled healing serpent */}
          <line
            x1="50"
            y1="16"
            x2="50"
            y2="84"
            stroke="#fde047"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M44 26 Q56 34 50 44 Q44 54 56 64 Q44 74 50 82"
            fill="none"
            stroke="#ef4444"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {/* Cardiac Pulse ECG Line */}
          <path
            d="M14 50 L34 50 L40 38 L46 64 L52 42 L56 50 L86 50"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    // ── 14. Forex & Financial Trading (Candlesticks & Breakout Vectors) ──
    case "forex":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(6,182,212,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="forexCyanGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#67e8f9" />
              <stop offset="100%" stopColor="#0891b2" />
            </linearGradient>
            <linearGradient id="forexGreenGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          {/* Circular market scope */}
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            stroke="rgba(103,232,249,0.3)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <circle cx="50" cy="50" r="36" fill="rgba(6,182,212,0.06)" />
          {/* Grid lines */}
          <line
            x1="20"
            y1="35"
            x2="80"
            y2="35"
            stroke="rgba(255,255,255,0.15)"
            strokeWidth="0.8"
            strokeDasharray="2 2"
          />
          <line
            x1="20"
            y1="50"
            x2="80"
            y2="50"
            stroke="rgba(255,255,255,0.15)"
            strokeWidth="0.8"
            strokeDasharray="2 2"
          />
          <line
            x1="20"
            y1="65"
            x2="80"
            y2="65"
            stroke="rgba(255,255,255,0.15)"
            strokeWidth="0.8"
            strokeDasharray="2 2"
          />
          {/* Candlestick 1: Bullish */}
          <line x1="30" y1="38" x2="30" y2="68" stroke="#34d399" strokeWidth="1.2" />
          <rect x="27" y="44" width="6" height="18" rx="1" fill="url(#forexGreenGrad)" />
          {/* Candlestick 2: Bearish */}
          <line x1="42" y1="30" x2="42" y2="62" stroke="#f43f5e" strokeWidth="1.2" />
          <rect x="39" y="36" width="6" height="16" rx="1" fill="#f43f5e" opacity="0.9" />
          {/* Candlestick 3: Strong Bullish Breakout */}
          <line x1="56" y1="20" x2="56" y2="56" stroke="#34d399" strokeWidth="1.2" />
          <rect x="53" y="26" width="6" height="24" rx="1" fill="url(#forexGreenGrad)" />
          {/* Candlestick 4: High Bull Wick */}
          <line x1="70" y1="14" x2="70" y2="48" stroke="#34d399" strokeWidth="1.2" />
          <rect x="67" y="18" width="6" height="20" rx="1" fill="url(#forexGreenGrad)" />
          {/* Ascending Trend Line */}
          <path
            d="M22 72 L38 52 L52 58 L78 22"
            fill="none"
            stroke="url(#forexCyanGrad)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Breakout Arrow Head */}
          <polygon points="78,22 70,24 76,30" fill="#67e8f9" />
        </svg>
      );

    // ── 15. Web Development & Software Engineering ──
    case "code":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(99,102,241,0.55)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="codeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#a5b4fc" />
              <stop offset="50%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>
          {/* IDE Window Frame */}
          <rect
            x="16"
            y="20"
            width="68"
            height="60"
            rx="8"
            fill="rgba(15,23,42,0.7)"
            stroke="url(#codeGrad)"
            strokeWidth="1.6"
          />
          {/* Title bar buttons */}
          <circle cx="26" cy="28" r="2.5" fill="#ef4444" opacity="0.9" />
          <circle cx="34" cy="28" r="2.5" fill="#f59e0b" opacity="0.9" />
          <circle cx="42" cy="28" r="2.5" fill="#10b981" opacity="0.9" />
          <line x1="16" y1="35" x2="84" y2="35" stroke="rgba(165,180,252,0.3)" strokeWidth="1" />
          {/* Central Code Glyphs: < / > */}
          <path
            d="M36 44 L26 53 L36 62"
            fill="none"
            stroke="#a5b4fc"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M64 44 L74 53 L64 62"
            fill="none"
            stroke="#a5b4fc"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="53"
            y1="42"
            x2="47"
            y2="64"
            stroke="#fbbf24"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {/* Terminal cursor glow */}
          <rect x="36" y="70" width="12" height="2" fill="#38bdf8" rx="1" />
        </svg>
      );

    // ── 16. Personal Finance, Wealth & Investing ──
    case "finance":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(16,185,129,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="finGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id="finEmeraldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          {/* Outer Crest */}
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            stroke="rgba(251,191,36,0.3)"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
          {/* Shield */}
          <path
            d="M50 18 L76 28 C76 54 50 78 50 78 C50 78 24 54 24 28 Z"
            fill="rgba(5,150,105,0.2)"
            stroke="url(#finGoldGrad)"
            strokeWidth="1.8"
          />
          {/* Ascending Investment Bars */}
          <rect x="36" y="52" width="6" height="14" rx="1.5" fill="url(#finEmeraldGrad)" />
          <rect x="47" y="42" width="6" height="24" rx="1.5" fill="url(#finEmeraldGrad)" />
          <rect x="58" y="32" width="6" height="34" rx="1.5" fill="url(#finGoldGrad)" />
          {/* Dynamic growth arrow */}
          <path
            d="M32 54 L44 42 L54 48 L68 28"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polygon points="68,28 60,30 65,36" fill="#ffffff" />
        </svg>
      );

    // ── 17. Ethiopian Poetry & Classic Literature ──
    case "literature":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(244,114,182,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="litRoseGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fbcfe8" />
              <stop offset="50%" stopColor="#f472b6" />
              <stop offset="100%" stopColor="#be185d" />
            </linearGradient>
          </defs>
          {/* Manuscript Parchment outline */}
          <rect
            x="22"
            y="18"
            width="56"
            height="64"
            rx="5"
            fill="rgba(244,114,182,0.12)"
            stroke="url(#litRoseGrad)"
            strokeWidth="1.8"
          />
          <rect
            x="27"
            y="23"
            width="46"
            height="54"
            rx="3"
            fill="none"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth="0.8"
            strokeDasharray="2 2"
          />
          {/* Ge'ez Corner cross flourishes */}
          <path d="M24 20 L27 20 M24 20 L24 23" stroke="#fbcfe8" strokeWidth="1.5" />
          <path d="M76 20 L73 20 M76 20 L76 23" stroke="#fbcfe8" strokeWidth="1.5" />
          <path d="M24 80 L27 80 M24 80 L24 77" stroke="#fbcfe8" strokeWidth="1.5" />
          <path d="M76 80 L73 80 M76 80 L76 77" stroke="#fbcfe8" strokeWidth="1.5" />
          {/* Diagonal Poet's Feather Quill */}
          <path
            d="M68 28 C64 36 54 48 44 60 C40 64 36 68 32 74 C34 70 38 66 42 62 C50 52 60 40 68 28 Z"
            fill="url(#litRoseGrad)"
          />
          <path d="M68 28 L32 74" stroke="#ffffff" strokeWidth="1" strokeLinecap="round" />
          {/* Ink droplet / radiant star */}
          <circle cx="31" cy="76" r="2" fill="#fbcfe8" />
          <path d="M48 38 C54 36 60 40 58 44" fill="none" stroke="#fde047" strokeWidth="1" />
        </svg>
      );

    // ── 18. General Chemistry (Erlenmeyer Flask & Molecular Ring) ──
    case "chemistry":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(16,185,129,0.5)]", className)}
          {...props}
        >
          <defs>
            <linearGradient id="chemFlask" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#a7f3d0" />
              <stop offset="50%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          <polygon
            points="50,16 74,30 74,56 50,70 26,56 26,30"
            fill="none"
            stroke="rgba(167,243,208,0.28)"
            strokeWidth="1.2"
          />
          <path
            d="M42 20 H58 M44 20 V38 L28 72 C26 76 29 80 34 80 H66 C71 80 74 76 72 72 L56 38 V20"
            fill="none"
            stroke="url(#chemFlask)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d="M34 62 Q43 58 50 62 T66 62 L70 72 C71 75 69 77 65 77 H35 C31 77 29 75 30 72 Z"
            fill="url(#chemFlask)"
            opacity="0.45"
          />
          <circle cx="46" cy="52" r="2.2" fill="#fde047" />
          <circle cx="55" cy="46" r="1.8" fill="#a7f3d0" />
          <circle cx="51" cy="68" r="2" fill="#ffffff" opacity="0.85" />
        </svg>
      );

    // ── 19. Physical Fitness (Dynamic Pulse & Shield) ──
    case "fitness":
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_14px_rgba(244,63,94,0.5)]", className)}
          {...props}
        >
          <circle
            cx="50"
            cy="50"
            r="38"
            fill="none"
            stroke="rgba(253,164,175,0.35)"
            strokeWidth="1.4"
          />
          <path
            d="M16 52 H32 L40 34 L48 68 L58 28 L66 56 L72 52 H84"
            fill="none"
            stroke="#fda4af"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="58" cy="28" r="3" fill="#fde047" />
          <circle cx="48" cy="68" r="2.5" fill="#ffffff" />
        </svg>
      );

    // ── Default Academic Emblem (Fallback) ──
    default:
      return (
        <svg
          viewBox="0 0 100 100"
          width={pixelSize}
          height={pixelSize}
          className={cn("drop-shadow-[0_4px_12px_rgba(245,158,11,0.4)]", className)}
          {...props}
        >
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="1.5"
          />
          <circle
            cx="50"
            cy="50"
            r="34"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          {/* Open Academic Folio */}
          <path
            d="M26 40 C36 34 48 36 50 42 C52 36 64 34 74 40 L74 68 C64 62 52 64 50 70 C48 64 36 62 26 68 Z"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="50" y1="42" x2="50" y2="70" stroke="#fbbf24" strokeWidth="1.5" />
          <circle cx="50" cy="30" r="3" fill="#ffffff" />
        </svg>
      );
  }
}
