import {
  ArrowLeft,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  ChevronsDown,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUp,
  Coffee,
  Download,
  ExternalLink,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  MoreVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ScrollText,
  Sun,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

if (typeof window !== "undefined") {
  import("react-pdf/dist/Page/AnnotationLayer.css");
  import("react-pdf/dist/Page/TextLayer.css");
}

import { Progress } from "@/components/ui/progress";
import { encodePdfPath, getBookPdfUrl } from "@/lib/book-pdfs";
import { downloadMediaFile, getDocumentFormat } from "@/lib/media-store";
import { useReadingTimer } from "@/hooks/use-reading-timer";
import { useReadingPosition } from "@/hooks/use-reading-position";
import type { LibraryBook } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

type PdfModule = typeof import("react-pdf");

type BookPdfViewerProps = {
  book: LibraryBook;
  onClose: () => void;
};

type ReaderTheme = "light" | "sepia" | "dark";
const READER_THEME_KEY = "study2earn-reader-theme";

type ScrollMode = "vertical" | "single";
const READER_SCROLL_MODE_KEY = "study2earn-reader-scroll-mode";

function readStoredTheme(): ReaderTheme {
  if (typeof window === "undefined") return "light";
  const v = localStorage.getItem(READER_THEME_KEY);
  return v === "sepia" || v === "dark" ? v : "light";
}

function readStoredScrollMode(): ScrollMode {
  if (typeof window === "undefined") return "vertical";
  const v = localStorage.getItem(READER_SCROLL_MODE_KEY);
  return v === "single" ? "single" : "vertical";
}

/** Reading-comfort presets — dims the surrounding chrome, styles header & footer, and tints the page itself. */
const READER_THEMES: Record<
  ReaderTheme,
  {
    shell: string;
    mainBg: string;
    barBg: string;
    barBorder: string;
    textColor: string;
    mutedText: string;
    btnHover: string;
    activeBtn: string;
    inputBg: string;
    sliderTrack: string;
    sliderThumb: string;
    pageFilter: string;
    label: string;
  }
> = {
  light: {
    shell: "bg-[#f3f4f8]",
    mainBg: "bg-[#e8eaf0]",
    barBg: "bg-white/95 backdrop-blur-md",
    barBorder: "border-slate-200/80 shadow-xs",
    textColor: "text-slate-800",
    mutedText: "text-slate-400",
    btnHover: "hover:bg-slate-100 hover:text-slate-900 text-slate-600",
    activeBtn: "bg-brand-navy text-white hover:bg-brand-navy/90",
    inputBg: "bg-slate-50 border-slate-200 text-slate-900 focus:border-brand-gold",
    sliderTrack: "bg-slate-200",
    sliderThumb: "accent-brand-navy",
    pageFilter: "",
    label: "Light",
  },
  sepia: {
    shell: "bg-[#f4ecd8]",
    mainBg: "bg-[#ecdfc0]",
    barBg: "bg-[#f7f0e0]/95 backdrop-blur-md",
    barBorder: "border-[#e0d2b4] shadow-xs",
    textColor: "text-[#3f3123]",
    mutedText: "text-[#8a765d]",
    btnHover: "hover:bg-[#ebdcc0] hover:text-[#281e13] text-[#5e4b37]",
    activeBtn: "bg-[#8a5323] text-white hover:bg-[#78471c]",
    inputBg: "bg-[#faedd7] border-[#e0d2b4] text-[#3f3123] focus:border-[#8a5323]",
    sliderTrack: "bg-[#decbb0]",
    sliderThumb: "accent-[#8a5323]",
    pageFilter: "sepia(0.4) saturate(1.15) brightness(0.98)",
    label: "Sepia",
  },
  dark: {
    shell: "bg-[#121214]",
    mainBg: "bg-[#0c0c0e]",
    barBg: "bg-[#18181c]/95 backdrop-blur-md",
    barBorder: "border-white/10 shadow-xs",
    textColor: "text-slate-100",
    mutedText: "text-slate-400",
    btnHover: "hover:bg-white/10 hover:text-white text-slate-300",
    activeBtn: "bg-brand-gold text-slate-950 font-bold hover:bg-amber-400",
    inputBg: "bg-slate-900 border-white/15 text-slate-100 focus:border-brand-gold",
    sliderTrack: "bg-slate-800",
    sliderThumb: "accent-brand-gold",
    pageFilter: "invert(0.92) hue-rotate(180deg) brightness(0.92) contrast(0.95)",
    label: "Dark",
  },
};

export function BookPdfViewer({ book, onClose }: BookPdfViewerProps) {
  const pdfUrl = getBookPdfUrl(book);
  const [pdfModule, setPdfModule] = useState<PdfModule | null>(null);
  const position = useReadingPosition(book.id);

  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [containerWidth, setContainerWidth] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [inputVal, setInputVal] = useState("1");
  const [sessionSecs, setSessionSecs] = useState(0);
  const [xpEarned, setXpEarned] = useState(0);
  const [theme, setTheme] = useState<ReaderTheme>(readStoredTheme);
  const [scrollMode, setScrollMode] = useState<ScrollMode>(readStoredScrollMode);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resumeBanner, setResumeBanner] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scrubbingPage, setScrubbingPage] = useState<number | null>(null);
  const [loadProgress, setLoadProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [docReloadKey, setDocReloadKey] = useState(0);

  // Count reading time only while a document is actually open — a failed or still-loading file
  // must not keep "earning XP".
  useReadingTimer(numPages > 0 && !loadError, book.id, book.name);

  useEffect(() => {
    setNumPages(0);
    setLoadProgress(null);
    setLoadError(null);
    setSidebarOpen(false);
    setBookmarksOpen(false);
    setMobileMenuOpen(false);
  }, [pdfUrl]);

  const mainRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const resumedRef = useRef(false);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void import("react-pdf").then((module) => {
      if (cancelled) return;
      module.pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();
      setPdfModule(module);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const isProgrammaticScroll = useRef(false);

  const scrollToPage = useCallback(
    (targetPage: number, behavior: ScrollBehavior = "smooth") => {
      const p = Math.max(1, Math.min(targetPage, numPages || targetPage));
      setCurrentPage(p);
      if (scrollMode === "vertical") {
        isProgrammaticScroll.current = true;
        const el = document.getElementById(`pdf-page-${p}`);
        if (el) {
          el.scrollIntoView({ behavior, block: "start" });
        }
        setTimeout(() => {
          isProgrammaticScroll.current = false;
        }, 600);
      }
    },
    [numPages, scrollMode],
  );

  const toggleScrollMode = useCallback(() => {
    setScrollMode((m) => {
      const nextMode = m === "vertical" ? "single" : "vertical";
      if (nextMode === "vertical") {
        setTimeout(() => {
          document
            .getElementById(`pdf-page-${currentPage}`)
            ?.scrollIntoView({ behavior: "instant", block: "start" });
        }, 60);
      }
      return nextMode;
    });
  }, [currentPage]);

  const prev = useCallback(() => {
    if (scrollMode === "vertical") {
      scrollToPage(currentPage - 1, "smooth");
    } else {
      setCurrentPage((p) => Math.max(p - 1, 1));
    }
  }, [scrollMode, currentPage, scrollToPage]);

  const next = useCallback(() => {
    if (scrollMode === "vertical") {
      scrollToPage(currentPage + 1, "smooth");
    } else {
      setCurrentPage((p) => Math.min(p + 1, numPages));
    }
  }, [scrollMode, currentPage, numPages, scrollToPage]);

  const jumpFirst = useCallback(() => {
    if (scrollMode === "vertical") {
      scrollToPage(1, "smooth");
    } else {
      setCurrentPage(1);
    }
  }, [scrollMode, scrollToPage]);

  const jumpLast = useCallback(() => {
    if (scrollMode === "vertical") {
      scrollToPage(numPages || 1, "smooth");
    } else {
      setCurrentPage(numPages || 1);
    }
  }, [scrollMode, numPages, scrollToPage]);

  const jumpBack10 = useCallback(() => {
    if (scrollMode === "vertical") {
      scrollToPage(currentPage - 10, "smooth");
    } else {
      setCurrentPage((p) => Math.max(p - 10, 1));
    }
  }, [scrollMode, currentPage, scrollToPage]);

  const jumpForward10 = useCallback(() => {
    if (scrollMode === "vertical") {
      scrollToPage(currentPage + 10, "smooth");
    } else {
      setCurrentPage((p) => Math.min(p + 10, numPages || 1));
    }
  }, [scrollMode, currentPage, numPages, scrollToPage]);

  useEffect(() => setInputVal(String(currentPage)), [currentPage]);

  useEffect(() => {
    if (scrollMode === "single") {
      mainRef.current?.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [currentPage, scrollMode]);

  useEffect(() => {
    localStorage.setItem(READER_THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(READER_SCROLL_MODE_KEY, scrollMode);
  }, [scrollMode]);

  // Jump back to where the student left off, once, the first time the doc reports its page count.
  useEffect(() => {
    if (resumedRef.current || numPages === 0) return;
    resumedRef.current = true;
    const saved = position.lastPage;
    if (saved > 1 && saved <= numPages) {
      setCurrentPage(saved);
      setResumeBanner(true);
      if (scrollMode === "vertical") {
        setTimeout(() => {
          document
            .getElementById(`pdf-page-${saved}`)
            ?.scrollIntoView({ behavior: "instant", block: "start" });
        }, 150);
      }
      const t = setTimeout(() => setResumeBanner(false), 4000);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numPages, scrollMode]);

  // IntersectionObserver to sync currentPage with whichever page is prominently visible in the vertical viewport
  useEffect(() => {
    if (scrollMode !== "vertical" || numPages === 0) return;
    const container = mainRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (isProgrammaticScroll.current) return;
        const visibleEntries = entries.filter((e) => e.isIntersecting);
        if (visibleEntries.length > 0) {
          visibleEntries.sort((a, b) => b.intersectionRatio - a.intersectionRatio);
          const pageAttr = visibleEntries[0].target.getAttribute("data-page-number");
          if (pageAttr) {
            const pageNum = parseInt(pageAttr, 10);
            if (pageNum >= 1 && pageNum <= numPages) {
              setCurrentPage(pageNum);
            }
          }
        }
      },
      {
        root: container,
        rootMargin: "-15% 0px -40% 0px",
        threshold: [0.1, 0.3, 0.5, 0.7],
      },
    );

    const pageElements = container.querySelectorAll("[data-page-number]");
    pageElements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [scrollMode, numPages, scale]);

  // Remember the current page so next time we can resume here.
  useEffect(() => {
    if (numPages === 0) return;
    position.savePage(currentPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, numPages]);

  const isBookmarked = position.bookmarks.includes(currentPage);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (
        e.key === "ArrowRight" ||
        (e.key === "ArrowDown" && scrollMode === "single") ||
        e.key === " "
      ) {
        e.preventDefault();
        next();
      }
      if (e.key === "ArrowLeft" || (e.key === "ArrowUp" && scrollMode === "single")) {
        e.preventDefault();
        prev();
      }
      if (e.key === "v" || e.key === "V") {
        e.preventDefault();
        toggleScrollMode();
      }
      if (e.key === "Home") {
        e.preventDefault();
        jumpFirst();
      }
      if (e.key === "End") {
        e.preventDefault();
        jumpLast();
      }
      if (e.key === "PageUp") {
        e.preventDefault();
        jumpBack10();
      }
      if (e.key === "PageDown") {
        e.preventDefault();
        jumpForward10();
      }
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFullscreen();
      }
      if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        position.toggleBookmark(currentPage);
      }
      if (e.key === "+" || e.key === "=") setScale((s) => Math.min(+(s + 0.1).toFixed(1), 2.5));
      if (e.key === "-") setScale((s) => Math.max(+(s - 0.1).toFixed(1), 0.5));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    onClose,
    next,
    prev,
    jumpFirst,
    jumpLast,
    jumpBack10,
    jumpForward10,
    toggleFullscreen,
    toggleScrollMode,
    scrollMode,
    position,
    currentPage,
  ]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setContainerWidth(el.clientWidth));
    ro.observe(el);
    setContainerWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setSessionSecs((s) => {
        const next = s + 1;
        if (next > 0 && next % 30 === 0) setXpEarned((x) => x + 5);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const progressPct = numPages > 0 ? Math.round((currentPage / numPages) * 100) : 0;
  const effectiveWidth =
    containerWidth > 0 ? containerWidth : typeof window !== "undefined" ? window.innerWidth : 1024;
  const isDesktop = effectiveWidth >= 1024;
  const sidebarW = isDesktop && sidebarOpen ? 216 : 0;
  const horizontalGutter = effectiveWidth < 640 ? 16 : effectiveWidth < 1024 ? 48 : 88;
  const fitPageWidth = Math.max(240, Math.min(effectiveWidth - sidebarW - horizontalGutter, 900));
  const mainPageWidth =
    containerWidth > 0 ? Math.min(Math.round(fitPageWidth * scale), 2000) : undefined;
  const PdfDocument = pdfModule?.Document;
  const PdfPage = pdfModule?.Page;

  const currentTheme = READER_THEMES[theme];
  const cycleTheme = () => {
    setTheme((prevTheme) =>
      prevTheme === "light" ? "sepia" : prevTheme === "sepia" ? "dark" : "light",
    );
  };
  const closeDrawerOnMobile = () => {
    if (!isDesktop) setSidebarOpen(false);
  };
  const commitPageInput = (raw: string) => {
    const v = parseInt(raw, 10);
    if (v >= 1 && v <= numPages) scrollToPage(v, "smooth");
    else setInputVal(String(currentPage));
  };

  return (
    <div className={cn("fixed inset-0 z-50 flex flex-col transition-colors", currentTheme.shell)}>
      {/* ── Top bar ── */}
      <header
        className={cn(
          "relative flex h-13 sm:h-14 shrink-0 items-center gap-1.5 sm:gap-2.5 border-b px-2.5 sm:px-4 shadow-xs transition-colors z-30",
          currentTheme.barBg,
          currentTheme.barBorder,
        )}
      >
        {/* Back */}
        <button
          type="button"
          onClick={onClose}
          title="Back to Library (Esc)"
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition",
            currentTheme.btnHover,
          )}
        >
          <ArrowLeft className="size-4" />
          <span className="hidden sm:inline">Library</span>
        </button>

        {/* Sidebar drawer toggle (Pages) */}
        <button
          type="button"
          onClick={() => setSidebarOpen((o) => !o)}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition",
            sidebarOpen ? currentTheme.activeBtn : currentTheme.btnHover,
          )}
          aria-label={sidebarOpen ? "Hide pages" : "Show pages"}
          title={sidebarOpen ? "Hide pages" : "Show pages"}
        >
          {sidebarOpen ? (
            <PanelLeftClose className="size-4" />
          ) : (
            <PanelLeftOpen className="size-4" />
          )}
          <span className="hidden xl:inline">Pages</span>
        </button>

        <div
          className={cn(
            "h-5 w-px opacity-20 shrink-0",
            theme === "dark" ? "bg-white" : "bg-slate-400",
          )}
        />

        {/* Title & concise book meta */}
        <div className="min-w-0 flex-1 pr-1">
          <h1
            className={cn(
              "truncate font-semibold text-xs sm:text-sm leading-tight",
              currentTheme.textColor,
            )}
          >
            {book.name}
          </h1>
          <p
            className={cn(
              "truncate text-[11px] leading-tight hidden sm:block",
              currentTheme.mutedText,
            )}
          >
            {book.courseCode ? `${book.courseCode} · ` : ""}
            {book.category} · {numPages ? `${numPages} pages` : "Loading…"}
          </p>
        </div>

        {/* Zoom + 1-click Fit reset (visible sm+) */}
        <div
          className={cn(
            "hidden sm:flex shrink-0 items-center gap-0.5 rounded-lg border p-0.5",
            currentTheme.inputBg,
          )}
        >
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(+(s - 0.1).toFixed(1), 0.5))}
            className={cn("rounded p-1.5 transition", currentTheme.btnHover)}
            aria-label="Zoom out"
            title="Zoom out (-)"
          >
            <Minus className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setScale(1.0)}
            title="Reset zoom to fit width (100%)"
            className={cn(
              "min-w-[44px] rounded px-1.5 py-1 text-center text-xs font-mono font-semibold tabular-nums transition",
              scale !== 1.0 ? currentTheme.activeBtn : currentTheme.btnHover,
            )}
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(+(s + 0.1).toFixed(1), 2.5))}
            className={cn("rounded p-1.5 transition", currentTheme.btnHover)}
            aria-label="Zoom in"
            title="Zoom in (+)"
          >
            <Plus className="size-3.5" />
          </button>
        </div>

        {/* Reading theme switcher: 3-way pill on sm+, single tap cycle on phone */}
        <button
          type="button"
          onClick={cycleTheme}
          title={`Reading mode: ${currentTheme.label} (tap to switch)`}
          aria-label={`Switch reading theme (currently ${currentTheme.label})`}
          className={cn(
            "sm:hidden flex shrink-0 items-center justify-center rounded-lg border p-1.5 transition",
            currentTheme.inputBg,
          )}
        >
          {theme === "light" ? (
            <Sun className="size-4" />
          ) : theme === "sepia" ? (
            <Coffee className="size-4" />
          ) : (
            <Moon className="size-4" />
          )}
        </button>

        <div
          className={cn(
            "hidden sm:flex shrink-0 items-center gap-0.5 rounded-lg border p-0.5",
            currentTheme.inputBg,
          )}
        >
          {(Object.keys(READER_THEMES) as ReaderTheme[]).map((t) => {
            const Icon = t === "light" ? Sun : t === "sepia" ? Coffee : Moon;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTheme(t)}
                title={`${READER_THEMES[t].label} reading mode`}
                aria-label={`${READER_THEMES[t].label} reading mode`}
                aria-pressed={theme === t}
                className={cn(
                  "rounded p-1.5 transition",
                  theme === t ? currentTheme.activeBtn : currentTheme.btnHover,
                )}
              >
                <Icon className="size-3.5" />
              </button>
            );
          })}
        </div>

        {/* Continuous Vertical vs Single Page layout toggle */}
        <div
          className={cn(
            "flex shrink-0 items-center gap-0.5 rounded-lg border p-0.5",
            currentTheme.inputBg,
          )}
        >
          <button
            type="button"
            onClick={() => {
              if (scrollMode !== "vertical") toggleScrollMode();
            }}
            title="Continuous Vertical Scroll (V)"
            aria-label="Continuous Vertical Scroll mode"
            aria-pressed={scrollMode === "vertical"}
            className={cn(
              "flex items-center gap-1 rounded p-1.5 sm:px-2 sm:py-1 text-xs font-semibold transition",
              scrollMode === "vertical" ? currentTheme.activeBtn : currentTheme.btnHover,
            )}
          >
            <ScrollText className="size-3.5" />
            <span className="hidden xl:inline">Vertical</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (scrollMode !== "single") toggleScrollMode();
            }}
            title="Single Page View (V)"
            aria-label="Single Page View mode"
            aria-pressed={scrollMode === "single"}
            className={cn(
              "flex items-center gap-1 rounded p-1.5 sm:px-2 sm:py-1 text-xs font-semibold transition",
              scrollMode === "single" ? currentTheme.activeBtn : currentTheme.btnHover,
            )}
          >
            <BookOpen className="size-3.5" />
            <span className="hidden xl:inline">Single</span>
          </button>
        </div>

        {/* Bookmark controls */}
        <div className="relative shrink-0">
          <div
            className={cn(
              "flex items-center gap-0.5 rounded-lg border p-0.5",
              currentTheme.inputBg,
            )}
          >
            <button
              type="button"
              onClick={() => position.toggleBookmark(currentPage)}
              title={isBookmarked ? "Remove bookmark (B)" : "Bookmark this page (B)"}
              aria-label={isBookmarked ? "Remove bookmark" : "Bookmark this page"}
              aria-pressed={isBookmarked}
              className={cn(
                "rounded p-1.5 transition",
                isBookmarked ? "bg-amber-400 text-slate-950 shadow-xs" : currentTheme.btnHover,
              )}
            >
              {isBookmarked ? (
                <BookmarkCheck className="size-3.5 fill-current" />
              ) : (
                <Bookmark className="size-3.5" />
              )}
            </button>
            {position.bookmarks.length > 0 && (
              <button
                type="button"
                onClick={() => setBookmarksOpen((o) => !o)}
                title="Jump to a bookmark"
                aria-label="Jump to a bookmark"
                className={cn(
                  "rounded px-1.5 py-1 text-[11px] font-bold tabular-nums transition",
                  currentTheme.btnHover,
                )}
              >
                {position.bookmarks.length}
              </button>
            )}
          </div>
          {bookmarksOpen && position.bookmarks.length > 0 && (
            <div
              className={cn(
                "absolute right-0 top-full z-40 mt-2 w-48 rounded-xl border p-1.5 shadow-xl backdrop-blur-md",
                currentTheme.barBg,
                currentTheme.barBorder,
              )}
            >
              <div className="flex items-center justify-between px-2 py-1">
                <p
                  className={cn(
                    "text-[10px] font-bold uppercase tracking-wider",
                    currentTheme.mutedText,
                  )}
                >
                  Bookmarks
                </p>
                <button
                  type="button"
                  onClick={() => setBookmarksOpen(false)}
                  className={cn("rounded p-1 transition", currentTheme.btnHover)}
                  aria-label="Close bookmarks"
                >
                  <X className="size-3" />
                </button>
              </div>
              {position.bookmarks.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    scrollToPage(p, "smooth");
                    setBookmarksOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-medium transition",
                    p === currentPage ? currentTheme.activeBtn : currentTheme.btnHover,
                  )}
                >
                  <span>Page {p}</span>
                  {p === currentPage && <span className="text-amber-400 font-bold">●</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Native Open & Download controls (md+) */}
        <div className="hidden md:flex shrink-0 items-center gap-1">
          <a
            href={encodePdfPath(pdfUrl)}
            target="_blank"
            rel="noopener noreferrer"
            title="Open raw PDF in a new browser tab"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition",
              currentTheme.barBorder,
              currentTheme.btnHover,
            )}
          >
            <ExternalLink className="size-3.5" />
            <span className="hidden xl:inline">Open tab</span>
          </a>
          <button
            type="button"
            onClick={() => void downloadMediaFile(pdfUrl, `${book.short}.pdf`)}
            title="Download PDF"
            aria-label="Download PDF"
            className={cn(
              "rounded-lg border p-1.5 transition",
              currentTheme.barBorder,
              currentTheme.btnHover,
            )}
          >
            <Download className="size-3.5" />
          </button>
        </div>

        {/* Mobile/Tablet overflow menu (< md): Zoom, Open, Download, Fullscreen, Session XP */}
        <div className="relative md:hidden shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-label="Reader options"
            title="Zoom, download & options"
            className={cn(
              "flex items-center justify-center rounded-lg border p-1.5 transition",
              mobileMenuOpen ? currentTheme.activeBtn : currentTheme.inputBg,
            )}
          >
            <MoreVertical className="size-4" />
          </button>
          {mobileMenuOpen && (
            <div
              className={cn(
                "absolute right-0 top-full z-40 mt-2 w-60 rounded-2xl border p-3 shadow-2xl space-y-3",
                currentTheme.barBg,
                currentTheme.barBorder,
              )}
            >
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    "text-[11px] font-bold uppercase tracking-wider",
                    currentTheme.mutedText,
                  )}
                >
                  Zoom & View
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn("rounded p-1", currentTheme.btnHover)}
                  aria-label="Close options"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              <div
                className={cn(
                  "flex items-center justify-between rounded-xl border p-1",
                  currentTheme.inputBg,
                )}
              >
                <button
                  type="button"
                  onClick={() => setScale((s) => Math.max(+(s - 0.1).toFixed(1), 0.5))}
                  className={cn("rounded-lg p-2 transition", currentTheme.btnHover)}
                  aria-label="Zoom out"
                >
                  <Minus className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setScale(1.0)}
                  className="text-xs font-mono font-bold px-2 py-1"
                >
                  {Math.round(scale * 100)}% · Fit
                </button>
                <button
                  type="button"
                  onClick={() => setScale((s) => Math.min(+(s + 0.1).toFixed(1), 2.5))}
                  className={cn("rounded-lg p-2 transition", currentTheme.btnHover)}
                  aria-label="Zoom in"
                >
                  <Plus className="size-4" />
                </button>
              </div>

              {/* Mobile Layout Mode Selection */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "text-[11px] font-bold uppercase tracking-wider",
                      currentTheme.mutedText,
                    )}
                  >
                    Layout Mode
                  </span>
                  <span className="text-[10px] text-brand-gold font-mono font-bold">
                    {scrollMode === "vertical" ? "Continuous" : "Single Page"}
                  </span>
                </div>
                <div
                  className={cn(
                    "grid grid-cols-2 gap-1 rounded-xl border p-1",
                    currentTheme.inputBg,
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (scrollMode !== "vertical") toggleScrollMode();
                      setMobileMenuOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition",
                      scrollMode === "vertical" ? currentTheme.activeBtn : currentTheme.btnHover,
                    )}
                  >
                    <ScrollText className="size-3.5" />
                    Vertical
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (scrollMode !== "single") toggleScrollMode();
                      setMobileMenuOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition",
                      scrollMode === "single" ? currentTheme.activeBtn : currentTheme.btnHover,
                    )}
                  >
                    <BookOpen className="size-3.5" />
                    Single
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <a
                  href={encodePdfPath(pdfUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition",
                    currentTheme.barBorder,
                    currentTheme.btnHover,
                  )}
                >
                  <ExternalLink className="size-3.5" />
                  Open PDF
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void downloadMediaFile(pdfUrl, `${book.short}.pdf`);
                  }}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition",
                    currentTheme.barBorder,
                    currentTheme.btnHover,
                  )}
                >
                  <Download className="size-3.5" />
                  Save PDF
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  toggleFullscreen();
                  setMobileMenuOpen(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition",
                  currentTheme.barBorder,
                  currentTheme.btnHover,
                )}
              >
                <span>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
                {isFullscreen ? (
                  <Minimize2 className="size-3.5" />
                ) : (
                  <Maximize2 className="size-3.5" />
                )}
              </button>
              <div
                className={cn(
                  "flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold",
                  xpEarned > 0
                    ? "border-amber-400/40 bg-amber-400/10 text-amber-500"
                    : currentTheme.barBorder,
                )}
              >
                <span className="flex items-center gap-1.5">
                  <Zap className="size-3.5 fill-amber-400 text-amber-400" />
                  {xpEarned > 0 ? `+${xpEarned} XP` : "Earning XP…"}
                </span>
                <span className="font-mono text-[11px] opacity-75">
                  {String(Math.floor(sessionSecs / 60)).padStart(2, "0")}:
                  {String(sessionSecs % 60).padStart(2, "0")}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Session XP indicator (md+) */}
        <div
          className={cn(
            "shrink-0 hidden lg:flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors duration-700",
            xpEarned > 0
              ? "border-amber-400/40 bg-amber-400/10 text-amber-500 font-bold"
              : cn(currentTheme.barBorder, currentTheme.mutedText),
          )}
        >
          <Zap className="size-3.5 fill-amber-400 text-amber-400" />
          {xpEarned > 0 ? `+${xpEarned} XP` : "Earning XP…"}
          <span className="ml-1 font-mono text-[10px] opacity-75">
            {String(Math.floor(sessionSecs / 60)).padStart(2, "0")}:
            {String(sessionSecs % 60).padStart(2, "0")}
          </span>
        </div>
      </header>

      {/* Reading progress bar */}
      <Progress
        value={progressPct}
        className="h-1 shrink-0 rounded-none bg-black/10 [&>div]:bg-gradient-to-r [&>div]:from-amber-400 [&>div]:to-brand-gold [&>div]:transition-all [&>div]:duration-300"
      />

      {/* ── Body ── */}
      <div ref={containerRef} className="relative flex min-h-0 flex-1 overflow-hidden">
        {PdfDocument && PdfPage ? (
          <>
            <PdfDocument
              key={`${pdfUrl}:${docReloadKey}`}
              file={pdfUrl}
              onLoadSuccess={({ numPages: n }) => {
                setNumPages(n);
                setLoadError(null);
                setLoadProgress(null);
              }}
              onLoadProgress={({ loaded, total }) => {
                setLoadProgress({ loaded, total });
              }}
              onLoadError={(err) => {
                setLoadError(err?.message || "Failed to load PDF document.");
              }}
              className="flex min-h-0 flex-1 overflow-hidden"
              loading={null}
              error={null}
            >
              {/* Mobile/Tablet overlay backdrop when drawer is open */}
              {sidebarOpen && !isDesktop && (
                <div
                  aria-hidden="true"
                  onClick={() => setSidebarOpen(false)}
                  className="absolute inset-0 z-20 bg-black/40 backdrop-blur-[1px] lg:hidden"
                />
              )}

              {/* Left drawer: inline on desktop (lg+), slide-over overlay on mobile/tablet */}
              {sidebarOpen && (
                <aside
                  className={cn(
                    "flex w-[224px] lg:w-[216px] shrink-0 flex-col border-r shadow-xl lg:shadow-sm transition-colors",
                    !isDesktop && "absolute inset-y-0 left-0 z-30",
                    currentTheme.barBg,
                    currentTheme.barBorder,
                  )}
                >
                  {/* Drawer header */}
                  <div
                    className={cn(
                      "sticky top-0 z-10 border-b px-3 py-2.5 transition-colors",
                      currentTheme.barBg,
                      currentTheme.barBorder,
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <p className={cn("text-xs font-bold tabular-nums", currentTheme.textColor)}>
                        Page {currentPage}{" "}
                        <span className={cn("font-normal", currentTheme.mutedText)}>
                          / {numPages || "…"}
                        </span>
                      </p>
                      {!isDesktop && (
                        <button
                          type="button"
                          onClick={() => setSidebarOpen(false)}
                          aria-label="Close pages"
                          className={cn("rounded p-1", currentTheme.btnHover)}
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto">
                    {numPages === 0 ? (
                      <div className="flex flex-1 items-center justify-center py-8">
                        <div className="size-6 animate-spin rounded-full border-2 border-slate-200 border-t-brand-gold" />
                      </div>
                    ) : (
                      (() => {
                        const thumbPages =
                          numPages <= 150
                            ? Array.from({ length: numPages }, (_, i) => i + 1)
                            : (() => {
                                const start = Math.max(1, currentPage - 40);
                                const end = Math.min(numPages, currentPage + 40);
                                const set = new Set<number>([1]);
                                for (let p = start; p <= end; p++) set.add(p);
                                set.add(numPages);
                                return Array.from(set).sort((a, b) => a - b);
                              })();
                        return (
                          <div className="pb-4 pt-1">
                            {numPages > 150 && (
                              <p
                                className={cn("px-3 pt-1 pb-1 text-[10px]", currentTheme.mutedText)}
                              >
                                Window near p.{currentPage}
                              </p>
                            )}
                            {thumbPages.map((page) => (
                              <ThumbEntry
                                key={page}
                                page={page}
                                numPages={numPages}
                                current={currentPage}
                                bookmarked={position.bookmarks.includes(page)}
                                onClick={() => {
                                  scrollToPage(page, "smooth");
                                  closeDrawerOnMobile();
                                }}
                                PageComponent={PdfPage}
                                theme={theme}
                              />
                            ))}
                          </div>
                        );
                      })()
                    )}
                  </div>
                </aside>
              )}

              {/* Main reading viewport wrapper (keeps side nav arrows scoped outside sidebar) */}
              <div className="relative flex min-w-0 flex-1 overflow-hidden">
                {/* Desktop/Tablet left nav arrow */}
                <button
                  type="button"
                  onClick={prev}
                  disabled={currentPage <= 1}
                  aria-label="Previous page"
                  className={cn(
                    scrollMode === "vertical" ? "hidden" : "hidden md:flex",
                    "absolute left-3 top-1/2 z-20 -translate-y-1/2 size-10 items-center justify-center rounded-full border shadow-md backdrop-blur-xs transition-all hover:scale-105 active:scale-95 disabled:opacity-20 disabled:pointer-events-none",
                    currentTheme.barBg,
                    currentTheme.barBorder,
                    currentTheme.textColor,
                    currentTheme.btnHover,
                  )}
                >
                  <ChevronLeft className="size-5" />
                </button>

                {/* Main reading area */}
                <main
                  ref={mainRef}
                  className={cn(
                    "relative flex flex-1 flex-col items-center overflow-auto px-2 py-3 sm:px-6 sm:py-5 transition-colors scroll-smooth",
                    currentTheme.mainBg,
                  )}
                  onTouchStart={(e) => {
                    if (scrollMode === "single") setTouchStartX(e.touches[0].clientX);
                  }}
                  onTouchEnd={(e) => {
                    if (scrollMode !== "single" || touchStartX === null) return;
                    const dx = e.changedTouches[0].clientX - touchStartX;
                    if (Math.abs(dx) > 55) {
                      if (dx < 0) next();
                      else prev();
                    }
                    setTouchStartX(null);
                  }}
                >
                  {/* Resumed-position banner */}
                  {resumeBanner && (
                    <div className="pointer-events-none sticky top-2 z-20 rounded-full bg-brand-navy px-4 py-1.5 text-xs font-semibold text-white shadow-lg animate-in fade-in slide-in-from-top-2">
                      Resumed from page {currentPage}
                    </div>
                  )}

                  {/* PDF page */}
                  {numPages === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-4">
                      <div className="size-10 animate-spin rounded-full border-2 border-white/30 border-t-brand-gold" />
                      <p className={cn("text-sm", currentTheme.mutedText)}>
                        {loadProgress && loadProgress.total > 0
                          ? `Loading PDF… ${Math.min(100, Math.round((loadProgress.loaded / loadProgress.total) * 100))}% (${(loadProgress.loaded / (1024 * 1024)).toFixed(1)} MB)`
                          : loadProgress && loadProgress.loaded > 0
                            ? `Loading PDF… ${(loadProgress.loaded / (1024 * 1024)).toFixed(1)} MB`
                            : "Loading document…"}
                      </p>
                    </div>
                  ) : scrollMode === "vertical" ? (
                    /* ── CONTINUOUS VERTICAL SCROLL MODE ── */
                    <div className="flex flex-col items-center w-full max-w-full py-4 space-y-6 sm:space-y-8">
                      {Array.from({ length: numPages }).map((_, idx) => {
                        const pageNumber = idx + 1;
                        const isNear = Math.abs(pageNumber - currentPage) <= 2;
                        return (
                          <div
                            key={pageNumber}
                            id={`pdf-page-${pageNumber}`}
                            data-page-number={pageNumber}
                            className="flex flex-col items-center scroll-mt-6"
                          >
                            <div
                              className={cn(
                                "rounded-sm shadow-xl shadow-black/15 ring-1 ring-black/5 dark:ring-white/10 transition-[filter]",
                                pageNumber === currentPage && "ring-2 ring-brand-gold/60",
                              )}
                              style={
                                currentTheme.pageFilter
                                  ? { filter: currentTheme.pageFilter }
                                  : undefined
                              }
                            >
                              {isNear ? (
                                <PdfPage
                                  pageNumber={pageNumber}
                                  width={mainPageWidth}
                                  renderTextLayer
                                  renderAnnotationLayer
                                  className="rounded-sm"
                                  loading={
                                    <div
                                      className="aspect-[1/1.414] animate-pulse rounded-sm bg-slate-200/80 dark:bg-slate-800/80 flex items-center justify-center text-xs text-slate-400 font-mono"
                                      style={{ width: mainPageWidth ?? 680 }}
                                    >
                                      Page {pageNumber}
                                    </div>
                                  }
                                />
                              ) : (
                                <div
                                  className="aspect-[1/1.414] rounded-sm bg-white/60 dark:bg-slate-900/60 border border-slate-200/50 dark:border-white/5 flex flex-col items-center justify-center text-xs text-slate-400 font-mono select-none"
                                  style={{ width: mainPageWidth ?? 680 }}
                                >
                                  <span>Page {pageNumber}</span>
                                </div>
                              )}
                            </div>
                            {/* Page numbering label beneath each page */}
                            <div
                              className={cn(
                                "mt-2 text-[11px] font-mono select-none flex items-center gap-1.5",
                                currentTheme.mutedText,
                              )}
                            >
                              <span>Page {pageNumber}</span>
                              <span>/</span>
                              <span>{numPages}</span>
                              {position.bookmarks.includes(pageNumber) && (
                                <span className="text-amber-500 font-bold ml-1">★ Bookmarked</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* ── SINGLE PAGE FLIP MODE ── */
                    <div
                      className="my-auto rounded-sm shadow-2xl shadow-black/25 ring-1 ring-black/5 transition-[filter]"
                      style={
                        currentTheme.pageFilter ? { filter: currentTheme.pageFilter } : undefined
                      }
                    >
                      <PdfPage
                        key={currentPage}
                        pageNumber={currentPage}
                        width={mainPageWidth}
                        renderTextLayer
                        renderAnnotationLayer
                        className="rounded-sm"
                        loading={
                          <div
                            className="aspect-[1/1.414] animate-pulse rounded-sm bg-slate-200"
                            style={{ width: mainPageWidth ?? 680 }}
                          />
                        }
                      />
                    </div>
                  )}

                  {/* Floating quick vertical navigation pill */}
                  {scrollMode === "vertical" && numPages > 1 && (
                    <aside
                      aria-label="Vertical navigation controls"
                      className="fixed bottom-16 right-4 sm:right-6 z-30 flex flex-col items-center gap-1.5 rounded-2xl border p-1.5 shadow-2xl backdrop-blur-md animate-in fade-in-0 duration-300"
                      style={{
                        backgroundColor:
                          theme === "dark" ? "rgba(24,24,28,0.85)" : "rgba(255,255,255,0.9)",
                        borderColor:
                          theme === "dark" ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.1)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => mainRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
                        title="Scroll to Top"
                        aria-label="Scroll to top"
                        className={cn("rounded-xl p-1.5 transition", currentTheme.btnHover)}
                      >
                        <ChevronsUp className="size-4" />
                      </button>
                      <div
                        className={cn(
                          "text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md",
                          theme === "dark"
                            ? "text-amber-400 bg-white/5"
                            : "text-brand-navy bg-slate-100",
                        )}
                      >
                        {currentPage}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const c = mainRef.current;
                          if (c) c.scrollTo({ top: c.scrollHeight, behavior: "smooth" });
                        }}
                        title="Scroll to Bottom"
                        aria-label="Scroll to bottom"
                        className={cn("rounded-xl p-1.5 transition", currentTheme.btnHover)}
                      >
                        <ChevronsDown className="size-4" />
                      </button>
                    </aside>
                  )}
                </main>

                {/* Desktop/Tablet right nav arrow */}
                <button
                  type="button"
                  onClick={next}
                  disabled={currentPage >= numPages}
                  aria-label="Next page"
                  className={cn(
                    scrollMode === "vertical" ? "hidden" : "hidden md:flex",
                    "absolute right-4 top-1/2 z-20 -translate-y-1/2 size-10 items-center justify-center rounded-full border shadow-md backdrop-blur-xs transition-all hover:scale-105 active:scale-95 disabled:opacity-20 disabled:pointer-events-none",
                    currentTheme.barBg,
                    currentTheme.barBorder,
                    currentTheme.textColor,
                    currentTheme.btnHover,
                  )}
                >
                  <ChevronRight className="size-5" />
                </button>
              </div>
            </PdfDocument>
            {loadError && (
              <div
                className={cn(
                  "absolute inset-0 z-30 flex items-center justify-center",
                  currentTheme.mainBg,
                )}
              >
                <div className="flex flex-col items-center justify-center gap-4 px-6 text-center max-w-md">
                  <p className={cn("font-semibold text-base", currentTheme.textColor)}>
                    Could not render PDF inline
                  </p>
                  <p className={cn("text-xs", currentTheme.mutedText)}>{loadError}</p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setLoadError(null);
                        setNumPages(0);
                        setDocReloadKey((k) => k + 1);
                      }}
                      className="rounded-lg bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy/90"
                    >
                      Retry
                    </button>
                    <a
                      href={encodePdfPath(pdfUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-brand-navy hover:bg-slate-50"
                    >
                      <ExternalLink className="size-3.5" />
                      Open in browser
                    </a>
                    <button
                      type="button"
                      onClick={() => void downloadMediaFile(pdfUrl, `${book.short}.pdf`)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-brand-navy hover:bg-slate-50"
                    >
                      <Download className="size-3.5" />
                      Download
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-sm text-slate-500">
              <div className="size-10 animate-spin rounded-full border-2 border-slate-300 border-t-brand-gold" />
              Loading reader…
            </div>
          </div>
        )}
      </div>

      {/* ── Responsive Footer Navigation Dock ── */}
      <footer
        className={cn(
          "flex shrink-0 flex-col border-t transition-colors z-20 px-3 sm:px-5 py-2 sm:py-0 sm:h-14 justify-center gap-2 sm:gap-0",
          currentTheme.barBg,
          currentTheme.barBorder,
        )}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 w-full">
          {/* Row 1 (mobile): Interactive Scrubber + Page Counter | Center on Desktop */}
          <div className="order-1 sm:order-2 flex flex-1 items-center gap-2 sm:gap-3 sm:max-w-xl sm:mx-auto w-full">
            {/* Direct Page Input */}
            <div className="flex items-center gap-1 shrink-0 text-xs">
              <input
                type="number"
                min={1}
                max={numPages || 1}
                value={inputVal}
                aria-label="Current page number"
                title="Type page number and press Enter"
                onChange={(e) => setInputVal(e.target.value)}
                onBlur={() => commitPageInput(inputVal)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    commitPageInput(inputVal);
                    e.currentTarget.blur();
                  }
                }}
                className={cn(
                  "w-12 rounded-lg border py-1 text-center font-mono text-xs font-bold shadow-inner focus:outline-none focus:ring-2 focus:ring-amber-400 transition-colors",
                  currentTheme.inputBg,
                )}
              />
              <span className={cn("font-medium text-xs tabular-nums", currentTheme.mutedText)}>
                / {numPages || "…"}
              </span>
            </div>

            {/* Progress Scrubber with live percentage fill */}
            <div className="relative flex flex-1 items-center min-w-[80px]">
              <input
                type="range"
                min={1}
                max={numPages || 1}
                value={scrubbingPage ?? currentPage}
                disabled={numPages <= 1}
                onChange={(e) => {
                  const p = parseInt(e.target.value, 10);
                  setScrubbingPage(p);
                  setCurrentPage(p);
                }}
                onMouseUp={() => setScrubbingPage(null)}
                onTouchEnd={() => setScrubbingPage(null)}
                style={{
                  background:
                    numPages > 1
                      ? `linear-gradient(to right, ${theme === "dark" ? "#eab308" : theme === "sepia" ? "#8a5323" : "#1e293b"} ${progressPct}%, transparent ${progressPct}%)`
                      : undefined,
                }}
                className={cn(
                  "h-2 w-full cursor-pointer appearance-none rounded-full border border-black/10 transition-all",
                  currentTheme.sliderTrack,
                  currentTheme.sliderThumb,
                )}
                title={`Page ${currentPage} of ${numPages} (${progressPct}% read)`}
              />
            </div>

            <span
              className={cn(
                "shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold font-mono tabular-nums",
                theme === "dark"
                  ? "bg-amber-400/15 text-amber-300 border border-amber-400/20"
                  : theme === "sepia"
                    ? "bg-[#ebdcc0] text-[#5e3816] border border-[#d9c5a5]"
                    : "bg-slate-100 text-slate-700 border border-slate-200",
              )}
            >
              {progressPct}%
            </span>
          </div>

          {/* Row 2 (mobile) / Left + Right groups on Desktop */}
          <div className="order-2 sm:order-1 flex items-center justify-between sm:justify-start gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((o) => !o)}
              title={sidebarOpen ? "Close contents & pages" : "Open contents & pages"}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition border border-transparent",
                sidebarOpen ? currentTheme.activeBtn : currentTheme.btnHover,
              )}
            >
              <LayoutGrid className="size-3.5" />
              <span>Pages</span>
            </button>

            <div
              className={cn(
                "hidden sm:block h-5 w-px opacity-20 mx-0.5",
                theme === "dark" ? "bg-white" : "bg-slate-400",
              )}
            />

            <button
              type="button"
              onClick={jumpFirst}
              disabled={currentPage <= 1}
              title="First page (Home)"
              aria-label="First page"
              className={cn(
                "hidden md:flex size-8 items-center justify-center rounded-lg text-xs font-semibold transition disabled:opacity-25 disabled:pointer-events-none",
                currentTheme.btnHover,
              )}
            >
              <ChevronsLeft className="size-4" />
            </button>

            <button
              type="button"
              onClick={jumpBack10}
              disabled={currentPage <= 1}
              title="Jump back 10 pages (PageUp)"
              aria-label="Jump back 10 pages"
              className={cn(
                "hidden sm:flex items-center rounded-lg px-2 py-1.5 text-xs font-mono font-bold transition disabled:opacity-25 disabled:pointer-events-none",
                currentTheme.btnHover,
              )}
            >
              -10
            </button>

            <button
              type="button"
              onClick={prev}
              disabled={currentPage <= 1}
              title="Previous page (Left arrow)"
              aria-label="Previous page"
              className={cn(
                "flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-bold transition disabled:opacity-30 disabled:pointer-events-none",
                currentTheme.barBorder,
                currentTheme.btnHover,
              )}
            >
              <ChevronLeft className="size-4" />
              <span>Prev</span>
            </button>

            {/* Mobile inline Next button so Prev & Next sit cleanly side-by-side */}
            <button
              type="button"
              onClick={next}
              disabled={currentPage >= numPages}
              title="Next page"
              aria-label="Next page"
              className={cn(
                "sm:hidden flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-bold transition disabled:opacity-30 disabled:pointer-events-none",
                currentTheme.activeBtn,
              )}
            >
              <span>Next</span>
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div className="hidden sm:flex order-3 items-center justify-end gap-1.5 shrink-0">
            <button
              type="button"
              onClick={next}
              disabled={currentPage >= numPages}
              title="Next page (Right arrow / Space)"
              aria-label="Next page"
              className={cn(
                "flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-bold transition disabled:opacity-30 disabled:pointer-events-none",
                currentTheme.barBorder,
                currentTheme.btnHover,
              )}
            >
              <span>Next</span>
              <ChevronRight className="size-4" />
            </button>

            <button
              type="button"
              onClick={jumpForward10}
              disabled={currentPage >= numPages}
              title="Jump forward 10 pages (PageDown)"
              aria-label="Jump forward 10 pages"
              className={cn(
                "flex items-center rounded-lg px-2 py-1.5 text-xs font-mono font-bold transition disabled:opacity-25 disabled:pointer-events-none",
                currentTheme.btnHover,
              )}
            >
              +10
            </button>

            <button
              type="button"
              onClick={jumpLast}
              disabled={currentPage >= numPages}
              title="Last page (End)"
              aria-label="Last page"
              className={cn(
                "hidden md:flex size-8 items-center justify-center rounded-lg text-xs font-semibold transition disabled:opacity-25 disabled:pointer-events-none",
                currentTheme.btnHover,
              )}
            >
              <ChevronsRight className="size-4" />
            </button>

            <div
              className={cn(
                "h-5 w-px opacity-20 mx-0.5",
                theme === "dark" ? "bg-white" : "bg-slate-400",
              )}
            />

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen (F)" : "Enter Fullscreen (F)"}
              aria-label="Toggle Fullscreen"
              className={cn(
                "flex size-8 items-center justify-center rounded-lg transition",
                isFullscreen ? currentTheme.activeBtn : currentTheme.btnHover,
              )}
            >
              {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

/* ── Lazy thumbnail entry ── */
function ThumbEntry({
  page,
  numPages,
  current,
  bookmarked,
  onClick,
  PageComponent,
  theme,
}: {
  page: number;
  numPages: number;
  current: number;
  bookmarked: boolean;
  onClick: () => void;
  PageComponent: PdfModule["Page"];
  theme: ReaderTheme;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [render, setRender] = useState(Math.abs(page - current) <= 5);

  useEffect(() => {
    if (render) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setRender(true);
      },
      { threshold: 0.05, rootMargin: "300px" },
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [render]);

  useEffect(() => {
    if (page === current) {
      ref.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [page, current]);

  const isActive = page === current;
  const isMidpoint = numPages > 4 && page === Math.ceil(numPages / 2);

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      style={{ contentVisibility: "auto", containIntrinsicSize: "172px 244px" }}
      className={cn(
        "group mx-3 mt-2 flex flex-col overflow-hidden rounded-lg border-2 transition-all duration-150",
        isActive
          ? "border-amber-400 shadow-md shadow-amber-400/25"
          : "border-transparent hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs",
      )}
      aria-label={`Go to page ${page}`}
      aria-current={isActive ? "true" : undefined}
    >
      {/* Slide label */}
      <div
        className={cn(
          "flex items-center justify-between px-2 py-1",
          isActive
            ? "bg-amber-400/20"
            : theme === "dark"
              ? "bg-slate-900/80 group-hover:bg-slate-800"
              : theme === "sepia"
                ? "bg-[#ebdcc0]/60 group-hover:bg-[#ebdcc0]"
                : "bg-slate-50 group-hover:bg-slate-100",
        )}
      >
        <span
          className={cn(
            "text-[10px] font-bold tabular-nums",
            isActive
              ? "text-amber-500 font-black"
              : theme === "dark"
                ? "text-slate-400"
                : "text-slate-500",
          )}
        >
          {page} / {numPages}
        </span>
        {isMidpoint && (
          <span className="rounded-full bg-brand-navy px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white">
            Mid
          </span>
        )}
        {page === 1 && (
          <span className="rounded-full bg-brand-gold/20 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-brand-gold">
            Start
          </span>
        )}
      </div>

      {/* Thumbnail */}
      <div
        className={cn(
          "relative w-[172px] overflow-hidden",
          theme === "dark" ? "bg-slate-900" : theme === "sepia" ? "bg-[#ecd8b6]" : "bg-slate-100",
        )}
      >
        {bookmarked && (
          <BookmarkCheck className="absolute right-1 top-1 z-10 size-4 fill-brand-gold text-brand-gold drop-shadow" />
        )}
        {render ? (
          <PageComponent
            pageNumber={page}
            width={172}
            renderTextLayer={false}
            renderAnnotationLayer={false}
            loading={
              <div className="aspect-[3/4] w-full animate-pulse bg-slate-200 dark:bg-slate-800" />
            }
          />
        ) : (
          <div className="aspect-[3/4] w-full bg-slate-100 dark:bg-slate-800" />
        )}
      </div>
    </button>
  );
}
