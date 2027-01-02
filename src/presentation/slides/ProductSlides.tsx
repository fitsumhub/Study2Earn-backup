import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FlaskConical,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Timer,
} from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Tooltip, XAxis, YAxis } from "recharts";

import { AxisLabel, BarValue, DeckChart } from "@/components/presentation/DeckChart";
import { BrowserFrame, SlideHeader, SlideShell } from "@/components/presentation/SlidePrimitives";
import { useDeckLayout } from "@/components/presentation/deck-layout";
import { CountText, revealProps, useDeckMotion } from "@/components/presentation/deck-motion";
import {
  LIBRARY_SUMMARY,
  LIBRARY_TRACKS,
  QUESTION_BANK_COURSES,
  QUESTION_BANK_SUMMARY,
} from "@/presentation/data/presentationContent";
import type { SlideMeta } from "@/presentation/data/slides";
import { cn } from "@/lib/utils";

/* ── Slide 13 — AI Study Workspace ────────────────────────────────────────── */
const AI_STUDY_CAPABILITIES = [
  {
    icon: FileText,
    title: "Multi-format Ingestion + Tesseract OCR",
    desc: "Upload PDF, PPTX, DOCX, EPUB, TXT, or scanned lecture slides extracted cleanly in the browser.",
  },
  {
    icon: BookOpen,
    title: "Digital Textbook Workspace (3 Modes)",
    desc: "Collapsible TOC, Paper/Sepia/Night reading modes, page citations & rendered KaTeX math.",
  },
  {
    icon: Sparkles,
    title: "SRS Flashcards, Quizzes & Cloze Drills",
    desc: "Spaced-repetition cards, rubric MCQs, and server-redacted cloze drills validated pre-save.",
  },
  {
    icon: MessageSquare,
    title: "Streamed Contextual AI Tutor",
    desc: "Real-time chapter Q&A grounded in uploaded materials with source citation verification.",
  },
] as const;

