import * as Dialog from "@radix-ui/react-dialog";
import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Eye, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { BookCover } from "@/components/book-cover";
import { landingContent } from "@/content/landingContent";
import { useLibraryProgress } from "@/hooks/use-library-progress";
import { isBookAvailable } from "@/lib/library-store";
import type { LibraryBook } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

import { fillText, useLandingText } from "./landing-hooks";
import { LandingSection, Reveal, SectionHeader } from "./landing-primitives";
import { primaryButtonClass, secondaryButtonClass } from "./landing-styles";

const { library } = landingContent;

type StreamFilter = "all" | "natural" | "social" | "common";

type DisplayBook = {
  key: string;
  bookId: string | null;
  short: string;
  title: string;
  code: string;
  pages?: number;
  coverUrl?: string;
  bookName: string;
  category?: string;
  description?: string;
};

const cardLinkClass =
  "group block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background focus-visible:outline-none";

function matchesStream(book: LibraryBook, filter: StreamFilter) {
  if (filter === "all") return true;
  if (filter === "natural") {
    return (
      book.category === "Natural Science" ||
      book.category === "Engineering" ||
      book.category === "Medicine"
    );
  }
  if (filter === "social") return book.category === "Social Science";
  return book.category === "Common";
}

/** Opens the book in the reader, or the Library if an admin has removed it from the catalogue. */
function CourseLink({ bookId, children }: { bookId: string | null; children: ReactNode }) {
  if (!bookId) {
    return (
      <Link to="/library" className={cardLinkClass}>
        {children}
      </Link>
    );
  }
  return (
    <Link to="/library/read/$bookId" params={{ bookId }} className={cardLinkClass}>
      {children}
    </Link>
  );
}

/**
 * The Freshman Curriculum Library: interactive stream filters over the live catalogue, six course
 * cards that open straight into the reader, and a Quick Peek modal with full book details.
 */
