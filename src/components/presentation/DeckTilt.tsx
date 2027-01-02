import { useRef, type PointerEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { useDeckMotion } from "./deck-motion";

/*
 * Tilts its content toward the mouse pointer. The tilt sits on this wrapper, so whatever is inside
 * keeps its own reveal transform. It does nothing when animations are off, and for touch and pen,
 * so a tap never leaves a card tilted.
 */
export function DeckTilt({
  children,
  className,
  degrees = 7,
}: {
  children: ReactNode;
  className?: string;
  degrees?: number;
}) {
  const deck = useDeckMotion();
  const ref = useRef<HTMLDivElement>(null);

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || !deck.animationsOn || event.pointerType !== "mouse") return;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    el.style.setProperty("--dk-ry", `${(x * degrees).toFixed(2)}deg`);
    el.style.setProperty("--dk-rx", `${(-y * degrees).toFixed(2)}deg`);
  };

  const onPointerLeave = () => {
    ref.current?.style.removeProperty("--dk-rx");
    ref.current?.style.removeProperty("--dk-ry");
  };

  return (
    <div
      ref={ref}
      className={cn("s2e-dk-tilt", className)}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      {children}
    </div>
  );
}
