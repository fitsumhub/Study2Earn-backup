import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  History,
  List,
  Megaphone,
  Send,
  Twitter,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { getArticleFn, recordArticleViewFn } from "@/lib/api/blog.functions";
import { saveReadingProgressFn } from "@/lib/api/engagement.functions";
import { unwrap } from "@/lib/api/client";
import { ARTICLE_KIND_LABELS, pick as pickLabel } from "@/lib/platform/constants";
import { absUrl, articleSchema, clip } from "@/lib/platform/seo";
import { visitorId } from "@/lib/platform/visitor";
import { buildBreadcrumbSchema, buildSeoHead, JsonLd } from "@/lib/seo-metadata";
import { Button } from "@/components/ui/button";
import {
  BookmarkButton,
  ReactionBar,
  ReportDialog,
  ShareMenu,
} from "@/components/platform/actions";
import {
  ArticlePracticeCta,
  ContributorCta,
  PastExamsCta,
  TagCloud,
} from "@/components/platform/blog-parts";
import { ArticleCard } from "@/components/platform/cards";
import { Comments } from "@/components/platform/comments";
import { PromoSlot } from "@/components/platform/promo-slot";
import {
  AppLink,
  Chip,
  Container,
  Cover,
  PageShell,
  SectionHeading,
  formatDate,
} from "@/components/platform/ui";
import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ params }) => {
    const res = await unwrap(getArticleFn({ data: { slug: params.slug } }));
    if (!res) throw notFound();
    if ("redirect" in res) throw redirect({ to: res.redirect as never, statusCode: 301 });
    return res.article;
  },
  head: ({ loaderData: a }) => {
    if (!a)
      return {
        meta: [{ title: "Article not found — Study2Earn" }, { name: "robots", content: "noindex" }],
      };
    const live = a.status === "published";
    return buildSeoHead({
      title: `${a.seo.title} | Study2Earn`,
      description: clip(a.seo.description || a.excerpt),
      path: `/blog/${a.slug}`,
      canonical: a.seo.canonical ?? undefined,
      ogType: "article",
      ogImage: a.seo.ogImage ?? a.cover?.url,
      ogImageAlt: a.cover?.alt ?? a.title,
      noindex: a.seo.noindex || !live,
      keywords: a.tags.map((t) => t.name).join(", "),
      plainKeywords: true,
      article: {
        publishedTime: a.publishedAt,
        modifiedTime: a.updatedAt,
        author: a.authorFull?.name ?? null,
        section: a.category?.name ?? null,
        tags: a.tags.map((t) => t.name),
      },
    });
  },
  component: ArticlePage,
});

/** Thin bar under the header showing how far through the article the reader is. */
function useReadingProgress(articleId: string, enabled: boolean, signedIn: boolean) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [pct, setPct] = useState(0);
  const lastSaved = useRef(0);
  const latest = useRef(0);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    let raf = 0;
    const calc = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const total = rect.height - window.innerHeight * 0.6;
      const done = Math.min(
        1,
        Math.max(0, (window.innerHeight * 0.4 - rect.top) / Math.max(1, total)),
      );
      latest.current = done;
      setPct(done);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(calc);
    };
    calc();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [articleId]);

  // Remember where a signed-in reader got to (cheap: at most every 10 s, only when it moved).
  useEffect(() => {
    if (!enabled || !signedIn) return;
    const flush = () => {
      const p = Math.round(latest.current * 100) / 100;
      if (Math.abs(p - lastSaved.current) < 0.03) return;
      lastSaved.current = p;
      void unwrap(saveReadingProgressFn({ data: { articleId, progress: p } })).catch(() => {});
    };
    const id = window.setInterval(flush, 10_000);
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [articleId, enabled, signedIn]);

  return { bodyRef, pct };
}

