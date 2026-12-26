import { useId, type SVGProps } from "react";
import type { EducationTheme } from "@/lib/frame-data";
import { cn } from "@/lib/utils";

interface Education3DIconProps extends SVGProps<SVGSVGElement> {
  theme: EducationTheme;
  className?: string;
  size?: number;
}

/**
 * Bespoke Luxury Academic Insignias & Crests.
 * Hand-crafted with mathematical symmetry, fine duotone metallics,
 * precision bevels, and scoped gradient IDs to eliminate AI blur/artifacts.
 */
export function Education3DIcon({ theme, className, size = 32, ...props }: Education3DIconProps) {
  const rawId = useId();
  const uid = `edu-${theme}-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  switch (theme) {
    // ── 1. New Learner: Sprouting Seedling & Golden Quill ──
    case "seedling":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-rim`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
            <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#022c22" />
            </linearGradient>
            <linearGradient id={`${uid}-leaf`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#86efac" />
              <stop offset="50%" stopColor="#22c55e" />
              <stop offset="100%" stopColor="#15803d" />
            </linearGradient>
            <linearGradient id={`${uid}-quill`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="40%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#ca8a04" />
            </linearGradient>
          </defs>
          {/* Outer Beveled Medallion */}
          <circle
            cx="32"
            cy="32"
            r="28"
            fill={`url(#${uid}-bg)`}
            stroke={`url(#${uid}-rim)`}
            strokeWidth="1.5"
          />
          <circle
            cx="32"
            cy="32"
            r="25.5"
            fill="none"
            stroke="#22c55e"
            strokeWidth="0.75"
            strokeDasharray="2 3"
            opacity="0.6"
          />
          {/* Golden Quill Pen (Angled across) */}
          <path
            d="M44 14 C42 22 36 32 26 42 L24 46 L27 44 C34 36 42 28 46 16 C47 13 46 12 44 14 Z"
            fill={`url(#${uid}-quill)`}
          />
          <line
            x1="44"
            y1="14"
            x2="25"
            y2="44"
            stroke="#854d0e"
            strokeWidth="0.75"
            strokeLinecap="round"
          />
          {/* Sprouting Leaves of Growth */}
          <path d="M20 44 C20 34 26 28 34 26 C33 34 27 42 20 44 Z" fill={`url(#${uid}-leaf)`} />
          <path
            d="M20 44 C15 38 15 30 22 26 C23 33 21 39 20 44 Z"
            fill={`url(#${uid}-leaf)`}
            opacity="0.85"
          />
          <path
            d="M20 44 C24 38 28 32 32 27"
            fill="none"
            stroke="#bbf7d0"
            strokeWidth="1"
            strokeLinecap="round"
          />
          {/* Dewdrop Diamond Sparkle */}
          <circle cx="34" cy="26" r="1.5" fill="#ffffff" />
          <circle cx="44" cy="14" r="1.5" fill="#ffffff" />
        </svg>
      );

    // ── 2. Knowledge Seeker: Wisdom Astrolabe & Compass ──
    case "compass":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-brass`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
            <linearGradient id={`${uid}-sapphire`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>
          {/* Outer Astrolabe Ring with Suspension Loop */}
          <circle
            cx="32"
            cy="7"
            r="4.5"
            fill="none"
            stroke={`url(#${uid}-brass)`}
            strokeWidth="1.5"
          />
          <circle
            cx="32"
            cy="35"
            r="24"
            fill="#090d16"
            stroke={`url(#${uid}-brass)`}
            strokeWidth="1.75"
          />
          <circle
            cx="32"
            cy="35"
            r="21"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="0.75"
            strokeDasharray="1.5 2.5"
            opacity="0.7"
          />
          {/* Cardinal Ticks */}
          <line
            x1="32"
            y1="15"
            x2="32"
            y2="18"
            stroke={`url(#${uid}-brass)`}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="32"
            y1="52"
            x2="32"
            y2="55"
            stroke={`url(#${uid}-brass)`}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="12"
            y1="35"
            x2="15"
            y2="35"
            stroke={`url(#${uid}-brass)`}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="49"
            y1="35"
            x2="52"
            y2="35"
            stroke={`url(#${uid}-brass)`}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* 8-Point Compass Star */}
          {/* Diagonal minor points */}
          <polygon points="32,35 30,28 32,23 34,28" fill="#ca8a04" opacity="0.6" />
          <polygon points="32,35 30,42 32,47 34,42" fill="#ca8a04" opacity="0.6" />
          <polygon points="32,35 25,33 20,35 25,37" fill="#ca8a04" opacity="0.6" />
          <polygon points="32,35 39,33 44,35 39,37" fill="#ca8a04" opacity="0.6" />
          {/* North Directional Needle (Faceted Sapphire) */}
          <polygon points="32,17 36,35 32,33" fill="#38bdf8" />
          <polygon points="32,17 28,35 32,33" fill="#0284c7" />
          {/* South Directional Needle (Faceted Gold) */}
          <polygon points="32,53 36,35 32,37" fill="#fde047" />
          <polygon points="32,53 28,35 32,37" fill="#ca8a04" />
          {/* Central Jeweled Pivot */}
          <circle
            cx="32"
            cy="35"
            r="4.5"
            fill="#0f172a"
            stroke={`url(#${uid}-brass)`}
            strokeWidth="1.5"
          />
          <circle cx="32" cy="35" r="2" fill="#ffffff" />
        </svg>
      );

    // ── 3. Quiz Champion: Thunder Crest of Instant Recall ──
    case "lightning":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-bolt`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" stopColor="#fef08a" />
              <stop offset="70%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#ca8a04" />
            </linearGradient>
            <linearGradient id={`${uid}-hex`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#3b0764" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>
          {/* Faceted Hexagonal Crest */}
          <polygon
            points="32,6 54,18 54,46 32,58 10,46 10,18"
            fill={`url(#${uid}-hex)`}
            stroke="#a855f7"
            strokeWidth="1.5"
          />
          <polygon
            points="32,10 50,20 50,44 32,54 14,44 14,20"
            fill="none"
            stroke="#fde047"
            strokeWidth="0.75"
            strokeDasharray="3 3"
            opacity="0.5"
          />
          {/* Speed Chevrons */}
          <path
            d="M18 24 L24 28 L18 32"
            fill="none"
            stroke="#c084fc"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M46 32 L40 36 L46 40"
            fill="none"
            stroke="#c084fc"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          {/* Precision 3D Chiseled Lightning Bolt */}
          {/* Light-facing facet */}
          <polygon points="34,13 22,33 32,33 26,51 44,27 34,27" fill={`url(#${uid}-bolt)`} />
          {/* Shadow facet for high-end dimensional cut */}
          <polygon points="34,13 32,33 26,51 33,33" fill="#a16207" opacity="0.45" />
          {/* Specular high glints */}
          <circle cx="34" cy="14" r="1.5" fill="#ffffff" />
          <circle cx="44" cy="27" r="1.5" fill="#ffffff" />
        </svg>
      );

    // ── 4. Scholar: Academic Mortarboard & Laurel Sprig ──
    case "mortarboard":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
            <linearGradient id={`${uid}-cap`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>
          {/* Laurel Sprigs left and right */}
          <path
            d="M12 46 C8 34 14 20 22 16 M10 38 C14 36 17 38 18 42 M11 28 C15 27 18 30 18 34 M15 20 C18 20 21 24 20 28"
            fill="none"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M52 46 C56 34 50 20 42 16 M54 38 C50 36 47 38 46 42 M53 28 C49 27 46 30 46 34 M49 20 C46 20 43 24 44 28"
            fill="none"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* Open Folio / Book Under Base */}
          <path
            d="M24 46 C28 44 32 45 32 47 C32 45 36 44 40 46 L40 50 C36 48 32 49 32 51 C32 49 28 48 24 50 Z"
            fill="#1e293b"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1"
          />
          {/* Skull cap band */}
          <path
            d="M23 29 Q32 36 41 29 L41 35 Q32 42 23 35 Z"
            fill="#090d16"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1"
          />
          {/* 3D Mortarboard Rhombus Top */}
          <polygon
            points="32,15 52,24 32,33 12,24"
            fill={`url(#${uid}-cap)`}
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.5"
          />
          {/* Beveled top split for dimensional depth */}
          <polygon points="32,15 52,24 32,24" fill="#ffffff" opacity="0.15" />
          {/* Cap Button */}
          <circle cx="32" cy="24" r="2.5" fill={`url(#${uid}-gold)`} />
          {/* Flowing Braided Silk Tassel */}
          <path
            d="M32 24 C38 25 44 29 44 38"
            fill="none"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="44" cy="38" r="2" fill={`url(#${uid}-gold)`} />
          <line
            x1="44"
            y1="39"
            x2="44"
            y2="43"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );

    // ── 5. Exam Master: Honor Diploma & Imperial Wax Seal ──
    case "diploma":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-vellum`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="60%" stopColor="#fef3c7" />
              <stop offset="100%" stopColor="#fde68a" />
            </linearGradient>
            <linearGradient id={`${uid}-wax`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="60%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#991b1b" />
            </linearGradient>
          </defs>
          {/* Rolled Diploma Scroll (Tilted -18°) */}
          <g transform="rotate(-18 32 32)">
            {/* Scroll body */}
            <rect
              x="12"
              y="23"
              width="40"
              height="18"
              rx="4"
              fill={`url(#${uid}-vellum)`}
              stroke="#b45309"
              strokeWidth="1.5"
            />
            {/* Curled roll ends */}
            <ellipse
              cx="12"
              cy="32"
              rx="2.5"
              ry="9"
              fill="#fde68a"
              stroke="#b45309"
              strokeWidth="1.2"
            />
            <ellipse
              cx="52"
              cy="32"
              rx="2.5"
              ry="9"
              fill="#fef3c7"
              stroke="#b45309"
              strokeWidth="1.2"
            />
            {/* Text calligraphy lines */}
            <line
              x1="18"
              y1="28"
              x2="28"
              y2="28"
              stroke="#ca8a04"
              strokeWidth="1"
              strokeLinecap="round"
              opacity="0.6"
            />
            <line
              x1="18"
              y1="32"
              x2="26"
              y2="32"
              stroke="#ca8a04"
              strokeWidth="1"
              strokeLinecap="round"
              opacity="0.6"
            />
            <line
              x1="18"
              y1="36"
              x2="30"
              y2="36"
              stroke="#ca8a04"
              strokeWidth="1"
              strokeLinecap="round"
              opacity="0.6"
            />
            {/* Ribbon wrapping */}
            <rect x="33" y="22" width="6" height="20" fill="#dc2626" />
          </g>
          {/* Hanging Ribbon Tails */}
          <path d="M34 38 L30 52 L36 48 L40 54 L38 38 Z" fill="#b91c1c" />
          {/* Scalloped Imperial Wax Seal */}
          <circle
            cx="36"
            cy="36"
            r="9"
            fill={`url(#${uid}-wax)`}
            stroke="#fecaca"
            strokeWidth="0.75"
          />
          <circle
            cx="36"
            cy="36"
            r="7.5"
            fill="none"
            stroke="#7f1d1d"
            strokeWidth="0.75"
            strokeDasharray="1.5 1.5"
          />
          {/* Embossed Gold Star in Seal */}
          <polygon
            points="36,31 37.5,34.5 41,34.5 38,36.5 39.2,40 36,38 32.8,40 34,36.5 31,34.5 34.5,34.5"
            fill="#fef08a"
          />
        </svg>
      );

    // ── 6. Book Master: Ancient Rune Tome & Astral Binding ──
    case "tome":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-leather`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#78350f" />
              <stop offset="60%" stopColor="#451a03" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
            <linearGradient id={`${uid}-brass`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
          </defs>
          {/* Book Chassis (Three-Quarter Isometric Tilt) */}
          {/* Page Edge Ingot */}
          <path
            d="M22 51 L50 51 L52 48 L24 48 Z"
            fill="#fef3c7"
            stroke="#b45309"
            strokeWidth="0.75"
          />
          <path
            d="M50 16 L50 49 L52 47 L52 14 Z"
            fill="#fef08a"
            stroke="#b45309"
            strokeWidth="0.75"
          />
          {/* Leather Front Cover */}
          <rect
            x="14"
            y="12"
            width="36"
            height="40"
            rx="3"
            fill={`url(#${uid}-leather)`}
            stroke={`url(#${uid}-brass)`}
            strokeWidth="1.5"
          />
          {/* Raised Spine Band */}
          <rect
            x="14"
            y="12"
            width="6"
            height="40"
            rx="1"
            fill="#2e1065"
            stroke={`url(#${uid}-brass)`}
            strokeWidth="1"
          />
          <line x1="14" y1="20" x2="20" y2="20" stroke="#fde047" strokeWidth="1" />
          <line x1="14" y1="32" x2="20" y2="32" stroke="#fde047" strokeWidth="1" />
          <line x1="14" y1="44" x2="20" y2="44" stroke="#fde047" strokeWidth="1" />
          {/* Filigree Brass Corner Clasps */}
          <polygon points="44,12 50,12 50,18" fill={`url(#${uid}-brass)`} />
          <polygon points="44,52 50,52 50,46" fill={`url(#${uid}-brass)`} />
          {/* Embossed Celestial Solar Rune */}
          <circle
            cx="34"
            cy="32"
            r="8"
            fill="#090d16"
            stroke={`url(#${uid}-brass)`}
            strokeWidth="1.25"
          />
          <polygon
            points="34,26 35.5,30 39.5,30 36.5,32.5 37.5,36.5 34,34 30.5,36.5 31.5,32.5 28.5,30 32.5,30"
            fill="#facc15"
          />
          {/* Hanging Silk Ribbon Bookmark */}
          <path d="M34 52 L34 59 L31 56 L28 59 L28 52" fill="#ef4444" />
        </svg>
      );

    // ── 7. Future Leader: Imperial Crown of Sovereignty ──
    case "crown":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="30%" stopColor="#fde047" />
              <stop offset="70%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
            <linearGradient id={`${uid}-emerald`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="50%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#064e3b" />
            </linearGradient>
          </defs>
          {/* Velvet Ermine Dome */}
          <path d="M16 42 C16 30 23 24 32 24 C41 24 48 30 48 42 Z" fill="#064e3b" opacity="0.85" />
          {/* 5-Spire Imperial Golden Coronet */}
          <path
            d="M12 44 L15 26 L23 35 L32 18 L41 35 L49 26 L52 44 Z"
            fill={`url(#${uid}-gold)`}
            stroke="#78350f"
            strokeWidth="1.25"
          />
          {/* Filigree Imperial Rim Band */}
          <rect
            x="11"
            y="43"
            width="42"
            height="9"
            rx="3"
            fill={`url(#${uid}-gold)`}
            stroke="#78350f"
            strokeWidth="1.2"
          />
          {/* Center Bezel-Set Emerald Gemstone */}
          <polygon
            points="32,44 36,47.5 32,51 28,47.5"
            fill={`url(#${uid}-emerald)`}
            stroke="#ffffff"
            strokeWidth="0.8"
          />
          {/* Flanking Sapphire Studs */}
          <circle cx="20" cy="47.5" r="2" fill="#38bdf8" stroke="#0369a1" strokeWidth="0.5" />
          <circle cx="44" cy="47.5" r="2" fill="#38bdf8" stroke="#0369a1" strokeWidth="0.5" />
          {/* Peak Pearls & Stars */}
          <circle cx="32" cy="17" r="2.5" fill="#ffffff" stroke="#eab308" strokeWidth="0.75" />
          <circle cx="15" cy="25" r="2" fill="#ffffff" stroke="#eab308" strokeWidth="0.5" />
          <circle cx="49" cy="25" r="2" fill="#ffffff" stroke="#eab308" strokeWidth="0.5" />
        </svg>
      );

    // ── 8. Graduation Legend: Platinum Mortarboard & Sunburst ──
    case "platinum-cap":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-plat`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="40%" stopColor="#e2e8f0" />
              <stop offset="80%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id={`${uid}-cyan`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#a5f3fc" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>
          {/* Radiant Geometric Sunburst Aura */}
          <g opacity="0.6">
            <line
              x1="32"
              y1="6"
              x2="32"
              y2="12"
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="32"
              y1="52"
              x2="32"
              y2="58"
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="6"
              y1="32"
              x2="12"
              y2="32"
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="52"
              y1="32"
              x2="58"
              y2="32"
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="14"
              y1="14"
              x2="19"
              y2="19"
              stroke="#38bdf8"
              strokeWidth="1"
              strokeLinecap="round"
            />
            <line
              x1="45"
              y1="45"
              x2="50"
              y2="50"
              stroke="#38bdf8"
              strokeWidth="1"
              strokeLinecap="round"
            />
            <line
              x1="50"
              y1="14"
              x2="45"
              y2="19"
              stroke="#38bdf8"
              strokeWidth="1"
              strokeLinecap="round"
            />
            <line
              x1="14"
              y1="50"
              x2="19"
              y2="45"
              stroke="#38bdf8"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </g>
          {/* Cap Skull Under-ring */}
          <path
            d="M22 34 Q32 42 42 34 L42 40 Q32 48 22 40 Z"
            fill="#0f172a"
            stroke={`url(#${uid}-plat)`}
            strokeWidth="1.25"
          />
          {/* Platinum Rhombus Top */}
          <polygon
            points="32,15 56,26 32,37 8,26"
            fill={`url(#${uid}-plat)`}
            stroke={`url(#${uid}-cyan)`}
            strokeWidth="1.5"
          />
          {/* Beveled Facet Split */}
          <polygon points="32,15 56,26 32,26" fill="#ffffff" opacity="0.4" />
          {/* Radiant Cyan Core Jewel */}
          <circle
            cx="32"
            cy="26"
            r="3.5"
            fill={`url(#${uid}-cyan)`}
            stroke="#ffffff"
            strokeWidth="0.8"
          />
          {/* Golden Bullion Tassel */}
          <path
            d="M32 26 C40 27 48 32 48 42"
            fill="none"
            stroke="#facc15"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="48" cy="42" r="2.5" fill="#facc15" />
        </svg>
      );

    // ── 9. SSR: Grand Cosmic Phoenix of Knowledge ──
    case "phoenix-sun":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-sun`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="30%" stopColor="#fef08a" />
              <stop offset="70%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id={`${uid}-cyan`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#67e8f9" />
              <stop offset="100%" stopColor="#0891b2" />
            </linearGradient>
          </defs>
          {/* Intersecting Dual Solar Orbit Rings */}
          <ellipse
            cx="32"
            cy="32"
            rx="26"
            ry="14"
            fill="none"
            stroke={`url(#${uid}-cyan)`}
            strokeWidth="1.2"
            transform="rotate(-28 32 32)"
            opacity="0.7"
          />
          <ellipse
            cx="32"
            cy="32"
            rx="26"
            ry="14"
            fill="none"
            stroke={`url(#${uid}-sun)`}
            strokeWidth="1.2"
            transform="rotate(28 32 32)"
            opacity="0.7"
          />
          {/* Swept Phoenix Wings */}
          {/* Left wing feathers */}
          <path d="M32 36 C22 30 12 20 6 12 C14 16 24 24 32 32 Z" fill={`url(#${uid}-sun)`} />
          {/* Right wing feathers */}
          <path d="M32 36 C42 30 52 20 58 12 C50 16 40 24 32 32 Z" fill={`url(#${uid}-sun)`} />
          {/* Tri-Plume Solar Tail */}
          <path d="M32 38 L30 56 L32 52 L34 56 Z" fill={`url(#${uid}-sun)`} />
          {/* Central Solar Core & Crown Crest */}
          <circle
            cx="32"
            cy="32"
            r="9"
            fill="#0f172a"
            stroke={`url(#${uid}-sun)`}
            strokeWidth="1.5"
          />
          {/* 8-Point Cosmic Star at Core */}
          <polygon
            points="32,25 33.5,30 39,32 33.5,34 32,39 30.5,34 25,32 30.5,30"
            fill={`url(#${uid}-cyan)`}
          />
          <circle cx="32" cy="32" r="2" fill="#ffffff" />
          {/* Crown Peak */}
          <polygon points="32,18 34,23 30,23" fill="#fde047" />
        </svg>
      );

    // ── 10. Learning Hero: Hero's Academic Shield ──
    case "shield":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-steel`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="50%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
          </defs>
          {/* Norman Knight's Heater Shield Rim */}
          <path
            d="M32 8 C48 8 52 16 52 30 C52 44 38 54 32 58 C26 54 12 44 12 30 C12 16 16 8 32 8 Z"
            fill="#090d16"
            stroke={`url(#${uid}-steel)`}
            strokeWidth="1.75"
          />
          {/* Inner Quartered Heraldic Field */}
          <path
            d="M32 11 C45 11 49 18 49 30 C49 42 37 51 32 55 C27 51 15 42 15 30 C15 18 19 11 32 11 Z"
            fill="#0f172a"
          />
          {/* Quartering lines */}
          <line x1="32" y1="11" x2="32" y2="55" stroke={`url(#${uid}-gold)`} strokeWidth="1" />
          <line x1="15" y1="30" x2="49" y2="30" stroke={`url(#${uid}-gold)`} strokeWidth="1" />
          {/* Emblazoned Open Book of Truth */}
          <path
            d="M22 26 C26 24 30 25 32 27 C34 25 38 24 42 26 L42 38 C38 36 34 37 32 39 C30 37 26 36 22 38 Z"
            fill="#f8fafc"
            stroke="#1e293b"
            strokeWidth="1"
          />
          {/* Book spine & text runes */}
          <line x1="32" y1="27" x2="32" y2="39" stroke="#b45309" strokeWidth="1" />
          <line x1="25" y1="29" x2="29" y2="29" stroke="#94a3b8" strokeWidth="0.75" />
          <line x1="25" y1="33" x2="29" y2="33" stroke="#94a3b8" strokeWidth="0.75" />
          <line x1="35" y1="29" x2="39" y2="29" stroke="#94a3b8" strokeWidth="0.75" />
          <line x1="35" y1="33" x2="39" y2="33" stroke="#94a3b8" strokeWidth="0.75" />
          {/* Shield Rivets */}
          <circle cx="32" cy="10" r="1.2" fill="#f8fafc" />
          <circle cx="50" cy="24" r="1.2" fill="#f8fafc" />
          <circle cx="14" cy="24" r="1.2" fill="#f8fafc" />
        </svg>
      );

    // ── 11. Study Warrior: Scholar's Blade & Emerald Ribbon ──
    case "sword-quill":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-steel`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="50%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
          </defs>
          {/* Crossed Dueling Rapier (Diagonal 1) */}
          <line
            x1="14"
            y1="50"
            x2="50"
            y2="14"
            stroke={`url(#${uid}-steel)`}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="14"
            y1="50"
            x2="50"
            y2="14"
            stroke="#ffffff"
            strokeWidth="1"
            strokeLinecap="round"
          />
          {/* Rapier Crossguard & Pommel */}
          <line
            x1="11"
            y1="45"
            x2="19"
            y2="53"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="12" cy="52" r="2.5" fill={`url(#${uid}-gold)`} />
          {/* Crossed Golden Quill Pen (Diagonal 2) */}
          <path
            d="M50 50 C44 42 36 34 26 24 C22 20 18 16 14 14 C16 18 20 22 24 26 C34 36 42 44 50 50 Z"
            fill={`url(#${uid}-gold)`}
          />
          <line x1="14" y1="14" x2="48" y2="48" stroke="#78350f" strokeWidth="0.75" />
          {/* Central Emerald Honor Seal */}
          <circle
            cx="32"
            cy="32"
            r="8"
            fill="#047857"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.5"
          />
          <circle cx="32" cy="32" r="6" fill="#065f46" />
          <polygon
            points="32,27 33.5,30.5 37,30.5 34,32.5 35.2,36 32,34 28.8,36 30,32.5 27,30.5 30.5,30.5"
            fill="#fef08a"
          />
        </svg>
      );

    // ── 12. Top Student: Star Diamond of Distinction ──
    case "diamond-star":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-dia`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="40%" stopColor="#93c5fd" />
              <stop offset="70%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </linearGradient>
            <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#ca8a04" />
            </linearGradient>
          </defs>
          {/* 8-Point Order Star Medallion */}
          <polygon
            points="32,6 38,20 54,20 42,30 46,46 32,36 18,46 22,30 10,20 26,20"
            fill="#090d16"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.5"
          />
          {/* Precision Brilliant-Cut Diamond Gemstone */}
          {/* Diamond Outline */}
          <polygon
            points="32,18 46,26 42,44 32,52 22,44 18,26"
            fill={`url(#${uid}-dia)`}
            stroke="#ffffff"
            strokeWidth="1.25"
          />
          {/* Facets: Table & Pavilion Lines */}
          <polygon points="32,18 39,26 32,32 25,26" fill="#ffffff" opacity="0.6" />
          <polygon points="32,32 39,26 42,44 32,52" fill="#1d4ed8" opacity="0.5" />
          <polygon points="32,32 25,26 22,44 32,52" fill="#1e40af" opacity="0.5" />
          {/* Primary Gleam Rays */}
          <line
            x1="32"
            y1="2"
            x2="32"
            y2="7"
            stroke="#ffffff"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="32"
            y1="57"
            x2="32"
            y2="62"
            stroke="#ffffff"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="2"
            y1="32"
            x2="7"
            y2="32"
            stroke="#ffffff"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="57"
            y1="32"
            x2="62"
            y2="32"
            stroke="#ffffff"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="32" cy="18" r="1.5" fill="#ffffff" />
        </svg>
      );

    // ── 13. Genius: Quantum Intellect & Synapse Orbits ──
    case "quantum-brain":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-neon`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f0abfc" />
              <stop offset="50%" stopColor="#c084fc" />
              <stop offset="100%" stopColor="#7e22ce" />
            </linearGradient>
            <linearGradient id={`${uid}-cyan`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#67e8f9" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>
          {/* Atomic Orbital Rings (3 Angles) */}
          <ellipse
            cx="32"
            cy="32"
            rx="26"
            ry="9.5"
            fill="none"
            stroke={`url(#${uid}-cyan)`}
            strokeWidth="1.25"
            transform="rotate(-30 32 32)"
            opacity="0.8"
          />
          <ellipse
            cx="32"
            cy="32"
            rx="26"
            ry="9.5"
            fill="none"
            stroke={`url(#${uid}-neon)`}
            strokeWidth="1.25"
            transform="rotate(30 32 32)"
            opacity="0.8"
          />
          <ellipse
            cx="32"
            cy="32"
            rx="26"
            ry="9.5"
            fill="none"
            stroke="#a855f7"
            strokeWidth="1.25"
            transform="rotate(90 32 32)"
            opacity="0.6"
          />
          {/* Circulating Electron Nodes */}
          <circle cx="13" cy="21" r="2" fill="#38bdf8" />
          <circle cx="51" cy="43" r="2" fill="#f0abfc" />
          <circle cx="32" cy="7" r="2" fill="#ffffff" />
          {/* Stylized Cerebral Cortex Core */}
          <circle
            cx="32"
            cy="32"
            r="13"
            fill="#0f172a"
            stroke={`url(#${uid}-neon)`}
            strokeWidth="1.5"
          />
          {/* Synaptic Pathway Lines */}
          <path
            d="M26 30 Q28 26 32 26 Q36 26 38 30 M26 34 Q28 38 32 38 Q36 38 38 34"
            fill="none"
            stroke={`url(#${uid}-neon)`}
            strokeWidth="1.25"
            strokeLinecap="round"
          />
          <line
            x1="32"
            y1="26"
            x2="32"
            y2="38"
            stroke="#ffffff"
            strokeWidth="1"
            strokeLinecap="round"
          />
          <circle cx="28" cy="30" r="1.5" fill="#ffffff" />
          <circle cx="36" cy="30" r="1.5" fill="#ffffff" />
          <circle cx="32" cy="32" r="2" fill="#38bdf8" />
        </svg>
      );

    // ── 14. Streak Master: Eternal Torch of Knowledge ──
    case "eternal-torch":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-flame`} x1="0%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#dc2626" />
              <stop offset="45%" stopColor="#f97316" />
              <stop offset="85%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>
            <linearGradient id={`${uid}-bronze`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="50%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
          </defs>
          {/* Fluted Greco-Roman Torch Shaft */}
          <polygon
            points="27,39 37,39 34,59 30,59"
            fill={`url(#${uid}-bronze)`}
            stroke="#451a03"
            strokeWidth="1.25"
          />
          {/* Shaft Fluting Ribs */}
          <line x1="32" y1="40" x2="32" y2="58" stroke="#fef08a" strokeWidth="0.75" />
          {/* Flared Brazier Bowl */}
          <path
            d="M22 36 Q32 39 42 36 L40 40 Q32 43 24 40 Z"
            fill={`url(#${uid}-bronze)`}
            stroke="#451a03"
            strokeWidth="1.25"
          />
          <ellipse
            cx="32"
            cy="36"
            rx="10"
            ry="2.5"
            fill="#451a03"
            stroke="#fde047"
            strokeWidth="0.75"
          />
          {/* Stylized Eternal Flame (Dual-Tier) */}
          {/* Outer Solar Plume */}
          <path
            d="M32 8 C40 17 44 26 39 34 C35 32 31 32 29 34 C24 27 26 18 32 8 Z"
            fill={`url(#${uid}-flame)`}
          />
          {/* Inner White-Hot Flame Core */}
          <path
            d="M32 15 C36 21 37 26 34 31 C32 29 30 29 28 31 C27 26 28 21 32 15 Z"
            fill="#ffffff"
            opacity="0.95"
          />
          {/* Drifting Spark Embers */}
          <circle cx="38" cy="12" r="1.2" fill="#fde047" />
          <circle cx="27" cy="14" r="1" fill="#fde047" />
        </svg>
      );

    // ── 15. Exam Hero: Champion Trophy of Honor ──
    case "trophy-cup":
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="25%" stopColor="#fde047" />
              <stop offset="70%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
          </defs>
          {/* Sweeping Winged Handles */}
          <path
            d="M19 20 C10 20 10 32 22 34"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="2.5"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M45 20 C54 20 54 32 42 34"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="2.5"
            fill="none"
            strokeLinecap="round"
          />
          {/* Goblet Cup Body */}
          <path
            d="M20 14 L44 14 L41 34 C39 40 25 40 23 34 Z"
            fill={`url(#${uid}-gold)`}
            stroke="#78350f"
            strokeWidth="1.25"
          />
          {/* Specular Left Gleam on Chalice */}
          <path d="M23 16 L25 33 C26 35 28 36 29 37 L27 16 Z" fill="#ffffff" opacity="0.3" />
          {/* Stem & Node */}
          <rect
            x="29"
            y="38"
            width="6"
            height="10"
            fill={`url(#${uid}-gold)`}
            stroke="#78350f"
            strokeWidth="1"
          />
          {/* Two-Tier Plinth Pedestal */}
          <rect
            x="24"
            y="48"
            width="16"
            height="4"
            rx="1"
            fill={`url(#${uid}-gold)`}
            stroke="#78350f"
            strokeWidth="1"
          />
          <rect
            x="18"
            y="52"
            width="28"
            height="6"
            rx="2"
            fill="#0f172a"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.25"
          />
          {/* Embossed Star on Cup Belly */}
          <polygon
            points="32,20 33.5,24 37.5,24 34.5,26.5 35.5,30.5 32,28 28.5,30.5 29.5,26.5 26.5,24 30.5,24"
            fill="#ffffff"
          />
        </svg>
      );

    // ── 16. Academic Elite: Imperial Golden Laurel Wreath ──
    case "laurel-crown":
    default:
      return (
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          className={cn("drop-shadow-sm transition-transform duration-300", className)}
          aria-hidden="true"
          {...props}
        >
          <defs>
            <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="25%" stopColor="#fde047" />
              <stop offset="70%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#854d0e" />
            </linearGradient>
          </defs>
          {/* Symmetrical Olympic Laurel Leaves (Left Branch) */}
          <path
            d="M16 46 C10 32 16 18 26 12"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
          {/* Left Leaf Sprigs */}
          <path d="M14 42 C10 40 8 34 14 34 C16 38 18 40 14 42 Z" fill={`url(#${uid}-gold)`} />
          <path d="M14 32 C10 30 9 24 15 24 C17 28 18 30 14 32 Z" fill={`url(#${uid}-gold)`} />
          <path d="M18 22 C14 20 15 14 21 15 C22 19 22 21 18 22 Z" fill={`url(#${uid}-gold)`} />
          <path d="M23 15 C21 11 25 8 28 11 C28 14 26 16 23 15 Z" fill={`url(#${uid}-gold)`} />
          {/* Symmetrical Olympic Laurel Leaves (Right Branch) */}
          <path
            d="M48 46 C54 32 48 18 38 12"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
          {/* Right Leaf Sprigs */}
          <path d="M50 42 C54 40 56 34 50 34 C48 38 46 40 50 42 Z" fill={`url(#${uid}-gold)`} />
          <path d="M50 32 C54 30 55 24 49 24 C47 28 46 30 50 32 Z" fill={`url(#${uid}-gold)`} />
          <path d="M46 22 C50 20 49 14 43 15 C42 19 42 21 46 22 Z" fill={`url(#${uid}-gold)`} />
          <path d="M41 15 C43 11 39 8 36 11 C36 14 38 16 41 15 Z" fill={`url(#${uid}-gold)`} />
          {/* Central Imperial Star Jewel */}
          <circle
            cx="32"
            cy="32"
            r="8"
            fill="#0f172a"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="1.5"
          />
          <polygon
            points="32,26 33.5,29.5 37.5,29.5 34.5,32 35.8,36 32,33.5 28.2,36 29.5,32 26.5,29.5 30.5,29.5"
            fill="#facc15"
          />
          {/* Tied Ceremonial Base Ribbon */}
          <path
            d="M25 48 Q32 54 39 48 L42 56 L32 51 L22 56 Z"
            fill={`url(#${uid}-gold)`}
            stroke="#78350f"
            strokeWidth="0.75"
          />
        </svg>
      );
  }
}
