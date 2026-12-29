/**
 * Lightweight GPU-composited luxury click shockwave burst.
 * Spawns an expanding radial ring, specular flash, and 6 micro sparks at the exact
 * viewport click coordinates without mutating React trees or clipping inside cards.
 */
const HEX_OR_RGBA_RE = /^(?:#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})|rgba?\([^)]+\))$/;

function isReducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function spawnClickBurst(
  clientX: number,
  clientY: number,
  accentColor = "#ea580c",
  options?: { sparkCount?: number; radius?: number },
): void {
  if (typeof document === "undefined" || isReducedMotion()) return;
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;

  const color = HEX_OR_RGBA_RE.test(accentColor.trim()) ? accentColor.trim() : "#ea580c";
  const sparkCount = Math.min(10, Math.max(0, options?.sparkCount ?? 6));
  const radius = Math.min(96, Math.max(24, options?.radius ?? 56));

  const host = document.createElement("div");
  host.setAttribute("data-s2e-burst", "true");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `
    position: fixed;
    left: ${Math.round(clientX)}px;
    top: ${Math.round(clientY)}px;
    width: 0;
    height: 0;
    pointer-events: none;
    z-index: 9999;
    contain: layout style;
  `;

  // Expanding outer shockwave ring
  const ring = document.createElement("span");
  ring.style.cssText = `
    position: absolute;
    left: 0;
    top: 0;
    width: ${radius * 2}px;
    height: ${radius * 2}px;
    border-radius: 9999px;
    border: 2px solid ${color};
    box-shadow: 0 0 18px ${color}, inset 0 0 10px ${color};
    transform: translate(-50%, -50%) scale(0.16);
    opacity: 0.92;
    animation: luxShockRing 0.62s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    will-change: transform, opacity;
  `;
  host.appendChild(ring);

  // Soft radial specular flash
  const flash = document.createElement("span");
  flash.style.cssText = `
    position: absolute;
    left: 0;
    top: 0;
    width: ${Math.round(radius * 1.4)}px;
    height: ${Math.round(radius * 1.4)}px;
    border-radius: 9999px;
    background: radial-gradient(circle, rgba(255,255,255,0.85) 0%, ${color} 40%, transparent 72%);
    transform: translate(-50%, -50%) scale(0.2);
    opacity: 0.72;
    animation: luxInnerFlash 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    will-change: transform, opacity;
  `;
  host.appendChild(flash);

  // Micro radial spark particles
  for (let i = 0; i < sparkCount; i++) {
    const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const dist = radius * (0.72 + Math.random() * 0.42);
    const tx = Math.cos(angle) * dist;
    const ty = Math.sin(angle) * dist;
    const size = i % 2 === 0 ? 4.5 : 3.2;

    const spark = document.createElement("span");
    spark.style.cssText = `
      position: absolute;
      left: 0;
      top: 0;
      width: ${size}px;
      height: ${size}px;
      border-radius: 9999px;
      background: ${i % 2 === 0 ? "#ffffff" : color};
      box-shadow: 0 0 8px ${color};
      --sx: ${tx.toFixed(1)}px;
      --sy: ${ty.toFixed(1)}px;
      transform: translate(-50%, -50%) scale(1);
      opacity: 1;
      animation: luxSparkOut 0.56s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      will-change: transform, opacity;
    `;
    host.appendChild(spark);
  }

  document.body.appendChild(host);
  window.setTimeout(() => {
    host.remove();
  }, 680);
}

/** Convenience handler extracting exact pointer coordinates from React mouse/pointer events. */
export function triggerClickBurst(
  event: { clientX: number; clientY: number },
  accentColor = "#ea580c",
  options?: { sparkCount?: number; radius?: number },
): void {
  if (event.clientX === 0 && event.clientY === 0) return;
  spawnClickBurst(event.clientX, event.clientY, accentColor, options);
}
