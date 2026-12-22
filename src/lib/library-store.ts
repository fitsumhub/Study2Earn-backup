import { DEFAULT_BOOK_PDF, hasDedicatedPdf } from "@/lib/book-pdfs";
import { libraryBooks, type LibraryBook } from "@/lib/mock-data";

/**
 * The book catalog (title, cover, category, PDF) is shared and admin-managed.
 * Reading progress (percent, XP earned) is per-student and lives in a separate
 * store keyed by userId — this split matters because a single shared record used
 * to mean every account in the browser saw (and could inflate) the same
 * progress/XP, and a brand-new account inherited the demo catalog's baked-in
 * "already read" XP as if it were its own.
 */
const CATALOG_KEY = "study2earn-library";
const PROGRESS_KEY = "study2earn-library-progress";
/**
 * Ids of built-in catalog books an admin deleted. The catalog always merges the built-in defaults
 * back in (so new defaults reach existing browsers); without this record a deleted default book
 * would reappear on the next read.
 */
const DELETED_KEY = "study2earn-library-deleted";

type BookProgress = {
  progress: number;
  xpEarned: number;
  /** ISO timestamp of the last time the student opened the reader (older data may hold text). */
  lastRead?: string;
};

export function readDeletedBookIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DELETED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

/** Remember that these books were deleted by an admin so defaults do not bring them back. */
export function markBooksDeleted(ids: string[]) {
  if (typeof window === "undefined" || ids.length === 0) return;
  const deleted = readDeletedBookIds();
  ids.forEach((id) => deleted.add(id));
  localStorage.setItem(DELETED_KEY, JSON.stringify([...deleted]));
  window.dispatchEvent(new Event("library-change"));
}

/** Remove book IDs from the deleted tombstone list (e.g. when re-imported or explicitly re-created). */
export function unmarkBooksDeleted(ids: string[]) {
  if (typeof window === "undefined" || ids.length === 0) return;
  const deleted = readDeletedBookIds();
  let changed = false;
  for (const id of ids) {
    if (deleted.delete(id)) changed = true;
  }
  if (!changed) return;
  localStorage.setItem(DELETED_KEY, JSON.stringify([...deleted]));
  window.dispatchEvent(new Event("library-change"));
}

/** A book students may see and open: not a draft. */
export function isBookPublished(book: Pick<LibraryBook, "published">): boolean {
  return book.published !== false;
}

/**
 * A book has something to read or download. Most of the seeded catalog has no file yet — those
 * entries used to silently open an unrelated sample PDF (and award reading XP for it).
 * The explicit "sample" resource is the one intentional exception.
 */
export function isBookAvailable(
  book: Pick<LibraryBook, "id" | "pdfUrl" | "resourceType">,
): boolean {
  if (book.resourceType === "sample") return true;
  return hasDedicatedPdf(book);
}

