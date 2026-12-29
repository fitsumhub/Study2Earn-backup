import {
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileText,
  Highlighter,
  Lightbulb,
  ListTree,
  MessageSquare,
  MoreHorizontal,
  PanelLeft,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Type,
  X,
} from "lucide-react";
import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import {
  getAiStudySetDetailFn,
  saveNotesProgressFn,
  setUserStateFn,
} from "@/lib/api/ai-study-db.functions";
import { getBlob, putBlob } from "@/lib/aplus/blob";
import { normalizeAiMarkdown } from "@/lib/aplus/markdown";
import { keyBlocks, sectionFor, weakItems } from "@/lib/aplus/smart-notes";
import type { APlusNoteChapter, APlusQuestion } from "@/lib/aplus/types";
import { tidyNotes } from "@/lib/aplus/validate";
import { updateStudySet, type StudySet } from "@/lib/study-set-store";
import {
  hydrateNotesViewFromServer,
  notifyNotesProgressChange,
  readStoredNotesView,
  writeStoredNotesView,
} from "@/lib/aplus/notes-progress";
import { getActiveStorageUserId, scopedKey } from "@/lib/user-scope";
import { cn } from "@/lib/utils";
import { APlusReportCard } from "./APlusReportCard";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { MissingChunksNotice } from "./MissingChunksNotice";
import {
  cleanNoteTitle,
  noteKind,
  repeatsChapterTitle,
  stripOuterFence,
} from "./smart-notes-style";
import { ChapterTextbookSkeleton } from "./StudySkeletons";
import "./smart-notes.css";

interface ViewState {
  active: string;
  read: string[];
  bookmarks: string[]; // `${chapterId}#${blockIndex}`
  scroll: Record<string, number>;
}

type ReaderTheme = "auto" | "paper" | "sepia" | "night";
type ReaderFont = "serif" | "sans";
type ReaderScale = "sm" | "md" | "lg";

interface ReaderPrefs {
  theme: ReaderTheme;
  font: ReaderFont;
  scale: ReaderScale;
}

const DEFAULT_READER_PREFS: ReaderPrefs = {
  theme: "auto",
  font: "serif",
  scale: "md",
};

const READER_PREFS_KEY = "study2earn-aplus-reader-prefs:v1";
const viewKey = (id: string) => scopedKey(`study2earn-aplus-view:${id}`);
const highlightsKey = (id: string) => scopedKey(`study2earn-aplus-highlights:${id}`);

/** Notes up to this many characters are drawn all at once. Longer ones draw the chapters around
 *  the reader first and fill in the rest in the background, so opening never freezes the page. */
const DRAW_ALL_CHARS = 30_000;
/** Rough height (px) of a chapter that is not drawn yet, per character of its text. */
const PX_PER_CHAR = 0.6;
/** How many chapters are drawn per background step, and the pause between steps. */
const DRAW_PER_STEP = 2;
const DRAW_STEP_MS = 100;
/** At least 44×44px to tap on phones and touch screens; desktop stays compact. */
const TOUCH = "max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11";

const highlightsMemory = new Map<string, string[]>();
let readerPrefsMemory: ReaderPrefs | null = null;

export function hydrateNotesViewerStateFromServer(userState: Record<string, unknown> | undefined) {
  if (typeof window === "undefined" || !userState) return;
  for (const [k, v] of Object.entries(userState)) {
    if (k.startsWith("notes_highlights:") && Array.isArray(v)) {
      const setId = k.slice("notes_highlights:".length);
      highlightsMemory.set(
        highlightsKey(setId),
        v.filter((x): x is string => typeof x === "string"),
      );
    } else if (k === "notes_reader_prefs" && v && typeof v === "object") {
      const raw = v as Partial<ReaderPrefs>;
      readerPrefsMemory = {
        theme: ["auto", "paper", "sepia", "night"].includes(String(raw.theme))
          ? (raw.theme as ReaderTheme)
          : "auto",
        font: raw.font === "sans" ? "sans" : "serif",
        scale: ["sm", "md", "lg"].includes(String(raw.scale)) ? (raw.scale as ReaderScale) : "md",
      };
    }
  }
}

function loadView(id: string): ViewState {
  const stored = readStoredNotesView(id);
  return {
    active: stored.active ?? "",
    read: Array.isArray(stored.read) ? stored.read : [],
    bookmarks: Array.isArray(stored.bookmarks) ? stored.bookmarks : [],
    scroll: stored.scroll ?? {},
  };
}

function loadHighlights(id: string): string[] {
  return highlightsMemory.get(highlightsKey(id)) ?? [];
}

function loadReaderPrefs(): ReaderPrefs {
  return readerPrefsMemory ?? DEFAULT_READER_PREFS;
}

