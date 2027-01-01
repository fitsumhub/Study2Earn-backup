import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FlaskConical,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Timer,
} from "lucide-react";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  BrowserFrame,
  MetricTile,
  SlideHeader,
  SlideShell,
} from "@/components/presentation/SlidePrimitives";
import {
  LIBRARY_SUMMARY,
  LIBRARY_TRACKS,
  QUESTION_BANK_COURSES,
  QUESTION_BANK_SUMMARY,
} from "@/presentation/data/presentationContent";
import type { SlideMeta } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";

/* ── Slide 07 — AI Study Workspace ────────────────────────────────────────── */
export function AIStudySlide({ meta }: { meta: SlideMeta }) {
  const [tab, setTab] = useState<"reader" | "upload">("reader");

  const capabilities = [
    {
      icon: FileText,
      title: "Multi-Format + OCR",
      desc: "PDF, PPTX, DOCX, EPUB, TXT & scanned pages via Tesseract.js",
    },
    {
      icon: BookOpen,
      title: "Digital Textbook UI",
      desc: "Collapsible TOC, page citations, KaTeX math & Paper/Sepia/Night modes",
    },
    {
      icon: Sparkles,
      title: "Flashcards & Quizzes",
      desc: "SRS flashcards, MCQs, written rubrics & server-redacted cloze drills",
    },
    {
      icon: MessageSquare,
      title: "Contextual AI Tutor",
      desc: "Ask chapter questions with streaming replies & source checks",
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Flagship Feature · AI Study"
        title="Transform Any Lecture Deck Into a Study Workspace"
        subtitle="Real screenshots of the Digital Textbook Reader and live upload workspace at /ai-study."
        rightSlot={
          <div className="inline-flex rounded-xl border border-white/15 bg-[#111827] p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab("reader")}
              className={cn(
                "rounded-lg px-3 py-1.5 font-semibold transition",
                tab === "reader" ? "bg-[#155EEF] text-white" : "text-[#94A3B8] hover:text-white",
              )}
            >
              Textbook Reader
            </button>
            <button
              type="button"
              onClick={() => setTab("upload")}
              className={cn(
                "rounded-lg px-3 py-1.5 font-semibold transition",
                tab === "upload" ? "bg-[#155EEF] text-white" : "text-[#94A3B8] hover:text-white",
              )}
            >
              Upload Hub (Live)
            </button>
          </div>
        }
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-5">
        <div className="col-span-8 min-h-0">
          <BrowserFrame
            src={
              tab === "reader"
                ? "/presentation/screenshots/ai-study-textbook.webp"
                : "/presentation/screenshots/live-ai-study.webp"
            }
            alt={
              tab === "reader"
                ? "Study2Earn AI Study Digital Textbook Reader"
                : "Study2Earn live AI Study upload workspace"
            }
            url="study2earn.vercel.app/ai-study"
            badge={tab === "reader" ? "Repo Screenshot" : "Live Capture"}
            theme="dark"
            className="h-full w-full"
          />
        </div>

        <div className="col-span-4 flex flex-col justify-between gap-2.5">
          {capabilities.map((c) => (
            <div
              key={c.title}
              className="rounded-xl border border-white/10 bg-[#111827]/90 p-3.5 transition hover:border-[#155EEF]/50"
            >
              <div className="flex items-center gap-2.5">
                <div className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#155EEF]/20 text-[#4D8EFF]">
                  <c.icon className="size-4" />
                </div>
                <h3 className="text-[14px] font-bold text-white">{c.title}</h3>
              </div>
              <p className="mt-1.5 text-[12px] leading-snug text-[#94A3B8]">{c.desc}</p>
            </div>
          ))}

          <div className="rounded-xl border border-[#FF8A00]/35 bg-[#FF8A00]/10 px-3.5 py-2.5 text-[11.5px] leading-snug text-orange-100">
            <strong className="text-[#FF8A00]">Honesty Guard:</strong> Unverified or offline
            fallback outputs carry a <em>Needs review</em> label and award <strong>0 XP</strong>.
            Saving sets requires sign-in and a configured AI key.
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 08 — Smart Learning Materials ──────────────────────────────────── */
export function LearningMaterialsSlide({ meta }: { meta: SlideMeta }) {
  return (
    <SlideShell meta={meta} bgClassName="bg-[#FFFFFF] s2e-deck-grid-light">
      <SlideHeader
        meta={meta}
        eyebrow="Digital Library"
        title="Organized University Courseware Across 9 Tracks"
        subtitle="Real /library capture paired with exact catalog counts from mock-data.ts."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 gap-5">
        <div className="col-span-7 min-h-0">
          <BrowserFrame
            src="/presentation/screenshots/live-library.webp"
            alt="Study2Earn live digital library page"
            url="study2earn.vercel.app/library"
            badge="Live Capture"
            theme="light"
            className="h-full w-full"
          />
        </div>

        <div className="col-span-5 flex min-h-0 flex-col justify-between gap-3">
          <div className="grid grid-cols-3 gap-2.5">
            <MetricTile
              value={String(LIBRARY_SUMMARY.cataloged)}
              label="Cataloged"
              sub="Total modules"
              accent="blue"
              theme="light"
              className="p-3"
            />
            <MetricTile
              value={String(LIBRARY_SUMMARY.bundledOnline)}
              label="Available"
              sub="Bundled online"
              accent="emerald"
              theme="light"
              className="p-3"
            />
            <MetricTile
              value="50 XP"
              label="Per 30 min"
              sub="Server-counted"
              accent="orange"
              theme="light"
              className="p-3"
            />
          </div>

          <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-[#080D1D]">Cataloged Modules by Track</span>
              <span className="text-[10px] font-medium text-slate-500">Total: 43</span>
            </div>
            <div className="min-h-0 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[...LIBRARY_TRACKS]}
                  layout="vertical"
                  margin={{ left: 6, right: 16, top: 2, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 10, fill: "#64748B" }}
                    allowDecimals={false}
                  />
                  <YAxis
                    dataKey="track"
                    type="category"
                    width={78}
                    tick={{ fontSize: 10, fill: "#0F172A", fontWeight: 600 }}
                  />
                  <Tooltip
                    contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0", fontSize: 12 }}
                    formatter={(v: number) => [`${v} modules`, "Cataloged"]}
                  />
                  <Bar dataKey="total" radius={[0, 6, 6, 0]}>
                    {LIBRARY_TRACKS.map((entry, idx) => (
                      <Cell
                        key={entry.track}
                        fill={idx < 4 ? "#155EEF" : idx < 6 ? "#3B82F6" : "#FF8A00"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-900">
            <strong>Transparency:</strong> Commercial volumes are excluded from public builds via{" "}
            <code className="font-mono">.vercelignore</code>. Written MoE permission is recommended
            prior to commercial operation.
          </p>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 09 — Examination Preparation ───────────────────────────────────── */
export function ExaminationSlide({ meta }: { meta: SlideMeta }) {
  const flow = [
    { step: "1", label: "Draw Paper", desc: "Seeded MCQ paper, answers stripped", icon: FileText },
    { step: "2", label: "Server Timer", desc: "Deadline stored · +20s grace", icon: Timer },
    { step: "3", label: "Autosave", desc: "Resumable if student disconnects", icon: RotateCcw },
    {
      step: "4",
      label: "Server Grade",
      desc: "≥60% pass · ≥60s min duration",
      icon: ClipboardCheck,
    },
    { step: "5", label: "First-Pass XP", desc: "One-time reward per chapter", icon: CheckCircle2 },
    {
      step: "6",
      label: "Mistake Drill",
      desc: "Missed items saved for review",
      icon: FlaskConical,
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Assessment Engine"
        title="Timed, Deterministic & Server-Graded Mock Exams"
        subtitle="Simulating real exam conditions across freshman courses, 6 exit-exam programs, and 7 model categories."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-5">
        <div className="col-span-7 min-h-0">
          <BrowserFrame
            src="/presentation/screenshots/exams-hub.webp"
            alt="Study2Earn Mock Exam Arena screenshot"
            url="study2earn.vercel.app/exams"
            badge="Repo Screenshot"
            theme="dark"
            className="h-full w-full"
          />
        </div>

        <div className="col-span-5 flex flex-col justify-between">
          <div className="grid grid-cols-2 gap-2.5">
            {flow.map((f, i) => (
              <div key={f.step} className="rounded-xl border border-white/10 bg-[#111827]/90 p-3.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-md text-[11px] font-black text-white",
                      i >= 4 ? "bg-[#FF8A00]" : "bg-[#155EEF]",
                    )}
                  >
                    {f.step}
                  </span>
                  <f.icon className="size-4 text-[#94A3B8]" />
                </div>
                <div className="text-[13.5px] font-bold text-white">{f.label}</div>
                <div className="mt-0.5 text-[11px] leading-snug text-[#94A3B8]">{f.desc}</div>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-xl border border-white/10 bg-[#111827]/90 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-white">
              <span>Model Exams (Practice Only)</span>
              <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-[#FF8A00]">
                0 XP
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-[#94A3B8]">
              7 categories (Natural Sci, Social Sci, Common, Computing, Business, Law, Health) ·
              configurable <strong>10–200 MCQs</strong> and <strong>10–240 min</strong>.
            </p>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 10 — Academic Content & Question Bank ──────────────────────────── */
export function QuestionBankSlide({ meta }: { meta: SlideMeta }) {
  const [view, setView] = useState<"chart" | "past">("chart");

  return (
    <SlideShell meta={meta} bgClassName="bg-[#F8FAFC] s2e-deck-grid-light">
      <SlideHeader
        meta={meta}
        eyebrow="Question Bank & Past Papers"
        title="7,100 Curated MCQs Validated With Zero Errors"
        subtitle="Verified directly via scripts/validate-exam-banks.mjs — 50 questions per chapter, balanced A/B/C/D."
        rightSlot={
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs shadow-sm">
            <button
              type="button"
              onClick={() => setView("chart")}
              className={cn(
                "rounded-lg px-3 py-1.5 font-semibold transition",
                view === "chart"
                  ? "bg-[#155EEF] text-white"
                  : "text-slate-600 hover:text-[#080D1D]",
              )}
            >
              MCQ Bank (22)
            </button>
            <button
              type="button"
              onClick={() => setView("past")}
              className={cn(
                "rounded-lg px-3 py-1.5 font-semibold transition",
                view === "past" ? "bg-[#155EEF] text-white" : "text-slate-600 hover:text-[#080D1D]",
              )}
            >
              Past Exam Center
            </button>
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-4 gap-3">
        <MetricTile
          value={QUESTION_BANK_SUMMARY.totalQuestions.toLocaleString()}
          label="Total Curated MCQs"
          sub="50 per chapter · 0 failures"
          accent="blue"
          theme="light"
          className="p-3.5"
        />
        <MetricTile
          value={`${QUESTION_BANK_SUMMARY.freshmanCourses} / ${QUESTION_BANK_SUMMARY.freshmanChapters} ch`}
          label="Freshman Courses"
          sub="5,100 MCQs authored"
          accent="blue"
          theme="light"
          className="p-3.5"
        />
        <MetricTile
          value={`${QUESTION_BANK_SUMMARY.exitCourses} / ${QUESTION_BANK_SUMMARY.exitChapters} ch`}
          label="Exit Exam Programs"
          sub="2,000 MCQs (no IT bank yet)"
          accent="orange"
          theme="light"
          className="p-3.5"
        />
        <MetricTile
          value={`${QUESTION_BANK_SUMMARY.openInJan2027Snapshot} / ${QUESTION_BANK_SUMMARY.totalChapters}`}
          label="Open Live (Jan 2027)"
          sub="119 awaiting review/publish"
          accent="slate"
          theme="light"
          className="p-3.5"
        />
      </div>

      {view === "chart" ? (
        <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold text-[#080D1D]">
              Questions per Course (All 22 Curated Banks)
            </span>
            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[#155EEF]" /> Freshman (16)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[#FF8A00]" /> Exit Exam (6)
              </span>
            </div>
          </div>
          <div className="min-h-0 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[...QUESTION_BANK_COURSES]}
                margin={{ top: 6, right: 8, left: -12, bottom: 38 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  angle={-32}
                  textAnchor="end"
                  interval={0}
                  height={54}
                  tick={{ fontSize: 10, fill: "#334155", fontWeight: 500 }}
                />
                <YAxis tick={{ fontSize: 10, fill: "#64748B" }} />
                <Tooltip
                  contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0", fontSize: 12 }}
                  formatter={(v: number, _n, p) => [
                    `${v} MCQs (${p.payload.chapters} chapters)`,
                    p.payload.group,
                  ]}
                />
                <Bar dataKey="questions" radius={[5, 5, 0, 0]}>
                  {QUESTION_BANK_COURSES.map((c) => (
                    <Cell key={c.name} fill={c.group === "Exit Exam" ? "#FF8A00" : "#155EEF"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-12 gap-5">
          <div className="col-span-8 min-h-0">
            <BrowserFrame
              src="/presentation/screenshots/live-past-exams.webp"
              alt="Study2Earn live Past Exam Center"
              url="study2earn.vercel.app/past-exams"
              badge="Live Capture"
              theme="light"
              className="h-full w-full"
            />
          </div>
          <div className="col-span-4 flex flex-col justify-center rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF8A00]">
              Verified Status
            </div>
            <h3 className="mt-1 text-lg font-bold text-[#080D1D]">
              Past Exam Center is live — archive empty
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
              Students can submit photos, PDFs, or pasted text of real university papers, and staff
              review every submission before publishing.
            </p>
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[12px] text-amber-900">
              At capture time: <strong>0 verified papers published</strong>. Collection from
              students &amp; departments is a planned priority.
            </div>
          </div>
        </div>
      )}
    </SlideShell>
  );
}
