import { TOTAL_SLIDES } from "@/presentation/data/slides";

export function SlideProgress({
  currentIndex,
  onSelect,
}: {
  currentIndex: number;
  onSelect: (index: number) => void;
}) {
  const pct = ((currentIndex + 1) / TOTAL_SLIDES) * 100;
  return (
    <div
      className="s2e-deck-chrome relative h-1.5 w-full cursor-pointer bg-white/10 transition-all hover:h-2"
      role="progressbar"
      aria-label="Presentation progress"
      aria-valuemin={1}
      aria-valuemax={TOTAL_SLIDES}
      aria-valuenow={currentIndex + 1}
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        const target = Math.min(TOTAL_SLIDES - 1, Math.floor(ratio * TOTAL_SLIDES));
        onSelect(target);
      }}
      title="Click to jump to a slide"
    >
      <div
        className="h-full bg-gradient-to-r from-[#155EEF] via-[#3B82F6] to-[#FF8A00] transition-all duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