/** Estimate reading time in minutes at ~200 words per minute. */
function readingMinutes(md: string): number {
  const words = md
    .replace(/[#>*_`|-]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** Split a chapter into blocks at ### headings so each can be bookmarked or highlighted. */
function blocksOf(md: string): string[] {
  return md.split(/\n(?=###\s)/).filter((b) => b.trim());
}

/** A readable name for a block: its first line without heading marks or emphasis. */
function blockTitle(block: string, index: number): string {
  const line = block
    .split("\n")[0]
    .replace(/^#+\s*/, "")
    .replace(/[*_`]/g, "")
    .trim();
  return cleanNoteTitle(line) || `Section ${index + 1}`;
}

/** One bookmarkable & highlightable section. Memoised so scrolling never re-renders the markdown. */
const NoteBlock = memo(function NoteBlock({
  id,
  blockKey,
  content,
  saved,
  highlighted,
  onToggleBookmark,
  onToggleHighlight,
}: {
  id: string;
  blockKey: string;
  content: string;
  saved: boolean;
  highlighted: boolean;
  onToggleBookmark: (key: string) => void;
  onToggleHighlight: (key: string) => void;
}) {
  return (
    <section
      id={id}
      tabIndex={-1}
      data-note-kind={content.startsWith("### ") ? noteKind(content.split("\n")[0]) : undefined}
      data-note-highlighted={highlighted || undefined}
      className={cn(
        "group relative scroll-mt-24 rounded-xl px-1 transition-colors focus:outline-none sm:px-2",
        highlighted &&
          "border-l-2 border-amber-400 bg-amber-500/[0.06] py-2 pl-3.5 pr-2 sm:pl-4 dark:bg-amber-500/[0.08]",
      )}
    >
      <div
        className={cn(
          "absolute right-1 top-1 z-10 flex items-center gap-0.5 rounded-lg border border-transparent bg-card/85 p-0.5 backdrop-blur-xs transition print:hidden",
          "max-md:static max-md:ml-auto max-md:w-fit max-md:!opacity-100 pointer-coarse:static pointer-coarse:ml-auto pointer-coarse:w-fit pointer-coarse:!opacity-100",
          saved || highlighted
            ? "border-border/60 opacity-100 shadow-2xs"
            : "opacity-0 group-hover:opacity-100 focus-within:opacity-100",
        )}
      >
        <button
          type="button"
          onClick={() => onToggleHighlight(blockKey)}
          aria-label={highlighted ? "Remove highlight" : "Highlight this section"}
          aria-pressed={highlighted}
          title={highlighted ? "Remove highlight" : "Highlight section"}
          className={cn(
            "inline-flex items-center justify-center rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-amber-600",
            TOUCH,
            highlighted && "text-amber-600 dark:text-amber-400",
          )}
        >
          <Highlighter className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onToggleBookmark(blockKey)}
          aria-label={saved ? "Remove bookmark" : "Bookmark this section"}
          aria-pressed={saved}
          title={saved ? "Remove bookmark" : "Bookmark section"}
          className={cn(
            "inline-flex items-center justify-center rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-sky-600",
            TOUCH,
            saved && "text-sky-600 dark:text-sky-400",
          )}
        >
          {saved ? <BookmarkCheck className="size-3.5" /> : <Bookmark className="size-3.5" />}
        </button>
      </div>
      <MarkdownRenderer content={content} highlightKeyPoints={highlighted} hideAnswers noteCards />
    </section>
  );
});

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const PRINT_CSS = `body{font-family:Georgia,serif;max-width:780px;margin:2rem auto;padding:0 1rem;line-height:1.55;color:#111}
h1,h2,h3,h4{font-family:system-ui,sans-serif}table{border-collapse:collapse;width:100%;margin:1rem 0}td,th{border:1px solid #bbb;padding:4px 8px;font-size:.9rem}
.s2e-cite{font-size:.75em;color:#666;white-space:nowrap}
blockquote{border-left:3px solid #999;margin:1rem 0;padding-left:1rem;color:#444}h2{border-bottom:2px solid #333;padding-bottom:4px;margin-top:2.2rem}`;

/** Digital-textbook university lecture notes with outline sidebar, collapsible chapters,
 *  reading themes, highlighting, bookmarks, search, progress sync, and export. */
export function APlusNotesViewer({
  studySet,
  onUpgrade,
  onRegenerate,
  onRetryChunks,
  onVerifyAnswers,
  verifying = false,
  onAskChapter,
}: {
  studySet: StudySet;
  onUpgrade?: () => void;
  onRegenerate?: () => void;
  onRetryChunks?: (chunkKeys: string[]) => void;
  onVerifyAnswers?: () => void;
  verifying?: boolean;
  onAskChapter?: (chapterTitle: string, excerpt: string) => void;
}) {
  const meta = studySet.aplus!;
  const [hydratedChapters, setHydratedChapters] = useState<APlusNoteChapter[] | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);

  // Repair double-escaped `\n` breaks and fold multi-line callouts before splitting into sections
  // (so existing saved sets render cleanly without regenerating; search & export use the repaired text).
  const chapters = useMemo(
    () =>
      (
        hydratedChapters ??
        getBlob<{ chapters: APlusNoteChapter[] }>(meta.notesRef)?.chapters ??
        []
      ).map((c) => ({
        ...c,
        markdown: tidyNotes(normalizeAiMarkdown(stripOuterFence(c.markdown))),
      })),
    [meta.notesRef, hydratedChapters],
  );
  const [view, setView] = useState<ViewState>(() => loadView(studySet.id));
  const [highlights, setHighlights] = useState<string[]>(() => loadHighlights(studySet.id));
  const [readerPrefs, setReaderPrefs] = useState<ReaderPrefs>(() =>
    typeof window === "undefined" ? DEFAULT_READER_PREFS : loadReaderPrefs(),
  );
  const [showOutline, setShowOutline] = useState(true);
  const [collapsedChapters, setCollapsedChapters] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState("");
  const [keyOnly, setKeyOnly] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [savedDrawerTab, setSavedDrawerTab] = useState<"bookmarks" | "highlights">("bookmarks");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const updateReaderPrefs = useCallback((patch: Partial<ReaderPrefs>) => {
    setReaderPrefs((prev) => {
      const next = { ...prev, ...patch };
      readerPrefsMemory = next;
      if (getActiveStorageUserId()) {
        void setUserStateFn({ data: { key: "notes_reader_prefs", value: next } }).catch(() => {});
      }
      return next;
    });
  }, []);

  const [wrongMap, setWrongMap] = useState<Record<string, number>>({});

  // Recover chapter notes, reading progress, and wrong-answer history from Postgres.
  useEffect(() => {
    if (!getActiveStorageUserId()) return;
    const local = getBlob<{ chapters: APlusNoteChapter[] }>(meta.notesRef)?.chapters;
    let cancelled = false;
    if (!local || local.length === 0) setLoadingRemote(true);
    void getAiStudySetDetailFn({ data: { setId: studySet.id } })
      .then((res) => {
        if (cancelled || !res.ok) return;
        if (!local || local.length === 0) {
          const remote = res.data.aplusNotes as { chapters?: APlusNoteChapter[] } | null;
          if (remote?.chapters?.length) {
            const ref = putBlob({ chapters: remote.chapters }, meta.notesRef);
            setHydratedChapters(remote.chapters);
            updateStudySet(studySet.id, { aplus: { ...meta, notesRef: ref } });
          }
        }
        if (res.data.notesProgress) {
          const np = res.data.notesProgress;
          setView(np);
          hydrateNotesViewFromServer(studySet.id, np);
        }
        if (res.data.quizAttempts?.length) {
          const nextWrong: Record<string, number> = {};
          for (const a of res.data.quizAttempts) {
            for (const wId of a.wrongIds) nextWrong[wId] = (nextWrong[wId] ?? 0) + 1;
          }
          setWrongMap(nextWrong);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRemote(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studySet.id, meta]);

  // Weak items from Postgres quiz wrong history for smart section tracing.
  const examQuestions = useMemo(
    () => getBlob<{ questions: APlusQuestion[] }>(meta.examRef)?.questions ?? [],
    [meta.examRef],
  );

  // Every chapter is part of one long page, so reading never stops at a chapter's end. The
  // "current" chapter is whichever one is at the top of the screen.
  const [currentId, setCurrentId] = useState(
    () =>
      chapters.find((c) => c.chapterId === view.active)?.chapterId ?? chapters[0]?.chapterId ?? "",
  );
  const active = chapters.find((c) => c.chapterId === currentId) ?? chapters[0];
  const idx = active ? chapters.indexOf(active) : -1;

  // Sections of every chapter, estimated reading times, current chapter's list for jump menu.
  const blockLists = useMemo(() => chapters.map((c) => blocksOf(c.markdown)), [chapters]);
  const readTimes = useMemo(() => chapters.map((c) => readingMinutes(c.markdown)), [chapters]);
  const totalMinutes = useMemo(() => readTimes.reduce((s, m) => s + m, 0), [readTimes]);
  const sectionTitles = useMemo(() => (blockLists[idx] ?? []).map(blockTitle), [blockLists, idx]);
  const [sectionIdx, setSectionIdx] = useState(0);
  const progressRef = useRef<HTMLDivElement>(null);
  const pillsRef = useRef<HTMLDivElement>(null);

  // Weak spots precomputed per chapter so scrolling/toggling never recomputes them.
  const weakByChapter = useMemo(
    () =>
      chapters.map((c) =>
        weakItems({
          chapterId: c.chapterId,
          title: c.title,
          questions: examQuestions,
          wrong: wrongMap,
          cards: studySet.flashcards,
        }),
      ),
    [chapters, examQuestions, wrongMap, studySet.flashcards],
  );

  // Which chapters are drawn. The others are textbook skeletons of about the right height.
  const [drawn, setDrawn] = useState<Set<string>>(() => {
    const total = chapters.reduce((n, c) => n + c.markdown.length, 0);
    if (total <= DRAW_ALL_CHARS) return new Set(chapters.map((c) => c.chapterId));
    const at = Math.max(
      0,
      chapters.findIndex((c) => c.chapterId === view.active),
    );
    return new Set(
      [chapters[at - 1], chapters[at], chapters[at + 1]].filter(Boolean).map((c) => c.chapterId),
    );
  });
  const allDrawn = drawn.size >= chapters.length;
  const anchorRef = useRef<{ id: string; top: number } | null>(null);

  const saveSyncRef = useRef<number | undefined>(undefined);
  const update = (patch: Partial<ViewState> | ((v: ViewState) => Partial<ViewState>)) =>
    setView((v) => {
      const change = typeof patch === "function" ? patch(v) : patch;
      if (Object.keys(change).length === 0) return v;
      const next = { ...v, ...change };
      writeStoredNotesView(studySet.id, next);
      notifyNotesProgressChange(studySet.id);
      if (getActiveStorageUserId()) {
        window.clearTimeout(saveSyncRef.current);
        saveSyncRef.current = window.setTimeout(() => {
          void saveNotesProgressFn({
            data: {
              studySetId: studySet.id,
              active: next.active,
              read: next.read,
              bookmarks: next.bookmarks,
              scroll: next.scroll,
            },
          }).catch(() => {});
        }, 900);
      }
      return next;
    });

  const scroller = () => wrapRef.current?.closest(".overflow-y-auto") as HTMLElement | null;
  const chapterNode = (id: string) => document.getElementById(`aplus_ch_${id}`);

  // Draw remaining chapters gradually, nearest the reader first.
  const readingRef = useRef(currentId);
  readingRef.current = currentId;
  useEffect(() => {
    if (allDrawn) return;
    let timer = 0;
    const step = () => {
      startTransition(() =>
        setDrawn((d) => {
          const here = Math.max(
            0,
            chapters.findIndex((c) => c.chapterId === readingRef.current),
          );
          const next = chapters
            .map((c, i) => ({ id: c.chapterId, rank: i >= here ? i - here : (here - i) * 2 }))
            .filter((x) => !d.has(x.id))
            .sort((a, b) => a.rank - b.rank)
            .slice(0, DRAW_PER_STEP);
          return next.length ? new Set([...d, ...next.map((x) => x.id)]) : d;
        }),
      );
      timer = window.setTimeout(step, DRAW_STEP_MS);
    };
    timer = window.setTimeout(step, 300);
    return () => window.clearTimeout(timer);
  }, [allDrawn, chapters]);

  useEffect(() => {
    const el = scroller();
    if (!el) return;
    const before = el.style.overflowAnchor;
    el.style.overflowAnchor = "none";
    return () => {
      el.style.overflowAnchor = before;
    };
  }, []);
  useLayoutEffect(() => {
    const el = scroller();
    const a = anchorRef.current;
    const node = a && chapterNode(a.id);
    if (!el || !a || !node) return;
    const top = node.getBoundingClientRect().top - el.getBoundingClientRect().top;
    if (Math.abs(top - a.top) > 1) el.scrollTop += top - a.top;
  }, [drawn]);

  // Resume where the student stopped: the chapter they were in, and how far down it.
  useEffect(() => {
    const el = scroller();
    const node = active ? chapterNode(active.chapterId) : null;
    if (!el || !node || !active) return;
    const offset = Math.min(
      view.scroll[active.chapterId] ?? 0,
      Math.max(0, node.offsetHeight - 120),
    );
    if (idx === 0 && offset <= 0) return;
    const top = node.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
    el.scrollTo({ top: top + offset });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Track active chapter, section, and reading progress without re-rendering prose on scroll.
  useEffect(() => {
    const el = scroller();
    if (!el || chapters.length === 0) return;
    let frame = 0;
    let saveTimer: number | undefined;
    let here = { id: chapters[0].chapterId, offset: 0 };
    const measure = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      const max = el.scrollHeight - el.clientHeight;
      if (progressRef.current)
        progressRef.current.style.width = `${max > 0 ? Math.min(100, (el.scrollTop / max) * 100) : 100}%`;
      const line = box.top + 84;
      let cur = 0;
      for (let i = 0; i < chapters.length; i++) {
        const node = chapterNode(chapters[i].chapterId);
        if (node && node.getBoundingClientRect().top <= line) cur = i;
      }
      if (max > 0 && el.scrollTop >= max - 4) cur = chapters.length - 1;
      const chapter = chapters[cur];
      const chapterTop = chapterNode(chapter.chapterId)?.getBoundingClientRect().top ?? box.top;
      here = { id: chapter.chapterId, offset: Math.max(0, Math.round(box.top - chapterTop)) };
      anchorRef.current = { id: chapter.chapterId, top: chapterTop - box.top };
      setCurrentId(chapter.chapterId);
      let sec = 0;
      const list = blockLists[cur];
      for (let i = 0; i < list.length; i++) {
        const node = document.getElementById(`aplus-${chapter.chapterId}-${i}`);
        if (node && node.getBoundingClientRect().top <= line) sec = i;
      }
      setSectionIdx(sec);
    };
    const save = () =>
      update((v) =>
        v.active === here.id && v.scroll[here.id] === here.offset
          ? {}
          : { active: here.id, scroll: { ...v.scroll, [here.id]: here.offset } },
      );
    const onScroll = () => {
      const a = anchorRef.current;
      const node = a && chapterNode(a.id);
      if (a && node) a.top = node.getBoundingClientRect().top - el.getBoundingClientRect().top;
      if (!frame) frame = window.requestAnimationFrame(measure);
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(save, 250);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    measure();
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      window.clearTimeout(saveTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapters, blockLists]);

  // Mark chapter as read once its last line has been seen.
  useEffect(() => {
    const el = scroller();
    const wrap = wrapRef.current;
    if (!el || !wrap) return;
    const io = new IntersectionObserver(
      (entries) => {
        const seen = entries
          .filter((e) => e.isIntersecting)
          .map((e) => (e.target as HTMLElement).dataset.chapterEnd ?? "")
          .filter(Boolean);
        if (seen.length === 0) return;
        update((v) => {
          const add = seen.filter((id) => !v.read.includes(id));
          return add.length ? { read: [...v.read, ...add] } : {};
        });
      },
      { root: el },
    );
    wrap.querySelectorAll("[data-chapter-end]").forEach((n) => io.observe(n));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapters, drawn]);

  // Keep the current chapter's pill in view in the pill row.
  useEffect(() => {
    const row = pillsRef.current;
    const pill = row?.querySelector<HTMLElement>("[data-active-chapter='true']");
    if (row && pill)
      row.scrollTo({
        left: pill.offsetLeft - row.clientWidth / 2 + pill.clientWidth / 2,
        behavior: "smooth",
      });
  }, [currentId]);

  const toggleBookmarkRef = useRef<(key: string) => void>(() => {});
  const stableToggleBookmark = useCallback((key: string) => toggleBookmarkRef.current(key), []);
  const toggleHighlightRef = useRef<(key: string) => void>(() => {});
  const stableToggleHighlight = useCallback((key: string) => toggleHighlightRef.current(key), []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const out: Array<{ chapter: APlusNoteChapter; block: number; snippet: string }> = [];
    chapters.forEach((c, ci) => {
      blockLists[ci].forEach((b, i) => {
        const at = b.toLowerCase().indexOf(q);
        if (at >= 0 && out.length < 40)
          out.push({
            chapter: c,
            block: i,
            snippet: b.slice(Math.max(0, at - 40), at + 90).replace(/\s+/g, " "),
          });
      });
    });
    return out;
  }, [chapters, blockLists, query]);

  if (chapters.length === 0) {
    return loadingRemote ? (
      <div className="space-y-4">
        <ChapterTextbookSkeleton />
        <ChapterTextbookSkeleton height={320} />
      </div>
    ) : (
      <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground dark:border-white/[0.08] dark:bg-[#111A2E]">
        <BookOpen className="mx-auto mb-3 size-8 text-muted-foreground/60" />
        <p className="font-semibold text-foreground">Notes not cached on this device</p>
        <p className="mt-1 text-xs">
          Re-open this study set while online or regenerate Smart Notes from your source file.
        </p>
      </div>
    );
  }

  const goTo = (chapterId: string, block?: number) => {
    flushSync(() => {
      setQuery("");
      setCollapsedChapters((prev) => {
        if (!prev.has(chapterId)) return prev;
        const next = new Set(prev);
        next.delete(chapterId);
        return next;
      });
      setDrawn((d) => (d.has(chapterId) ? d : new Set(d).add(chapterId)));
    });
    const node = document.getElementById(
      block !== undefined ? `aplus-${chapterId}-${block}` : `aplus_ch_${chapterId}`,
    );
    node?.scrollIntoView({ behavior: allDrawn ? "smooth" : "auto", block: "start" });
    return node;
  };

  const toggleBookmark = (key: string) =>
    update({
      bookmarks: view.bookmarks.includes(key)
        ? view.bookmarks.filter((b) => b !== key)
        : [...view.bookmarks, key],
    });
  toggleBookmarkRef.current = toggleBookmark;

  const toggleHighlight = (key: string) =>
    setHighlights((prev) => {
      const next = prev.includes(key) ? prev.filter((h) => h !== key) : [...prev, key];
      highlightsMemory.set(highlightsKey(studySet.id), next);
      if (getActiveStorageUserId()) {
        void setUserStateFn({
          data: { key: `notes_highlights:${studySet.id}`, value: next },
        }).catch(() => {});
      }
      return next;
    });
  toggleHighlightRef.current = toggleHighlight;

  const toggleChapterRead = (chapterId: string) => {
    update((v) => ({
      read: v.read.includes(chapterId)
        ? v.read.filter((id) => id !== chapterId)
        : [...v.read, chapterId],
    }));
  };

  const toggleChapterCollapsed = (chapterId: string) => {
    setCollapsedChapters((prev) => {
      const next = new Set(prev);
      if (next.has(chapterId)) next.delete(chapterId);
      else next.add(chapterId);
      return next;
    });
  };

  const jumpToSection = (i: number) => {
    const node = goTo(active.chapterId, i);
    node?.focus({ preventScroll: true });
  };

  const copyText = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success(label);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      toast.error("Clipboard unavailable in this browser.");
    }
  };

  const readPct = Math.round((view.read.length / chapters.length) * 100);
  const allCollapsed = chapters.length > 0 && collapsedChapters.size === chapters.length;

  const exportMd = () =>
    download(
      `${studySet.title}-notes.md`,
      `# ${studySet.title}\n\n` + chapters.map((c) => c.markdown).join("\n\n---\n\n"),
      "text/markdown",
    );
  const exportHtml = (print: boolean) => {
    const body = chapters
      .map((c) => renderToStaticMarkup(<MarkdownRenderer content={c.markdown} />))
      .join("<hr/>");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${studySet.title}</title><style>${PRINT_CSS}</style></head><body><h1>${studySet.title}</h1>${body}</body></html>`;
    if (print) {
      const w = window.open("", "_blank");
      if (!w) return;
      w.document.write(html);
      w.document.close();
      w.focus();
      w.print();
    } else download(`${studySet.title}-notes-offline.html`, html, "text/html");
  };

  const toolbarButton = cn(
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-background/60 px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted dark:border-white/[0.08] dark:bg-[#18233B] dark:hover:bg-white/[0.06] cursor-pointer",
    TOUCH,
  );

  const savedKeys = savedDrawerTab === "bookmarks" ? view.bookmarks : highlights;

  const readerThemeClass =
    readerPrefs.theme === "paper"
      ? "s2e-reader-paper"
      : readerPrefs.theme === "sepia"
        ? "s2e-reader-sepia"
        : readerPrefs.theme === "night"
          ? "s2e-reader-night dark"
          : "";

  const readerScaleClass =
    readerPrefs.scale === "sm"
      ? "text-[13.5px] leading-[1.68]"
      : readerPrefs.scale === "lg"
        ? "text-[16.5px] leading-[1.8]"
        : "text-[15px] leading-[1.74]";

  return (
    <div ref={wrapRef} className="space-y-4">
      {/* Textbook Workspace Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3 dark:border-white/[0.08] dark:bg-[#111A2E] print:hidden">
        <button
          type="button"
          onClick={() => setShowOutline((s) => !s)}
          aria-pressed={showOutline}
          title={showOutline ? "Hide chapter outline" : "Show chapter outline"}
          className={cn(
            toolbarButton,
            "hidden lg:inline-flex",
            showOutline &&
              "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
          )}
        >
          <PanelLeft className="size-3.5" /> Outline
        </button>

        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chapters, formulas, definitions…"
            aria-label="Search notes"
            className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-8 max-md:h-11 max-md:pr-12 pointer-coarse:h-11 pointer-coarse:pr-12 text-sm focus:border-sky-500 focus:outline-none dark:border-white/[0.08] dark:bg-[#0B1120]"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className={cn(
                "absolute right-0.5 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground",
                TOUCH,
              )}
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setKeyOnly((k) => !k)}
          aria-pressed={keyOnly}
          className={cn(
            toolbarButton,
            keyOnly && "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300",
          )}
          title="Focus on key definitions, formulas, and exam summaries"
        >
          <Lightbulb className="size-3.5" /> {keyOnly ? "Full Notes" : "Key Points"}
        </button>

        {/* Reader Appearance Popover (Theme / Font / Size) */}
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className={toolbarButton} title="Reading appearance">
              <Type className="size-3.5" /> <span className="hidden sm:inline">Reader</span>
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-64 space-y-3.5 rounded-2xl border border-border bg-card p-3.5 dark:border-white/[0.08] dark:bg-[#111A2E]"
          >
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Reading Surface
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: "auto", label: "Auto", swatch: "bg-card border-border" },
                    { id: "paper", label: "Paper", swatch: "bg-[#FFFEFB] border-stone-300" },
                    { id: "sepia", label: "Sepia", swatch: "bg-[#F8F1E3] border-[#D9C4A3]" },
                    { id: "night", label: "Night", swatch: "bg-[#111A2E] border-slate-600" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updateReaderPrefs({ theme: t.id })}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-xl border p-1.5 text-[10px] font-semibold transition cursor-pointer max-md:min-h-11 pointer-coarse:min-h-11",
                      readerPrefs.theme === t.id
                        ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                        : "border-border text-muted-foreground hover:bg-muted dark:border-white/[0.08]",
                    )}
                  >
                    <span className={cn("h-4 w-full rounded border", t.swatch)} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Typeface
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "serif", label: "Serif Textbook", cls: "font-serif" },
                    { id: "sans", label: "Clean Sans", cls: "font-sans" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => updateReaderPrefs({ font: f.id })}
                    className={cn(
                      "rounded-lg border px-2 py-1.5 text-xs font-semibold transition cursor-pointer max-md:min-h-11 pointer-coarse:min-h-11",
                      f.cls,
                      readerPrefs.font === f.id
                        ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                        : "border-border text-muted-foreground hover:bg-muted dark:border-white/[0.08]",
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Text Size
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "sm", label: "A−" },
                    { id: "md", label: "A" },
                    { id: "lg", label: "A+" },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => updateReaderPrefs({ scale: s.id })}
                    className={cn(
                      "rounded-lg border py-1.5 text-xs font-bold transition cursor-pointer max-md:min-h-11 pointer-coarse:min-h-11",
                      readerPrefs.scale === s.id
                        ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                        : "border-border text-muted-foreground hover:bg-muted dark:border-white/[0.08]",
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </PopoverContent>
        </Popover>

        {onAskChapter && active && (
          <button
            type="button"
            onClick={() => onAskChapter(active.title, active.markdown.slice(0, 4200))}
            className={toolbarButton}
            aria-label="Ask Chapter"
            title="Ask AI Tutor about the active chapter"
          >
            <MessageSquare className="size-3.5" />{" "}
            <span className="hidden xl:inline">Ask Chapter</span>
          </button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                toolbarButton,
                (showSavedDrawer || showReport) &&
                  "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
              )}
              aria-label="More actions"
              title="More actions"
            >
              <MoreHorizontal className="size-3.5" /> <span className="hidden sm:inline">More</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-64 max-md:[&_[role=menuitem]]:min-h-11 pointer-coarse:[&_[role=menuitem]]:min-h-11"
          >
            <DropdownMenuItem onSelect={() => setShowSavedDrawer((s) => !s)}>
              <BookmarkCheck className="size-4" />
              {showSavedDrawer ? "Hide bookmarks" : "Bookmarks & highlights"}
              <span className="ml-auto tabular-nums text-muted-foreground">
                {view.bookmarks.length + highlights.length}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setShowReport((s) => !s)}>
              <ShieldCheck className="size-4" />{" "}
              {showReport ? "Hide quality report" : "View quality report"}
            </DropdownMenuItem>
            {onRegenerate && (
              <DropdownMenuItem onSelect={onRegenerate}>
                <RefreshCw className="size-4" /> Regenerate Smart Notes
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Export all chapters</DropdownMenuLabel>
            <DropdownMenuItem
              onSelect={() =>
                void copyText(
                  "all",
                  `# ${studySet.title}\n\n` + chapters.map((c) => c.markdown).join("\n\n---\n\n"),
                  "Copied all chapters as Markdown",
                )
              }
            >
              <Copy className="size-4" /> Copy all as Markdown
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={exportMd}>
              <FileText className="size-4" /> Markdown (.md)
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => exportHtml(false)}>
              <Download className="size-4" /> Offline page (.html)
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => exportHtml(true)}>
              <Printer className="size-4" /> Print or save as PDF
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {showReport && (
        <APlusReportCard
          report={meta.report}
          onUpgrade={onUpgrade}
          onVerifyAnswers={onVerifyAnswers}
          verifying={verifying}
        />
      )}

      {query.trim().length >= 2 && (
        <div className="rounded-2xl border border-border bg-card p-2.5 dark:border-white/[0.08] dark:bg-[#111A2E]">
          <p className="px-2 py-1 text-xs font-semibold text-muted-foreground">
            {results.length} match{results.length === 1 ? "" : "es"} for “{query.trim()}”
          </p>
          {results.length === 0 ? (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              No matching passages found across {chapters.length} chapters.
            </p>
          ) : (
            <ul className="max-h-64 overflow-y-auto divide-y divide-border/50 dark:divide-white/[0.05]">
              {results.map((r, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => goTo(r.chapter.chapterId, r.block)}
                    className="w-full rounded-lg px-2.5 py-2 text-left text-sm transition hover:bg-muted dark:hover:bg-white/[0.05] cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                      {r.chapter.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      …{r.snippet}…
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {showSavedDrawer && (
        <div className="space-y-2 rounded-2xl border border-border bg-card p-3 dark:border-white/[0.08] dark:bg-[#111A2E]">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2 dark:border-white/[0.08]">
            <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 dark:border-white/[0.08] dark:bg-[#0B1120]">
              <button
                type="button"
                onClick={() => setSavedDrawerTab("bookmarks")}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer max-md:min-h-11 pointer-coarse:min-h-11",
                  savedDrawerTab === "bookmarks"
                    ? "bg-card text-foreground shadow-2xs dark:bg-[#18233B]"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Bookmarks ({view.bookmarks.length})
              </button>
              <button
                type="button"
                onClick={() => setSavedDrawerTab("highlights")}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer max-md:min-h-11 pointer-coarse:min-h-11",
                  savedDrawerTab === "highlights"
                    ? "bg-card text-foreground shadow-2xs dark:bg-[#18233B]"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Highlights ({highlights.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowSavedDrawer(false)}
              className={cn(
                "inline-flex items-center justify-center rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground",
                TOUCH,
              )}
              aria-label="Close saved drawer"
            >
              <X className="size-3.5" />
            </button>
          </div>
          {savedKeys.length === 0 ? (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              {savedDrawerTab === "bookmarks"
                ? "Hover any section and tap the bookmark icon to save it here."
                : "Hover any section and tap the highlighter icon to mark key passages."}
            </p>
          ) : (
            <div className="max-h-56 space-y-1 overflow-y-auto">
              {savedKeys.map((b) => {
                const [cid, bi] = b.split("#");
                const cIdx = chapters.findIndex((c) => c.chapterId === cid);
                const ch = cIdx >= 0 ? chapters[cIdx] : null;
                const heading = ch
                  ? blockLists[cIdx][Number(bi)]
                    ? blockTitle(blockLists[cIdx][Number(bi)], Number(bi))
                    : ch.title
                  : "";
                return ch ? (
                  <button
                    key={b}
                    type="button"
                    onClick={() => goTo(cid, Number(bi))}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition hover:bg-muted dark:hover:bg-white/[0.05] cursor-pointer"
                  >
                    <span className="min-w-0 truncate">
                      <span className="font-semibold text-foreground">{heading}</span>
                      <span className="ml-1.5 text-muted-foreground">· {ch.title}</span>
                    </span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                  </button>
                ) : null;
              })}
            </div>
          )}
        </div>
      )}

      {/* Reading bar: stays at the top while reading. Chapters, where you are, and a jump list. */}
      <nav
        aria-label="Chapters and sections"
        className="sticky top-0 z-20 overflow-hidden rounded-b-xl border border-border bg-card shadow-sm dark:border-white/[0.08] dark:bg-[#111A2E] print:hidden"
      >
        <div className="flex items-center gap-2 px-2.5 py-2">
          <div className="relative min-w-0 flex-1">
            <div
              ref={pillsRef}
              className="flex items-center gap-1.5 overflow-x-auto pr-6 scrollbar-none"
            >
              {chapters.map((c, i) => {
                const isActive = c.chapterId === active.chapterId;
                return (
                  <button
                    key={c.chapterId}
                    type="button"
                    onClick={() => goTo(c.chapterId)}
                    title={`${c.title} · ${c.range}`}
                    aria-current={isActive ? "true" : undefined}
                    data-active-chapter={isActive}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer",
                      TOUCH,
                      isActive
                        ? "border-sky-600 bg-sky-600 text-white"
                        : "border-border hover:bg-muted dark:border-white/[0.08] dark:hover:bg-white/[0.06]",
                      view.read.includes(c.chapterId) &&
                        !isActive &&
                        "border-emerald-500/50 text-emerald-700 dark:text-emerald-400",
                    )}
                  >
                    {i + 1}. {c.title.length > 26 ? c.title.slice(0, 26) + "…" : c.title}
                  </button>
                );
              })}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-card to-transparent dark:from-[#111A2E]"
            />
          </div>
          <span className="hidden shrink-0 rounded-full bg-muted/60 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground sm:inline dark:bg-[#18233B]">
            {readPct}% read
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Jump to a section of this chapter"
                className="inline-flex h-8 min-w-0 max-w-[15rem] shrink-0 items-center justify-center gap-1.5 max-md:min-h-11 max-md:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 rounded-lg border border-border px-2.5 text-xs font-semibold transition-colors hover:bg-muted dark:border-white/[0.08] dark:hover:bg-white/[0.06] cursor-pointer"
              >
                <ListTree className="size-3.5 shrink-0" />
                <span className="hidden min-w-0 truncate sm:inline">
                  {sectionTitles[sectionIdx] ?? "Sections"}
                </span>
                <ChevronDown className="size-3.5 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="max-h-80 w-72 overflow-y-auto"
              onCloseAutoFocus={(e) => e.preventDefault()}
            >
              <DropdownMenuLabel>
                Chapter {idx + 1} of {chapters.length} · ~{totalMinutes} min total
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {sectionTitles.map((title, i) =>
                active && repeatsChapterTitle(blockLists[idx][i], active.title) ? null : (
                  <DropdownMenuItem
                    key={`${i}-${title}`}
                    onSelect={() => jumpToSection(i)}
                    className={cn(
                      i === sectionIdx &&
                        "bg-sky-500/10 font-semibold text-sky-700 dark:text-sky-300",
                    )}
                  >
                    <span className="min-w-0 truncate">{title}</span>
                  </DropdownMenuItem>
                ),
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div aria-hidden className="h-0.5 bg-muted dark:bg-white/[0.06]">
          <div
            ref={progressRef}
            className="h-full w-0 bg-emerald-500 transition-[width] duration-75"
          />
        </div>
      </nav>

      {/* Main Digital Textbook Layout: Optional Sticky Desktop Outline + Chapters Stream */}
      <MissingChunksNotice
        report={meta.report}
        field="notes"
        onRetryChunks={onRetryChunks ? (keys) => onRetryChunks(keys) : undefined}
      />
      <div
        className={cn(
          "grid items-start gap-6",
          showOutline ? "lg:grid-cols-[248px_minmax(0,1fr)]" : "grid-cols-1",
        )}
      >
        {showOutline && (
          <aside
            aria-label="Textbook outline"
            className="hidden lg:block sticky top-14 max-h-[calc(100vh-11rem)] overflow-y-auto rounded-2xl border border-border bg-card p-3.5 dark:border-white/[0.08] dark:bg-[#111A2E] print:hidden"
          >
            <div className="mb-3 space-y-2 border-b border-border/60 pb-3 dark:border-white/[0.08]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Table of Contents
                </p>
                <span className="text-[11px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {readPct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted dark:bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${readPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>
                  {view.read.length}/{chapters.length} read · ~{totalMinutes}m
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedChapters(
                      allCollapsed ? new Set() : new Set(chapters.map((c) => c.chapterId)),
                    )
                  }
                  className="font-semibold text-sky-600 hover:underline dark:text-sky-400 cursor-pointer pointer-coarse:min-h-11"
                >
                  {allCollapsed ? "Expand all" : "Collapse all"}
                </button>
              </div>
            </div>

            <ol className="space-y-1">
              {chapters.map((c, ci) => {
                const isCurrent = c.chapterId === active.chapterId;
                const isRead = view.read.includes(c.chapterId);
                const subTitles = blockLists[ci].map(blockTitle);
                return (
                  <li key={c.chapterId} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => goTo(c.chapterId)}
                      className={cn(
                        "flex w-full items-start gap-2 rounded-xl px-2 py-1.5 text-left text-xs transition cursor-pointer",
                        isCurrent
                          ? "bg-sky-500/10 font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground dark:hover:bg-white/[0.05]",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-md text-[10px] font-bold tabular-nums",
                          isRead
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : isCurrent
                              ? "bg-sky-600 text-white"
                              : "bg-muted text-muted-foreground dark:bg-[#18233B]",
                        )}
                      >
                        {isRead ? <Check className="size-2.5" /> : String(ci + 1)}
                      </span>
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="line-clamp-2">{c.title}</span>
                        <span className="mt-0.5 block text-[10px] font-normal opacity-75">
                          {c.range} · ~{readTimes[ci]} min
                        </span>
                      </span>
                    </button>

                    {isCurrent && subTitles.length > 1 && (
                      <ul className="ml-4 space-y-0.5 border-l border-border pl-2.5 dark:border-white/[0.08]">
                        {subTitles.slice(0, 12).map((st, si) =>
                          repeatsChapterTitle(blockLists[ci][si], c.title) ? null : (
                            <li key={`${ci}-${si}`}>
                              <button
                                type="button"
                                onClick={() => jumpToSection(si)}
                                className={cn(
                                  "block w-full truncate rounded-md px-1.5 py-1 text-left text-[11px] transition cursor-pointer pointer-coarse:min-h-11",
                                  si === sectionIdx
                                    ? "font-semibold text-sky-600 dark:text-sky-400"
                                    : "text-muted-foreground hover:text-foreground",
                                )}
                              >
                                {st}
                              </button>
                            </li>
                          ),
                        )}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          </aside>
        )}

        {/* Textbook Content Stream */}
        <div
          className={cn(
            "min-w-0 space-y-6 rounded-2xl transition-colors",
            readerThemeClass,
            readerPrefs.theme !== "auto" && "border p-4 shadow-xs sm:p-7",
            readerPrefs.font === "sans" ? "[&_p]:font-sans [&_li]:font-sans" : "",
            readerScaleClass,
          )}
        >
          {chapters.map((c, ci) => {
            const isCollapsed = collapsedChapters.has(c.chapterId);
            const isRead = view.read.includes(c.chapterId);
            const weakForChapter = weakByChapter[ci];
            const blocks = blockLists[ci];
            const visibleSet = keyOnly ? new Set(keyBlocks(blocks)) : null;

            return (
              <section
                key={c.chapterId}
                id={`aplus_ch_${c.chapterId}`}
                aria-label={`Chapter ${ci + 1}: ${c.title}`}
                className={cn(
                  "scroll-mt-20 rounded-2xl border border-border bg-card transition-colors [&_li]:max-w-[70ch] [&_p]:max-w-[70ch] dark:border-white/[0.08] dark:bg-[#111A2E]",
                  readerPrefs.theme !== "auto" &&
                    "border-black/10 bg-transparent dark:bg-transparent",
                )}
              >
                {/* Textbook Chapter Hero Header */}
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 px-4 py-4 sm:px-7 sm:py-5 dark:border-white/[0.08]">
                  <div className="min-w-0 flex-1 space-y-1.5 max-sm:basis-full">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      <span className="inline-flex items-center rounded-md bg-sky-600 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white">
                        CH {String(ci + 1).padStart(2, "0")}
                      </span>
                      <span className="text-muted-foreground">{c.range}</span>
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <Clock className="size-3" /> ~{readTimes[ci]} min read
                      </span>
                      {c.engine === "offline" && (
                        <span className="inline-flex items-center rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          Needs review
                        </span>
                      )}
                    </div>
                    <h2 className="scroll-mt-24 font-serif text-lg font-bold tracking-tight text-foreground sm:text-2xl">
                      {c.title}
                    </h2>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 print:hidden">
                    <button
                      type="button"
                      onClick={() => toggleChapterRead(c.chapterId)}
                      aria-pressed={isRead}
                      aria-label={isRead ? "Read" : "Mark read"}
                      className={cn(
                        "inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition cursor-pointer",
                        TOUCH,
                        isRead
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-border text-muted-foreground hover:bg-muted hover:text-foreground dark:border-white/[0.08]",
                      )}
                    >
                      <CheckCircle2 className="size-3.5" />
                      <span className="hidden sm:inline">{isRead ? "Read" : "Mark read"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void copyText(c.chapterId, c.markdown, `Copied Chapter ${ci + 1}`)
                      }
                      aria-label={`Copy chapter ${ci + 1}`}
                      title="Copy chapter Markdown"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg max-md:size-11 pointer-coarse:size-11 border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground dark:border-white/[0.08] cursor-pointer"
                    >
                      {copiedId === c.chapterId ? (
                        <Check className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleChapterCollapsed(c.chapterId)}
                      aria-expanded={!isCollapsed}
                      aria-label={isCollapsed ? "Expand chapter" : "Collapse chapter"}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg max-md:size-11 pointer-coarse:size-11 border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground dark:border-white/[0.08] cursor-pointer"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="size-4" />
                      ) : (
                        <ChevronDown className="size-4" />
                      )}
                    </button>
                  </div>
                </header>

                {!isCollapsed && (
                  <div className="space-y-4 px-4 py-5 sm:px-7 sm:py-6">
                    {!drawn.has(c.chapterId) ? (
                      <ChapterTextbookSkeleton
                        height={Math.max(420, Math.round(c.markdown.length * PX_PER_CHAR))}
                        className="border-0 bg-transparent p-0 dark:bg-transparent"
                      />
                    ) : (
                      <>
                        {c.engine === "offline" && (
                          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                            <p className="min-w-0 flex-1">
                              <strong>Offline-built · needs review.</strong> The AI was unavailable
                              when this chapter was built, so it was assembled directly from your
                              document.
                            </p>
                            {onUpgrade && (
                              <button
                                type="button"
                                onClick={onUpgrade}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 max-md:min-h-11 pointer-coarse:min-h-11 font-bold text-white hover:bg-sky-700 cursor-pointer"
                              >
                                <Sparkles className="size-3.5" /> Improve with AI
                              </button>
                            )}
                          </div>
                        )}

                        {weakForChapter.length > 0 && (
                          <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-3.5 py-2.5 text-xs">
                            <p className="font-bold text-amber-800 dark:text-amber-300">
                              Weak spots to review in this chapter ({weakForChapter.length})
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {weakForChapter.slice(0, 4).map((w) => {
                                const blk = sectionFor(w, blocks);
                                return (
                                  <button
                                    key={w.id}
                                    type="button"
                                    disabled={blk < 0}
                                    onClick={() => blk >= 0 && goTo(c.chapterId, blk)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-background/80 px-2 py-1 max-md:min-h-11 pointer-coarse:min-h-11 text-[11px] font-medium hover:bg-background disabled:opacity-60 dark:bg-[#18233B] cursor-pointer"
                                  >
                                    <span className="max-w-[200px] truncate">{w.prompt}</span>
                                    {blk >= 0 && (
                                      <span className="text-sky-600 dark:text-sky-400">→ Jump</span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="space-y-3">
                          {blocks.map((b, i) => {
                            if (visibleSet && !visibleSet.has(i)) return null;
                            // Skipped, not removed, so saved bookmarks keep their section numbers.
                            if (repeatsChapterTitle(b, c.title)) return null;
                            const key = `${c.chapterId}#${i}`;
                            return (
                              <NoteBlock
                                key={key}
                                id={`aplus-${c.chapterId}-${i}`}
                                blockKey={key}
                                content={b}
                                saved={view.bookmarks.includes(key)}
                                highlighted={highlights.includes(key)}
                                onToggleBookmark={stableToggleBookmark}
                                onToggleHighlight={stableToggleHighlight}
                              />
                            );
                          })}
                        </div>

                        {keyOnly && visibleSet && visibleSet.size === 0 && (
                          <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                            No highlighted definitions or formula callouts detected in this chapter.
                            Switch to <strong>Full Notes</strong> to read all prose.
                          </p>
                        )}
                      </>
                    )}
                    <div data-chapter-end={c.chapterId} className="h-px" />
                  </div>
                )}
              </section>
            );
          })}

          <div className="mb-2 flex flex-col items-center gap-2 rounded-2xl border border-border bg-card px-4 py-6 text-center dark:border-white/[0.08] dark:bg-[#111A2E]">
            <CheckCircle2 className="size-6 text-emerald-500" aria-hidden />
            <p className="text-sm font-semibold">
              End of the notes · {chapters.length} chapter{chapters.length === 1 ? "" : "s"} (~
              {totalMinutes} min read)
            </p>
            <p className="text-xs text-muted-foreground">
              {view.read.length} of {chapters.length} read ({readPct}%) · {view.bookmarks.length}{" "}
              bookmark{view.bookmarks.length === 1 ? "" : "s"} · {highlights.length} highlight
              {highlights.length === 1 ? "" : "s"}
            </p>
            <button
              type="button"
              onClick={() => scroller()?.scrollTo({ top: 0, behavior: "smooth" })}
              className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 max-md:min-h-11 pointer-coarse:min-h-11 text-sm font-semibold hover:bg-muted dark:border-white/[0.08] cursor-pointer"
            >
              <ArrowUp className="size-4" /> Back to top
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