export function AIStudySlide({ meta }: { meta: SlideMeta }) {
  const [tab, setTab] = useState<"reader" | "upload">("reader");
  const deck = useDeckMotion();
  const tabs = [
    { id: "reader", label: "Textbook Reader" },
    { id: "upload", label: "Upload Hub" },
  ] as const;
  const reader = tab === "reader";

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Flagship Feature · AI Study"
        title="Transform Any Lecture Deck Into a Study Workspace"
        subtitle="Browser-side extraction paired with free-first AI routing, output validation, and source citations."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-7">
        {/* Left: Clean Editorial Capability Ledger */}
        <div className="col-span-5 flex min-h-0 flex-col justify-between">
          <ul className="divide-y divide-[#FAF0EE]/10">
            {AI_STUDY_CAPABILITIES.map((c, idx) => (
              <li
                key={c.title}
                {...revealProps(deck, idx + 1)}
                className="flex items-start gap-4 py-3.5 first:pt-1 last:pb-1"
              >
                <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#DBA01E]/25 bg-[#DBA01E]/12 text-[#DBA01E]">
                  <c.icon className="size-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-serif text-[15.5px] font-bold leading-snug text-[#FAF0EE]">
                    {c.title}
                  </h3>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#A49896]">{c.desc}</p>
                </div>
              </li>
            ))}
          </ul>

          <div
            {...revealProps(deck, 4)}
            className="mt-3 flex items-start gap-3 rounded-2xl border border-[#DBA01E]/35 bg-[#DBA01E]/10 p-4 text-[12.5px] leading-snug text-[#FAF0EE]"
          >
            <ShieldAlert className="mt-0.5 size-4.5 shrink-0 text-[#DBA01E]" />
            <div>
              <strong className="text-[#ECD96E]">Honesty Guardrail:</strong> Unverified or offline
              fallback outputs are tagged <em>Needs review</em> and award <strong>0 XP</strong>.
            </div>
          </div>
        </div>

        {/* Right: Segmented UI Switcher + Dark BrowserFrame */}
        <div className="col-span-7 flex min-h-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex rounded-xl border border-[#FAF0EE]/15 bg-[#201311] p-1">
              {tabs.map((t) => {
                const on = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    aria-pressed={on}
                    className={cn(
                      "rounded-lg px-3.5 py-1.5 text-xs font-bold transition",
                      on
                        ? "bg-[#873226] text-[#FAF0EE] shadow-xs"
                        : "text-[#CABEBC] hover:text-[#FAF0EE]",
                    )}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-medium text-[#A49896]">
              Interactive production UI capture
            </span>
          </div>

          <BrowserFrame
            {...(reader
              ? {
                  src: "/presentation/screenshots/ai-study-textbook.webp",
                  width: 1920,
                  height: 1230,
                }
              : { src: "/presentation/screenshots/live-ai-study.webp", width: 1440, height: 900 })}
            alt={
              reader
                ? "Study2Earn AI Study digital textbook reader"
                : "Study2Earn live AI Study upload workspace"
            }
            url="study2earn.vercel.app/ai-study"
            badge={reader ? "Reader View" : "Upload View"}
            theme="dark"
          />
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 14 — Smart Learning Materials ──────────────────────────────────── */
export function LearningMaterialsSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  // The chart mounts when its step is reached, so the bars grow from zero on reveal.
  const chartKey = !deck.animationsOn || deck.step >= 1 ? "shown" : "hidden";

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Digital Library"
        title="43 Cataloged Modules Across 9 Academic Categories"
        subtitle="Live library view (/library) paired with category counts and server-counted reading rewards."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-6">
        <div className="col-span-7 flex min-h-0 items-center">
          <BrowserFrame
            src="/presentation/screenshots/live-library.webp"
            width={1440}
            height={900}
            alt="Study2Earn live digital library page"
            url="study2earn.vercel.app/library"
            badge="Live Library"
            theme="light"
          />
        </div>

        <div className="col-span-5 flex min-h-0 flex-col justify-between gap-3">
          {/* Unified 3-cell hairline ledger */}
          <div className="s2e-stats grid grid-cols-3 divide-x divide-[#ECDCD8] rounded-2xl border border-[#ECDCD8] bg-white py-3 text-center shadow-2xs">
            <div className="px-2">
              <div className="font-serif text-[26px] font-bold leading-none text-[#9E3B2E] s2e-deck-tabular">
                <CountText text={String(LIBRARY_SUMMARY.cataloged)} />
              </div>
              <div className="mt-1 text-[11.5px] font-bold text-[#261715]">Cataloged</div>
              <div className="text-[10px] text-[#695B58]">Total modules</div>
            </div>
            <div className="px-2">
              <div className="font-serif text-[26px] font-bold leading-none text-emerald-700 s2e-deck-tabular">
                <CountText text={String(LIBRARY_SUMMARY.bundledOnline)} />
              </div>
              <div className="mt-1 text-[11.5px] font-bold text-[#261715]">Bundled PDF</div>
              <div className="text-[10px] text-[#695B58]">19 published live</div>
            </div>
            <div className="px-2">
              <div className="font-serif text-[26px] font-bold leading-none text-[#A85D19] s2e-deck-tabular">
                <CountText text="50 XP" />
              </div>
              <div className="mt-1 text-[11.5px] font-bold text-[#261715]">Per 30 min</div>
              <div className="text-[10px] text-[#695B58]">Server-counted</div>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-[#ECDCD8] bg-[#F2E7E3] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-serif text-[13.5px] font-bold text-[#261715]">
                Cataloged Modules by Category
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#9E3B2E]">
                43 total
              </span>
            </div>
            <div {...revealProps(deck, 1)} className="min-h-0 flex-1">
              <DeckChart at={1} ms={900}>
                {(grows) => (
                  <BarChart
                    key={chartKey}
                    data={[...LIBRARY_TRACKS]}
                    layout="vertical"
                    margin={{ left: 4, right: 26, top: 2, bottom: 2 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECDCD8" horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[0, 15]}
                      ticks={[0, 5, 10, 15]}
                      interval={0}
                      tick={<AxisLabel fontSize={10} fill="#695B58" />}
                      allowDecimals={false}
                    />
                    <YAxis
                      dataKey="track"
                      interval={0}
                      type="category"
                      width={92}
                      tick={<AxisLabel fontSize={10.5} fill="#261715" fontWeight={600} />}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 10,
                        border: "1px solid #ECDCD8",
                        backgroundColor: "#FFFFFF",
                        fontSize: 12,
                      }}
                      formatter={(v: number) => [`${v} modules`, "Cataloged"]}
                    />
                    <Bar
                      dataKey="total"
                      radius={[0, 6, 6, 0]}
                      isAnimationActive={grows}
                      animationDuration={900}
                    >
                      {LIBRARY_TRACKS.map((entry) => (
                        <Cell
                          key={entry.track}
                          fill={
                            entry.total >= 8 ? "#9E3B2E" : entry.total >= 4 ? "#0F6973" : "#D4961A"
                          }
                        />
                      ))}
                      <LabelList
                        dataKey="total"
                        content={<BarValue side="right" />}
                        style={{ fontSize: 10.5, fontWeight: 700, fill: "#544542" }}
                      />
                    </Bar>
                  </BarChart>
                )}
              </DeckChart>
            </div>
          </div>

          <p className="border-l-2 border-[#D4961A] bg-amber-50/90 px-3 py-2 text-[11px] leading-snug text-amber-950">
            <strong>Licensing note:</strong> Written MoE permission is recommended before commercial
            distribution of public curriculum modules.
          </p>
        </div>
      </div>
    </SlideShell>
  );
}

/* ── Slide 15 — Examination Preparation ───────────────────────────────────── */
export function ExaminationSlide({ meta }: { meta: SlideMeta }) {
  const deck = useDeckMotion();
  const flow = [
    {
      step: "1",
      label: "Draw Paper",
      desc: "Seeded MCQ draw with answer key stripped",
      icon: FileText,
    },
    {
      step: "2",
      label: "Server Timer",
      desc: "Deadline stored server-side · +20s grace",
      icon: Timer,
    },
    {
      step: "3",
      label: "Autosave",
      desc: "Draft answers persist across reconnects",
      icon: RotateCcw,
    },
    {
      step: "4",
      label: "Server Grade",
      desc: "Graded on server · ≥60% pass & ≥60s min time",
      icon: ClipboardCheck,
    },
    {
      step: "5",
      label: "First-Pass XP",
      desc: "One-time reward credited to XP ledger",
      icon: CheckCircle2,
    },
    {
      step: "6",
      label: "Mistake Drill",
      desc: "Missed questions saved for targeted review",
      icon: FlaskConical,
    },
  ];

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Mock Exams & Question Bank"
        title="7,100 Hand-Written MCQs Across 142 Chapters"
        subtitle="Verified by bank script across 16 freshman & 6 exit-exam programs; 23 chapters live, 119 awaiting expert review."
      />

      <div className="grid min-h-0 flex-1 grid-cols-12 items-stretch gap-6">
        <div className="col-span-7 flex min-h-0 items-center">
          <BrowserFrame
            src="/presentation/screenshots/exams-hub.webp"
            width={1920}
            height={1230}
            alt="Study2Earn Mock Exam Arena screenshot"
            url="study2earn.vercel.app/exams"
            badge="Exam Arena"
            theme="dark"
          />
        </div>

        {/* Right: Connected Vertical Integrity Sequence */}
        <div className="col-span-5 flex flex-col justify-between rounded-2xl border border-[#FAF0EE]/12 bg-[#201311] p-5">
          <div className="relative space-y-2.5">
            <div
              className="absolute bottom-4 left-[15px] top-4 w-px bg-gradient-to-b from-[#DE7A6A]/70 via-[#DE7A6A]/35 to-[#DBA01E]/75"
              aria-hidden="true"
            />
            {flow.map((f, i) => (
              <div
                key={f.step}
                {...revealProps(deck, Math.floor(i / 2) + 1)}
                className="relative flex items-start gap-3.5"
              >
                <span
                  className={cn(
                    "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-[#201311] text-xs font-black text-white s2e-deck-tabular",
                    i >= 4 ? "bg-[#D4961A] text-[#1C0F0C]" : "bg-[#873226]",
                  )}
                >
                  {f.step}
                </span>
                <div className="min-w-0 flex-1 border-b border-[#FAF0EE]/8 pb-2 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-bold text-[#FAF0EE]">{f.label}</span>
                    <f.icon className="size-3.5 shrink-0 text-[#A49896]" />
                  </div>
                  <p className="text-[11.5px] leading-snug text-[#A49896]">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div
            {...revealProps(deck, 4)}
            className="mt-2 rounded-xl border border-[#DBA01E]/25 bg-[#DBA01E]/10 p-3.5"
          >
            <div className="flex items-center justify-between text-xs font-bold text-[#FAF0EE]">
              <span>Model Exams (Practice Mode)</span>
              <span className="rounded bg-[#DBA01E]/20 px-2 py-0.5 text-[10px] font-bold text-[#ECD96E]">
                0 XP
              </span>
            </div>
            <p className="mt-1 text-[11.5px] leading-snug text-[#E4D9D7]">
              7 categories (Natural Sci, Social Sci, Common, Computing, Business, Law, Health) ·{" "}
              <strong>10–200 MCQs</strong> and <strong>10–240 min</strong> timer.
            </p>
          </div>
        </div>
      </div>
    </SlideShell>
  );
}

const MOST_QUESTIONS = Math.max(...QUESTION_BANK_COURSES.map((c) => c.questions));

/** The chart's figures as rows, for portrait screens, where 22 column labels would overlap. */
function CourseRows() {
  return (
    <ul className="s2e-course-rows">
      {QUESTION_BANK_COURSES.map((c) => (
        <li
          key={c.name}
          className="s2e-keep-cols grid grid-cols-[8.4rem_minmax(0,1fr)_2.2rem] items-center gap-2.5 text-[13px]"
        >
          <span className="font-medium text-[#261715]">{c.name}</span>
          <span className="h-2.5 rounded-full bg-[#F2E7E3]">
            <span
              className={cn(
                "block h-full rounded-full",
                c.group === "Exit Exam" ? "bg-[#D4961A]" : "bg-[#9E3B2E]",
              )}
              style={{ width: `${(c.questions / MOST_QUESTIONS) * 100}%` }}
            />
          </span>
          <span className="text-right font-semibold text-[#544542] s2e-deck-tabular">
            <CountText text={String(c.questions)} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ── Optional Standalone Reference: Academic Question Bank ─────────────────── */
export function QuestionBankSlide({ meta }: { meta: SlideMeta }) {
  const [view, setView] = useState<"chart" | "past">("chart");
  const flow = useDeckLayout().mode === "flow";

  return (
    <SlideShell meta={meta}>
      <SlideHeader
        meta={meta}
        eyebrow="Question Bank & Past Papers"
        title="7,100 MCQs Across 142 Chapters"
        subtitle="Structure checked by script; 23 chapters open, 119 awaiting expert review."
        rightSlot={
          <div className="inline-flex rounded-xl border border-[#ECDCD8] bg-white p-1 text-xs shadow-sm">
            <button
              type="button"
              onClick={() => setView("chart")}
              aria-pressed={view === "chart"}
              className={cn(
                "rounded-lg px-3 py-1.5 font-semibold transition",
                view === "chart"
                  ? "bg-[#9E3B2E] text-white"
                  : "text-[#544542] hover:text-[#261715]",
              )}
            >
              MCQ Bank (22)
            </button>
            <button
              type="button"
              onClick={() => setView("past")}
              aria-pressed={view === "past"}
              className={cn(
                "rounded-lg px-3 py-1.5 font-semibold transition",
                view === "past" ? "bg-[#9E3B2E] text-white" : "text-[#544542] hover:text-[#261715]",
              )}
            >
              Past Exam Center
            </button>
          </div>
        }
      />

      <div className="s2e-stats mb-4 grid grid-cols-4 divide-x divide-[#ECDCD8] rounded-2xl border border-[#ECDCD8] bg-white py-3 text-center shadow-2xs">
        <div className="px-3">
          <div className="font-serif text-2xl font-bold text-[#9E3B2E] s2e-deck-tabular">
            <CountText text={QUESTION_BANK_SUMMARY.totalQuestions.toLocaleString()} />
          </div>
          <div className="text-xs font-bold text-[#261715]">Total Curated MCQs</div>
          <div className="text-[10.5px] text-[#695B58]">50 per chapter · 0 failures</div>
        </div>
        <div className="px-3">
          <div className="font-serif text-2xl font-bold text-[#0F6973] s2e-deck-tabular">
            <CountText
              text={`${QUESTION_BANK_SUMMARY.freshmanCourses} / ${QUESTION_BANK_SUMMARY.freshmanChapters} ch`}
            />
          </div>
          <div className="text-xs font-bold text-[#261715]">Freshman Courses</div>
          <div className="text-[10.5px] text-[#695B58]">5,100 MCQs authored</div>
        </div>
        <div className="px-3">
          <div className="font-serif text-2xl font-bold text-[#A85D19] s2e-deck-tabular">
            <CountText
              text={`${QUESTION_BANK_SUMMARY.exitCourses} / ${QUESTION_BANK_SUMMARY.exitChapters} ch`}
            />
          </div>
          <div className="text-xs font-bold text-[#261715]">Exit Exam Programs</div>
          <div className="text-[10.5px] text-[#695B58]">2,000 MCQs (no IT bank yet)</div>
        </div>
        <div className="px-3">
          <div className="font-serif text-2xl font-bold text-[#544542] s2e-deck-tabular">
            <CountText
              text={`${QUESTION_BANK_SUMMARY.openInJan2027Snapshot} / ${QUESTION_BANK_SUMMARY.totalChapters}`}
            />
          </div>
          <div className="text-xs font-bold text-[#261715]">Open Live (Jan 2027)</div>
          <div className="text-[10.5px] text-[#695B58]">119 awaiting review/publish</div>
        </div>
      </div>

      {view === "chart" ? (
        <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-[#ECDCD8] bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold text-[#261715]">
              Questions per Course (All 22 Curated Banks)
            </span>
            <div className="flex items-center gap-3 text-[11px] font-medium text-[#544542]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[#9E3B2E]" /> Freshman (16)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[#D4961A]" /> Exit Exam (6)
              </span>
            </div>
          </div>
          {flow ? (
            <CourseRows />
          ) : (
            <div className="min-h-0 flex-1">
              <DeckChart at={0} ms={1000}>
                {(grows) => (
                  <BarChart
                    data={[...QUESTION_BANK_COURSES]}
                    margin={{ top: 8, right: 8, left: -12, bottom: 38 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECDCD8" vertical={false} />
                    <XAxis
                      dataKey="name"
                      angle={-32}
                      textAnchor="end"
                      interval={0}
                      height={54}
                      tick={<AxisLabel fontSize={10} fill="#544542" fontWeight={500} />}
                    />
                    <YAxis interval={0} tick={<AxisLabel fontSize={10} fill="#695B58" />} />
                    <Tooltip
                      contentStyle={{ borderRadius: 10, border: "1px solid #ECDCD8", fontSize: 12 }}
                      formatter={(v: number, _n, p) => [
                        `${v} MCQs (${p.payload.chapters} chapters)`,
                        p.payload.group,
                      ]}
                    />
                    <Bar
                      dataKey="questions"
                      radius={[5, 5, 0, 0]}
                      isAnimationActive={grows}
                      animationDuration={1000}
                    >
                      {QUESTION_BANK_COURSES.map((c) => (
                        <Cell key={c.name} fill={c.group === "Exit Exam" ? "#D4961A" : "#9E3B2E"} />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </DeckChart>
            </div>
          )}
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-12 gap-5">
          <div className="col-span-7 min-h-0">
            <BrowserFrame
              src="/presentation/screenshots/live-past-exams.webp"
              width={1440}
              height={900}
              alt="Study2Earn live Past Exam Center"
              url="study2earn.vercel.app/past-exams"
              badge="Screenshot"
              theme="light"
            />
          </div>
          <div className="col-span-5 flex flex-col justify-center rounded-2xl border border-[#ECDCD8] bg-white p-5 shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#9E3B2E]">
              Verified Status
            </div>
            <h3 className="mt-1 font-serif text-lg font-bold text-[#261715]">
              Past Exam Center is live — archive empty
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-[#544542]">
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
