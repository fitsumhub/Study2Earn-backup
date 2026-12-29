import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Grid3X3,
  Heart,
  List,
  Loader2,
  Search,
  Share2,
  Sparkles,
  Timer,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { SiteHeader, SiteFooter, BookCover, BackToTop } from "@/components/site-chrome";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ComingSoonGate } from "@/components/coming-soon-gate";
import { LibraryReader } from "@/components/library-reader";
import { ReadingRewardCard } from "@/components/reading-reward-card";
import { use3DCardTilt } from "@/hooks/use-3d-card-tilt";
import { triggerClickBurst } from "@/lib/click-burst";
import { RULES } from "@/lib/business-rules";
import { SponsorAd } from "@/components/sponsor-ad";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useBookDownloads, type DownloadProgress } from "@/hooks/use-book-download";
import { useCategories } from "@/hooks/use-categories";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useFavorites } from "@/hooks/use-favorites";
import { useLibraryProgress } from "@/hooks/use-library-progress";
import { useReadingTime } from "@/hooks/use-reading-time";
import { CATEGORY_COLORS, categoryBadgeClass } from "@/lib/category-store";
import { formatLastRead, isBookAvailable, lastReadRank } from "@/lib/library-store";
import { encodePdfPath, hasDedicatedPdf, openBookPdfInBrowser } from "@/lib/book-pdfs";
import { lengthLabel, specOf, unitOf } from "@/lib/library-upload";
import { downloadMediaFile, getDocumentFormat, type DocumentFormat } from "@/lib/media-store";
import { type LibraryBook, type LibraryResourceType } from "@/lib/mock-data";
import { formatPdfBytes, getPdfAssetByUrl, PDF_RESOURCE_KIND_META } from "@/lib/pdf-catalog";
import { cn } from "@/lib/utils";
import { buildSeoHead, buildBreadcrumbSchema, JsonLd } from "@/lib/seo-metadata";

export const Route = createFileRoute("/library/")({
  head: () =>
    buildSeoHead({
      title: "MoE Curriculum Library — Ethiopian University Textbooks & Modules",
      description:
        "Access verified Ethiopian Ministry of Education (MoE) university textbooks, modules, and teacher guides. Read online, track study streaks, and earn XP.",
      path: "/library",
      keywords:
        "Ethiopian university modules pdf, MoE curriculum textbooks, freshman remedial modules download, logic and critical thinking pdf, general physics module ethiopia",
    }),
  component: LibraryPage,
});

type SortKey = "popular" | "progress" | "name" | "recent";

/** Rough estimate so students know what they're signing up for before they start. */
function estimateReadMinutes(pages: number, fmt: DocumentFormat = "pdf") {
  // Audio / video: the number IS the running time. An image takes a moment to look at.
  if (fmt === "audio" || fmt === "video") return Math.max(1, pages);
  if (fmt === "image") return 1;
  return Math.max(5, Math.round(pages * 1.5));
}

const isMediaFormat = (fmt: DocumentFormat) => fmt === "audio" || fmt === "video";

/** "12 pp" for page-based material, otherwise the full "12 slides" / "8 min". */
function shortLength(fmt: DocumentFormat, n: number) {
  return unitOf(fmt) === "pages" ? `${n} pp` : lengthLabel(fmt, n);
}

/** "~8m read" for text-like material, "~8m long" for audio / video. */
function timeLabel(book: Pick<LibraryBook, "pages" | "pdfUrl">) {
  const fmt = getDocumentFormat(book.pdfUrl);
  const word = isMediaFormat(fmt) ? "long" : "read";
  return `${formatReadTime(estimateReadMinutes(book.pages, fmt))} ${word}`;
}

/** What the primary button says: reading for documents, playing for audio / video, viewing otherwise. */
function openVerb(fmt: DocumentFormat, progress: number, compact = false) {
  const verb = specOf(fmt)?.verb ?? "read";
  if (verb === "play") return progress === 100 ? "Play again" : "Play";
  if (verb === "view") return "Open";
  if (compact)
    return progress === 100 ? "✓ Read again" : progress > 0 ? "Continue →" : "Start reading";
  return progress === 100
    ? "Read again in viewer"
    : progress > 0
      ? "Continue reading"
      : "Start reading";
}

