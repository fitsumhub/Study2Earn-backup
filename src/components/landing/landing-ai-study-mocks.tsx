import { Check, Copy, FileText, Pause, Play, RotateCcw, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { AiStudyMocks } from "@/content/landingContent";
import { cn } from "@/lib/utils";

import { useLandingText, usePrefersReducedMotion } from "./landing-hooks";
import { tileClass } from "./landing-styles";

type MockProps<K extends keyof AiStudyMocks> = { m: AiStudyMocks[K] };

/** Upload: clickable file-type chips and a replayable 3-step processing animation. */
export function UploadMock({ m }: MockProps<"upload">) {
  const t = useLandingText();
  const [fileType, setFileType] = useState(m.fileTypes[0]);
  const [progress, setProgress] = useState(100);
  const [running, setRunning] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  const replay = (nextType?: string) => {
    if (nextType) setFileType(nextType);
    if (timerRef.current) window.clearInterval(timerRef.current);
    setRunning(true);
    setProgress(8);
    timerRef.current = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          timerRef.current = null;
          setRunning(false);
          return 100;
        }
        return Math.min(100, prev + 16);
      });
    }, 180);
  };

  const activeStep = progress >= 100 ? 2 : progress >= 50 ? 1 : 0;
  const displayName = t(m.fileName).replace(/\.pdf$/i, `.${fileType.toLowerCase()}`);

  return (
    <div className="s2e-3d grid gap-5 md:grid-cols-2 md:items-center">
      <div className={cn(tileClass, "s2e-depth-2 p-4")}>
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-300">
            <FileText aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm leading-snug font-semibold break-words text-foreground">
              {displayName}
            </p>
            <p className="text-xs text-muted-foreground">{t(m.fileMeta)}</p>
          </div>
        </div>
        <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <Check aria-hidden="true" className="size-3.5" />
            {running ? t(m.uploading) : t(m.status)}
          </p>
          <button
            type="button"
            onClick={() => replay()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground transition hover:border-primary/40 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <RotateCcw aria-hidden="true" className="size-3" />
            {t(m.simulateBtn)}
          </button>
        </div>
      </div>

      <div>
        <ol className="space-y-2.5">
          {m.steps.map((step, index) => {
            const done = !running || index < activeStep || progress >= 100;
            const current = running && index === activeStep && progress < 100;
            return (
              <li
                key={index}
                className={cn(
                  "flex items-center gap-3 text-sm transition-opacity",
                  done || current ? "text-foreground/95" : "text-muted-foreground/70",
                )}
              >
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors",
                    done && index === m.steps.length - 1
                      ? "bg-emerald-500 text-white"
                      : done || current
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {done && index < m.steps.length - 1 ? <Check className="size-3.5" /> : index + 1}
                </span>
                {t(step)}
              </li>
            );
          })}
        </ol>
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {m.fileTypes.map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={fileType === type}
              onClick={() => replay(type)}
              className={cn(
                "cursor-pointer rounded-full border px-2.5 py-1 font-mono text-[10px] font-bold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                fileType === type
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-background/80 text-muted-foreground hover:text-foreground",
              )}
            >
              {type}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Smart Notes: summary points, copyable key formulas, and an expandable worked example. */
export function NotesMock({ m }: MockProps<"notes">) {
  const t = useLandingText();
  const [copiedFormula, setCopiedFormula] = useState<string | null>(null);
  const [showExample, setShowExample] = useState(false);

  const copyFormula = (formula: string) => {
    setCopiedFormula(formula);
    try {
      void navigator.clipboard?.writeText(formula);
    } catch {
      /* ignore clipboard restrictions */
    }
    window.setTimeout(() => {
      setCopiedFormula((cur) => (cur === formula ? null : cur));
    }, 1500);
  };

  return (
    <div className="s2e-3d grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,210px)] md:items-start">
      <div>
        <p className="font-serif text-xl leading-snug font-semibold text-foreground sm:text-2xl">
          {t(m.chapter)}
        </p>
        <ul className="mt-2.5 space-y-1.5">
          {m.points.map((point, index) => (
            <li key={index} className="flex gap-2.5 text-sm leading-relaxed text-foreground/90">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
              {t(point)}
            </li>
          ))}
        </ul>
        <div className={cn(tileClass, "mt-3 p-3")}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              {t(m.termTitle)}
            </p>
            <button
              type="button"
              aria-expanded={showExample}
              onClick={() => setShowExample((v) => !v)}
              className="cursor-pointer text-[11px] font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {showExample ? t(m.hideExample) : t(m.showExample)}
            </button>
          </div>
          <p className="mt-1 text-sm text-foreground">
            <span className="font-semibold">{t(m.term)}:</span> {t(m.termBody)}
          </p>
          {showExample ? (
            <p className="mt-1.5 border-t border-border/60 pt-1.5 text-xs text-muted-foreground">
              {t(m.example)}
            </p>
          ) : null}
        </div>
      </div>

      <div className={cn(tileClass, "s2e-depth-2 p-3.5")}>
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t(m.formulasTitle)}
        </p>
        <ul className="mt-2.5 space-y-1.5">
          {m.formulas.map((formula) => {
            const copied = copiedFormula === formula;
            return (
              <li key={formula}>
                <button
                  type="button"
                  onClick={() => copyFormula(formula)}
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 font-mono text-sm transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    copied
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-transparent bg-background/80 text-foreground hover:border-primary/40",
                  )}
                >
                  <span className="truncate">{formula}</span>
                  {copied ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 font-sans text-[10px] font-bold">
                      <Check className="size-3" />
                      {t(m.copied)}
                    </span>
                  ) : (
                    <Copy aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Flashcards: 3D flip cards plus live Leitner box sorting ("Again" / "Got it"). */
export function FlashcardMock({ m }: MockProps<"flashcards">) {
  const t = useLandingText();
  const initialCounts = m.boxes.map((box) => Number(box.count));
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [counts, setCounts] = useState<number[]>(initialCounts);
  const [due, setDue] = useState(Number(m.dueCount));
  const [done, setDone] = useState(false);

  const card = m.cards[cardIndex];

  const rate = (knew: boolean) => {
    setCounts((prev) => {
      const next = [...prev];
      if (knew && next.length >= 3) {
        next[0] = Math.max(0, next[0] - 1);
        next[2] = next[2] + 1;
      } else if (!knew && next.length >= 2) {
        next[1] = Math.max(0, next[1] - 1);
        next[0] = next[0] + 1;
      }
      return next;
    });
    if (knew) setDue((d) => Math.max(0, d - 1));
    setFlipped(false);
    if (cardIndex + 1 < m.cards.length) {
      setCardIndex((i) => i + 1);
    } else {
      setDone(true);
    }
  };

  const reset = () => {
    setCardIndex(0);
    setFlipped(false);
    setCounts(initialCounts);
    setDue(Number(m.dueCount));
    setDone(false);
  };

  return (
    <div className="s2e-3d grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,200px)] md:items-start">
      <div>
        <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>{t(m.deck)}</span>
          <span className="tabular-nums">
            {done ? `${m.cards.length}/${m.cards.length}` : `${cardIndex + 1}/${m.cards.length}`}
          </span>
        </div>

        {done ? (
          <div className="mt-2.5 flex h-44 flex-col items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-5 text-center">
            <span className="grid size-10 place-items-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              <Check className="size-5" />
            </span>
            <p className="mt-2 font-serif text-lg font-semibold text-foreground">{t(m.allDone)}</p>
            <button
              type="button"
              onClick={reset}
              className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm transition hover:brightness-110"
            >
              <RotateCcw className="size-3.5" />
              {t(m.reset)}
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              aria-pressed={flipped}
              onClick={() => setFlipped((value) => !value)}
              className="group relative mt-2 block h-36 w-full cursor-pointer rounded-2xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span data-flipped={flipped} className="s2e-flip absolute inset-0 block">
                <span className="s2e-face absolute inset-0 flex flex-col items-center justify-center rounded-2xl border border-border/70 bg-background p-4 text-center shadow-lg">
                  <span className="font-serif text-xl font-semibold text-foreground sm:text-2xl">
                    {t(card.front)}
                  </span>
                  <span className="mt-2 text-xs font-semibold text-primary">{t(m.flip)}</span>
                </span>
                <span className="s2e-face s2e-face-back absolute inset-0 flex items-center justify-center rounded-2xl border border-primary/30 bg-card p-4 text-center shadow-lg">
                  <span className="text-sm leading-relaxed text-foreground">{t(card.back)}</span>
                </span>
              </span>
            </button>
            <div className="mt-2.5 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => rate(false)}
                className="flex-1 cursor-pointer rounded-full border border-rose-500/35 bg-rose-500/8 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/15 dark:text-rose-300"
              >
                {t(m.again)}
              </button>
              <button
                type="button"
                onClick={() => rate(true)}
                className="flex-1 cursor-pointer rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                {t(m.gotIt)}
              </button>
            </div>
          </>
        )}
      </div>

      <div className={cn(tileClass, "s2e-depth-1 p-3.5")}>
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t(m.boxesTitle)}
        </p>
        <ul className="mt-2.5 space-y-1.5">
          {m.boxes.map((box, index) => (
            <li
              key={index}
              className="flex items-center justify-between rounded-xl bg-background/80 px-3 py-1.5 text-sm"
            >
              <span className="text-foreground">{t(box.label)}</span>
              <span className="font-semibold text-primary tabular-nums">{counts[index]}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-foreground">
          <span className="font-serif text-2xl font-semibold text-primary tabular-nums">{due}</span>{" "}
          {t(m.due)}
        </p>
      </div>
    </div>
  );
}

/** Practice quiz: two playable questions with explanation, next button, and retry. */
export function QuizMock({ m }: MockProps<"quiz">) {
  const t = useLandingText();
  const [qIndex, setQIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const current = m.questions[qIndex];
  const answered = picked !== null;
  const correct = picked === current.correctIndex;
  const hasNext = qIndex + 1 < m.questions.length;

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground tabular-nums">
          {t(m.counter)
            .replace("{current}", String(qIndex + 1))
            .replace("{total}", String(m.questions.length))}
        </p>
        {answered ? (
          <button
            type="button"
            onClick={() => {
              setQIndex(hasNext ? qIndex + 1 : 0);
              setPicked(null);
            }}
            className="cursor-pointer rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-semibold text-primary transition hover:border-primary/40"
          >
            {hasNext ? t(m.nextQuestion) : t(m.retry)}
          </button>
        ) : null}
      </div>
      <p className="mt-2 font-serif text-xl leading-snug font-semibold text-foreground sm:text-2xl">
        {t(current.question)}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {current.options.map((option, index) => {
          const isAnswer = index === current.correctIndex;
          const isChosen = picked === index;
          return (
            <button
              key={index}
              type="button"
              disabled={answered}
              onClick={() => setPicked(index)}
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition disabled:cursor-default",
                !answered &&
                  "cursor-pointer border-border/70 bg-background/80 text-foreground hover:border-primary/50",
                answered && isAnswer && "border-emerald-500/60 bg-emerald-500/10 text-foreground",
                answered &&
                  isChosen &&
                  !isAnswer &&
                  "border-rose-500/60 bg-rose-500/10 text-foreground",
                answered &&
                  !isChosen &&
                  !isAnswer &&
                  "border-border/50 bg-background/50 text-muted-foreground",
              )}
            >
              <span>{t(option)}</span>
              {answered && isAnswer ? (
                <Check
                  aria-hidden="true"
                  className="size-4 shrink-0 text-emerald-600 dark:text-emerald-300"
                />
              ) : null}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="mt-3 min-h-11 text-sm">
        {answered ? (
          <p
            className={cn(
              "rounded-xl px-4 py-2.5",
              correct
                ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                : "bg-rose-500/10 text-rose-800 dark:text-rose-200",
            )}
          >
            <span className="font-semibold">{correct ? t(m.correct) : t(m.wrong)}</span>{" "}
            {t(current.explanation)}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Written recall: editable answer textarea with instant keyword feedback on submit. */
export function WrittenMock({ m }: MockProps<"written">) {
  const t = useLandingText();
  const [draft, setDraft] = useState(t(m.answer));
  const [checked, setChecked] = useState(true);

  const lower = draft.toLowerCase();
  const mentionsGravity = /gravity|conservative|potential|weight/.test(lower);
  const mentionsLoss = /friction|air|resistance|heat|drag/.test(lower);

  return (
    <div className="space-y-3">
      <p className="font-serif text-xl leading-snug font-semibold text-foreground sm:text-2xl">
        {t(m.prompt)}
      </p>
      <textarea
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          if (checked) setChecked(false);
        }}
        rows={2}
        placeholder={t(m.placeholder)}
        className={cn(
          tileClass,
          "w-full resize-none px-3.5 py-2.5 text-sm leading-relaxed text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        )}
      />
      {checked ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <p
            className={cn(
              "flex gap-2 rounded-xl px-3 py-2 text-xs leading-snug sm:text-sm",
              mentionsGravity
                ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                : "bg-amber-500/10 text-amber-900 dark:text-amber-200",
            )}
          >
            {mentionsGravity ? (
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            ) : (
              <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            )}
            {mentionsGravity ? t(m.goodMentioned) : t(m.needMore)}
          </p>
          <p
            className={cn(
              "flex gap-2 rounded-xl px-3 py-2 text-xs leading-snug sm:text-sm",
              mentionsLoss
                ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                : "bg-amber-500/10 text-amber-900 dark:text-amber-200",
            )}
          >
            {mentionsLoss ? (
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            ) : (
              <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            )}
            {mentionsLoss ? t(m.addMentioned) : t(m.add)}
          </p>
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setChecked(true)}
          className="inline-flex cursor-pointer rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm transition hover:brightness-110"
        >
          {t(m.submit)}
        </button>
        <button
          type="button"
          onClick={() => {
            setDraft(t(m.answer));
            setChecked(true);
          }}
          className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
        >
          {t(m.reset)}
        </button>
      </div>
    </div>
  );
}

/** AI Tutor: interactive chat with quick-prompt chips and a working message composer. */
export function TutorMock({ m }: MockProps<"tutor">) {
  const t = useLandingText();
  const [messages, setMessages] = useState<{ role: "user" | "tutor"; text: string }[]>([
    { role: "user", text: t(m.question) },
    { role: "tutor", text: t(m.reply) },
  ]);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const sendMessage = (text: string, customReply?: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const reply =
      customReply ??
      (/example|drop|ball/i.test(trimmed)
        ? t(m.quickPrompts[0].reply)
        : /formula|math|f=|m·a|eq/i.test(trimmed)
          ? t(m.quickPrompts[1].reply)
          : /exam|tip|test/i.test(trimmed)
            ? t(m.quickPrompts[2].reply)
            : t(m.fallbackReply));
    setMessages((prev) => [
      ...prev.slice(-4),
      { role: "user", text: trimmed },
      { role: "tutor", text: reply },
    ]);
    setInput("");
  };

  return (
    <div className="s2e-3d space-y-2.5">
      <div ref={scrollRef} className="max-h-40 space-y-2 overflow-y-auto pr-1">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={cn(
              "rounded-2xl px-3.5 py-2 text-xs leading-relaxed sm:text-sm",
              msg.role === "user"
                ? "ml-auto w-fit max-w-[85%] rounded-br-md bg-primary text-primary-foreground shadow-sm"
                : cn(tileClass, "w-fit max-w-[92%] text-foreground"),
            )}
          >
            {msg.text}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {m.quickPrompts.map((prompt, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => sendMessage(t(prompt.label), t(prompt.reply))}
            className="cursor-pointer rounded-full border border-border/80 bg-background/80 px-2.5 py-1 text-[11px] font-semibold text-foreground transition hover:border-primary/50 hover:text-primary"
          >
            {t(prompt.label)}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex items-center gap-2 rounded-2xl border border-border/70 bg-background/80 p-1.5 pl-3.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t(m.placeholder)}
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition hover:brightness-110"
        >
          <Send aria-hidden="true" className="size-3.5" />
          {t(m.send)}
        </button>
      </form>
    </div>
  );
}

/** Heights (in %) of the bars in the podcast waveform. */
const WAVE = [35, 60, 45, 80, 55, 95, 40, 70, 50, 85, 30, 65, 90, 45, 75, 55, 35, 80, 60, 40, 70];
const DURATION_S = 18;

/** Podcast: two-host audio preview with live timer, synced transcript highlight, and speed switch. */
export function PodcastMock({ m }: MockProps<"podcast">) {
  const t = useLandingText();
  const reduceMotion = usePrefersReducedMotion();
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(m.speeds[0]);
  const [elapsed, setElapsed] = useState(0);

  const multiplier = parseFloat(speed) || 1;

  useEffect(() => {
    if (!playing) return;
    const stepMs = Math.max(250, Math.round(1000 / multiplier));
    const timer = window.setInterval(() => {
      setElapsed((prev) => (prev + 1 >= DURATION_S ? 0 : prev + 1));
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [playing, multiplier]);

  const activeLine = elapsed < DURATION_S / 2 ? 0 : 1;

  return (
    <div className="s2e-3d space-y-3">
      <div className={cn(tileClass, "s2e-depth-1 flex items-center gap-4 p-3.5")}>
        <button
          type="button"
          aria-pressed={playing}
          aria-label={playing ? t(m.pause) : t(m.play)}
          onClick={() => setPlaying((value) => !value)}
          className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {playing ? (
            <Pause aria-hidden="true" className="size-5" />
          ) : (
            <Play aria-hidden="true" className="size-5 translate-x-px" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-sm font-semibold text-foreground">{t(m.title)}</p>
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
              0:{String(elapsed).padStart(2, "0")} / 0:{DURATION_S}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{t(m.hosts)}</p>
          <div aria-hidden="true" className="mt-2 flex h-7 items-end gap-[3px]">
            {WAVE.map((height, index) => (
              <span
                key={index}
                className={cn(
                  "w-1 rounded-full transition-colors",
                  index <= Math.floor((elapsed / DURATION_S) * WAVE.length) || !playing
                    ? "bg-primary/75"
                    : "bg-primary/25",
                  playing && !reduceMotion && "s2e-wave",
                )}
                style={{ height: `${height}%`, animationDelay: `${(index % 7) * 90}ms` }}
              />
            ))}
          </div>
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t(m.transcript)}
        </p>
        <ul className="mt-2 space-y-1.5">
          {m.lines.map((line, index) => (
            <li
              key={index}
              className={cn(
                "rounded-xl border px-3 py-2 text-sm leading-relaxed transition-colors",
                index === activeLine
                  ? "border-primary/25 bg-primary/10 text-foreground"
                  : "border-transparent bg-background/70 text-muted-foreground",
              )}
            >
              <span className="font-semibold text-foreground">{line.speaker}:</span> {t(line.text)}
            </li>
          ))}
        </ul>
      </div>

      <div role="group" aria-label={t(m.speedLabel)} className="flex items-center gap-2">
        <span className="text-xs font-semibold text-muted-foreground">{t(m.speedLabel)}</span>
        {m.speeds.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={speed === value}
            onClick={() => setSpeed(value)}
            className={cn(
              "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              speed === value
                ? "border-primary/50 bg-primary/10 text-foreground"
                : "border-border bg-background/80 text-muted-foreground hover:text-foreground",
            )}
          >
            {value}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Cheat Sheet: copyable high-yield formulas plus a toggleable examiner trap warning. */
export function CheatSheetMock({ m }: MockProps<"cheatsheet">) {
  const t = useLandingText();
  const [copiedEq, setCopiedEq] = useState<string | null>(null);
  const [showTrap, setShowTrap] = useState(true);

  const copyEq = (eq: string) => {
    setCopiedEq(eq);
    try {
      void navigator.clipboard?.writeText(eq);
    } catch {
      /* ignore clipboard restrictions */
    }
    window.setTimeout(() => {
      setCopiedEq((cur) => (cur === eq ? null : cur));
    }, 1400);
  };

  return (
    <div className="s2e-3d space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-orange-500/12 px-2.5 py-0.5 text-[11px] font-bold text-orange-700 dark:text-orange-300">
          {t(m.badge)}
        </span>
        <button
          type="button"
          aria-expanded={showTrap}
          onClick={() => setShowTrap((v) => !v)}
          className="cursor-pointer text-xs font-semibold text-primary hover:underline"
        >
          {showTrap ? t(m.hideTrap) : t(m.showTrap)}
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {m.formulas.map((item) => {
          const copied = copiedEq === item.eq;
          return (
            <button
              key={item.eq}
              type="button"
              onClick={() => copyEq(item.eq)}
              className={cn(
                tileClass,
                "flex cursor-pointer items-center justify-between gap-2 p-3 text-left transition hover:border-primary/45 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                copied && "border-emerald-500/45 bg-emerald-500/10",
              )}
            >
              <div className="min-w-0">
                <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                  {t(item.label)}
                </p>
                <p className="mt-0.5 truncate font-mono text-sm font-bold text-foreground">
                  {item.eq}
                </p>
              </div>
              {copied ? (
                <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  <Check className="size-3.5" />
                  {t(m.copied)}
                </span>
              ) : (
                <Copy aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
              )}
            </button>
          );
        })}
      </div>

      {showTrap ? (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950 dark:text-amber-200">
          <strong className="font-bold">{t(m.trapTitle)}:</strong> {t(m.trapBody)}
        </div>
      ) : null}
    </div>
  );
}

/** Fill in the Blanks: interactive cloze drill with word-bank chips and instant check. */
export function FillBlanksMock({ m }: MockProps<"fillblanks">) {
  const t = useLandingText();
  const [slots, setSlots] = useState<[string, string]>(["", ""]);
  const [checked, setChecked] = useState(false);

  const pickHint = (word: string) => {
    setChecked(false);
    setSlots((prev) => {
      if (prev[0] === word) return ["", prev[1]];
      if (prev[1] === word) return [prev[0], ""];
      if (!prev[0]) return [word, prev[1]];
      if (!prev[1]) return [prev[0], word];
      return [word, prev[1]];
    });
  };

  const correct =
    slots[0].trim().toLowerCase() === m.answers[0] &&
    slots[1].trim().toLowerCase() === m.answers[1];

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {t(m.promptLabel)}
      </p>

      <div
        className={cn(
          tileClass,
          "p-4 text-sm leading-loose text-foreground sm:text-base sm:leading-loose",
        )}
      >
        {t(m.before)}{" "}
        <button
          type="button"
          onClick={() => {
            setSlots(([, b]) => ["", b]);
            setChecked(false);
          }}
          className={cn(
            "inline-flex min-w-20 cursor-pointer items-center justify-center rounded-lg border border-dashed px-2.5 py-0.5 text-sm font-semibold transition",
            checked
              ? slots[0].toLowerCase() === m.answers[0]
                ? "border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200"
                : "border-rose-500 bg-rose-500/12 text-rose-800 dark:text-rose-200"
              : slots[0]
                ? "border-primary/50 bg-primary/10 text-primary"
                : "border-border text-muted-foreground",
          )}
        >
          {slots[0] || "____"}
        </button>{" "}
        {t(m.after)}{" "}
        <button
          type="button"
          onClick={() => {
            setSlots(([a]) => [a, ""]);
            setChecked(false);
          }}
          className={cn(
            "inline-flex min-w-20 cursor-pointer items-center justify-center rounded-lg border border-dashed px-2.5 py-0.5 text-sm font-semibold transition",
            checked
              ? slots[1].toLowerCase() === m.answers[1]
                ? "border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200"
                : "border-rose-500 bg-rose-500/12 text-rose-800 dark:text-rose-200"
              : slots[1]
                ? "border-primary/50 bg-primary/10 text-primary"
                : "border-border text-muted-foreground",
          )}
        >
          {slots[1] || "____"}
        </button>
        .
      </div>

      <div className="flex flex-wrap gap-1.5">
        {m.hints.map((word) => {
          const used = slots.includes(word);
          return (
            <button
              key={word}
              type="button"
              onClick={() => pickHint(word)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition",
                used
                  ? "border-primary/50 bg-primary/10 text-primary"
                  : "border-border bg-background/80 text-foreground hover:border-primary/40",
              )}
            >
              {word}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setChecked(true)}
          className="inline-flex cursor-pointer rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm transition hover:brightness-110"
        >
          {t(m.check)}
        </button>
        <button
          type="button"
          onClick={() => {
            setSlots(["", ""]);
            setChecked(false);
          }}
          className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
        >
          {t(m.reset)}
        </button>
        {checked ? (
          <span
            className={cn(
              "text-xs font-semibold",
              correct
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-amber-800 dark:text-amber-300",
            )}
          >
            {correct ? t(m.correctMsg) : t(m.tryAgainMsg)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Source Notes: switchable multi-file / OCR citation extracts grounded in uploaded material. */
export function SourceNotesMock({ m }: MockProps<"sources">) {
  const t = useLandingText();
  const [tabId, setTabId] = useState(m.tabs[0].id);
  const current = m.tabs.find((item) => item.id === tabId) ?? m.tabs[0];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {m.tabs.map((item) => {
          const active = item.id === tabId;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setTabId(item.id)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition",
                active
                  ? "border-primary bg-primary text-primary-foreground shadow-xs"
                  : "border-border bg-background/80 text-muted-foreground hover:text-foreground",
              )}
            >
              {t(item.label)}
            </button>
          );
        })}
      </div>

      <div className={cn(tileClass, "p-4")}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <FileText aria-hidden="true" className="size-4 shrink-0 text-primary" />
            <p className="truncate font-mono text-xs font-semibold text-foreground">
              {t(current.meta)}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
            <Check className="size-3" />
            {t(m.verified)}
          </span>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-foreground/90">{t(current.excerpt)}</p>
      </div>
    </div>
  );
}