/** "Just now" / "5 min ago" / "3 days ago" from an ISO timestamp; legacy text is shown as-is. */
export function formatLastRead(value: string | undefined, now = Date.now()): string | undefined {
  if (!value) return undefined;
  const t = Date.parse(value);
  if (Number.isNaN(t)) return value;
  const mins = Math.max(0, Math.round((now - t) / 60_000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(t).toLocaleDateString();
}

/** Sort key for "recently read": ISO timestamps rank by time, legacy text ranks below them. */
export function lastReadRank(value: string | undefined): number {
  if (!value || value === "Never") return 0;
  const t = Date.parse(value);
  return Number.isNaN(t) ? 1 : t;
}
type ProgressStore = Record<string, Record<string, BookProgress>>;

function zeroed(book: LibraryBook): LibraryBook {
  return {
    ...book,
    progress: 0,
    xpEarned: 0,
  };
}

function readCatalog(): LibraryBook[] {
  if (typeof window === "undefined") return libraryBooks;
  const deleted = readDeletedBookIds();
  const builtIn = libraryBooks.filter((book) => !deleted.has(book.id));
  try {
    const raw = localStorage.getItem(CATALOG_KEY);
    if (!raw) return builtIn;
    const parsed = JSON.parse(raw) as LibraryBook[];
    // An empty stored list is a valid state (an admin removed everything); only a corrupt value
    // falls back to the built-in books.
    if (!Array.isArray(parsed)) return builtIn;
    const existing = parsed
      .filter((book) => !deleted.has(book.id))
      .map((book) => {
        const defaults = libraryBooks.find((b) => b.id === book.id);
        if (!defaults) return book;
        // Upgrade legacy placeholder pdfUrl values to real defaults while keeping
        // custom admin-uploaded (`local:...` or custom URL) PDFs intact.
        const hasLegacyPdf = !book.pdfUrl || book.pdfUrl === DEFAULT_BOOK_PDF;
        const upgradedPdfUrl =
          hasLegacyPdf && defaults.pdfUrl && defaults.pdfUrl !== DEFAULT_BOOK_PDF
            ? defaults.pdfUrl
            : book.pdfUrl;
        return {
          ...defaults,
          ...book,
          pdfUrl: upgradedPdfUrl,
          courseCode: book.courseCode ?? defaults.courseCode,
          resourceType: book.resourceType ?? defaults.resourceType,
          companionIds: book.companionIds ?? defaults.companionIds,
          pages: hasLegacyPdf && defaults.pdfUrl ? defaults.pages : book.pages,
        };
      });
    const existingIds = new Set(existing.map((book) => book.id));
    return [...existing, ...builtIn.filter((book) => !existingIds.has(book.id))];
  } catch {
    return builtIn;
  }
}

function writeCatalog(books: LibraryBook[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(CATALOG_KEY, JSON.stringify(books));
  window.dispatchEvent(new Event("library-change"));
}

function readProgressStore(): ProgressStore {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? (JSON.parse(raw) as ProgressStore) : {};
  } catch {
    return {};
  }
}

function writeProgressStore(store: ProgressStore) {
  if (typeof window === "undefined") return;
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(store));
  window.dispatchEvent(new Event("library-change"));
}

export function subscribeLibrary(cb: () => void) {
  window.addEventListener("library-change", cb);
  return () => window.removeEventListener("library-change", cb);
}

/** Catalog merged with one student's own progress — never another account's. */
export function readLibraryBooks(userId: string): LibraryBook[] {
  // Students never see drafts; admins manage the full catalog through readLibraryCatalog().
  const catalog = readCatalog().filter(isBookPublished);
  if (!userId) return catalog.map(zeroed);
  const mine = readProgressStore()[userId] ?? {};
  return catalog.map((book) => {
    const p = mine[book.id];
    if (!p) return zeroed(book);
    return {
      ...book,
      progress: p.progress,
      xpEarned: p.xpEarned,
      lastRead: p.lastRead ?? book.lastRead,
    };
  });
}

/** Persists one student's progress for the given (already-merged) books. */
export function writeLibraryProgress(userId: string, books: LibraryBook[]) {
  if (!userId) return;
  const store = readProgressStore();
  const mine = { ...(store[userId] ?? {}) };
  for (const book of books) {
    mine[book.id] = {
      progress: book.progress,
      xpEarned: book.xpEarned,
      lastRead: book.lastRead,
    };
  }
  store[userId] = mine;
  writeProgressStore(store);
}

export function getLibraryXpTotal(books: LibraryBook[]) {
  return books.reduce((sum, book) => sum + (book.xpEarned ?? 0), 0);
}

export function addBookReadingSeconds(userId: string, bookId: string, seconds: number) {
  if (typeof window === "undefined" || !userId || !bookId || seconds <= 0) return;
  const books = readLibraryBooks(userId);
  const bookIndex = books.findIndex((b) => b.id === bookId);
  if (bookIndex === -1) return;

  const book = books[bookIndex];
  if (book.progress >= 100) return;

  // 30 seconds = 1% progress
  const newProgress = Math.min(100, book.progress + 1);
  const progressDiff = newProgress - book.progress;
  if (progressDiff <= 0) return;

  const xpEarned = progressDiff * 5; // 5 XP per 1% progress

  const updated: LibraryBook = {
    ...book,
    progress: newProgress,
    xpEarned: (book.xpEarned ?? 0) + xpEarned,
    lastRead: new Date().toISOString(),
  };

  writeLibraryProgress(userId, [updated]);
}

/** Admin catalog management (titles, covers, PDFs) — shared, not per-student. */
export function readLibraryCatalog(): LibraryBook[] {
  return readCatalog();
}

export function writeLibraryCatalog(books: LibraryBook[]) {
  writeCatalog(books);
}

/** The catalog as students see it (drafts and deleted books removed) — for search and links. */
export function readPublishedLibraryCatalog(): LibraryBook[] {
  return readCatalog().filter(isBookPublished);
}