export function LandingLibrary() {
  const t = useLandingText();
  const { books } = useLibraryProgress();
  const [stream, setStream] = useState<StreamFilter>("all");
  const [peekBook, setPeekBook] = useState<DisplayBook | null>(null);
  const titleId = `${library.id}-title`;

  const displayItems: DisplayBook[] =
    stream === "all"
      ? library.courses.map((course) => {
          const book = books.find((item) => item.id === course.bookId);
          return {
            key: course.bookId,
            bookId: book ? book.id : null,
            short: course.short,
            title: t(course.title),
            code: course.code,
            pages: book?.pages,
            coverUrl: book?.coverUrl,
            bookName: book?.name ?? t(course.title),
            category: book?.category,
            description: book?.description,
          };
        })
      : books
          .filter((book) => matchesStream(book, stream))
          .slice(0, 6)
          .map((book) => ({
            key: book.id,
            bookId: book.id,
            short: book.short,
            title: book.name,
            code: book.courseCode ?? book.short.toUpperCase(),
            pages: book.pages,
            coverUrl: book.coverUrl,
            bookName: book.name,
            category: book.category,
            description: book.description,
          }));

  const availableBooks = books.filter(isBookAvailable);
  const streamTotal =
    stream === "all"
      ? availableBooks.length
      : availableBooks.filter((book) => matchesStream(book, stream)).length;

  return (
    <LandingSection id={library.id} labelledBy={titleId}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <SectionHeader
            id={titleId}
            align="start"
            eyebrow={t(library.eyebrow)}
            title={t(library.title)}
            subtitle={t(library.subtitle)}
          />
          <div
            role="group"
            aria-label={t(library.groupsLabel)}
            className="mt-3 flex flex-wrap gap-2"
          >
            <button
              type="button"
              aria-pressed={stream === "all"}
              onClick={() => setStream("all")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-xs font-semibold shadow-sm transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                stream === "all"
                  ? "border-primary bg-primary text-primary-foreground shadow-primary/20"
                  : "border-border/70 bg-card text-foreground hover:border-primary/40 hover:bg-primary/5",
              )}
            >
              {t(library.allStreams)}
            </button>
            {library.groups.map((group) => {
              const active = stream === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStream(group.id as StreamFilter)}
                  className={cn(
                    "inline-flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-0.5 rounded-2xl border px-3 py-1.5 text-xs shadow-sm transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    active
                      ? "border-primary bg-primary text-primary-foreground shadow-primary/20"
                      : "border-border/70 bg-card text-foreground hover:border-primary/40 hover:bg-primary/5",
                  )}
                >
                  <span className="font-semibold">{t(group.label)}</span>
                  <span
                    className={cn(active ? "text-primary-foreground/80" : "text-muted-foreground")}
                  >
                    {t(group.courses)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1.5 lg:items-end">
          <Link to="/library" className={primaryButtonClass}>
            {t(library.browse)}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
          <p className="text-xs text-muted-foreground tabular-nums">
            {stream === "all"
              ? fillText(t(library.count), { books: availableBooks.length })
              : fillText(t(library.streamCount), {
                  shown: displayItems.length,
                  total: streamTotal,
                })}
          </p>
        </div>
      </div>

      <Reveal>
        <ul
          key={stream}
          className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 animate-in fade-in duration-200 sm:grid-cols-3 lg:grid-cols-6 lg:gap-5"
        >
          {displayItems.map((item) => (
            <li key={item.key} className="group/item relative">
              <CourseLink bookId={item.bookId}>
                <div className="s2e-book relative mx-auto w-full max-w-[7rem]">
                  <BookCover
                    short={item.short}
                    id={item.key}
                    name={item.bookName}
                    coverUrl={item.coverUrl}
                    size="sm"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-1.5 bottom-2 flex items-center justify-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-[10px] font-bold text-primary opacity-0 shadow-sm backdrop-blur-sm transition-all duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    {t(library.previewOpen)}
                    <ArrowRight className="size-2.5" />
                  </span>
                </div>
                <div className="mt-2.5 text-center">
                  <p className="line-clamp-2 text-sm leading-snug font-semibold text-foreground group-hover:text-primary">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                    <span className="font-mono font-semibold tracking-wide text-primary">
                      {item.code}
                    </span>
                    {item.pages ? ` · ${fillText(t(library.pages), { pages: item.pages })}` : null}
                  </p>
                </div>
              </CourseLink>
              <button
                type="button"
                onClick={() => setPeekBook(item)}
                aria-label={`${t(library.quickPeek)}: ${item.title}`}
                className="absolute top-1 right-1 z-10 inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-card/95 text-muted-foreground opacity-0 shadow-sm transition hover:border-primary/40 hover:text-primary focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none group-hover/item:opacity-100"
              >
                <Eye aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </Reveal>

      <Dialog.Root open={peekBook !== null} onOpenChange={(open) => !open && setPeekBook(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-border/80 bg-card p-5 shadow-2xl animate-in zoom-in-95 fade-in duration-200 focus:outline-none sm:p-6">
            {peekBook ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="mx-auto w-28 shrink-0 sm:mx-0">
                  <BookCover
                    short={peekBook.short}
                    id={peekBook.key}
                    name={peekBook.bookName}
                    coverUrl={peekBook.coverUrl}
                    size="sm"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-bold text-primary">
                      {peekBook.code}
                    </span>
                    <Dialog.Close
                      aria-label={t(library.closePreview)}
                      className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition hover:text-foreground"
                    >
                      <X className="size-3.5" />
                    </Dialog.Close>
                  </div>
                  <Dialog.Title className="mt-2 font-serif text-lg leading-snug font-semibold text-foreground">
                    {peekBook.title}
                  </Dialog.Title>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                    {peekBook.category ? <span>{peekBook.category}</span> : null}
                    {peekBook.pages ? (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <BookOpen className="size-3" />
                          {fillText(t(library.pages), { pages: peekBook.pages })}
                        </span>
                      </>
                    ) : null}
                  </p>
                  {peekBook.description ? (
                    <Dialog.Description className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                      {peekBook.description}
                    </Dialog.Description>
                  ) : null}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {peekBook.bookId ? (
                      <Link
                        to="/library/read/$bookId"
                        params={{ bookId: peekBook.bookId }}
                        onClick={() => setPeekBook(null)}
                        className={cn(primaryButtonClass, "h-9 px-4 text-xs")}
                      >
                        {t(library.previewOpen)}
                        <ArrowRight className="size-3.5" />
                      </Link>
                    ) : (
                      <Link
                        to="/library"
                        onClick={() => setPeekBook(null)}
                        className={cn(primaryButtonClass, "h-9 px-4 text-xs")}
                      >
                        {t(library.browse)}
                        <ArrowRight className="size-3.5" />
                      </Link>
                    )}
                    <Dialog.Close className={cn(secondaryButtonClass, "h-9 px-4 text-xs")}>
                      {t(library.closePreview)}
                    </Dialog.Close>
                  </div>
                </div>
              </div>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </LandingSection>
  );
}
