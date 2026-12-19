import {
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  Download,
  FileText,
  Lightbulb,
  ListTree,
  MessageSquare,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { getAiStudySetDetailFn, saveNotesProgressFn } from "@/lib/api/ai-study-db.functions";
import { getBlob, putBlob } from "@/lib/aplus/blob";
import { keyBlocks, sectionFor, weakItems } from "@/lib/aplus/smart-notes";
import type { APlusNoteChapter, APlusQuestion } from "@/lib/aplus/types";
import { tidyNotes } from "@/lib/aplus/validate";
import { updateStudySet, type StudySet } from "@/lib/study-set-store";
import { getActiveStorageUserId, scopedKey } from "@/lib/user-scope";
import { cn } from "@/lib/utils";
import { APlusReportCard } from "./APlusReportCard";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface ViewState {
  active: string;
  read: string[];
  bookmarks: string[]; // `${chapterId}#${blockIndex}`
  scroll: Record<string, number>;
}

const viewKey = (id: string) => scopedKey(`study2earn-aplus-view:${id}`);

/** Notes up to this many characters are drawn all at once. Longer ones draw the chapters around
 *  the reader first and fill in the rest in the background, so opening never freezes the page. */
const DRAW_ALL_CHARS = 30_000;
/** Rough height (px) of a chapter that is not drawn yet, per character of its text. */
const PX_PER_CHAR = 0.6;
/** How many chapters are drawn per background step, and the pause between steps. */
const DRAW_PER_STEP = 2;
const DRAW_STEP_MS = 100;

function loadView(id: string): ViewState {
  try {
    return {
      active: "",
      read: [],
      bookmarks: [],
      scroll: {},
      ...JSON.parse(localStorage.getItem(viewKey(id)) ?? "{}"),
    };
  } catch {
    return { active: "", read: [], bookmarks: [], scroll: {} };
  }
}

/** Split a chapter into blocks at ### headings so each can be bookmarked. */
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
  return line || `Section ${index + 1}`;
}

/** One bookmarkable section. Memoised so scrolling (which moves the section marker) never
 *  re-renders the markdown. */
