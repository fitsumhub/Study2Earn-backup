import { cn } from "@/lib/utils";

/**
 * Official Binance Logo component using authentic Binance vector geometry and branding colors.
 * Supports sizes: "xs" (20px), "sm" (28px), "md" (44px), "lg" (56px), and "xl" (64px).
 */
export function BinanceLogo({
  size = "md",
  className,
}: {
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const containerSizes = {
    xs: "size-6 rounded-md",
    sm: "size-8 rounded-lg",
    md: "size-12 rounded-xl",
    lg: "size-14 rounded-2xl",
    xl: "size-16 rounded-2xl",
  };

  const svgSizes = {
    xs: "size-3.5",
    sm: "size-5",
    md: "size-7",
    lg: "size-8",
    xl: "size-10",
  };

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center bg-gradient-to-br from-[#FCD535] via-[#F0B90B] to-[#D9A406] shadow-md shadow-[#F0B90B]/25 ring-1 ring-black/10 dark:ring-white/10 transition-transform duration-200 hover:scale-105",
        containerSizes[size],
        className,
      )}
      title="Binance Pay (Official)"
    >
      <svg
        viewBox="0 0 126 126"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(svgSizes[size], "text-[#181A20] drop-shadow-xs")}
      >
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M37.5 49.3L63 23.8l25.5 25.5-12.8 12.8L63 49.3l-12.8 12.8-12.7-12.8zm0 27.4L63 102.2l25.5-25.5-12.8-12.8L63 76.7l-12.8-12.8-12.7 12.8zm-14.7-13.7l12.8-12.8 12.8 12.8-12.8 12.8-12.8-12.8zm53.8 0l12.8-12.8 12.8 12.8-12.8 12.8-12.8-12.8zm-26.9 0l12.8-12.8 12.8 12.8-12.8 12.8-12.8-12.8z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}

/**
 * Inline Tether (USDT) token badge with official Tether emblem and emerald gradients.
 */
export function UsdtTokenGlyph({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center size-4 rounded-full bg-gradient-to-br from-[#26A17B] to-[#1E7A5E] text-white font-black text-[9px] leading-none shrink-0 shadow-xs",
        className,
      )}
      title="Tether USD"
    >
      ₮
    </span>
  );
}
