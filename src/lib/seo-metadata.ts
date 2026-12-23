/**
 * SEO & Structured Data (JSON-LD) Utility Engine for Study2Earn
 *
 * Provides standardized Open Graph, Twitter Cards, canonical URLs,
 * and Schema.org structured data schemas (WebSite, EducationalOrganization,
 * FAQPage, Course, Book, BreadcrumbList) for Ethiopian Higher Education.
 */

import React from "react";

// A Vercel build fills VITE_SITE_URL with the project's production domain (see vite.config.ts).
export const SITE_URL = (
  (import.meta.env?.VITE_SITE_URL as string | undefined) || "https://study2earn.vercel.app"
).replace(/\/+$/, "");
export const SITE_NAME = "Study2Earn";
export const SITE_TAGLINE = "Master your exams. Earn your future.";
export const DEFAULT_OG_IMAGE = "/og-image.jpg";

export const DEFAULT_SEO_TITLE =
  "Study2Earn — Ethiopian Freshman Exit Exam Prep, MoE Courses & Cash Rewards";

export const DEFAULT_SEO_DESCRIPTION =
  "Gamified Exit Exam preparation platform for Ethiopian university freshman students. Read freshman course textbooks, take timed practice exams, generate AI study sets, and withdraw earnings to Telebirr and Ethiopian banks.";

export const PRIMARY_KEYWORDS = [
  "Ethiopian exit exam",
  "MoE exit exam questions",
  "Ethiopian freshman courses",
  "Ethiopian university exit exam 2026",
  "Addis Ababa University exit exam",
  "ASTU exit exam",
  "Jimma University exit exam",
  "study to earn ethiopia",
  "telebirr student cash rewards",
  "CBE student rewards",
  "Ethiopian university modules pdf",
  "Logic and Critical Thinking exit exam",
  "Mathematics for Natural Science freshman",
  "General Physics Phys 1011 module",
  "General Chemistry module Ethiopia",
  "General Biology module Ethiopia",
  "Ethiopian higher education remedial program",
  "Ethiopian freshman past papers with answers",
].join(", ");

export interface SeoOptions {
  title?: string;
  description?: string;
  path?: string;
  keywords?: string;
  ogType?: "website" | "article" | "book" | "profile";
  ogImage?: string;
  ogImageAlt?: string;
  noindex?: boolean;
  /** Absolute URL or path to use as the canonical address instead of `path`. */
  canonical?: string;
  /** Extra Open Graph article fields (published/modified time, section, tags). */
  article?: {
    publishedTime?: string | null;
    modifiedTime?: string | null;
    author?: string | null;
    section?: string | null;
    tags?: string[];
  };
  /** Skip the site-wide keyword list (user-generated pages shouldn't inherit it). */
  plainKeywords?: boolean;
}

/**
 * Generates an array of meta and link objects conforming to TanStack Router head: () => ({ ... })
 */
export function buildSeoHead(options: SeoOptions = {}) {
  const title = options.title ? `${options.title}` : DEFAULT_SEO_TITLE;
  const description = options.description || DEFAULT_SEO_DESCRIPTION;
  const path = options.path || "/";
  const canonicalUrl = options.canonical
    ? /^https?:\/\//i.test(options.canonical)
      ? options.canonical
      : `${SITE_URL}${options.canonical.startsWith("/") ? options.canonical : `/${options.canonical}`}`
    : `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const keywords = options.plainKeywords
    ? (options.keywords ?? "")
    : options.keywords
      ? `${options.keywords}, ${PRIMARY_KEYWORDS}`
      : PRIMARY_KEYWORDS;
  const ogType = options.ogType || "website";
  const ogImage = options.ogImage || DEFAULT_OG_IMAGE;
  const fullOgImage = ogImage.startsWith("http") ? ogImage : `${SITE_URL}${ogImage}`;

  const meta: Array<{
    name?: string;
    property?: string;
    content?: string;
    charSet?: string;
    title?: string;
  }> = [
    { title },
    { name: "description", content: description },
    ...(keywords ? [{ name: "keywords", content: keywords }] : []),
    {
      name: "robots",
      content: options.noindex
        ? "noindex, nofollow"
        : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
    },
    // Open Graph
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: ogType },
    { property: "og:url", content: canonicalUrl },
    { property: "og:image", content: fullOgImage },
    { property: "og:image:alt", content: options.ogImageAlt || title },
    ...(options.article
      ? [
          ...(options.article.publishedTime
            ? [{ property: "article:published_time", content: options.article.publishedTime }]
            : []),
          ...(options.article.modifiedTime
            ? [{ property: "article:modified_time", content: options.article.modifiedTime }]
            : []),
          ...(options.article.author
            ? [{ property: "article:author", content: options.article.author }]
            : []),
          ...(options.article.section
            ? [{ property: "article:section", content: options.article.section }]
            : []),
          ...(options.article.tags ?? []).map((tag) => ({ property: "article:tag", content: tag })),
        ]
      : []),
    { property: "og:locale", content: "en_US" },
    { property: "og:locale:alternate", content: "am_ET" },
    // Twitter Card
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:site", content: "@Study2EarnET" },
    { name: "twitter:creator", content: "@Study2EarnET" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: fullOgImage },
    // Regional & Target Audience
    { name: "geo.region", content: "ET" },
    { name: "geo.placename", content: "Addis Ababa" },
    { name: "target-country", content: "Ethiopia" },
  ];

  const links: Array<{
    rel: string;
    href: string;
    hrefLang?: string;
    type?: string;
  }> = [
    { rel: "canonical", href: canonicalUrl },
    { rel: "alternate", href: canonicalUrl, hrefLang: "x-default" },
    { rel: "alternate", href: canonicalUrl, hrefLang: "en" },
  ];

  return { meta, links };
}

/* ─────────────────────────────────────────────────────────────────────────────
 * Schema.org JSON-LD Generators (Search Rich Snippets)
 * ───────────────────────────────────────────────────────────────────────────── */

/**
 * Schema.org WebSite with SearchAction
 */
export function buildWebSiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: SITE_URL,
    name: SITE_NAME,
    alternateName: ["Study2Earn Ethiopia", "Study 2 Earn", "የፈተና ዝግጅት እና ገቢ"],
    description: DEFAULT_SEO_DESCRIPTION,
    inLanguage: ["en", "am"],
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/search?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/**
 * Schema.org EducationalOrganization
 */
export function buildEducationalOrgSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/icons/icon-512.png`,
    description:
      "Empowering Ethiopian university freshman scholars to master National Exit Exams with gamified MoE curriculum prep and cash rewards.",
    address: {
      "@type": "PostalAddress",
      addressCountry: "ET",
      addressLocality: "Addis Ababa",
    },
    areaServed: {
      "@type": "Country",
      name: "Ethiopia",
    },
    knowsAbout: [
      "Ministry of Education (MoE) Exit Exam",
      "Freshman Remedial Program Curriculum",
      "Ethiopian Higher Education",
      "University Mock Exams",
      "Telebirr Student Rewards",
      "Commercial Bank of Ethiopia (CBE) Payouts",
    ],
  };
}

