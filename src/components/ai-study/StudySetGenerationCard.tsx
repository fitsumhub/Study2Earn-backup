import { CheckCircle2, FileText, Loader2, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { useMemo } from "react";
import { cn } from "@/lib/utils";

export interface StudySetGenerationCardProps {
  step: number;
  pct: number;
  filename?: string;
  sourceType?: string;
  slideCount?: number;
  targetCards?: number;
  minCards?: number;
  detailMessage?: string;
  engineName?: string;
  error?: string | null;
  className?: string;
}

export function StudySetGenerationCard({
  step = 2,
  pct = 55,
  filename = "HCI_Group8_Jimma_University_Presentation.pdf",
  sourceType = "DOCUMENT",
  slideCount = 19,
  targetCards = 29,
  minCards = 10,
  detailMessage,
  engineName = "Google Gemini Engine",
  error,
  className,
}: StudySetGenerationCardProps) {
  // Clamped progress percentage
  const clampedPct = Math.max(0, Math.min(100, Math.round(pct)));

  // Pipeline stages corresponding to the pro generation workflow
  const stages = useMemo(
    () => [
      {
        id: 1,
        title: "Document Ingestion & OCR Text Parsing",
      },
      {
        id: 2,
        title: "Gemini Semantic Concept Extraction",
      },
      {
        id: 3,
        title: "Formulating 3D Flashcards & Practice Quizzes",
      },
      {
        id: 4,
        title: "Synthesizing Executive Summary & Audio Brief",
      },
    ],
    [],
  );

  // Dynamic status text matching the screenshot
  const computedDetail =
    detailMessage ||
    (clampedPct < 30
      ? `Parsing & ingesting document (${slideCount} slides • extracting concepts)...`
      : clampedPct < 75
        ? `Formulating study set (${slideCount} slides • target ${targetCards} cards, min ${minCards})...`
        : `Finalizing interactive 3D flashcards, quizzes & executive summary...`);

  return (
    <div
      className={cn(
        "relative w-full max-w-lg mx-auto rounded-3xl sm:rounded-[36px] border border-slate-800/90 bg-[#0A0F1D] text-white p-6 sm:p-8 shadow-2xl shadow-indigo-950/70 overflow-hidden ring-1 ring-cyan-500/20 animate-in fade-in-0 zoom-in-95 duration-300",
        className,
      )}
    >
      {/* Radiant Top Glow & Ambient Radial Highlights */}
      <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 size-72 rounded-full bg-gradient-to-b from-indigo-500/25 via-purple-600/15 to-transparent blur-3xl" />
      <div className="pointer-events-none absolute top-0 inset-x-10 h-px bg-gradient-to-r from-transparent via-cyan-400/90 to-transparent" />

      {/* ─── Top Concentric Orbital Icon ─────────────────────────────── */}
      <div className="relative mb-6 flex flex-col items-center justify-center">
        <div className="relative size-24 flex items-center justify-center">
          {/* Orbital Outer Dashed Ring */}
          <div className="absolute inset-0 rounded-full border border-dashed border-indigo-400/30 animate-spin [animation-duration:18s]" />
          {/* Counter-rotating Middle Ring with cyan satellite dot */}
          <div className="absolute inset-2 rounded-full border border-cyan-400/20 animate-spin [animation-duration:10s] [animation-direction:reverse]">
            <span className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 size-2.5 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400" />
          </div>

          {/* Central Glow Squircle */}
          <div className="relative flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-600 to-blue-600 shadow-xl shadow-indigo-500/30 ring-2 ring-white/20">
            {/* Sparkle Vector glyph matching the uploaded aesthetic */}
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-8 text-amber-300 drop-shadow-sm"
            >
              <path
                d="M12 3v3m0 12v3M3 12h3m12 0h3M5.636 5.636l2.122 2.122m8.485 8.485l2.122 2.122M5.636 18.364l2.122-2.122m8.485-8.485l2.122-2.122"
                opacity="0.3"
              />
              <path
                d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z"
                fill="url(#sparkle-grad)"
                stroke="#FDE047"
                strokeWidth="1.2"
              />
              <defs>
                <linearGradient
                  id="sparkle-grad"
                  x1="3"
                  y1="2"
                  x2="21"
                  y2="20"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop stopColor="#FDE047" />
                  <stop offset="0.5" stopColor="#C084FC" />
                  <stop offset="1" stopColor="#38BDF8" />
                </linearGradient>
              </defs>
            </svg>

            {/* Glowing Corner Live Dot */}
            <span className="absolute -bottom-1 -right-1 size-3 rounded-full bg-cyan-400 border-2 border-[#0A0F1D] shadow-sm shadow-cyan-400 animate-pulse" />
          </div>
        </div>

        {/* Engine Status Pill */}
        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-950/40 px-3.5 py-1 shadow-xs backdrop-blur-xs">
          <span className="relative flex size-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full size-2 bg-emerald-400" />
          </span>
          <span className="flex items-center gap-1 text-xs font-bold text-emerald-400">
            <Zap className="size-3 fill-emerald-400" />
            {engineName}
          </span>
          <span className="rounded-full bg-emerald-500/15 border border-emerald-500/20 px-2 py-0.2 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
            Multimodal AI
          </span>
        </div>

        {/* Primary Heading */}
        <h2 className="mt-3 font-serif text-2xl sm:text-3xl font-bold tracking-tight text-white text-center">
          Generating AI Study Set
        </h2>

        {/* Source File Pill Tag */}
        {filename && (
          <div className="mt-3.5 flex items-center justify-between gap-3 rounded-full border border-slate-800 bg-slate-900/80 px-4 py-1.5 text-xs text-slate-300 shadow-xs max-w-sm w-full mx-auto backdrop-blur-xs">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="size-4 text-rose-400 shrink-0" />
              <span className="font-mono text-[11px] truncate">{filename}</span>
            </div>
            <span className="rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider bg-slate-800 text-slate-400 border border-slate-700/60 shrink-0">
              {sourceType}
            </span>
          </div>
        )}
      </div>

      {/* ─── Multi-Stage Pipeline List ────────────────────────────────── */}
      <div className="my-6 rounded-2xl border border-slate-800/90 bg-slate-900/50 p-3 sm:p-4 space-y-2.5 backdrop-blur-xs">
        {stages.map((stage) => {
          // Status determination:
          // step 0 or 1: stage 1 active
          // step 2: stage 1 done, stage 2 active
          // step 3: stage 1 & 2 done, stage 3 active
          // step 4: stage 1, 2, 3 done, stage 4 active
          // step 5+: all done
          const isDone = step > stage.id;
          const isCurrent = step === stage.id || (step === 0 && stage.id === 1);
          const isQueued = !isDone && !isCurrent;

          return (
            <div
              key={stage.id}
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border p-3 text-xs font-medium transition-all duration-300",
                isDone && "border-emerald-500/30 bg-emerald-950/20 text-emerald-300 shadow-xs",
                isCurrent &&
                  "border-cyan-500/40 bg-cyan-950/25 text-cyan-200 shadow-sm shadow-cyan-950/40 ring-1 ring-cyan-500/20",
                isQueued && "border-slate-800/60 bg-slate-900/20 text-slate-500 opacity-60",
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {isDone ? (
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
                ) : isCurrent ? (
                  <Loader2 className="size-4 shrink-0 animate-spin text-cyan-400" />
                ) : (
                  <div className="size-4 shrink-0 rounded-full border border-slate-700 grid place-items-center text-[10px] text-slate-500 font-mono">
                    {stage.id}
                  </div>
                )}
                <span className="truncate">{stage.title}</span>
              </div>

              <div className="shrink-0 text-right">
                {isDone ? (
                  <span className="text-[11px] font-bold text-emerald-400">✓ Done</span>
                ) : isCurrent ? (
                  <span className="text-[11px] font-semibold text-cyan-400 animate-pulse">
                    Processing...
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-600 uppercase font-mono tracking-wider">
                    Queued
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ─── Bottom Live Progress HUD ─────────────────────────────────── */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 text-slate-300 font-medium truncate">
            <span className="size-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="truncate">{computedDetail}</span>
          </span>
          <span className="font-mono font-extrabold text-emerald-400 text-sm shrink-0 ml-2">
            {clampedPct}%
          </span>
        </div>

        {/* Gradient Progress Bar */}
        <div className="h-2 w-full rounded-full bg-slate-800/90 overflow-hidden relative border border-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400 transition-all duration-500 shadow-sm shadow-cyan-500/40"
            style={{ width: `${clampedPct}%` }}
          />
        </div>
      </div>

      {/* Optional Error Alert */}
      {error && (
        <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-300 flex items-center gap-2">
          <span className="size-2 rounded-full bg-rose-500" />
          <span className="flex-1">{error}</span>
        </div>
      )}

      {/* ─── Footer Institutional Verification Row ────────────────────── */}
      <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5 text-slate-400">
          <ShieldCheck className="size-3.5 text-emerald-400" />
          MoE Ethiopian University Aligned
        </span>
        <span className="text-slate-500 font-medium flex items-center gap-1">
          <Sparkles className="size-3 text-indigo-400" />
          Instant AI Generation
        </span>
      </div>
    </div>
  );
}
