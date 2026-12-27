import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Newspaper,
  PenSquare,
  RotateCcw,
  Search as SearchIcon,
  Sparkles,
  Tag as TagIcon,
  Trophy,
  UploadCloud,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ComponentType, type FormEvent, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";

import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { unwrap } from "@/lib/api/client";
import { getExamFacetsFn } from "@/lib/api/exams.functions";
import { listBookmarksFn, listReadingHistoryFn } from "@/lib/api/hub.functions";
import type { ArticleCardDto, CategoryDto, TagDto } from "@/lib/platform/types";
import { cn } from "@/lib/utils";
import { ArticleCard } from "./cards";
import { AppLink, Container, EmptyState, catStyle } from "./ui";

/** The sky-blue band every blog page starts with. */
export function BlogHero({
  eyebrow,
  title,
  subtitle,
  stats,
  children,
}: {
  eyebrow?: ReactNode;
  title: string;
  subtitle?: string;
  stats?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-sky-200/80 bg-gradient-to-br from-white via-sky-50/90 to-blue-100/75 py-10 dark:border-slate-800 dark:from-[color:var(--s2e-night-1,#090e1a)] dark:via-[color:var(--s2e-night-2,#0d172e)] dark:to-[color:var(--s2e-night-3,#0c1c38)] sm:py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-sky-300/20 blur-3xl dark:bg-sky-500/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/3 size-72 rounded-full bg-emerald-300/15 blur-3xl dark:bg-emerald-500/10"
      />
      <Container className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {eyebrow && (
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/85 px-3 py-1 text-xs font-bold uppercase tracking-wider text-sky-700 shadow-xs backdrop-blur-sm dark:border-white/10 dark:bg-white/5 dark:text-sky-300">
              {eyebrow}
            </div>
          )}
          {stats && <div className="flex flex-wrap items-center gap-2">{stats}</div>}
        </div>
        <h1 className="mt-3 max-w-3xl font-serif text-3xl font-bold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-5xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
            {subtitle}
          </p>
        )}
        {children && <div className="mt-6">{children}</div>}
      </Container>
    </section>
  );
}

type IconType = ComponentType<{ className?: string }>;

/**
 * The header of the /blog hub: title and search beside the key numbers, with the section tabs
 * sitting on its bottom edge so they read as part of the page below.
 */
export function BlogHubHeader({
  eyebrow,
  title,
  subtitle,
  search,
  stats,
  tabs,
  actions,
}: {
  eyebrow: ReactNode;
  title: string;
  subtitle: string;
  search: ReactNode;
  stats: Array<{ icon: IconType; value: string; label: string }>;
  tabs: Array<{ href: string; label: string; icon: IconType; active: boolean; count?: string }>;
  actions?: ReactNode;
}) {
  const { t } = useLang();
  return (
    <section className="relative border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-sky-50 to-transparent to-60% dark:from-sky-950/30"
      />
      <Container className="relative pt-6 sm:pt-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-sky-700 dark:text-sky-300">
              {eyebrow}
            </p>
            <h1 className="mt-1.5 font-serif text-2xl font-bold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-3xl lg:text-4xl">
              {title}
            </h1>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
              {subtitle}
            </p>
            <div className="mt-4">{search}</div>
          </div>
          {stats.length > 0 && (
            <dl className="grid shrink-0 auto-cols-fr grid-flow-col divide-x divide-slate-200 rounded-2xl border border-slate-200 bg-white shadow-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {stats.map(({ icon: Icon, value, label }) => (
                <div
                  key={label}
                  className="flex flex-col-reverse items-center justify-end gap-1 px-3 py-2.5 text-center sm:min-w-28 sm:px-4 sm:py-3"
                >
                  <dt className="flex items-center gap-1.5 text-[11px] font-medium leading-tight text-slate-500 dark:text-slate-400">
                    <Icon className="hidden size-3.5 shrink-0 sm:block" />
                    {label}
                  </dt>
                  <dd className="font-serif text-xl font-bold leading-none text-slate-900 dark:text-white sm:text-2xl">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-end sm:justify-between">
          <nav
            aria-label={t("nav.blog")}
            className="-mb-px flex min-w-0 overflow-x-auto [scrollbar-width:none]"
          >
            {tabs.map(({ href, label, icon: Icon, active, count }) => (
              <AppLink
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2 pb-3 pt-2 text-[12.5px] font-semibold transition sm:gap-2 sm:px-4 sm:text-sm",
                  active
                    ? "border-sky-600 text-sky-700 dark:border-sky-400 dark:text-sky-300"
                    : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100",
                )}
              >
                <Icon className="hidden size-4 sm:block" />
                {label}
                {count && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none",
                      active
                        ? "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
                    )}
                  >
                    {count}
                  </span>
                )}
              </AppLink>
            ))}
          </nav>
          {actions && (
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:pb-2">
              {actions}
            </div>
          )}
        </div>
      </Container>
    </section>
  );
}