/**
 * Schema.org WebApplication (PWA Platform)
 */
export function buildWebApplicationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${SITE_URL}/#webapp`,
    name: SITE_NAME,
    url: SITE_URL,
    applicationCategory: "EducationalApplication",
    operatingSystem: "All (Web, Android, iOS, Windows, macOS)",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "ETB",
    },
    featureList: [
      "MoE Exit Exam Mock Test Simulator",
      "Interactive 3D AI Flashcards & Quizzes",
      "Ethiopian University Curriculum PDF Reader",
      "Instant Cash Withdrawals to Telebirr and CBE",
      "Offline Study Capability via PWA",
    ],
  };
}

/**
 * Schema.org FAQPage for Google Search accordions
 */
export function buildFaqPageSchema(faqs: Array<{ q: string; a: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${SITE_URL}/#faq`,
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.a,
      },
    })),
  };
}

/**
 * Schema.org Course for Exit Exam Courses
 */
export function buildCourseSchema(course: {
  id: string;
  name: string;
  short: string;
  category: string;
  durationMinutes?: number;
  chapters?: Array<{ id: string; title: string }>;
  maxXp?: number;
  passRate?: number;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": `${SITE_URL}/exams/${course.id}#course`,
    name: `${course.name} — Exit Exam practice`,
    courseCode: course.id,
    description: `Exit exam practice for ${course.name} (${course.short}): ${
      course.chapters?.length || 6
    } chapters of timed multiple-choice mock exams with instant scoring and explanations.`,
    provider: {
      "@type": "EducationalOrganization",
      name: SITE_NAME,
      url: SITE_URL,
    },
    educationalLevel: "University Freshman / National Exit Exam",
    about: course.category,
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      category: "Free",
      price: "0",
      priceCurrency: "ETB",
    },
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "online",
      courseWorkload: `PT${course.durationMinutes || 45}M`,
    },
  };
}

/**
 * Schema.org Book for MoE Curriculum Library
 */
export function buildBookSchema(book: {
  id: string;
  name: string;
  short: string;
  category: string;
  pages: number;
  description?: string;
  author?: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Book",
    "@id": `${SITE_URL}/library/read/${book.id}#book`,
    name: book.name,
    bookFormat: "EBook",
    numberOfPages: book.pages,
    description:
      book.description ||
      `Read ${book.name} online on Study2Earn and earn XP for your reading time.`,
    inLanguage: "en",
    isAccessibleForFree: true,
    educationalUse: "Ethiopian Higher Education MoE Curriculum",
    author: {
      "@type": "Organization",
      name: book.author || "Ministry of Education (Ethiopia)",
    },
    publisher: {
      "@type": "Organization",
      name: "Federal Democratic Republic of Ethiopia Ministry of Education",
    },
  };
}

/**
 * Schema.org BreadcrumbList
 */
export function buildBreadcrumbSchema(items: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.path.startsWith("/") ? item.path : `/${item.path}`}`,
    })),
  };
}

/**
 * React Component to safely inject JSON-LD into documents
 */
export function JsonLd({
  data,
}: {
  data: Record<string, unknown> | Array<Record<string, unknown>>;
}) {
  // Titles and excerpts can come from users: escape everything that could close the <script> tag.
  const json = JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return React.createElement("script", {
    type: "application/ld+json",
    dangerouslySetInnerHTML: { __html: json },
  });
}
