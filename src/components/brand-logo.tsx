import { cn } from "@/lib/utils";

export type BrandLogoVariant = "app-icon" | "mark";

export interface BrandMarkProps {
  /** "app-icon": royal-blue rounded-square Study2Earn icon. "mark": transparent cap+book+lightning+arrow emblem. */
  variant?: BrandLogoVariant;
  className?: string;
  alt?: string;
}

/**
 * Official Study2Earn brand icon / emblem.
 * In "mark" mode, automatically serves the navy/blue artwork on light surfaces
 * and the crisp white-cap artwork on dark surfaces via CSS without hydration flicker.
 */
export function BrandMark({ variant = "app-icon", className, alt = "Study2Earn" }: BrandMarkProps) {
  if (variant === "app-icon") {
    return (
      <img
        src="/brand/png/app-icon-192.png"
        alt={alt}
        width={192}
        height={192}
        decoding="async"
        className={cn("shrink-0 object-contain select-none", className)}
      />
    );
  }
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center", className)}>
      <img
        src="/brand/png/symbol-color-256.png"
        alt={alt}
        width={256}
        height={256}
        decoding="async"
        className="size-full object-contain select-none dark:hidden"
      />
      <img
        src="/brand/png/symbol-dark-256.png"
        alt={alt}
        width={256}
        height={256}
        decoding="async"
        className="hidden size-full object-contain select-none dark:block"
      />
    </span>
  );
}

/** Styled Study2Earn wordmark matching the official dark navy / vivid orange / royal blue palette. */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "font-sans font-extrabold tracking-tight text-[#011230] dark:text-white leading-none select-none",
        className,
      )}
    >
      Study
      <span className="text-[#FF7A00] dark:text-[#FF8C1A]">2</span>
      <span className="text-[#005BFF] dark:text-[#3B8BFF]">Earn</span>
    </span>
  );
}

export interface BrandLogoProps {
  variant?: BrandLogoVariant;
  iconClassName?: string;
  wordmarkClassName?: string;
  showWordmark?: boolean;
  className?: string;
}

/** Complete horizontal Study2Earn logo (icon + wordmark). */
export function BrandLogo({
  variant = "app-icon",
  iconClassName = "size-8 rounded-lg",
  wordmarkClassName = "text-lg",
  showWordmark = true,
  className,
}: BrandLogoProps) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2", className)}>
      <BrandMark variant={variant} className={iconClassName} />
      {showWordmark && <BrandWordmark className={wordmarkClassName} />}
    </span>
  );
}
