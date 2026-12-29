import { useEffect, useState } from "react";

import { BookCoverArt } from "@/components/book-cover-art";
import { getBookThumbnail } from "@/lib/book-thumbnails";
import { triggerClickBurst } from "@/lib/click-burst";
import { resolveMediaUrl, subscribeMedia } from "@/lib/media-store";
import { cn } from "@/lib/utils";

type BookCoverProps = {
  short: string;
  tint?: string;
  id?: string;
  name?: string;
  category?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
  /** Real cover image (URL or local: pointer). Falls back to the generated cover. */
  coverUrl?: string;
};

export function BookCover({
  short,
  id,
  name,
  category,
  className,
  size = "md",
  coverUrl,
}: BookCoverProps) {
  const style = getBookThumbnail(short, id);
  const trackLabel = category ?? style.label;
  // Re-resolve when IndexedDB finishes hydrating or a local cover is updated/replaced.
  const [, setMediaRev] = useState(0);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  useEffect(() => subscribeMedia(() => setMediaRev((n) => n + 1)), []);

  const coverSrc = resolveMediaUrl(coverUrl);
  const usableSrc = coverSrc && coverSrc !== failedSrc ? coverSrc : undefined;

  // If a custom uploaded/provided cover image is available, render it with physical book depth
  if (usableSrc) {
    return (
      <div
        onPointerDown={(e) => triggerClickBurst(e, style.foilColor || "#f59e0b", { radius: 52 })}
        className={cn(
          "s2e-lux-press group/cover relative aspect-[2/3] w-full overflow-hidden rounded-r-md rounded-l-xs shadow-xl transition-all duration-300",
          "hover:-translate-y-1 hover:shadow-2xl hover:shadow-black/60",
          className,
        )}
        style={{
          boxShadow: `
            -3px 0 6px -1px rgba(0,0,0,0.5),
            6px 12px 28px -4px rgba(0,0,0,0.65),
            inset 0 0 0 1px rgba(255,255,255,0.12)
          `,
        }}
      >
        <img
          src={usableSrc}
          alt={name ? `Cover of ${name}` : `Cover of ${short}`}
          onError={() => setFailedSrc(usableSrc)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover/cover:scale-[1.03]"
          loading="lazy"
        />

        {/* Subtle Physical Hardcover Lighting Overlay (keeps full-bleed cover art & titles crisp) */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/18 via-transparent to-white/10" />

        {/* Slim 3D bookbinding spine crease along left edge (does not obscure corner ribbons or titles) */}
        <div className="pointer-events-none absolute bottom-0 left-0 top-0 w-[3.5%] bg-gradient-to-r from-black/55 via-black/20 to-white/10" />
        <div className="pointer-events-none absolute bottom-0 left-[3.5%] top-0 w-[1px] bg-white/25" />
        <div className="pointer-events-none absolute bottom-0 left-[calc(3.5%+1px)] top-0 w-[4px] bg-gradient-to-r from-black/35 to-transparent" />

        {/* Right 3D Paper Page Edge Block */}
        <div
          className="pointer-events-none absolute bottom-1 right-0 top-1 w-[3.5px] rounded-r-xs bg-[#f4ebd0] shadow-[inset_1px_0_2px_rgba(0,0,0,0.5)]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(180deg, #d8ceb0 0px, #d8ceb0 1px, #fbf7ee 1px, #fbf7ee 2.5px)",
          }}
        />
        {/* Bottom Page Edge */}
        <div className="pointer-events-none absolute bottom-0 left-2 right-1 h-[2px] rounded-b-xs bg-[#d8ceb0] shadow-[inset_0_1px_1px_rgba(0,0,0,0.35)]" />

        {/* Gloss sheen sweep */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-transparent opacity-70 transition-opacity duration-300 group-hover/cover:opacity-100" />
        <div className="pointer-events-none absolute -left-full top-0 h-full w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent transition-all duration-700 group-hover/cover:left-full" />
      </div>
    );
  }

  // Display Amharic subtitle or English subtitle
  const displayAmharic = style.amharicTitle;
  const displayTitle = style.displayTitle ?? short;
  const displaySubtitle = style.subtitle ?? (name && name !== short ? name : undefined);
  const institutionName = style.institution ?? "MoE · Ethiopia";
  const curriculumCode = style.curriculumCode;
  const authorName = style.author ?? "Study2Earn Library";

  return (
    <div
      onPointerDown={(e) => triggerClickBurst(e, style.foilColor || "#f59e0b", { radius: 52 })}
      className={cn(
        "s2e-lux-press group/cover relative aspect-[2/3] w-full select-none overflow-hidden rounded-r-md rounded-l-xs shadow-xl transition-all duration-300",
        "hover:-translate-y-1.5 hover:shadow-2xl hover:shadow-black/60",
        className,
      )}
      style={{
        boxShadow: `
          -3px 0 6px -1px rgba(0,0,0,0.5),
          6px 14px 32px -4px rgba(0,0,0,0.65),
          0 0 18px -2px ${style.spineColor}99,
          inset 0 0 0 1px rgba(255,255,255,0.12)
        `,
      }}
    >
      {/* ── 1. Hardcover Cloth / Buckram Gradient Base ── */}
      <div className={cn("absolute inset-0 bg-gradient-to-br", style.gradient)} />

      {/* ── 2. Subtle Archival Fabric & Geometric Texture ── */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.09]"
        style={{
          backgroundImage:
            style.pattern === "isometric"
              ? "radial-gradient(circle at 50% 50%, rgba(255,255,255,0.7) 1px, transparent 1px)"
              : style.pattern === "radial"
                ? "repeating-radial-gradient(circle at 50% 50%, rgba(255,255,255,0.15) 0px, rgba(255,255,255,0.15) 2px, transparent 2px, transparent 8px)"
                : "linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)",
          backgroundSize: style.pattern === "isometric" ? "12px 12px" : "14px 14px",
        }}
      />

      {/* ── 3. Atmospheric Center Vignette / Backlight ── */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 54% 52%, ${style.accentColor}30 0%, transparent 68%)`,
        }}
      />

      {/* ── 4. 3D Spine & Embossed Gold Ribs Construction ── */}
      {/* Spine background wrap */}
      <div
        className="pointer-events-none absolute bottom-0 left-0 top-0 w-[11.5%] shadow-[inset_-2px_0_8px_rgba(0,0,0,0.8)]"
        style={{ backgroundColor: style.spineColor }}
      />
      {/* Spine highlight gradient */}
      <div className="pointer-events-none absolute bottom-0 left-0 top-0 w-[11.5%] bg-gradient-to-r from-black/75 via-white/15 to-black/70" />

      {/* 5 Raised Embossed Spine Ribs (Classical bookbinding bands) */}
      <div className="pointer-events-none absolute left-0 top-[14%] h-[2.5px] w-[11.5%] bg-gradient-to-r from-black/50 via-white/35 to-black/60 shadow-[0_1px_1px_rgba(0,0,0,0.6)]" />
      <div className="pointer-events-none absolute left-0 top-[32%] h-[2.5px] w-[11.5%] bg-gradient-to-r from-black/50 via-white/35 to-black/60 shadow-[0_1px_1px_rgba(0,0,0,0.6)]" />
      <div className="pointer-events-none absolute left-0 top-[50%] h-[2.5px] w-[11.5%] bg-gradient-to-r from-black/50 via-white/35 to-black/60 shadow-[0_1px_1px_rgba(0,0,0,0.6)]" />
      <div className="pointer-events-none absolute left-0 top-[68%] h-[2.5px] w-[11.5%] bg-gradient-to-r from-black/50 via-white/35 to-black/60 shadow-[0_1px_1px_rgba(0,0,0,0.6)]" />
      <div className="pointer-events-none absolute left-0 top-[86%] h-[2.5px] w-[11.5%] bg-gradient-to-r from-black/50 via-white/35 to-black/60 shadow-[0_1px_1px_rgba(0,0,0,0.6)]" />

      {/* Spine Crease / Hinge Depression Shadow */}
      <div className="pointer-events-none absolute bottom-0 left-[11%] top-0 w-[1.5px] bg-gradient-to-b from-white/25 via-white/10 to-white/25" />
      <div className="pointer-events-none absolute bottom-0 left-[11.5%] top-0 w-[4.5px] bg-gradient-to-r from-black/70 via-black/30 to-transparent" />

      {/* Ethiopian Tricolor Headband trim on top & bottom spine */}
      <div className="pointer-events-none absolute left-0 top-0 h-[2px] w-[11.5%] bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500" />
      <div className="pointer-events-none absolute bottom-0 left-0 h-[2px] w-[11.5%] bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500" />

      {/* ── 5. 3D Page Block Edges (Compressed Paper Simulation) ── */}
      {/* Right Page Edge */}
      <div
        className="pointer-events-none absolute bottom-1 right-0 top-1 w-[3.5px] rounded-r-xs bg-[#f4ebd0] shadow-[inset_1px_0_2px_rgba(0,0,0,0.5)]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(180deg, #d8ceb0 0px, #d8ceb0 1px, #fbf7ee 1px, #fbf7ee 2.5px)",
        }}
      />
      {/* Bottom Page Edge */}
      <div className="pointer-events-none absolute bottom-0 left-2 right-1 h-[2px] rounded-b-xs bg-[#d8ceb0] shadow-[inset_0_1px_1px_rgba(0,0,0,0.35)]" />

      {/* ── 6. Satin Bookmark Ribbon (tucked along spine hinge so it never overlaps course codes) ── */}
      {size !== "sm" && (
        <div
          className="pointer-events-none absolute -top-0.5 left-[11.5%] z-10 h-6 w-2 shadow-md [clip-path:polygon(0_0,100%_0,100%_100%,50%_80%,0_100%)] sm:h-7 sm:w-2.5"
          style={{
            background: `linear-gradient(180deg, ${style.accentColor} 0%, ${style.foilColor} 50%, ${style.accentColor} 100%)`,
          }}
        />
      )}

      {/* ── 7. Metallic Foil Stamped Framing Border ── */}
      <div
        className={cn(
          "pointer-events-none absolute bottom-[3.5%] right-[3.5%] top-[3.5%] left-[14.5%] rounded-sm border",
          "shadow-[inset_0_0_8px_rgba(0,0,0,0.35)]",
        )}
        style={{
          borderColor: `${style.foilColor}45`,
        }}
      >
        {/* Inner hairline border with corner notches */}
        <div
          className="absolute inset-[3px] rounded-[1px] border border-dashed opacity-60"
          style={{ borderColor: `${style.foilColor}30` }}
        />

        {/* Victorian / Ge'ez corner rosettes */}
        <div
          className="absolute -left-[2px] -top-[2px] size-1.5 rounded-full shadow-xs"
          style={{ backgroundColor: style.foilColor }}
        />
        <div
          className="absolute -right-[2px] -top-[2px] size-1.5 rounded-full shadow-xs"
          style={{ backgroundColor: style.foilColor }}
        />
        <div
          className="absolute -bottom-[2px] -left-[2px] size-1.5 rounded-full shadow-xs"
          style={{ backgroundColor: style.foilColor }}
        />
        <div
          className="absolute -bottom-[2px] -right-[2px] size-1.5 rounded-full shadow-xs"
          style={{ backgroundColor: style.foilColor }}
        />

        {/* Outer Corner Brass Plate Brackets */}
        <div
          className="absolute -top-[1px] -right-[1px] size-2 border-t-2 border-r-2 opacity-80"
          style={{ borderColor: style.foilColor }}
        />
        <div
          className="absolute -bottom-[1px] -right-[1px] size-2 border-b-2 border-r-2 opacity-80"
          style={{ borderColor: style.foilColor }}
        />
      </div>

      {/* ── 8. Book Cover Layout & Typography ── */}
      <div className="relative flex h-full flex-col justify-between py-[6%] pr-[6%] pl-[17%]">
        {/* Top Header Block: Institution + Track Code (omitted on tiny sm thumbnails to prevent clipping) */}
        {size !== "sm" ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1 border-b border-white/15 pb-1">
              <span
                className="truncate font-mono text-[7px] font-bold uppercase tracking-[0.14em] sm:text-[8px]"
                style={{ color: `${style.foilColor}ee` }}
              >
                ✦ {institutionName}
              </span>
              {curriculumCode && (
                <span
                  className="shrink-0 rounded-xs px-1 py-0.2 font-mono text-[6.5px] font-bold tracking-wider"
                  style={{
                    backgroundColor: `${style.foilColor}20`,
                    color: style.foilColor,
                    border: `0.5px solid ${style.foilColor}55`,
                  }}
                >
                  {curriculumCode}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="font-sans text-[6.5px] font-bold uppercase tracking-wider text-white/70 sm:text-[7.5px]">
                {trackLabel}
              </span>
              {style.edition && size === "lg" && (
                <span className="text-[6.5px] text-white/50">{style.edition}</span>
              )}
            </div>
          </div>
        ) : (
          <div />
        )}

        {/* Upper Title Section (Prominent book title right below header) */}
        <div className="space-y-0.5 pt-0.5 text-center">
          {/* Amharic Title if available */}
          {displayAmharic && (
            <p
              className={cn(
                "truncate font-bold tracking-wide drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]",
                size === "sm"
                  ? "text-[8px]"
                  : size === "lg"
                    ? "text-sm sm:text-base"
                    : "text-[10px] sm:text-xs",
              )}
              style={{ color: style.foilColor }}
            >
              {displayAmharic}
            </p>
          )}

          {/* Main Book Title */}
          <h3
            className={cn(
              "font-serif font-black leading-tight tracking-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]",
              size === "sm"
                ? "text-[8.5px]"
                : size === "lg"
                  ? "text-base sm:text-lg"
                  : "text-[11px] sm:text-[13px]",
            )}
          >
            {displayTitle}
          </h3>

          {/* Subtitle / Scope */}
          {displaySubtitle && size !== "sm" && (
            <p className="line-clamp-1 text-[6.5px] leading-tight font-medium tracking-wide text-white/80 sm:text-[7.5px]">
              {displaySubtitle}
            </p>
          )}

          {/* Delicate decorative gold divider with diamond rosette */}
          <div className="flex items-center justify-center gap-1.5 py-0.5 opacity-60">
            <div
              className="h-[0.5px] w-6"
              style={{
                background: `linear-gradient(90deg, transparent, ${style.foilColor})`,
              }}
            />
            <span className="text-[6px]" style={{ color: style.foilColor }}>
              ✦
            </span>
            <div
              className="h-[0.5px] w-6"
              style={{
                background: `linear-gradient(90deg, ${style.foilColor}, transparent)`,
              }}
            />
          </div>
        </div>

        {/* Centerpiece Hero Medallion Artwork */}
        <div className="my-auto flex flex-1 items-center justify-center py-1">
          <div
            className={cn(
              "group-hover/cover:scale-105 relative grid place-items-center rounded-2xl transition-transform duration-300",
              size === "sm" ? "p-1" : size === "lg" ? "p-2.5" : "p-1.5 sm:p-2",
            )}
            style={{
              background: `radial-gradient(circle, ${style.accentColor}22 0%, rgba(0,0,0,0.45) 100%)`,
              boxShadow: `0 8px 22px -4px rgba(0,0,0,0.5), inset 0 1px 1px ${style.foilColor}35`,
              border: `1px solid ${style.foilColor}40`,
            }}
          >
            <BookCoverArt
              themeKey={style.themeKey}
              size={size}
              accentColor={style.accentColor}
              foilColor={style.foilColor}
              className="drop-shadow-md"
            />
          </div>
        </div>

        {/* Bottom Barcode / MoE Seal / Author Line */}
        <div className="space-y-1">
          <div className="flex items-end justify-between border-t border-white/15 pt-1">
            <span
              className={cn(
                "truncate font-sans font-medium text-white/60",
                size === "sm" ? "text-[5.5px]" : "text-[6.5px] sm:text-[7.5px]",
              )}
            >
              {authorName}
            </span>

            {/* Micro Barcode / ISBN simulation */}
            {size !== "sm" && (
              <div
                className="flex items-center gap-[1px] opacity-75"
                title="Curriculum ISBN Authentication"
              >
                <div className="h-2 w-[1.5px] bg-white/70" />
                <div className="h-2 w-[0.8px] bg-white/40" />
                <div className="h-2 w-[2px] bg-white/85" />
                <div className="h-2 w-[0.8px] bg-white/40" />
                <div className="h-2 w-[1.2px] bg-white/65" />
                <div className="h-2 w-[2px] bg-white/85" />
                <div className="h-2 w-[0.8px] bg-white/40" />
                <div className="h-2 w-[1.5px] bg-white/70" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── 9. Glossy Light Reflection & Satin Finish ── */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.04] to-white/[0.16] transition-opacity duration-300 group-hover/cover:opacity-95" />
      <div className="pointer-events-none absolute -left-full top-0 h-full w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent transition-all duration-700 group-hover/cover:left-full" />
    </div>
  );
}
