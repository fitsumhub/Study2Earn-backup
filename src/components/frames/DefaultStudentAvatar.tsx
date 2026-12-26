import { useId } from "react";

import { cn } from "@/lib/utils";

export interface DefaultStudentAvatarProps {
  /** Optional initials used for accessible labelling and a subtle optional monogram badge. */
  initials?: string;
  /** Optional extra CSS classes for the outer `<svg>` element. */
  className?: string;
  /** Show a subtle bottom-center monogram badge (useful on large profile headers). */
  showInitials?: boolean;
}

/**
 * Illustrated default student profile portrait: a crisp Study2Earn sapphire-and-gold scholar bust
 * with graduation mortarboard, golden tassel, honor sash, and subtle starlight glints.
 * Scales cleanly from 32px header circles up to 132px collectible frame portraits.
 */
export function DefaultStudentAvatar({
  initials,
  className,
  showInitials = false,
}: DefaultStudentAvatarProps) {
  const rawId = useId();
  const uid = `s2e-student-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const cleanInitials = initials?.trim().slice(0, 2).toUpperCase();

  return (
    <svg
      viewBox="0 0 96 96"
      role="img"
      aria-label={cleanInitials ? `${cleanInitials} student profile icon` : "Student profile icon"}
      className={cn("block size-full select-none", className)}
    >
      <defs>
        {/* Deep royal twilight sapphire gradient */}
        <linearGradient id={`${uid}-bg`} x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#0369a1" />
          <stop offset="48%" stopColor="#1e3a8a" />
          <stop offset="100%" stopColor="#0b1736" />
        </linearGradient>

        {/* Warm sunlight / gold aura behind head */}
        <radialGradient id={`${uid}-halo`} cx="50%" cy="42%" r="48%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
          <stop offset="55%" stopColor="#facc15" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#0b1736" stopOpacity="0" />
        </radialGradient>

        {/* Sculpted pearl portrait highlight */}
        <linearGradient id={`${uid}-head`} x1="25%" y1="15%" x2="80%" y2="95%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>

        {/* Academic robe / gown gradient */}
        <linearGradient id={`${uid}-gown`} x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="55%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>

        {/* Gold tassel & honor stole */}
        <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>

        {/* Mortarboard top metallic bevel */}
        <linearGradient id={`${uid}-cap`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="50%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>

        <clipPath id={`${uid}-clip`}>
          <circle cx="48" cy="48" r="48" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${uid}-clip)`}>
        {/* Background */}
        <rect width="96" height="96" fill={`url(#${uid}-bg)`} />
        <rect width="96" height="96" fill={`url(#${uid}-halo)`} />

        {/* Subtle geometric scholar orbit ring & tiny stars */}
        <circle
          cx="48"
          cy="48"
          r="38"
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="0.9"
          strokeDasharray="3 4"
        />
        <path
          d="M21 23 L22.2 26.2 L25.4 27.4 L22.2 28.6 L21 31.8 L19.8 28.6 L16.6 27.4 L19.8 26.2 Z"
          fill="#fde047"
          opacity="0.75"
        />
        <circle cx="75" cy="24" r="1.4" fill="#bae6fd" opacity="0.7" />
        <circle cx="79" cy="56" r="1.1" fill="#fde047" opacity="0.55" />

        {/* Scholar academic gown & shoulders */}
        <path d="M15 98 C15 74 29 63 48 63 C67 63 81 74 81 98 Z" fill={`url(#${uid}-gown)`} />
        <path
          d="M15 98 C15 74 29 63 48 63 C67 63 81 74 81 98 Z"
          fill="none"
          stroke="rgba(148,163,184,0.28)"
          strokeWidth="1.2"
        />

        {/* Crisp white shirt collar V & gold honor stole */}
        <path
          d="M38 64.5 L48 79 L58 64.5 C55 63.5 51.5 63 48 63 C44.5 63 41 63.5 38 64.5 Z"
          fill="#f8fafc"
        />
        <path
          d="M34 65.5 L48 84 L62 65.5 L57.5 64 L48 77.5 L38.5 64 Z"
          fill={`url(#${uid}-gold)`}
        />

        {/* Soft neck */}
        <rect x="42.5" y="55" width="11" height="10" rx="5" fill="#cbd5e1" />

        {/* Scholar head silhouette */}
        <circle cx="48" cy="46.5" r="13.5" fill={`url(#${uid}-head)`} />
        {/* Subtle brow shadow under mortarboard */}
        <path
          d="M35 42.5 C38 44.5 58 44.5 61 42.5 C59 37 54 33.5 48 33.5 C42 33.5 37 37 35 42.5 Z"
          fill="rgba(15,23,42,0.16)"
        />

        {/* Graduation cap skull crown */}
        <path
          d="M33.5 35.5 V40 C33.5 43.2 62.5 43.2 62.5 40 V35.5 Z"
          fill="#0f172a"
          stroke={`url(#${uid}-gold)`}
          strokeWidth="0.9"
        />

        {/* Graduation mortarboard diamond */}
        <path
          d="M20 31.5 L48 20 L76 31.5 L48 41.5 Z"
          fill={`url(#${uid}-cap)`}
          stroke="#7dd3fc"
          strokeOpacity="0.65"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Crisp gold rim highlight on front edge of cap */}
        <path
          d="M20.5 31.6 L48 41.4 L75.5 31.6"
          fill="none"
          stroke={`url(#${uid}-gold)`}
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Cap top golden button + hanging cord + tassel */}
        <circle cx="48" cy="30.5" r="2.1" fill={`url(#${uid}-gold)`} />
        <path
          d="M48 30.5 L68 35.5 V46.5"
          fill="none"
          stroke={`url(#${uid}-gold)`}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="68" cy="46.5" r="2" fill="#fef08a" />
        <path d="M65.6 47.5 L70.4 47.5 L71.6 56 H64.4 Z" fill={`url(#${uid}-gold)`} />

        {/* Optional sleek initials badge at bottom (when showInitials=true) */}
        {showInitials && cleanInitials && (
          <g>
            <rect
              x="32"
              y="76"
              width="32"
              height="14"
              rx="7"
              fill="rgba(15, 23, 42, 0.85)"
              stroke="rgba(250, 204, 21, 0.7)"
              strokeWidth="1"
            />
            <text
              x="48"
              y="85.8"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="8.5"
              fontWeight="700"
              fontFamily="system-ui, -apple-system, sans-serif"
              letterSpacing="0.5"
            >
              {cleanInitials}
            </text>
          </g>
        )}

        {/* Inner specular glass rim */}
        <circle
          cx="48"
          cy="48"
          r="46.8"
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.4"
        />
      </g>
    </svg>
  );
}