/** Search box that hands the query to the unified search page (articles scope). */
export function BlogSearchForm({
  initial = "",
  scope = "article",
  placeholder,
}: {
  initial?: string;
  scope?: "article" | "all";
  placeholder?: string;
}) {
  const router = useRouter();
  const { t } = useLang();
  const [q, setQ] = useState(initial);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    router.history.push(
      `/search?q=${encodeURIComponent(term)}${scope === "article" ? "&type=article" : ""}`,
    );
  };
  return (
    <form
      onSubmit={submit}
      role="search"
      className="flex w-full max-w-xl items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:focus-within:ring-sky-900"
    >
      <SearchIcon className="ml-2.5 size-5 shrink-0 text-slate-400" aria-hidden="true" />
      <label htmlFor="blog-hub-search" className="sr-only">
        {t("nav.search")}
      </label>
      <input
        id="blog-hub-search"
        name="q"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder ?? t("search.placeholder")}
        aria-label={t("nav.search")}
        maxLength={120}
        className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-slate-400 dark:bg-transparent!"
      />
      <button
        type="submit"
        className="shrink-0 rounded-xl bg-sky-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 sm:px-4"
      >
        {t("search.button")}
      </button>
    </form>
  );
}

/** Horizontally swipeable on phones, wrapping neatly on tablet/desktop with zero native scrollbar. */
export function CategoryBar({
  categories,
  active,
  papersCount,
  papersActive = false,
}: {
  categories: CategoryDto[];
  active?: string | null;
  papersCount?: number;
  papersActive?: boolean;
}) {
  const { t, text } = useLang();
  const chip =
    "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-medium transition";
  return (
    <nav
      aria-label={t("blog.categories")}
      className="no-scrollbar -mx-4 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:overflow-visible sm:px-0"
    >
      <ul className="flex gap-2 sm:flex-wrap">
        <li>
          <AppLink
            href="/blog"
            className={cn(
              chip,
              !active && !papersActive
                ? "border-sky-600 bg-sky-600 text-white shadow-xs"
                : "border-slate-200 bg-white hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900",
            )}
          >
            {t("blog.allTopics")}
          </AppLink>
        </li>
        <li>
          <AppLink
            href="/blog?tab=papers"
            aria-current={papersActive ? "page" : undefined}
            className={cn(
              chip,
              papersActive
                ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                : "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:border-emerald-400 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200",
            )}
          >
            <BookOpenCheck
              className={cn(
                "size-3.5",
                papersActive ? "text-white" : "text-emerald-600 dark:text-emerald-400",
              )}
            />
            {t("blog.tabPapers")}
            {typeof papersCount === "number" && papersCount > 0 && (
              <span className="text-xs opacity-80">{papersCount}</span>
            )}
          </AppLink>
        </li>
        {categories.map((c) => (
          <li key={c.slug}>
            <AppLink
              href={`/blog/category/${c.slug}`}
              aria-current={active === c.slug ? "page" : undefined}
              className={cn(
                chip,
                active === c.slug
                  ? "border-sky-600 bg-sky-600 text-white shadow-xs"
                  : "border-slate-200 bg-white hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900",
                c.count === 0 && active !== c.slug && "opacity-75 hover:opacity-100",
              )}
            >
              <span className={cn("size-2 rounded-full", catStyle(c.color).dot)} />
              {text(c.name, c.nameAm)}
              {c.count > 0 && <span className="text-xs opacity-70">{c.count}</span>}
            </AppLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function TagCloud({ tags, className }: { tags: TagDto[]; className?: string }) {
  const { text } = useLang();
  if (!tags.length) return null;
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {tags.map((tg) => (
        <li key={tg.slug}>
          <AppLink
            href={`/blog/tag/${tg.slug}`}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-700 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <TagIcon className="size-3" /> {text(tg.name, tg.nameAm)}
          </AppLink>
        </li>
      ))}
    </ul>
  );
}

export function ArticleGrid({
  items,
  priorityFirst,
  columns = 3,
}: {
  items: ArticleCardDto[];
  priorityFirst?: boolean;
  columns?: 2 | 3;
}) {
  const { t } = useLang();
  if (!items.length)
    return <EmptyState icon={Newspaper} title={t("blog.empty")} body={t("blog.emptyHint")} />;
  return (
    <div className={cn("grid gap-5 sm:grid-cols-2", columns === 3 && "lg:grid-cols-3")}>
      {items.map((a, i) => (
        <ArticleCard key={a.id} article={a} priority={priorityFirst && i < 3} />
      ))}
    </div>
  );
}

/** Study2Earn loop strip connecting articles & past papers directly to Courses, Mock CBT, AI Study & Rewards. */
export function StudyWorkflowStrip() {
  const { t } = useLang();
  const items = [
    {
      href: "/library",
      icon: BookOpen,
      title: t("blog.workflowCourses"),
      desc: t("blog.workflowCoursesDesc"),
      tone: "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
      borderHover: "hover:border-sky-300 dark:hover:border-sky-700",
    },
    {
      href: "/exams",
      icon: ClipboardCheck,
      title: t("blog.workflowExams"),
      desc: t("blog.workflowExamsDesc"),
      tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
      borderHover: "hover:border-emerald-300 dark:hover:border-emerald-700",
    },
    {
      href: "/ai-study",
      icon: Sparkles,
      title: t("blog.workflowAi"),
      desc: t("blog.workflowAiDesc"),
      tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
      borderHover: "hover:border-indigo-300 dark:hover:border-indigo-700",
    },
    {
      href: "/rewards",
      icon: Coins,
      title: t("blog.workflowRewards"),
      desc: t("blog.workflowRewardsDesc"),
      tone: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
      borderHover: "hover:border-amber-300 dark:hover:border-amber-700",
    },
  ] as const;

  return (
    <section
      aria-labelledby="study-workflow-h"
      className="rounded-3xl border border-slate-200/90 bg-white/95 p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/90 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            id="study-workflow-h"
            className="font-serif text-lg font-bold tracking-tight sm:text-xl"
          >
            {t("blog.workflowHeading")}
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            {t("blog.workflowSubtitle")}
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(({ href, icon: Icon, title, desc, tone, borderHover }) => (
          <AppLink
            key={href}
            href={href}
            className={cn(
              "group flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/65 p-3.5 transition duration-200 hover:-translate-y-0.5 hover:bg-white hover:shadow-md dark:border-slate-800 dark:bg-slate-950/50 dark:hover:bg-slate-900",
              borderHover,
            )}
          >
            <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl", tone)}>
              <Icon className="size-4.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center justify-between gap-1 font-serif text-sm font-bold text-slate-900 group-hover:text-sky-700 dark:text-slate-100 dark:group-hover:text-sky-300">
                <span className="truncate">{title}</span>
                <ArrowRight className="size-3.5 shrink-0 opacity-60 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
              </p>
              <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {desc}
              </p>
            </div>
          </AppLink>
        ))}
      </div>
    </section>
  );
}

/** Real saved bookmarks & reading progress for signed-in students (hidden for guests or empty lists). */
export function ResumeStudyShelf() {
  const { user } = usePlatformSession();
  const { t, text } = useLang();

  const history = useQuery({
    queryKey: ["blog-shelf-history", user?.id],
    queryFn: () => unwrap(listReadingHistoryFn({ data: { limit: 6 } })),
    enabled: !!user,
    staleTime: 60_000,
  });
  const bookmarks = useQuery({
    queryKey: ["blog-shelf-bookmarks", user?.id],
    queryFn: () => unwrap(listBookmarksFn({ data: { type: "all", pageSize: 4 } })),
    enabled: !!user,
    staleTime: 60_000,
  });

  if (!user) return null;

  type ShelfCard = {
    key: string;
    href: string;
    title: string;
    badge: string;
    meta: string;
    kind: "article" | "exam";
  };

  const seen = new Set<string>();
  const cards: ShelfCard[] = [];

  for (const h of history.data ?? []) {
    if (h.type === "article" && h.progress > 0.05 && h.progress < 0.96) {
      const key = `a:${h.article.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        cards.push({
          key,
          href: `/blog/${h.article.slug}`,
          title: text(h.article.title, h.article.titleAm),
          badge: t("blog.shelfResume", { n: Math.round(h.progress * 100) }),
          meta: t("common.minRead", { n: h.article.readingMinutes }),
          kind: "article",
        });
      }
    }
  }

  for (const b of bookmarks.data?.items ?? []) {
    if (b.type === "article") {
      const key = `a:${b.article.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        cards.push({
          key,
          href: `/blog/${b.article.slug}`,
          title: text(b.article.title, b.article.titleAm),
          badge: t("blog.shelfSaved"),
          meta: t("common.minRead", { n: b.article.readingMinutes }),
          kind: "article",
        });
      }
    } else {
      const key = `e:${b.exam.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        cards.push({
          key,
          href: `/past-exams/${b.exam.slug}`,
          title: b.exam.courseCode
            ? `${b.exam.courseCode} · ${b.exam.courseName}`
            : b.exam.courseName,
          badge: t("blog.shelfSaved"),
          meta: `${b.exam.yearStart - 7} ${t("exams.ec")}`,
          kind: "exam",
        });
      }
    }
  }

  if (cards.length === 0) return null;

  return (
    <section
      aria-labelledby="study-shelf-h"
      className="rounded-2xl border border-sky-200/80 bg-sky-50/45 p-4 dark:border-sky-900/50 dark:bg-sky-950/20 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2
          id="study-shelf-h"
          className="flex items-center gap-2 font-serif text-base font-bold sm:text-lg"
        >
          <Bookmark className="size-4 text-sky-600 dark:text-sky-400" />
          {t("blog.shelfTitle")}
        </h2>
        <AppLink
          href="/account"
          className="text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300"
        >
          {t("blog.shelfViewAll")} →
        </AppLink>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.slice(0, 4).map((c) => (
          <AppLink
            key={c.key}
            href={c.href}
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3 shadow-2xs transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                {c.badge}
              </span>
              <span className="text-[11px] text-slate-500">{c.meta}</span>
            </div>
            <p className="mt-2 line-clamp-2 font-serif text-sm font-bold leading-snug text-slate-900 group-hover:text-sky-700 dark:text-slate-100 dark:group-hover:text-sky-300">
              {c.title}
            </p>
          </AppLink>
        ))}
      </div>
    </section>
  );
}

/** Tailored Study2Earn next-step actions shown below an article so reading flows straight into practice. */
export function ArticlePracticeCta({
  categorySlug,
  tagSlugs,
}: {
  categorySlug?: string | null;
  kind?: string | null;
  tagSlugs?: string[];
}) {
  const { t } = useLang();
  const tags = new Set(tagSlugs ?? []);

  type ActionTile = {
    href: string;
    icon: IconType;
    title: string;
    desc: string;
    accent: string;
  };

  const actions: ActionTile[] =
    categorySlug === "platform-news" || tags.has("rewards") || tags.has("withdrawals")
      ? [
          {
            href: "/rewards",
            icon: Coins,
            title: t("blog.workflowRewards"),
            desc: t("blog.workflowRewardsDesc"),
            accent: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
          },
          {
            href: "/leaderboard",
            icon: Trophy,
            title: t("blog.workflowLeaderboard"),
            desc: t("blog.workflowLeaderboardDesc"),
            accent: "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
          },
          {
            href: "/exams",
            icon: ClipboardCheck,
            title: t("blog.workflowExams"),
            desc: t("blog.workflowExamsDesc"),
            accent: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
          },
        ]
      : categorySlug === "study-skills" || tags.has("flashcards") || tags.has("memory")
        ? [
            {
              href: "/ai-study",
              icon: Sparkles,
              title: t("blog.workflowAi"),
              desc: t("blog.workflowAiDesc"),
              accent: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
            },
            {
              href: "/library",
              icon: BookOpen,
              title: t("blog.workflowCourses"),
              desc: t("blog.workflowCoursesDesc"),
              accent: "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
            },
            {
              href: "/exams/mistakes",
              icon: RotateCcw,
              title: t("blog.workflowExams"),
              desc: t("blog.workflowExamsDesc"),
              accent:
                "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
            },
          ]
        : [
            {
              href: "/exams",
              icon: ClipboardCheck,
              title: t("blog.workflowExams"),
              desc: t("blog.workflowExamsDesc"),
              accent:
                "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
            },
            {
              href: "/blog?tab=papers",
              icon: BookOpenCheck,
              title: t("blog.browsePastExams"),
              desc: t("blog.pastExamsCtaBody"),
              accent: "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
            },
            {
              href: "/ai-study",
              icon: Sparkles,
              title: t("blog.workflowAi"),
              desc: t("blog.workflowAiDesc"),
              accent: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
            },
          ];

  return (
    <section
      aria-label={t("blog.practiceTitle")}
      className="rounded-2xl border border-sky-200/90 bg-gradient-to-br from-sky-50/80 via-white to-emerald-50/50 p-5 shadow-xs dark:border-sky-900/50 dark:from-sky-950/25 dark:via-slate-900 dark:to-emerald-950/20"
    >
      <div className="mb-3">
        <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
          {t("blog.practiceTitle")}
        </h3>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
          {t("blog.practiceSubtitle")}
        </p>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-3">
        {actions.map(({ href, icon: Icon, title, desc, accent }) => (
          <AppLink
            key={href}
            href={href}
            className="group flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <span className={cn("grid size-8 place-items-center rounded-lg", accent)}>
                <Icon className="size-4" />
              </span>
              <p className="mt-2 font-serif text-sm font-bold text-slate-900 group-hover:text-sky-700 dark:text-slate-100 dark:group-hover:text-sky-300">
                {title}
              </p>
              <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                {desc}
              </p>
            </div>
            <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-300">
              {title} <ArrowRight className="size-3 transition group-hover:translate-x-0.5" />
            </span>
          </AppLink>
        ))}
      </div>
    </section>
  );
}

/** Compact sidebar card inviting students to write guides or share exam papers. */
export function ContributorCta() {
  const { t } = useLang();
  return (
    <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-2 inline-flex size-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
        <PenSquare className="size-4" />
      </div>
      <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
        {t("blog.contributeTitle")}
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        {t("blog.contributeBody")}
      </p>
      <div className="mt-3.5 flex flex-wrap gap-2">
        <AppLink
          href="/blog/write"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <PenSquare className="size-3.5" /> {t("blog.write")}
        </AppLink>
        <AppLink
          href="/past-exams/submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700"
        >
          <UploadCloud className="size-3.5" /> {t("exams.submit")}
        </AppLink>
      </div>
    </aside>
  );
}

/** Promo card that points readers from articles to the past-exam archive. */
export function PastExamsCta({ className }: { className?: string }) {
  const { t } = useLang();
  // The card promises downloadable papers, so it only shows once the archive has some.
  const [hasPapers, setHasPapers] = useState(false);
  useEffect(() => {
    let live = true;
    unwrap(getExamFacetsFn({ data: {} }))
      .then((facets) => {
        if (live) setHasPapers(facets.total > 0);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  if (!hasPapers) return null;
  return (
    <aside
      className={cn(
        "relative overflow-hidden rounded-2xl bg-gradient-to-br from-sky-600 via-blue-700 to-indigo-800 p-6 text-white shadow-md",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-white/10 blur-2xl"
      />
      <div className="relative">
        <div className="mb-3 inline-flex size-10 items-center justify-center rounded-xl bg-white/15 text-amber-300 backdrop-blur-xs">
          <BookOpenCheck className="size-5" />
        </div>
        <h3 className="font-serif text-xl font-bold leading-snug">{t("blog.pastExamsCta")}</h3>
        <p className="mt-2 text-sm leading-relaxed text-sky-100">{t("blog.pastExamsCtaBody")}</p>
        <ul className="mt-3 space-y-1 text-xs text-sky-100/90">
          <li className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 text-emerald-300" /> Verified university PDFs &amp;
            answer keys
          </li>
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <AppLink
            href="/blog?tab=papers"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-sky-800 shadow-sm transition hover:bg-sky-50"
          >
            {t("blog.browsePastExams")} <ArrowRight className="size-4" />
          </AppLink>
          <AppLink
            href="/past-exams/submit"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            <UploadCloud className="size-3.5" /> {t("exams.submit")}
          </AppLink>
        </div>
      </div>
    </aside>
  );
}