const NoteBlock = memo(function NoteBlock({
  id,
  blockKey,
  content,
  saved,
  onToggle,
}: {
  id: string;
  blockKey: string;
  content: string;
  saved: boolean;
  onToggle: (key: string) => void;
}) {
  return (
    <section
      id={id}
      tabIndex={-1}
      className="group relative scroll-mt-20 rounded-xl focus:outline-none"
    >
      <button
        type="button"
        onClick={() => onToggle(blockKey)}
        aria-label={saved ? "Remove bookmark" : "Bookmark this section"}
        aria-pressed={saved}
        className={cn(
          "absolute right-0 top-0 z-10 rounded-md p-1.5 text-muted-foreground transition hover:text-sky-600",
          saved ? "text-sky-600" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
        )}
      >
        {saved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
      </button>
      <MarkdownRenderer content={content} />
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
blockquote{border-left:3px solid #999;margin:1rem 0;padding-left:1rem;color:#444}h2{border-bottom:2px solid #333;padding-bottom:4px;margin-top:2.2rem}`;

/** University lecture notes with chapter navigation, search, bookmarks, progress and export. */
export function APlusNotesViewer({
  studySet,
  onUpgrade,
  onRegenerate,
  onAskChapter,
}: {
  studySet: StudySet;
  onUpgrade?: () => void;
  onRegenerate?: () => void;
  onAskChapter?: (chapterTitle: string, excerpt: string) => void;
}) {
  const meta = studySet.aplus!;
  const [hydratedChapters, setHydratedChapters] = useState<APlusNoteChapter[] | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);

  // Callouts a model wrapped over several lines are folded into one so each shows as one box
  // (search, reading and export all use the tidied text).
  const chapters = useMemo(
    () =>
      (
        hydratedChapters ??
        getBlob<{ chapters: APlusNoteChapter[] }>(meta.notesRef)?.chapters ??
        []
      ).map((c) => ({
        ...c,
        markdown: tidyNotes(c.markdown),
      })),
    [meta.notesRef, hydratedChapters],
  );
  const [view, setView] = useState<ViewState>(() => loadView(studySet.id));
  const [query, setQuery] = useState("");
  const [keyOnly, setKeyOnly] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Recover chapter notes + reading progress from Postgres if not cached on this device.
  useEffect(() => {
    const local = getBlob<{ chapters: APlusNoteChapter[] }>(meta.notesRef)?.chapters;
    if ((local && local.length > 0) || !getActiveStorageUserId()) return;
    let cancelled = false;
    setLoadingRemote(true);
    void getAiStudySetDetailFn({ data: { setId: studySet.id } })
      .then((res) => {
        if (cancelled || !res.ok) return;
        const remote = res.data.aplusNotes as { chapters?: APlusNoteChapter[] } | null;
        if (remote?.chapters?.length) {
          const ref = putBlob({ chapters: remote.chapters }, meta.notesRef);
          setHydratedChapters(remote.chapters);
          updateStudySet(studySet.id, { aplus: { ...meta, notesRef: ref } });
        }
        if (res.data.notesProgress) {
          const np = res.data.notesProgress;
          setView(np);
          try {
            localStorage.setItem(viewKey(studySet.id), JSON.stringify(np));
          } catch {
            /* ignore */
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRemote(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studySet.id, meta]);

  // Weak items from quiz wrong history for smart section tracing.
  const examQuestions = useMemo(
    () => getBlob<{ questions: APlusQuestion[] }>(meta.examRef)?.questions ?? [],
    [meta.examRef],
  );
  const wrongMap = useMemo<Record<string, number>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const h = JSON.parse(
        localStorage.getItem(scopedKey(`study2earn-aplus-history:${studySet.id}`)) ?? "{}",
      );
      return h.wrong ?? {};
    } catch {
      return {};
    }
  }, [studySet.id]);

  // Every chapter is part of one long page, so reading never stops at a chapter's end. The
  // "current" chapter is whichever one is at the top of the screen.
  const [currentId, setCurrentId] = useState(
    () =>
      chapters.find((c) => c.chapterId === view.active)?.chapterId ?? chapters[0]?.chapterId ?? "",
  );
  const active = chapters.find((c) => c.chapterId === currentId) ?? chapters[0];
  const idx = active ? chapters.indexOf(active) : -1;

  // Sections of every chapter, the current chapter's list for the jump menu, and the section
  // being read.
  const blockLists = useMemo(() => chapters.map((c) => blocksOf(c.markdown)), [chapters]);
  const blockList = blockLists[idx] ?? [];
  const sectionTitles = useMemo(() => blockList.map(blockTitle), [blockList]);
  const [sectionIdx, setSectionIdx] = useState(0);
  const progressRef = useRef<HTMLDivElement>(null);
  const pillsRef = useRef<HTMLDivElement>(null);

  // Which chapters are drawn. The others are empty boxes of about the right height.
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
  // The chapter at the top of the screen and where it sat, so that when a chapter above it is
  // drawn (and changes height) the page can be moved back by the same amount.
  const anchorRef = useRef<{ id: string; top: number } | null>(null);

  const saveSyncRef = useRef<number | undefined>(undefined);
  const update = (patch: Partial<ViewState> | ((v: ViewState) => Partial<ViewState>)) =>
    setView((v) => {
      const change = typeof patch === "function" ? patch(v) : patch;
      if (Object.keys(change).length === 0) return v;
      const next = { ...v, ...change };
      try {
        localStorage.setItem(viewKey(studySet.id), JSON.stringify(next));
      } catch {
        /* ignore */
      }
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

  // Draw the rest in the background, a couple of chapters at a time, nearest the reader first (and
  // those ahead of them before those behind). Small steps keep every frame short; drawing it all in
  // one go froze the page for most of a second.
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

  // Browsers differ in how they keep the page still when content above it changes height, so the
  // viewer does it itself, the same way everywhere.
  useEffect(() => {
    const el = scroller();
    if (!el) return;
    const before = el.style.overflowAnchor;
    el.style.overflowAnchor = "none";
    return () => {
      el.style.overflowAnchor = before;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLayoutEffect(() => {
    const el = scroller();
    const a = anchorRef.current;
    const node = a && chapterNode(a.id);
    if (!el || !a || !node) return;
    const top = node.getBoundingClientRect().top - el.getBoundingClientRect().top;
    if (Math.abs(top - a.top) > 1) el.scrollTop += top - a.top;
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // Reading position: which chapter and section are at the top, the thin progress line across the
  // whole notes, and (a moment after scrolling stops) saving the place. The line moves without
  // re-rendering; the chapter and section markers only change when a new one reaches the top.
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
      const line = box.top + 84; // just under the floating reading bar
      let cur = 0;
      for (let i = 0; i < chapters.length; i++) {
        const node = chapterNode(chapters[i].chapterId);
        if (node && node.getBoundingClientRect().top <= line) cur = i;
      }
      // At the very end a short last chapter never reaches the line: it is still the one being read.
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

  // A chapter counts as read once its last line has been on screen.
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

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const out: Array<{ chapter: APlusNoteChapter; block: number; snippet: string }> = [];
    for (const c of chapters)
      blocksOf(c.markdown).forEach((b, i) => {
        const at = b.toLowerCase().indexOf(q);
        if (at >= 0 && out.length < 40)
          out.push({
            chapter: c,
            block: i,
            snippet: b.slice(Math.max(0, at - 40), at + 90).replace(/\s+/g, " "),
          });
      });
    return out;
  }, [chapters, query]);

  if (chapters.length === 0)
    return (
      <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
        {loadingRemote
          ? "Loading your synced Smart Notes from the cloud…"
          : "The notes for this study set are not available on this device."}
      </div>
    );

  // Scrolls to a chapter (or one of its sections), drawing it first if it is not drawn yet. The
  // page is updated at once (flushSync), so the target is measured where it will really be, even
  // after the search results close. Until every chapter is drawn the jump is instant: a long smooth
  // scroll would aim at a position that moves when the chapters above it are drawn.
  const goTo = (chapterId: string, block?: number) => {
    flushSync(() => {
      setQuery("");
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

  const jumpToSection = (i: number) => {
    const node = goTo(active.chapterId, i);
    // Focus moves with the reader (without scrolling again), so the menu does not pull it back.
    node?.focus({ preventScroll: true });
  };

  const readPct = Math.round((view.read.length / chapters.length) * 100);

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

  const toolbarButton =
    "inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold transition-colors hover:bg-muted";

  return (
    <div ref={wrapRef} className="space-y-4">
      {/* Search and tools */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3">
        <div className="relative min-w-[180px] flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search all notes…"
            aria-label="Search notes"
            className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-8 text-sm"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setKeyOnly((k) => !k)}
          aria-pressed={keyOnly}
          className={cn(toolbarButton, keyOnly && "bg-amber-500/15 text-amber-700 dark:text-amber-300")}
          title="Focus on key definitions, formulas, and exam summaries"
        >
          <Lightbulb className="size-3.5" /> {keyOnly ? "Full Notes" : "Key Points"}
        </button>
        {onAskChapter && active && (
          <button
            type="button"
            onClick={() => onAskChapter(active.title, active.markdown.slice(0, 4200))}
            className={toolbarButton}
            title="Ask AI Tutor about the active chapter"
          >
            <MessageSquare className="size-3.5" /> Ask Chapter
          </button>
        )}
        {onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            className={toolbarButton}
            title="Regenerate Smart Notes from your source document"
          >
            <RefreshCw className="size-3.5" /> Regenerate
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowBookmarks((s) => !s)}
          aria-pressed={showBookmarks}
          className={cn(toolbarButton, showBookmarks && "bg-sky-500/10 text-sky-700")}
        >
          <BookmarkCheck className="size-3.5" /> Bookmarks ({view.bookmarks.length})
        </button>
        <button
          type="button"
          onClick={() => setShowReport((s) => !s)}
          aria-pressed={showReport}
          className={cn(toolbarButton, showReport && "bg-sky-500/10 text-sky-700")}
        >
          <ShieldCheck className="size-3.5" /> Quality report
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className={toolbarButton} aria-label="Export these notes">
              <Download className="size-3.5" /> Export <ChevronDown className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>Export all chapters</DropdownMenuLabel>
            <DropdownMenuSeparator />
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

      {showReport && <APlusReportCard report={meta.report} onUpgrade={onUpgrade} />}

      {query.trim().length >= 2 && (
        <div className="rounded-2xl border border-border bg-card p-2">
          <p className="px-2 py-1 text-xs font-semibold text-muted-foreground">
            {results.length} match(es)
          </p>
          <ul className="max-h-64 overflow-y-auto">
            {results.map((r, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => goTo(r.chapter.chapterId, r.block)}
                  className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <span className="text-xs font-semibold text-sky-600">{r.chapter.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    …{r.snippet}…
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {showBookmarks && (
        <div className="rounded-2xl border border-border bg-card p-2">
          {view.bookmarks.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">
              Tap the bookmark icon next to any section to save it here.
            </p>
          ) : (
            view.bookmarks.map((b) => {
              const [cid, bi] = b.split("#");
              const ch = chapters.find((c) => c.chapterId === cid);
              const heading = ch
                ? blocksOf(ch.markdown)
                    [Number(bi)]?.split("\n")[0]
                    .replace(/^#+\s*/, "")
                : "";
              return ch ? (
                <button
                  key={b}
                  type="button"
                  onClick={() => goTo(cid, Number(bi))}
                  className="block w-full rounded-lg px-3 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <span className="font-semibold">{heading}</span>{" "}
                  <span className="text-xs text-muted-foreground">· {ch.title}</span>
                </button>
              ) : null;
            })
          )}
        </div>
      )}

      {/* Reading bar: stays at the top while reading. Chapters, where you are, and a jump list. */}
      <nav
        aria-label="Chapters and sections"
        className="sticky top-1 z-20 overflow-hidden rounded-xl border border-border bg-card/95 shadow-sm backdrop-blur"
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
                    title={c.title}
                    aria-current={isActive ? "true" : undefined}
                    data-active-chapter={isActive}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                      isActive
                        ? "border-sky-500 bg-sky-500 text-white"
                        : "border-border hover:bg-muted",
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
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-card to-transparent"
            />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Jump to a section of this chapter"
                className="inline-flex h-8 min-w-0 max-w-[15rem] shrink-0 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-semibold transition-colors hover:bg-muted"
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
                Chapter {idx + 1} of {chapters.length} · {readPct}% of the notes read
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {sectionTitles.map((title, i) => (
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
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div aria-hidden className="h-0.5 bg-muted">
          <div ref={progressRef} className="h-full w-0 bg-emerald-500" />
        </div>
      </nav>

      {/* Content: every chapter, one after another */}
      <div className="space-y-10">
        {chapters.map((c, ci) => (
          <section
            key={c.chapterId}
            id={`aplus_ch_${c.chapterId}`}
            aria-label={`Chapter ${ci + 1}: ${c.title}`}
            className="scroll-mt-16 space-y-2"
          >
            <div className="flex items-center gap-3">
              <p
                className="min-w-0 truncate text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                title={`Source: ${meta.fileName} · ${c.range}`}
              >
                Chapter {ci + 1} of {chapters.length} · {c.range}
                <span className="hidden sm:inline"> · {meta.fileName}</span>
              </p>
              <div aria-hidden className="h-px min-w-6 flex-1 bg-border" />
            </div>
            {!drawn.has(c.chapterId) ? (
              <div
                aria-hidden
                style={{ height: Math.max(480, Math.round(c.markdown.length * PX_PER_CHAR)) }}
                className="flex items-start justify-center rounded-xl bg-muted/40 pt-8 text-xs text-muted-foreground"
              >
                Loading chapter…
              </div>
            ) : (
              <>
                {c.engine === "offline" && (
                  <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300">
                    <p className="min-w-0 flex-1">
                      The AI was not available when this chapter was written, so it was put together
                      directly from your document. It is shorter and plainer than AI-written notes.
                    </p>
                    {onUpgrade && (
                      <button
                        type="button"
                        onClick={onUpgrade}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 font-bold text-white hover:bg-sky-700"
                      >
                        <Sparkles className="size-3.5" /> Improve with AI
                      </button>
                    )}
                  </div>
                )}
                {(() => {
                  const blocks = blockLists[ci];
                  const visibleSet = keyOnly ? new Set(keyBlocks(blocks)) : null;
                  const weakForChapter = weakItems({
                    chapterId: c.chapterId,
                    title: c.title,
                    questions: examQuestions,
                    wrong: wrongMap,
                    cards: studySet.flashcards,
                  });
                  return (
                    <>
                      {weakForChapter.length > 0 && (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                          <p className="font-bold text-amber-800 dark:text-amber-300">
                            Weak spots in this chapter ({weakForChapter.length})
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
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-background/80 px-2 py-1 text-[11px] font-medium hover:bg-background disabled:opacity-60"
                                >
                                  <span className="max-w-[200px] truncate">{w.prompt}</span>
                                  {blk >= 0 && <span className="text-sky-600">→ Jump</span>}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {blocks.map((b, i) => {
                        if (visibleSet && !visibleSet.has(i)) return null;
                        const key = `${c.chapterId}#${i}`;
                        return (
                          <NoteBlock
                            key={key}
                            id={`aplus-${c.chapterId}-${i}`}
                            blockKey={key}
                            content={b}
                            saved={view.bookmarks.includes(key)}
                            onToggle={stableToggleBookmark}
                          />
                        );
                      })}
                    </>
                  );
                })()}
                <div data-chapter-end={c.chapterId} className="h-px" />
              </>
            )}
          </section>
        ))}
      </div>

      <div className="mb-2 flex flex-col items-center gap-2 rounded-2xl border border-border bg-card px-4 py-6 text-center">
        <CheckCircle2 className="size-6 text-emerald-500" aria-hidden />
        <p className="text-sm font-semibold">
          End of the notes · {chapters.length} chapter{chapters.length === 1 ? "" : "s"}
        </p>
        <p className="text-xs text-muted-foreground">
          {view.read.length} of {chapters.length} read
        </p>
        <button
          type="button"
          onClick={() => scroller()?.scrollTo({ top: 0, behavior: "smooth" })}
          className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-muted"
        >
          <ArrowUp className="size-4" /> Back to top
        </button>
      </div>
    </div>
  );
}