function ArticlePage() {
  const a = Route.useLoaderData();
  const { lang, t, text, setLang } = useLang();
  const { user } = usePlatformSession();
  const live = a.status === "published";
  const { bodyRef, pct } = useReadingProgress(a.id, live, !!user);

  const showAm = lang === "am" && !!a.contentHtmlAm;
  const html = showAm ? a.contentHtmlAm! : a.contentHtml;
  const toc = showAm && a.tocAm.length ? a.tocAm : a.toc;
  const title = text(a.title, a.titleAm);
  const excerpt = text(a.excerpt, a.excerptAm);
  const kindLabel = a.kind !== "article" ? pickLabel(ARTICLE_KIND_LABELS[a.kind], lang) : null;
  const [activeId, setActiveId] = useState<string | null>(null);
  const [largeText, setLargeText] = useState(false);
  const resumed = useRef(false);

  // Count the read (once per visitor per half hour — the server decides) and remember the referrer.
  useEffect(() => {
    if (!live) return;
    void unwrap(
      recordArticleViewFn({
        data: { articleId: a.id, visitor: visitorId(), referrer: document.referrer || null, lang },
      }),
    ).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.id, live]);

  // Highlight the section being read in the table of contents.
  useEffect(() => {
    const root = bodyRef.current;
    if (!root || toc.length === 0) return;
    const heads = Array.from(root.querySelectorAll<HTMLElement>("h2[id], h3[id]"));
    if (!heads.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top)[0];
        if (visible) setActiveId(visible.target.id);
      },
      { rootMargin: "-80px 0px -65% 0px" },
    );
    heads.forEach((h) => io.observe(h));
    return () => io.disconnect();
  }, [html, toc.length, bodyRef]);

  const resumeAt = a.viewer?.progress ?? 0;
  const canResume = live && !!user && resumeAt > 0.08 && resumeAt < 0.95;
  const [showResume, setShowResume] = useState(canResume);
  const jump = () => {
    const el = bodyRef.current;
    if (!el) return;
    const y =
      el.getBoundingClientRect().top +
      window.scrollY +
      Math.max(0, el.offsetHeight - window.innerHeight * 0.6) * resumeAt -
      window.innerHeight * 0.4;
    window.scrollTo({ top: y, behavior: "smooth" });
    setShowResume(false);
    resumed.current = true;
  };

  const crumbs = useMemo(
    () => [
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog" },
      ...(a.category ? [{ name: a.category.name, path: `/blog/category/${a.category.slug}` }] : []),
      { name: a.title, path: `/blog/${a.slug}` },
    ],
    [a],
  );

  return (
    <PageShell>
      <JsonLd data={[articleSchema(a, lang), buildBreadcrumbSchema(crumbs)]} />

      <div className="fixed inset-x-0 top-0 z-[60] h-1 bg-transparent" aria-hidden="true">
        <div
          className="read-progress h-full origin-left bg-gradient-to-r from-sky-500 to-amber-400 transition-[width] duration-100"
          style={{ width: `${Math.round(pct * 100)}%` }}
        />
      </div>

      <Container className="pb-16 pt-6 sm:pt-8">
        <nav
          aria-label="Breadcrumb"
          className="mb-5 flex flex-wrap items-center gap-1.5 text-sm text-slate-500"
        >
          <AppLink href="/blog" className="hover:text-sky-700">
            {t("nav.blog")}
          </AppLink>
          {a.category && (
            <>
              <ChevronRight className="size-3.5" />
              <AppLink href={`/blog/category/${a.category.slug}`} className="hover:text-sky-700">
                {text(a.category.name, a.category.nameAm)}
              </AppLink>
            </>
          )}
        </nav>

        {!live && (
          <p
            role="status"
            className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
          >
            Preview — this article is <strong>{a.status}</strong> and isn't visible to the public
            yet.
          </p>
        )}

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <article className="min-w-0">
            <header className="mx-auto max-w-[46rem]">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {a.category && (
                  <Chip color={a.category.color}>{text(a.category.name, a.category.nameAm)}</Chip>
                )}
                {kindLabel && <Chip color="amber">{kindLabel}</Chip>}
              </div>
              <h1 className="font-serif text-3xl font-bold leading-[1.15] tracking-tight sm:text-4xl lg:text-[2.6rem]">
                {title}
              </h1>
              {excerpt && (
                <p className="mt-4 text-lg leading-relaxed text-slate-600 dark:text-slate-300">
                  {excerpt}
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 border-y border-slate-200 py-4 dark:border-slate-800">
                {a.authorFull && (
                  <AppLink
                    href={`/blog/author/${a.authorFull.slug}`}
                    className="flex items-center gap-2.5"
                  >
                    {a.authorFull.avatarUrl ? (
                      <img
                        src={a.authorFull.avatarUrl}
                        alt=""
                        className="size-10 rounded-full object-cover"
                      />
                    ) : (
                      <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-blue-700 font-bold text-white">
                        {a.authorFull.name[0]}
                      </span>
                    )}
                    <span className="leading-tight">
                      <span className="block text-sm font-semibold">
                        {text(a.authorFull.name, a.authorFull.nameAm)}
                      </span>
                      {a.authorFull.title && (
                        <span className="block text-xs text-slate-500">{a.authorFull.title}</span>
                      )}
                    </span>
                  </AppLink>
                )}
                <div className="text-sm text-slate-500">
                  {a.publishedAt && (
                    <time dateTime={a.publishedAt}>{formatDate(a.publishedAt, lang)}</time>
                  )}
                  <span className="mx-1.5">·</span>
                  {t("common.minRead", { n: a.readingMinutes })}
                  {a.updatedAt &&
                    a.publishedAt &&
                    a.updatedAt.slice(0, 10) > a.publishedAt.slice(0, 10) && (
                      <>
                        <span className="mx-1.5">·</span>
                        {t("common.updated")} {formatDate(a.updatedAt, lang)}
                      </>
                    )}
                </div>
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLargeText((v) => !v)}
                    aria-pressed={largeText}
                    aria-label={t("blog.readerSize")}
                    title={t("blog.readerSize")}
                    className={cn(
                      "rounded-lg border px-2 py-1.5 text-xs font-bold transition",
                      largeText
                        ? "border-sky-600 bg-sky-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
                    )}
                  >
                    {largeText ? "A-" : "A+"}
                  </button>
                  {a.hasAmharic && (
                    <div
                      className="inline-flex overflow-hidden rounded-lg border border-slate-200 text-xs font-semibold dark:border-slate-700"
                      role="group"
                      aria-label={t("common.language")}
                    >
                      <button
                        type="button"
                        onClick={() => setLang("en")}
                        aria-pressed={lang === "en"}
                        className={cn(
                          "px-2.5 py-1.5",
                          lang === "en" ? "bg-sky-600 text-white" : "bg-white dark:bg-slate-900",
                        )}
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => setLang("am")}
                        aria-pressed={lang === "am"}
                        className={cn(
                          "px-2.5 py-1.5",
                          lang === "am" ? "bg-sky-600 text-white" : "bg-white dark:bg-slate-900",
                        )}
                      >
                        አማ
                      </button>
                    </div>
                  )}
                  <BookmarkButton
                    type="article"
                    id={a.id}
                    initial={a.viewer?.bookmarked ?? false}
                    count={a.bookmarkCount}
                  />
                  <ShareMenu path={`/blog/${a.slug}`} title={title} />
                </div>
              </div>
            </header>

            {lang === "am" && !a.contentHtmlAm && (
              <p className="mx-auto mt-5 max-w-[46rem] rounded-xl bg-sky-50 px-4 py-2.5 text-sm text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
                {t("common.amharicMissing")}
              </p>
            )}

            {a.cover && (
              <figure className="mx-auto mt-6 max-w-[52rem] overflow-hidden rounded-2xl">
                <div className="aspect-[16/9]">
                  <Cover
                    src={a.cover.url}
                    alt={a.cover.alt}
                    title={title}
                    color={a.category?.color}
                    priority
                    width={a.cover.width}
                    height={a.cover.height}
                  />
                </div>
              </figure>
            )}

            {a.sponsor && (
              <aside className="mx-auto mt-6 flex max-w-[46rem] items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
                <Megaphone className="mt-0.5 size-5 shrink-0" />
                <p>
                  <strong>{t("blog.sponsored")}</strong> —{" "}
                  {a.sponsor.disclosure ??
                    `This article was paid for by ${a.sponsor.name}. Our editors checked it, but the opinions are the sponsor's.`}{" "}
                  {a.sponsor.url && (
                    <a
                      href={a.sponsor.url}
                      target="_blank"
                      rel="sponsored noopener noreferrer"
                      className="font-semibold underline"
                    >
                      {a.sponsor.name}
                    </a>
                  )}
                </p>
              </aside>
            )}

            {a.scholarship && (
              <aside className="mx-auto mt-6 flex max-w-[46rem] flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/30">
                <p className="flex items-center gap-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                  <CalendarClock className="size-5" />
                  {a.scholarship.deadline
                    ? `${t("blog.deadline")}: ${formatDate(a.scholarship.deadline, lang)}`
                    : "Open application"}
                </p>
                {a.scholarship.url && (
                  <Button asChild size="sm" className="gap-1.5">
                    <a href={a.scholarship.url} target="_blank" rel="nofollow noopener noreferrer">
                      Official page <ExternalLink className="size-3.5" />
                    </a>
                  </Button>
                )}
              </aside>
            )}

            {toc.length > 1 && (
              <details className="mx-auto mt-6 max-w-[46rem] rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:hidden">
                <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                  <List className="size-4" /> {t("blog.toc")}
                </summary>
                <ol className="mt-3 space-y-1.5 text-sm">
                  {toc.map((h) => (
                    <li key={h.id} className={cn(h.level === 3 && "pl-4")}>
                      <a
                        href={`#${h.id}`}
                        className="text-slate-600 hover:text-sky-700 dark:text-slate-300"
                      >
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ol>
              </details>
            )}

            <div
              ref={bodyRef}
              className={cn(
                "article-body mx-auto mt-8 max-w-[46rem]",
                largeText && "text-[1.15rem]! leading-[1.9]!",
              )}
              dangerouslySetInnerHTML={{ __html: html }}
            />
            {live && (
              <div className="mx-auto mt-8 max-w-[46rem]">
                <ArticlePracticeCta
                  categorySlug={a.category?.slug}
                  kind={a.kind}
                  tagSlugs={a.tags.map((tg) => tg.slug)}
                />
              </div>
            )}
            {live && (
              <PromoSlot placement="article_inline" className="mx-auto mt-8 max-w-[46rem]" />
            )}

            <div className="mx-auto mt-10 max-w-[46rem] space-y-8">
              {a.tags.length > 0 && <TagCloud tags={a.tags} />}

              {live && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <ReactionBar
                    articleId={a.id}
                    initial={a.viewer?.reaction ?? null}
                    total={a.reactionCount}
                  />
                  <ReportDialog
                    entityType="article"
                    entityId={a.id}
                    title="Report this article"
                    reasons={["incorrect", "copyright", "inappropriate", "spam", "other"]}
                  />
                </div>
              )}

              {a.authorFull && (
                <section
                  aria-label={t("blog.aboutAuthor")}
                  className="flex gap-4 rounded-2xl bg-slate-100/80 p-5 dark:bg-slate-900"
                >
                  {a.authorFull.avatarUrl ? (
                    <img
                      src={a.authorFull.avatarUrl}
                      alt=""
                      className="size-14 shrink-0 rounded-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="grid size-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-blue-700 text-xl font-bold text-white">
                      {a.authorFull.name[0]}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      {t("blog.aboutAuthor")}
                    </p>
                    <p className="font-serif text-lg font-bold">
                      <AppLink
                        href={`/blog/author/${a.authorFull.slug}`}
                        className="hover:text-sky-700"
                      >
                        {text(a.authorFull.name, a.authorFull.nameAm)}
                      </AppLink>
                    </p>
                    {a.authorFull.title && (
                      <p className="text-sm text-slate-500">{a.authorFull.title}</p>
                    )}
                    {(a.authorFull.bio || a.authorFull.bioAm) && (
                      <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                        {text(a.authorFull.bio, a.authorFull.bioAm)}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-3 text-sm">
                      <AppLink
                        href={`/blog/author/${a.authorFull.slug}`}
                        className="font-semibold text-sky-700 hover:underline dark:text-sky-300"
                      >
                        {t("blog.moreByAuthor", { name: a.authorFull.name.split(" ")[0] })} (
                        {a.authorFull.articleCount})
                      </AppLink>
                      {a.authorFull.website && (
                        <a
                          href={a.authorFull.website}
                          rel="me noopener nofollow"
                          target="_blank"
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-sky-700"
                        >
                          <Globe className="size-3.5" /> Website
                        </a>
                      )}
                      {a.authorFull.telegram && (
                        <a
                          href={`https://t.me/${a.authorFull.telegram.replace(/^@/, "")}`}
                          rel="me noopener nofollow"
                          target="_blank"
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-sky-700"
                        >
                          <Send className="size-3.5" /> Telegram
                        </a>
                      )}
                      {a.authorFull.twitter && (
                        <a
                          href={`https://twitter.com/${a.authorFull.twitter.replace(/^@/, "")}`}
                          rel="me noopener nofollow"
                          target="_blank"
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-sky-700"
                        >
                          <Twitter className="size-3.5" /> X
                        </a>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {(a.neighbors.prev || a.neighbors.next) && (
                <nav aria-label="More articles" className="grid gap-3 sm:grid-cols-2">
                  {a.neighbors.prev ? (
                    <AppLink
                      href={`/blog/${a.neighbors.prev.slug}`}
                      rel="prev"
                      className="group rounded-xl border border-slate-200 p-4 transition hover:border-sky-300 dark:border-slate-800"
                    >
                      <span className="flex items-center gap-1 text-xs font-bold uppercase text-slate-400">
                        <ChevronLeft className="size-3.5" /> {t("blog.prev")}
                      </span>
                      <span className="mt-1 block font-serif font-bold group-hover:text-sky-700">
                        {text(a.neighbors.prev.title, a.neighbors.prev.titleAm)}
                      </span>
                    </AppLink>
                  ) : (
                    <span />
                  )}
                  {a.neighbors.next ? (
                    <AppLink
                      href={`/blog/${a.neighbors.next.slug}`}
                      rel="next"
                      className="group rounded-xl border border-slate-200 p-4 text-right transition hover:border-sky-300 dark:border-slate-800"
                    >
                      <span className="flex items-center justify-end gap-1 text-xs font-bold uppercase text-slate-400">
                        {t("blog.next")} <ChevronRight className="size-3.5" />
                      </span>
                      <span className="mt-1 block font-serif font-bold group-hover:text-sky-700">
                        {text(a.neighbors.next.title, a.neighbors.next.titleAm)}
                      </span>
                    </AppLink>
                  ) : (
                    <span />
                  )}
                </nav>
              )}

              {live && <PromoSlot placement="article_footer" />}
              {live && <Comments articleId={a.id} enabled={a.commentsEnabled} />}
            </div>
          </article>

          <aside className="hidden lg:block" aria-label="Article tools">
            <div className="sticky top-24 space-y-6">
              {toc.length > 1 && (
                <nav
                  aria-label={t("blog.toc")}
                  className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <List className="size-3.5" /> {t("blog.toc")}
                  </p>
                  <ol className="space-y-1 text-sm">
                    {toc.map((h) => (
                      <li key={h.id} className={cn(h.level === 3 && "pl-3")}>
                        <a
                          href={`#${h.id}`}
                          className={cn(
                            "block rounded-md px-2 py-1 leading-snug transition",
                            activeId === h.id
                              ? "bg-sky-50 font-semibold text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                              : "text-slate-600 hover:text-sky-700 dark:text-slate-400",
                          )}
                        >
                          {h.text}
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}
              <PastExamsCta />
              <ContributorCta />
              {live && <PromoSlot placement="blog_sidebar" />}
            </div>
          </aside>
        </div>

        {a.related.length > 0 && (
          <section className="mt-14" aria-labelledby="related-h">
            <SectionHeading id="related-h" title={t("blog.related")} />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {a.related.slice(0, 3).map((r) => (
                <ArticleCard key={r.id} article={r} />
              ))}
            </div>
          </section>
        )}
      </Container>

      {showResume && (
        <div className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div className="flex items-center gap-3 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900">
            <History className="size-4 text-sky-600" />
            <span>You were {Math.round(resumeAt * 100)}% through this article.</span>
            <Button size="sm" onClick={jump}>
              Continue
            </Button>
            <button
              type="button"
              className="text-slate-400 hover:text-slate-700"
              onClick={() => setShowResume(false)}
              aria-label="Dismiss"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </PageShell>
  );
}