function formatReadTime(minutes: number) {
  if (minutes < 60) return `~${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `~${h}h` : `~${h}h ${m}m`;
}

function LibraryPage() {
  const navigate = useNavigate();
  const { books, updateBooks } = useLibraryProgress();
  const reading = useReadingTime();
  const { categories, visibleCategories } = useCategories();
  const { isFavorite, toggle: toggleFavorite, favorites } = useFavorites();
  const filters = useMemo<string[]>(
    () => ["All", ...visibleCategories.map((c) => c.name)],
    [visibleCategories],
  );
  const [activeFilter, setActiveFilter] = useState<string>("All");

  // Support deep-linking from admin Categories ("/library?category=...")
  useEffect(() => {
    try {
      const cat = new URLSearchParams(window.location.search).get("category");
      if (cat && visibleCategories.some((c) => c.name === cat)) {
        setActiveFilter(cat);
      }
    } catch {
      // ignore URL errors
    }
  }, [visibleCategories]);

  // Reset active filter if that category was hidden, renamed, or deleted.
  useEffect(() => {
    if (activeFilter !== "All" && !filters.includes(activeFilter)) {
      setActiveFilter("All");
    }
  }, [activeFilter, filters]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const b of books) counts[b.category] = (counts[b.category] ?? 0) + 1;
    return counts;
  }, [books]);
  const [resourceFilter, setResourceFilter] = useState<"all" | LibraryResourceType>("all");
  const [search, setSearch] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return new URLSearchParams(window.location.search).get("q") ?? "";
    } catch {
      return "";
    }
  });
  const { debounced: debouncedSearch, pending: isSearchPending } = useDebouncedValue(search, 250, {
    immediateEmpty: true,
  });
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [sort, setSort] = useState<SortKey>("popular");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selected, setSelected] = useState<LibraryBook | null>(null);
  const [readingBook, setReadingBook] = useState<LibraryBook | null>(null);

  // Sync debounced search query to URL (?q=) without cluttering history.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      const q = debouncedSearch.trim();
      if (q) url.searchParams.set("q", q);
      else url.searchParams.delete("q");
      if (url.search !== window.location.search) {
        window.history.replaceState({}, "", url.toString());
      }
    } catch {
      // ignore URL errors
    }
  }, [debouncedSearch]);

  // Keyboard shortcut: press "/" outside inputs to focus Library search.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const inProgress = useMemo(
    () => books.filter((b) => b.progress > 0 && b.progress < 100),
    [books],
  );
  const completed = useMemo(() => books.filter((b) => b.progress === 100), [books]);
  const availableCount = useMemo(() => books.filter(isBookAvailable).length, [books]);

  const filtered = useMemo(() => {
    let result = [...books];

    if (activeFilter !== "All") {
      result = result.filter((b) => b.category === activeFilter);
    }

    if (resourceFilter !== "all") {
      result = result.filter((b) => (b.resourceType ?? "module") === resourceFilter);
    }

    if (favoritesOnly) {
      result = result.filter((b) => isFavorite(b.id));
    }

    const q = debouncedSearch.trim().toLowerCase();
    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      result = result.filter((b) => {
        const haystack = [
          b.name,
          b.short,
          b.category,
          b.courseCode ?? "",
          b.resourceType ?? "module",
          b.description,
        ]
          .join(" ")
          .toLowerCase();
        return tokens.every((t) => haystack.includes(t));
      });
    }

    result.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "progress") return b.progress - a.progress;
      if (sort === "recent") {
        return lastReadRank(b.lastRead) - lastReadRank(a.lastRead) || b.progress - a.progress;
      }
      // "Featured": the catalogue's own order, which the admin controls.
      return 0;
    });

    return result;
  }, [books, activeFilter, resourceFilter, debouncedSearch, sort, favoritesOnly, isFavorite]);

  const continueReading = useMemo(
    () => [...inProgress].sort((a, b) => b.progress - a.progress).slice(0, 3),
    [inProgress],
  );

  const selectBook = (book: LibraryBook, tab: "pdf" | "details" = "details") => {
    if (tab === "pdf") {
      setReadingBook(book);
      // Only a real reading session counts as "last read" — merely opening the details panel, or a
      // book with no file yet, must not.
      if (isBookAvailable(book)) {
        const stamp = new Date().toISOString();
        updateBooks((prev) => prev.map((b) => (b.id === book.id ? { ...b, lastRead: stamp } : b)));
      }
    } else {
      setSelected(book);
    }
  };

  const openBookPdf = (book: LibraryBook) => {
    selectBook(book, "pdf");
  };

  const shareBook = async (book: LibraryBook) => {
    const url = `${window.location.origin}/library/read/${encodeURIComponent(book.id)}`;
    const shareData = {
      title: `${book.name} — Study2Earn`,
      text: `Study ${book.name} on Study2Earn.`,
      url,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success("Book link copied", { description: "Share it with a classmate." });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error("Could not share this book", {
        description: "Please try again or copy the page URL from your browser.",
      });
    }
  };

  const { download: downloadBook, progressOf, isSaved } = useBookDownloads();

  // Keep sheet in sync after state update
  const selectedBook = selected ? (books.find((b) => b.id === selected.id) ?? selected) : null;
  const activeReadingBook = readingBook
    ? (books.find((b) => b.id === readingBook.id) ?? readingBook)
    : null;

  return (
    <ComingSoonGate pageKey="library">
      <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
        <JsonLd
          data={buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Library", path: "/library" },
          ])}
        />
        <SiteHeader />
        <div
          className={cn(
            "flex flex-1 flex-col",
            selectedBook && "lg:flex-row lg:overflow-hidden lg:max-h-[calc(100vh-4rem)]",
          )}
        >
          <main
            className={cn(
              "flex-1 overflow-y-auto",
              selectedBook &&
                "hidden lg:block lg:max-w-md xl:max-w-lg lg:shrink-0 lg:border-r lg:border-slate-200",
            )}
          >
            <div className="mx-auto max-w-7xl px-6 py-12 lg:max-w-none lg:py-8">
              <Breadcrumbs
                items={
                  selected
                    ? [{ label: "Library", to: "/library" }, { label: selected.short }]
                    : [{ label: "Library" }]
                }
              />
              <header className="mb-10">
                <p className="text-sm font-medium uppercase tracking-wider text-brand-gold">
                  Library
                </p>
                <h1 className="mt-1 font-serif text-4xl font-bold text-brand-navy md:text-5xl">
                  All courseware
                </h1>
                <p className="mt-3 max-w-2xl text-slate-600">
                  Course modules, study files and extra reading, organised by track. Earn{" "}
                  <strong className="text-brand-gold">{RULES.readingXpPerBlock} XP</strong> for
                  every{" "}
                  <strong className="text-brand-navy">{RULES.readingBlockMinutes} minutes</strong>{" "}
                  of reading.
                </p>
              </header>

              <div className="mb-10">
                <ReadingRewardCard reading={reading} />
              </div>

              {/* Stats */}
              <div
                className={cn(
                  "mb-8 grid grid-cols-2 gap-3 sm:gap-4",
                  selectedBook ? "lg:grid-cols-2" : "lg:grid-cols-4",
                )}
              >
                {[
                  { label: "Books available", value: availableCount, icon: BookOpen },
                  { label: "In progress", value: inProgress.length, icon: Clock },
                  { label: "Completed", value: completed.length, icon: CheckCircle2 },
                  {
                    label: "Reading time",
                    value: reading.formatted,
                    icon: Clock,
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 sm:p-5 shadow-sm"
                  >
                    <div className="flex size-9 sm:size-11 shrink-0 items-center justify-center rounded-xl bg-brand-navy/5 text-brand-navy">
                      <stat.icon className="size-4.5 sm:size-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-slate-400 truncate">
                        {stat.label}
                      </p>
                      <p className="font-serif text-lg sm:text-2xl font-bold text-brand-navy truncate">
                        {stat.value}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Sponsored */}
              <SponsorAd placement="library" className="mb-10" />

              {/* Continue reading */}
              {continueReading.length > 0 && (
                <section className="mb-10">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="font-serif text-xl font-bold text-brand-navy">
                      Continue reading
                    </h2>
                    <Badge variant="secondary" className="bg-brand-gold/15 text-brand-gold">
                      {inProgress.length} active
                    </Badge>
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    {continueReading.map((book) => (
                      <button
                        key={book.id}
                        type="button"
                        onClick={() => selectBook(book, "pdf")}
                        className="flex gap-4 rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-sm transition hover:border-brand-gold/40 hover:shadow-md"
                      >
                        <div className="w-16 shrink-0">
                          <BookCover
                            short={book.short}
                            id={book.id}
                            name={book.name}
                            category={book.category}
                            coverUrl={book.coverUrl}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-brand-navy">{book.name}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {formatLastRead(book.lastRead) ?? "Not started"} • {book.progress}% done
                          </p>
                          <Progress
                            value={book.progress}
                            className="mt-3 h-1.5 [&>div]:bg-brand-gold"
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Featured flagship book */}
              {(() => {
                const featuredBook =
                  books.find((b) => b.id === "bk-physics" && isBookAvailable(b)) ??
                  books.find((b) => isBookAvailable(b) && hasDedicatedPdf(b)) ??
                  books.find(isBookAvailable);
                return featuredBook ? (
                  <div className="mb-10">
                    <FeaturedBookBanner
                      book={featuredBook}
                      onRead={() => selectBook(featuredBook, "pdf")}
                    />
                  </div>
                ) : null;
              })()}

              {/* Toolbar */}
              <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative max-w-md flex-1">
                  {isSearchPending ? (
                    <Loader2 className="absolute left-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-brand-gold" />
                  ) : (
                    <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  )}
                  <Input
                    ref={searchInputRef}
                    id="library-search"
                    name="librarySearch"
                    type="search"
                    aria-label="Search books, course codes, subjects, or tracks"
                    aria-busy={isSearchPending}
                    placeholder="Search books, course codes, subjects…"
                    className="bg-white pl-9 pr-14"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && search) {
                        e.preventDefault();
                        setSearch("");
                      }
                    }}
                  />
                  {search ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-brand-navy cursor-pointer"
                      aria-label="Clear search"
                      title="Clear search (Esc)"
                    >
                      <X className="size-4" />
                    </button>
                  ) : (
                    <kbd className="pointer-events-none hidden sm:inline-flex absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-400">
                      /
                    </kbd>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
                    <SelectTrigger className="w-40 bg-white">
                      <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="popular">Featured</SelectItem>
                      <SelectItem value="progress">My progress</SelectItem>
                      <SelectItem value="recent">Recently read</SelectItem>
                      <SelectItem value="name">A → Z</SelectItem>
                    </SelectContent>
                  </Select>
                  <button
                    type="button"
                    onClick={() => setFavoritesOnly((f) => !f)}
                    disabled={favorites.length === 0 && !favoritesOnly}
                    className={cn(
                      "flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition disabled:opacity-40",
                      favoritesOnly
                        ? "border-rose-300 bg-rose-50 text-rose-600"
                        : "border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:text-rose-500",
                    )}
                    title="Show only your favorite books"
                    aria-pressed={favoritesOnly}
                  >
                    <Heart className={cn("size-4", favoritesOnly && "fill-rose-500")} />
                    Favorites
                    {favorites.length > 0 && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 text-[10px] font-bold",
                          favoritesOnly
                            ? "bg-rose-200/70 text-rose-700"
                            : "bg-slate-100 text-slate-500",
                        )}
                      >
                        {favorites.length}
                      </span>
                    )}
                  </button>
                  <div className="flex rounded-lg border border-slate-200 bg-white p-1">
                    <Button
                      variant={view === "grid" ? "default" : "ghost"}
                      size="icon"
                      className="size-8"
                      onClick={() => setView("grid")}
                      aria-label="Grid view"
                    >
                      <Grid3X3 className="size-4" />
                    </Button>
                    <Button
                      variant={view === "list" ? "default" : "ghost"}
                      size="icon"
                      className="size-8"
                      onClick={() => setView("list")}
                      aria-label="List view"
                    >
                      <List className="size-4" />
                    </Button>
                  </div>
                </div>
              </div>

              {/* Filters */}
              <div className="mb-3 -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0 scrollbar-none touch-scroll pb-1">
                {filters.map((f) => {
                  const catMeta =
                    f === "All" ? null : (visibleCategories.find((c) => c.name === f) ?? null);
                  const count = f === "All" ? books.length : (categoryCounts[f] ?? 0);
                  const active = activeFilter === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setActiveFilter(f)}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition",
                        active
                          ? "border-brand-navy bg-brand-navy text-white shadow-xs"
                          : "border-slate-200 bg-white text-slate-600 hover:border-brand-navy/40",
                      )}
                    >
                      {catMeta && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "size-2 shrink-0 rounded-full",
                            active ? "bg-white/90" : CATEGORY_COLORS[catMeta.color].dot,
                          )}
                        />
                      )}
                      <span>{f}</span>
                      <span
                        className={cn(
                          "text-xs tabular-nums",
                          active ? "text-white/75" : "text-slate-400",
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Resource type filter pills */}
              <div className="mb-8 -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0 scrollbar-none pb-1">
                {(
                  [
                    { id: "all", label: "All resources" },
                    { id: "module", label: "MoE Modules" },
                    { id: "textbook", label: "Reference Textbooks" },
                    { id: "solutions", label: "Solutions & Guides" },
                    { id: "past-exam", label: "Past Exams" },
                    { id: "sample", label: "Samples" },
                  ] as const
                ).map((rt) => {
                  const count =
                    rt.id === "all"
                      ? books.length
                      : books.filter((b) => (b.resourceType ?? "module") === rt.id).length;
                  if (rt.id !== "all" && count === 0) return null;
                  return (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => setResourceFilter(rt.id)}
                      className={cn(
                        "shrink-0 rounded-lg border px-3 py-1 text-xs font-semibold transition",
                        resourceFilter === rt.id
                          ? "border-brand-gold bg-brand-gold/15 text-brand-navy"
                          : "border-slate-200/80 bg-white/80 text-slate-500 hover:border-slate-300",
                      )}
                    >
                      {rt.label} <span className="ml-1 opacity-65">({count})</span>
                    </button>
                  );
                })}
              </div>

              <p className="mb-6 text-sm text-slate-500">
                {isSearchPending ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="size-3.5 animate-spin text-brand-gold" />
                    Searching library…
                  </span>
                ) : (
                  <>
                    Showing {filtered.length} book{filtered.length !== 1 ? "s" : ""}
                    {activeFilter !== "All" ? ` in ${activeFilter}` : ""}
                    {resourceFilter !== "all" ? ` · ${resourceFilter}` : ""}
                    {debouncedSearch.trim() ? ` matching "${debouncedSearch.trim()}"` : ""}
                    {favoritesOnly ? " · favorites only" : ""}
                  </>
                )}
              </p>

              {/* Empty state */}
              {filtered.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center">
                  {favoritesOnly ? (
                    <Heart className="mx-auto size-10 text-slate-300" />
                  ) : (
                    <BookMarked className="mx-auto size-10 text-slate-300" />
                  )}
                  <p className="mt-4 font-semibold text-brand-navy">
                    {favoritesOnly ? "No favorites yet" : "No books found"}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    {favoritesOnly
                      ? "Tap the heart on any book to save it here."
                      : "Try a different search or filter."}
                  </p>
                  <Button
                    variant="outline"
                    className="mt-6"
                    onClick={() => {
                      setSearch("");
                      setActiveFilter("All");
                      setResourceFilter("all");
                      setFavoritesOnly(false);
                    }}
                  >
                    Clear filters
                  </Button>
                </div>
              )}

              {/* Grid */}
              {view === "grid" && filtered.length > 0 && (
                <div className="grid grid-cols-2 gap-3.5 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
                  {filtered.map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      featured={book.id === "bk-physics"}
                      available={isBookAvailable(book)}
                      onRead={() => selectBook(book, isBookAvailable(book) ? "pdf" : "details")}
                      onDetails={() => selectBook(book, "details")}
                      onDownload={() => downloadBook(book)}
                      downloading={progressOf(book.id)}
                      downloaded={isSaved(book.id)}
                      favorite={isFavorite(book.id)}
                      onToggleFavorite={() => toggleFavorite(book.id)}
                    />
                  ))}
                </div>
              )}

              {/* List */}
              {view === "list" && filtered.length > 0 && (
                <div className="space-y-3">
                  {filtered.map((book) => (
                    <div
                      key={book.id}
                      className="flex flex-col gap-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
                    >
                      <div className="w-14 shrink-0">
                        <BookCover
                          short={book.short}
                          id={book.id}
                          name={book.name}
                          category={book.category}
                          coverUrl={book.coverUrl}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-brand-navy">{book.name}</h3>
                          <BookDocumentBadges book={book} showSize />
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {lengthLabel(getDocumentFormat(book.pdfUrl), book.pages)} •{" "}
                          <span className="inline-flex items-center gap-0.5">
                            <Timer className="size-3" /> {timeLabel(book)}
                          </span>
                        </p>
                        <div className="mt-2 flex items-center gap-3">
                          <Progress
                            value={book.progress}
                            className="h-1.5 max-w-xs flex-1 [&>div]:bg-brand-gold"
                          />
                          <span className="text-xs font-mono text-slate-500">{book.progress}%</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => toggleFavorite(book.id)}
                          aria-label={
                            isFavorite(book.id) ? "Remove from favorites" : "Add to favorites"
                          }
                          aria-pressed={isFavorite(book.id)}
                          title={isFavorite(book.id) ? "Remove from favorites" : "Add to favorites"}
                          className={cn(
                            "flex size-9 items-center justify-center rounded-md border transition",
                            isFavorite(book.id)
                              ? "border-rose-200 bg-rose-50 text-rose-500"
                              : "border-slate-200 text-slate-400 hover:border-rose-200 hover:text-rose-500",
                          )}
                        >
                          <Heart className={cn("size-4", isFavorite(book.id) && "fill-rose-500")} />
                        </button>
                        {isBookAvailable(book) ? (
                          <button
                            type="button"
                            onClick={() => selectBook(book, "pdf")}
                            className="inline-flex h-9 items-center justify-center rounded-md bg-brand-navy px-3 text-xs font-semibold text-white transition hover:bg-brand-navy/90"
                          >
                            Read now
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="inline-flex h-9 cursor-not-allowed items-center justify-center rounded-md bg-slate-100 px-3 text-xs font-semibold text-slate-400"
                          >
                            Coming soon
                          </button>
                        )}
                        <DownloadButton
                          downloading={progressOf(book.id)}
                          downloaded={isSaved(book.id)}
                          unavailable={!isBookAvailable(book)}
                          onClick={() => downloadBook(book)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </main>

          {selectedBook && (
            <aside className="flex min-h-0 flex-1 flex-col border-t border-slate-200 bg-white/95 backdrop-blur-md shadow-[-16px_0_48px_-20px_rgba(11,31,63,0.28)] animate-in slide-in-from-right-8 fade-in duration-300 lg:border-t-0 lg:w-[420px] lg:shrink-0">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3">
                <p className="text-sm font-semibold text-brand-navy">{selectedBook.short}</p>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                  aria-label="Close panel"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <BookDetailPanel
                  book={selectedBook}
                  allBooks={books}
                  onOpenPdf={() => openBookPdf(selectedBook)}
                  onSelectBook={(b) => selectBook(b, "details")}
                  onOpenBook={(b) => selectBook(b, "pdf")}
                  onDownload={() => downloadBook(selectedBook)}
                  downloading={progressOf(selectedBook.id)}
                  downloaded={isSaved(selectedBook.id)}
                  favorite={isFavorite(selectedBook.id)}
                  onToggleFavorite={() => toggleFavorite(selectedBook.id)}
                  onShare={() => void shareBook(selectedBook)}
                />
              </div>
            </aside>
          )}
        </div>

        {/* Fullscreen distraction-free PDF reader */}
        {activeReadingBook && (
          <LibraryReader book={activeReadingBook} onClose={() => setReadingBook(null)} />
        )}

        {!selectedBook && <SiteFooter />}
        <BackToTop />
      </div>
    </ComingSoonGate>
  );
}

/** Small reusable download control: idle / animated progress / saved states. */
function DownloadButton({
  downloading,
  downloaded,
  onClick,
  compact = false,
  unavailable = false,
}: {
  downloading: DownloadProgress | null;
  downloaded: boolean;
  onClick: () => void;
  compact?: boolean;
  /** The book has no file yet. */
  unavailable?: boolean;
}) {
  const busy = downloading !== null;
  return (
    <button
      type="button"
      disabled={busy || unavailable}
      aria-label={unavailable ? "Download not available yet" : "Download"}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={
        unavailable
          ? "No file available yet"
          : busy
            ? downloading.percent !== null
              ? `Downloading… ${downloading.percent}%`
              : "Downloading…"
            : downloaded
              ? "Downloaded — download again"
              : "Download file"
      }
      className={cn(
        "inline-flex items-center justify-center gap-1 rounded-lg border font-medium transition",
        compact ? "px-2.5 py-1.5 text-xs" : "h-9 px-3 text-xs",
        unavailable
          ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
          : busy
            ? "cursor-wait border-brand-navy/20 bg-brand-navy/5 text-brand-navy"
            : downloaded
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300"
              : "border-slate-200 text-slate-500 hover:border-slate-300 hover:text-brand-navy",
      )}
    >
      {busy ? (
        <>
          <Loader2 className={cn("animate-spin", compact ? "size-3.5" : "size-4")} />
          {downloading.percent !== null && (
            <span className="font-mono text-[10px] tabular-nums">{downloading.percent}%</span>
          )}
        </>
      ) : downloaded ? (
        <Check className={compact ? "size-3.5" : "size-4"} />
      ) : (
        <Download className={compact ? "size-3.5" : "size-4"} />
      )}
    </button>
  );
}

/** Shared badges for grid cards & list rows (category, course code, real PDF kind & size). */
function BookDocumentBadges({ book, showSize = false }: { book: LibraryBook; showSize?: boolean }) {
  const { categories } = useCategories();
  const fmt = getDocumentFormat(book.pdfUrl);
  const asset = getPdfAssetByUrl(book.pdfUrl);
  const resourceKind = book.resourceType ?? asset?.kind;
  const kindMeta = resourceKind ? PDF_RESOURCE_KIND_META[resourceKind] : null;

  return (
    <>
      <Badge
        variant="secondary"
        className={cn("text-[10px]", categoryBadgeClass(book.category, categories))}
      >
        {book.category}
      </Badge>
      {book.courseCode && (
        <Badge
          variant="outline"
          className="border-slate-200 bg-slate-50 text-[10px] font-mono text-slate-600"
        >
          {book.courseCode}
        </Badge>
      )}
      {!isBookAvailable(book) ? (
        <Badge
          variant="outline"
          className="border-slate-300 bg-slate-100 text-[10px] font-semibold text-slate-600"
        >
          Coming soon
        </Badge>
      ) : fmt !== "pdf" && fmt !== "other" ? (
        <Badge
          variant="outline"
          className={cn("text-[10px] font-semibold", specOf(fmt)?.badgeClass)}
        >
          {specOf(fmt)?.label}
        </Badge>
      ) : (
        <Badge
          variant="outline"
          className={cn(
            "text-[10px] font-semibold",
            kindMeta?.badgeClass ?? "bg-red-50 text-red-800 border-red-200",
          )}
        >
          {kindMeta?.label ?? "PDF Textbook"}
        </Badge>
      )}
      {showSize && asset && (
        <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
          {formatPdfBytes(asset.bytes)}
        </span>
      )}
      {book.progress === 100 && (
        <Badge className="bg-emerald-50 text-[10px] text-emerald-700">Complete</Badge>
      )}
    </>
  );
}

function BookCard({
  book,
  available,
  onRead,
  onDetails,
  onDownload,
  downloading,
  downloaded,
  featured,
  favorite,
  onToggleFavorite,
}: {
  book: LibraryBook;
  available: boolean;
  onRead: () => void;
  onDetails: () => void;
  onDownload: () => void;
  downloading: DownloadProgress | null;
  downloaded: boolean;
  featured?: boolean;
  favorite: boolean;
  onToggleFavorite: () => void;
}) {
  const { ref, tiltHandlers } = use3DCardTilt<HTMLDivElement>({ maxDeg: 6 });

  return (
    <div
      ref={ref}
      {...tiltHandlers}
      className={cn(
        "book-3d-card group relative flex flex-col rounded-2xl border bg-white p-4 shadow-sm",
        featured
          ? "border-brand-gold/40 ring-1 ring-brand-gold/20 hover:border-brand-gold/70"
          : "border-slate-100 hover:border-brand-gold/30",
      )}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
        aria-pressed={favorite}
        title={favorite ? "Remove from favorites" : "Add to favorites"}
        className={cn(
          "absolute right-6 top-6 z-10 flex size-7 items-center justify-center rounded-full bg-white/90 shadow transition sm:opacity-0 sm:group-hover:opacity-100",
          favorite ? "text-rose-500 opacity-100!" : "text-slate-400 hover:text-rose-500",
        )}
      >
        <Heart className={cn("size-3.5", favorite && "fill-rose-500")} />
      </button>
      <button
        type="button"
        onClick={(e) => {
          const fromCover = e.target instanceof Element && !!e.target.closest(".group\\/cover");
          if (!fromCover) triggerClickBurst(e, "#f59e0b", { sparkCount: 7, radius: 56 });
          onRead();
        }}
        className="flex flex-1 flex-col items-stretch text-left cursor-pointer"
      >
        <div className="relative mb-4 p-1">
          {featured && (
            <span className="absolute -top-1 left-2 z-20 flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-bold text-slate-950 shadow-md ring-1 ring-white/40">
              <Sparkles className="size-2.5" /> Start here
            </span>
          )}
          <div className="book-3d-cover-lift">
            <BookCover
              short={book.short}
              id={book.id}
              name={book.name}
              category={book.category}
              coverUrl={book.coverUrl}
            />
          </div>
        </div>
        <div className="mb-2 flex flex-wrap gap-1.5">
          <BookDocumentBadges book={book} showSize />
        </div>
        <h3 className="text-sm font-bold leading-tight group-hover:text-brand-navy">{book.name}</h3>
        <p className="mt-1 text-xs text-slate-500">
          {shortLength(getDocumentFormat(book.pdfUrl), book.pages)}
        </p>
        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
          <Timer className="size-3" /> {timeLabel(book)}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <Progress
            value={book.progress}
            className={cn(
              "h-1.5 flex-1",
              book.progress === 100 ? "[&>div]:bg-emerald-500" : "[&>div]:bg-brand-gold",
            )}
          />
          <span className="text-[10px] font-mono text-slate-400">{book.progress}%</span>
        </div>
      </button>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={onRead}
          disabled={!available}
          className={cn(
            "min-w-[7rem] flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-bold transition-all",
            !available
              ? "cursor-not-allowed bg-slate-100 text-slate-400"
              : book.progress === 100
                ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                : book.progress > 0
                  ? "bg-brand-navy text-white hover:bg-brand-navy/90"
                  : "bg-brand-gold/10 text-brand-navy hover:bg-brand-gold/20",
          )}
        >
          {!available
            ? "Coming soon"
            : openVerb(getDocumentFormat(book.pdfUrl), book.progress, true)}
        </button>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            triggerClickBurst(event, "#0b1f3f", { sparkCount: 6, radius: 46 });
            onDetails();
          }}
          className="s2e-lux-press rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:border-brand-navy/30 hover:text-brand-navy cursor-pointer"
          title={`View details for ${book.name}`}
        >
          Details
        </button>
        <DownloadButton
          downloading={downloading}
          downloaded={downloaded}
          unavailable={!available}
          onClick={onDownload}
          compact
        />
      </div>
    </div>
  );
}

function BookDetailPanel({
  book,
  allBooks,
  onOpenPdf,
  onSelectBook,
  onOpenBook,
  onDownload,
  downloading,
  downloaded,
  favorite,
  onToggleFavorite,
  onShare,
}: {
  book: LibraryBook;
  allBooks: LibraryBook[];
  onOpenPdf: () => void;
  onSelectBook: (target: LibraryBook) => void;
  onOpenBook: (target: LibraryBook) => void;
  onDownload: () => void;
  downloading: DownloadProgress | null;
  downloaded: boolean;
  favorite: boolean;
  onToggleFavorite: () => void;
  onShare: () => void;
}) {
  const busy = downloading !== null;
  const available = isBookAvailable(book);
  const asset = getPdfAssetByUrl(book.pdfUrl);
  const { ref: heroCoverRef, tiltHandlers: heroCoverTilt } = use3DCardTilt<HTMLDivElement>({
    maxDeg: 8,
  });
  const companions = (book.companionIds ?? [])
    .map((id) => allBooks.find((b) => b.id === id))
    .filter((b): b is LibraryBook => Boolean(b));

  return (
    <div className="p-6">
      {/* Luxury 3D Book Showcase Header */}
      <div
        ref={heroCoverRef}
        {...heroCoverTilt}
        className="book-3d-card mb-6 flex gap-4 rounded-2xl border border-slate-200/80 bg-gradient-to-br from-[#0b1f3f] via-[#132b54] to-[#0b1f3f] p-4 text-white shadow-xl"
      >
        <div className="book-3d-cover-lift w-20 shrink-0 drop-shadow-[0_14px_24px_rgba(0,0,0,0.55)]">
          <BookCover
            short={book.short}
            id={book.id}
            name={book.name}
            category={book.category}
            coverUrl={book.coverUrl}
            size="lg"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-serif text-lg font-bold text-white leading-snug">{book.name}</h2>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
              aria-pressed={favorite}
              title={favorite ? "Remove from favorites" : "Add to favorites"}
              className={cn(
                "s2e-lux-press flex size-8 shrink-0 items-center justify-center rounded-full border transition cursor-pointer",
                favorite
                  ? "border-rose-400/60 bg-rose-500/20 text-rose-300"
                  : "border-white/20 bg-white/10 text-slate-200 hover:border-rose-300 hover:text-rose-200",
              )}
            >
              <Heart className={cn("size-4", favorite && "fill-rose-400")} />
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-200/90 leading-relaxed">{book.description}</p>
        </div>
      </div>

      <div className="mt-6 space-y-6">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <Meta label="Category" value={book.category} />
          <Meta
            label={
              unitOf(getDocumentFormat(book.pdfUrl)) === "minutes"
                ? "Length"
                : unitOf(getDocumentFormat(book.pdfUrl)).replace(/^./, (c) => c.toUpperCase())
            }
            value={
              unitOf(getDocumentFormat(book.pdfUrl)) === "minutes"
                ? lengthLabel(getDocumentFormat(book.pdfUrl), book.pages)
                : String(book.pages)
            }
          />
          <Meta
            label={
              isMediaFormat(getDocumentFormat(book.pdfUrl)) ? "Running time" : "Est. reading time"
            }
            value={formatReadTime(estimateReadMinutes(book.pages, getDocumentFormat(book.pdfUrl)))}
          />
          {asset && <Meta label="PDF File Size" value={formatPdfBytes(asset.bytes)} />}
          {book.courseCode && <Meta label="Course Code" value={book.courseCode} />}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold text-brand-navy">Your progress</span>
            <span className="font-mono text-slate-500">{book.progress}%</span>
          </div>
          <Progress value={book.progress} className="h-2 [&>div]:bg-brand-gold" />
          {book.lastRead && book.lastRead !== "Never" && (
            <p className="mt-2 text-xs text-slate-500">Last read {formatLastRead(book.lastRead)}</p>
          )}
        </div>

        {!available && (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
            <strong className="text-brand-navy">Coming soon.</strong> This title doesn’t have a file
            yet, so it can’t be opened or downloaded.
          </p>
        )}

        <Button className="w-full gap-2" onClick={onOpenPdf} disabled={!available}>
          <BookOpen className="size-4" />
          {!available ? "Coming soon" : openVerb(getDocumentFormat(book.pdfUrl), book.progress)}
        </Button>

        <div className="flex gap-2">
          <Button
            variant="outline"
            className="flex-1 gap-2"
            disabled={!available || getDocumentFormat(book.pdfUrl) !== "pdf"}
            onClick={() => openBookPdfInBrowser(book)}
          >
            <BookOpen className="size-4" />
            Open in browser
          </Button>
          <Button
            variant="outline"
            className={cn(
              "flex-1 gap-2",
              downloaded &&
                !busy &&
                "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800",
            )}
            disabled={busy || !available}
            onClick={onDownload}
          >
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {downloading.percent !== null
                  ? `Downloading… ${downloading.percent}%`
                  : "Downloading…"}
              </>
            ) : downloaded ? (
              <>
                <Check className="size-4" />
                Download again
              </>
            ) : (
              <>
                <Download className="size-4" />
                Download
              </>
            )}
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={onShare}
            aria-label={`Share ${book.name}`}
            title="Share this book"
          >
            <Share2 className="size-4" />
          </Button>
        </div>

        {companions.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Companion Guides & Textbooks
            </h4>
            <div className="space-y-2">
              {companions.map((comp) => {
                const compAsset = getPdfAssetByUrl(comp.pdfUrl);
                const compAvailable = isBookAvailable(comp);
                return (
                  <div
                    key={comp.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-brand-navy">{comp.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {shortLength(getDocumentFormat(comp.pdfUrl), comp.pages)}
                        {compAvailable && compAsset ? ` · ${formatPdfBytes(compAsset.bytes)}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectBook(comp)}
                        className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-brand-navy/30 hover:text-brand-navy"
                      >
                        Info
                      </button>
                      {compAvailable ? (
                        <button
                          type="button"
                          onClick={() => onOpenBook(comp)}
                          className="rounded-md bg-brand-navy px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-navy/90"
                        >
                          Read
                        </button>
                      ) : (
                        <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-400">
                          Coming soon
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {asset?.alternateFilenames && asset.alternateFilenames.length > 0 && (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <FileText className="size-3.5 text-brand-gold" />
              Mirror Copies in Library Folder
            </h4>
            <ul className="space-y-1.5">
              {asset.alternateFilenames.map((alt) => {
                const altPath = encodePdfPath(`/pdfs/${alt}`);
                return (
                  <li
                    key={alt}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate font-mono text-[11px] text-slate-600">{alt}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      <a
                        href={altPath}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold text-brand-navy hover:bg-slate-100"
                      >
                        <ExternalLink className="size-3" />
                        Open
                      </a>
                      <button
                        type="button"
                        onClick={() => void downloadMediaFile(altPath, alt)}
                        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                      >
                        <Download className="size-3" />
                        Save
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function FeaturedBookBanner({ book, onRead }: { book: LibraryBook; onRead: () => void }) {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-white via-sky-50/90 to-blue-100/80 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] px-6 py-7 shadow-sm border border-sky-200/90 dark:border-slate-800 sm:px-8">
      {/* decorative glow */}
      <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-sky-300/25 dark:bg-sky-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-10 left-1/3 size-48 rounded-full bg-blue-300/20 dark:bg-blue-400/10 blur-2xl" />

      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
        {/* Book cover */}
        <div className="w-24 shrink-0 sm:w-28">
          <div className="overflow-hidden rounded-xl shadow-lg ring-2 ring-sky-200 dark:ring-sky-500/30">
            <BookCover
              short={book.short}
              id={book.id}
              name={book.name}
              category={book.category}
              coverUrl={book.coverUrl}
              size="lg"
            />
          </div>
        </div>

        {/* Copy */}
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-full bg-sky-100 dark:bg-sky-500/20 border border-sky-200 dark:border-sky-500/30 px-3 py-0.5 text-xs font-bold text-sky-700 dark:text-sky-300">
              <Sparkles className="size-3" /> Featured · Start here
            </span>
            <span className="rounded-full bg-white dark:bg-white/10 border border-sky-200/80 dark:border-white/15 px-3 py-0.5 text-xs font-medium text-slate-600 dark:text-white/70">
              {lengthLabel(getDocumentFormat(book.pdfUrl), book.pages)}
            </span>
          </div>

          <h2 className="font-serif text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
            {book.name}
          </h2>
          <p className="mt-1.5 max-w-lg text-sm text-slate-600 dark:text-slate-300">
            {book.description}
          </p>

          {/* Earn callout */}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-sky-200 dark:border-sky-500/30 bg-white/90 dark:bg-sky-500/10 px-3 py-2">
              <Zap className="size-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <span className="text-xs font-semibold text-slate-700 dark:text-white">
                Read for{" "}
                <strong className="text-sky-700 dark:text-sky-300">
                  {RULES.readingBlockMinutes} minutes
                </strong>{" "}
                across any books → earn{" "}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {RULES.readingXpPerBlock} XP
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* CTA */}
        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <button
            type="button"
            onClick={onRead}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-sky-500/20 transition hover:brightness-110 active:scale-95 cursor-pointer"
          >
            <BookOpen className="size-4" />
            Open PDF now
          </button>
          <p className="text-center text-[11px] text-slate-500 dark:text-white/40 sm:text-right">
            Opens inline · no download needed
          </p>
        </div>
      </div>

      {/* Progress strip — only shows once user has started */}
      {book.progress > 0 && (
        <div className="relative mt-5 border-t border-white/10 pt-4">
          <div className="flex items-center justify-between text-xs text-white/50 mb-2">
            <span>Your progress</span>
            <span className="font-mono">{book.progress}%</span>
          </div>
          <Progress value={book.progress} className="h-1.5 bg-white/10 [&>div]:bg-brand-gold" />
        </div>
      )}
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="font-medium text-brand-navy">{value}</p>
    </div>
  );
}
