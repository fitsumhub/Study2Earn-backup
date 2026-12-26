import { useEffect, useState } from "react";
import type { EthiopianBank } from "@/lib/ethiopian-banks";
import { cn } from "@/lib/utils";

// Fallback vector emblems if local image is unavailable
function VectorFallback({ bank }: { bank: EthiopianBank }) {
  return (
    <div
      className="flex size-full items-center justify-center rounded-lg px-2 font-black text-white shadow-inner text-xs"
      style={{ backgroundColor: bank.color }}
    >
      {bank.short}
    </div>
  );
}

export function BankLogo({
  bank,
  size = "md",
  className,
}: {
  bank: EthiopianBank;
  size?: "sm" | "md" | "lg" | "wide";
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [bank.id, bank.logoUrl]);

  const sizes = {
    sm: "size-10 p-1",
    md: "size-14 p-1.5",
    lg: "size-20 p-2",
    wide: "h-11 sm:h-12 w-full px-2 py-1",
  };

  const logoSrc = bank.logoUrl || `/banks/${bank.id}.svg`;

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/90 bg-[#ffffff] shadow-xs transition-transform duration-200 hover:scale-105 dark:border-white/20 dark:bg-[#f8fafc]",
        sizes[size],
        className,
      )}
      title={bank.name}
    >
      {!imgError ? (
        <img
          src={logoSrc}
          alt={bank.name}
          loading={size === "wide" ? "eager" : "lazy"}
          decoding="async"
          className="h-full w-full max-h-full max-w-full object-contain select-none"
          onError={() => setImgError(true)}
        />
      ) : (
        <VectorFallback bank={bank} />
      )}
    </div>
  );
}
