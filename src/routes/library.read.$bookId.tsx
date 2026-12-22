import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";

import { LibraryReader } from "@/components/library-reader";
import { useAuth } from "@/hooks/use-auth";
import { useLibraryProgress } from "@/hooks/use-library-progress";
import { isAdminUser } from "@/lib/auth-data";
import { readLibraryCatalog } from "@/lib/library-store";
import { libraryBooks } from "@/lib/mock-data";
import { buildSeoHead, buildBookSchema, buildBreadcrumbSchema, JsonLd } from "@/lib/seo-metadata";

export const Route = createFileRoute("/library/read/$bookId")({
  head: ({ params }) => {
    const book = libraryBooks.find((b) => b.id === params.bookId);
    return buildSeoHead({
      title: book ? `${book.name} — MoE Textbook Reader` : "Reading — Study2Earn",
      description: book
        ? book.description ||
          `Read ${book.name} online (${book.pages} pages). Official Ethiopian university curriculum textbook.`
        : "Ethiopian freshman textbook reader.",
      path: `/library/read/${params.bookId}`,
      ogType: "book",
      keywords: book
        ? `${book.name}, ${book.short}, Ethiopian university ${book.short} pdf, MoE ${book.short} textbook`
        : undefined,
    });
  },
  component: LibraryReadPage,
});

function LibraryReadPage() {
  const { bookId } = Route.useParams();
  const navigate = useNavigate();
  const { books } = useLibraryProgress();
  const { user } = useAuth();
  const isAdmin = isAdminUser(user);

  // Students only reach published books that still exist. The old fallback to the built-in list
  // let a direct /library/read/<id> URL open a draft or a deleted book. Admins may preview drafts.
  const published = books.find((b) => b.id === bookId) ?? null;
  const draftForAdmin = useMemo(
    () =>
      isAdmin && !published ? (readLibraryCatalog().find((b) => b.id === bookId) ?? null) : null,
    [isAdmin, published, bookId],
  );
  const book = published ?? draftForAdmin;

  useEffect(() => {
    if (book) document.title = `${book.name} — Study2Earn`;
  }, [book]);

  if (!book) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 px-6">
        <p className="font-serif text-xl font-bold text-slate-900 dark:text-white">
          Book not found
        </p>
        <p className="mt-2 max-w-sm text-center text-sm text-slate-500">
          This book doesn’t exist, or it isn’t available right now.
        </p>
        <Link to="/library" className="mt-4 text-sm font-semibold text-brand-gold underline">
          Back to library
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden">
      <JsonLd
        data={[
          buildBookSchema(book),
          buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Library", path: "/library" },
            { name: book.name, path: `/library/read/${book.id}` },
          ]),
        ]}
      />
      {draftForAdmin && (
        <p className="shrink-0 bg-amber-500 px-3 py-1.5 text-center text-xs font-bold text-slate-950">
          Draft preview — students cannot see this book until it is published.
        </p>
      )}
      <div className="relative min-h-0 flex-1 overflow-hidden [transform:translateZ(0)]">
        <LibraryReader book={book} onClose={() => navigate({ to: "/library" })} />
      </div>
    </div>
  );
}
