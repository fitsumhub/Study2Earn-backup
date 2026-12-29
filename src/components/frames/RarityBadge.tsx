import { cn } from "@/lib/utils";
import { RARITY_META, type Rarity } from "@/lib/frame-data";

const TIER_GLYPH: Record<Rarity, string> = {
  COMMON: "◆",
  RARE: "◈",
  EPIC: "❖",
  LEGENDARY: "♛",
  MYTHIC: "✧",
  SSR: "✦",
};

export function RarityBadge({
  rarity,
  className,
  showTier = false,
}: {
  rarity: Rarity;
  className?: string;
  showTier?: boolean;
}) {
  const meta = RARITY_META[rarity];
  const isSSR = rarity === "SSR";
  const isHigh = rarity === "LEGENDARY" || rarity === "MYTHIC" || isSSR;

  return (
    <span
      className={cn(
        "relative inline-flex items-center gap-1 overflow-hidden rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider select-none",
        meta.badgeClass,
        isSSR && "bg-[length:200%_200%]",
        className,
      )}
      title={`${meta.label} · ${meta.materialFinish}`}
    >
      {isHigh && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-60"
        />
      )}
      <span aria-hidden className="relative text-[9px] leading-none opacity-90">
        {TIER_GLYPH[rarity]}
      </span>
      <span className="relative leading-none">{meta.label}</span>
      {showTier && (
        <span className="relative ml-0.5 font-mono text-[8px] leading-none opacity-75">
          T{meta.tier}
        </span>
      )}
    </span>
  );
}
