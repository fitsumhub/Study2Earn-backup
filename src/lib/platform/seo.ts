/**
 * Structured data (JSON-LD) for the blog and the past-exam archive. Pure functions → plain
 * objects; render them with <JsonLd /> (which escapes them safely).
 */
import { SITE_NAME, SITE_URL } from "@/lib/seo-metadata";
import { EXAM_TYPE_LABELS } from "./constants";
import type {
  ArticleCardDto,
  ArticleDetailDto,
  AuthorDto,
  ExamCardDto,
  ExamDetailDto,
} from "./types";

export const absUrl = (u?: string | null): string | undefined => {
  if (!u) return undefined;
  if (/^https?:\/\//i.test(u)) return u;
  return `${SITE_URL}${u.startsWith("/") ? u : `/${u}`}`;
};

const publisher = {
  "@type": "Organization",
  name: SITE_NAME,
  url: SITE_URL,
  logo: { "@type": "ImageObject", url: `${SITE_URL}/icons/icon-512.png` },
};

export function articleSchema(
  a: ArticleDetailDto,
  lang: "en" | "am" = "en",
): Record<string, unknown> {
  const url = absUrl(a.seo.canonical ?? `/blog/${a.slug}`)!;
  const title = lang === "am" && a.titleAm ? a.titleAm : a.title;
  const description = a.seo.description || a.excerpt;
  return {
    "@context": "https://schema.org",
    "@type": a.kind === "news" ? "NewsArticle" : "Article",
    headline: title.slice(0, 110),
    description,
    ...(a.cover ? { image: [absUrl(a.cover.url)] } : {}),
    datePublished: a.publishedAt ?? undefined,
    dateModified: a.updatedAt,
    inLanguage: lang === "am" && a.contentHtmlAm ? "am" : "en",
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    author: a.authorFull
      ? {
          "@type": "Person",
          name: a.authorFull.name,
          url: absUrl(`/blog/author/${a.authorFull.slug}`),
        }
      : { "@type": "Organization", name: SITE_NAME },
    publisher,
    ...(a.category ? { articleSection: a.category.name } : {}),
    ...(a.tags.length ? { keywords: a.tags.map((t) => t.name).join(", ") } : {}),
    ...(a.sponsor
      ? {
          sponsor: {
            "@type": "Organization",
            name: a.sponsor.name,
            ...(a.sponsor.url ? { url: a.sponsor.url } : {}),
          },
        }
      : {}),
    isAccessibleForFree: true,
  };
}

export function personSchema(a: AuthorDto): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: a.name,
    url: absUrl(`/blog/author/${a.slug}`),
    ...(a.title ? { jobTitle: a.title } : {}),
    ...(a.bio ? { description: a.bio } : {}),
    ...(a.avatarUrl ? { image: absUrl(a.avatarUrl) } : {}),
    sameAs: [
      a.website,
      a.telegram ? `https://t.me/${a.telegram.replace(/^@/, "")}` : null,
      a.twitter ? `https://twitter.com/${a.twitter.replace(/^@/, "")}` : null,
    ].filter(Boolean),
    worksFor: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
  };
}

export function examSchema(e: ExamDetailDto): Record<string, unknown> {
  const url = absUrl(`/past-exams/${e.slug}`)!;
  const type = EXAM_TYPE_LABELS[e.examType].en;
  return {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: e.title,
    description: e.seo.description,
    url,
    learningResourceType: type,
    educationalLevel: "University",
    inLanguage: e.language === "am" ? "am" : "en",
    isAccessibleForFree: e.access === "free",
    encodingFormat: "application/pdf",
    datePublished: e.verifiedAt ?? e.publishedAt ?? undefined,
    temporalCoverage: `${e.yearStart}/${e.yearStart + 1}`,
    ...(e.pageCount ? { numberOfPages: e.pageCount } : {}),
    about: {
      "@type": "Course",
      name: e.courseName,
      ...(e.courseCode ? { courseCode: e.courseCode } : {}),
      ...(e.courseSlug ? { url: absUrl(`/past-exams/course/${e.courseSlug}`) } : {}),
      provider: e.university
        ? {
            "@type": "CollegeOrUniversity",
            name: e.university.name,
            url: absUrl(`/past-exams/university/${e.university.slug}`),
          }
        : { "@type": "Organization", name: SITE_NAME },
    },
    ...(e.university
      ? { provider: { "@type": "CollegeOrUniversity", name: e.university.name } }
      : {}),
    publisher,
  };
}

export function collectionSchema(opts: {
  name: string;
  description: string;
  path: string;
  items: Array<{ name: string; path: string }>;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: opts.name,
    description: opts.description,
    url: absUrl(opts.path),
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: opts.items.length,
      itemListElement: opts.items.map((it, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: it.name,
        url: absUrl(it.path),
      })),
    },
  };
}

export const articleItems = (list: ArticleCardDto[]) =>
  list.map((a) => ({ name: a.title, path: `/blog/${a.slug}` }));
export const examItems = (list: ExamCardDto[]) =>
  list.map((e) => ({ name: e.title, path: `/past-exams/${e.slug}` }));

/** Trim to a snippet length search engines show, on a word boundary. */
export function clip(text: string, max = 158): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[ ,;:.-]+$/, "")}…`;
}
