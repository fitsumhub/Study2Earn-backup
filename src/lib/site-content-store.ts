export type FaqEntry = { id: string; q: string; a: string };

export type CohortEntry = { id: string; name: string; short: string; students: string };

export type TestimonialEntry = {
  id: string;
  quote: string;
  author: string;
  university: string;
  department: string;
  rating: number;
};

export type HowStep = { title: string; description: string };

export type SiteContent = {
  hero: {
    eyebrow: string;
    eyebrowFlash: string;
    headline: string;
    headlineAccent: string;
    amharic: string;
    amharicCaption: string;
    description: string;
    primaryCta: string;
    secondaryCta: string;
    tertiaryCta: string;
    tertiaryBadge: string;
  };
  trustStrip: [string, string, string];
  announcement: {
    enabled: boolean;
    message: string;
    linkLabel: string;
    linkUrl: string;
  };
  cohorts: {
    enabled: boolean;
    title: string;
    items: CohortEntry[];
  };
  payoutStat: { label: string; value: string; badge: string; sub: string };
  howItWorks: {
    title: string;
    subtitle: string;
    steps: [HowStep, HowStep, HowStep];
  };
  exitExam: {
    headline: string;
    description: string;
    primaryLabel: string;
    secondaryLabel: string;
    highlights: [string, string, string, string];
  };
  testimonials: {
    badge: string;
    title: string;
    subtitle: string;
    cardBadge: string;
    items: TestimonialEntry[];
  };
  faqSection: {
    title: string;
    subtitle: string;
  };
  faqs: FaqEntry[];
  finalCta: {
    badge: string;
    headline: string;
    description: string;
    primaryLabel: string;
    secondaryLabel: string;
  };
};

// Default homepage copy matching the actual user-side homepage (/). /login reads the same FAQ.
export const DEFAULT_SITE_CONTENT: SiteContent = {
  hero: {
    eyebrow: "2017 E.C. Exit Exam prep",
    eyebrowFlash: "Based on the MoE freshman curriculum",
    headline: "Master Your Exit Exams.",
    headlineAccent: "Earn Real Ethiopian Birr.",
    amharic: "የፈተናዎን ያሸንፉ፣ የወደፊትዎን ይሰሩ።",
    amharicCaption: "For Ethiopian university freshmen",
    description:
      "Read freshman course textbooks, practise timed mock exit exams, and earn XP you can withdraw as Ethiopian Birr.",
    primaryCta: "Start Studying — It's Free",
    secondaryCta: "Browse Library",
    tertiaryCta: "AI Study Hub",
    tertiaryBadge: "NEW",
  },
  trustStrip: [
    "Withdraw to 15 banks, Telebirr or USDT",
    "Based on the MoE freshman curriculum",
    "100% Free Platform",
  ],
  announcement: {
    enabled: false,
    message: "New: withdraw straight to USDT via Binance — no minimum wait.",
    linkLabel: "Learn more",
    linkUrl: "/rewards",
  },
  cohorts: {
    enabled: true,
    title: "Active Exit Exam Cohorts Across Ethiopian Universities:",
    items: [
      { id: "coh-1", name: "Addis Ababa University", short: "AAU", students: "3.4k" },
      { id: "coh-2", name: "Adama Science & Technology", short: "ASTU", students: "2.8k" },
      { id: "coh-3", name: "Addis Ababa Science & Tech", short: "AASTU", students: "2.1k" },
      { id: "coh-4", name: "Bahir Dar University", short: "BDU", students: "2.2k" },
      { id: "coh-5", name: "Jimma University", short: "JU", students: "1.9k" },
      { id: "coh-6", name: "Mekelle University", short: "MU", students: "1.7k" },
      { id: "coh-7", name: "Hawassa University", short: "HU", students: "1.6k" },
      { id: "coh-8", name: "University of Gondar", short: "UoG", students: "1.5k" },
      { id: "coh-9", name: "Haramaya University", short: "Haramaya", students: "1.4k" },
      { id: "coh-10", name: "Arba Minch University", short: "AMU", students: "1.2k" },
    ],
  },
  payoutStat: {
    label: "Minimum withdrawal",
    value: "50 ETB",
    badge: "15 banks + Telebirr",
    sub: "or 3 USDT via Binance",
  },
  howItWorks: {
    title: "How Study2Earn Works",
    subtitle: "Three simple steps from opening your first book to receiving your bank transfer.",
    steps: [
      {
        title: "Study Verified MoE Books",
        description:
          "Read course books based on the MoE freshman curriculum, organized by chapter. Earn 50 XP for every 30 minutes of study time.",
      },
      {
        title: "Take Timed Mock Exams",
        description:
          "Simulate authentic Exit Exam pressure with chapter MCQs, instant explanations, and mistake tracking. Earn up to 200 XP per test.",
      },
      {
        title: "Withdraw Cash to Your Bank",
        description:
          "Exchange your XP for Ethiopian Birr (8 XP = 1 ETB) and withdraw it to a bank, Telebirr or Binance USDT.",
      },
    ],
  },
  exitExam: {
    headline: "Practise for the Ethiopian University Exit Exam Under Timed Conditions",
    description:
      "Timed practice papers with automatic marking, an explanation for every question and a review of your mistakes. These are practice questions, not official exam papers.",
    primaryLabel: "Start Free Mock Exam",
    secondaryLabel: "Mistake Notebook",
    highlights: [
      "Hand-written and generated practice questions",
      "Timed practice papers",
      "XP leaderboard",
      "XP Rewards on Pass",
    ],
  },
  testimonials: {
    badge: "Sample reviews",
    title: "What studying here can look like",
    subtitle: "Illustrations only: these are not real students. Real reviews will replace them.",
    cardBadge: "Sample",
    items: [
      {
        id: "rev-1",
        quote:
          "The timed chapter mock exams showed me which topics I still needed to revise. Practicing here boosted my confidence, and I withdrew my first 250 ETB to my CBE account within minutes!",
        author: "Kidus Yohannes",
        university: "Addis Ababa University",
        department: "Pre-Engineering / Freshman",
        rating: 5,
      },
      {
        id: "rev-2",
        quote:
          "Reading verified MoE textbooks while earning XP makes studying addictive in the best way. My study group at ASTU uses Study2Earn daily for Calculus and Physics exam prep.",
        author: "Bethlehem Haile",
        university: "Adama Science and Technology University",
        department: "Software Engineering",
        rating: 5,
      },
      {
        id: "rev-3",
        quote:
          "The AI Study Sets feature is a game-changer! I upload lecture summaries and get instant 3D flashcards and mock questions. Plus, withdrawing 10 USDT to Binance was seamless.",
        author: "Abinet Tadesse",
        university: "Hawassa University",
        department: "Medicine & Health Sciences",
        rating: 5,
      },
    ],
  },
  faqSection: {
    title: "Frequently Asked Questions",
    subtitle: "Everything an Ethiopian freshman needs to know about Study2Earn.",
  },
  finalCta: {
    badge: "For Ethiopian university freshmen",
    headline: "Start Preparing for Your Exit Exam Today",
    description:
      "Read freshman course textbooks, practise timed mock exit exams, and earn XP you can withdraw as Ethiopian Birr.",
    primaryLabel: "Create Free Student Account",
    secondaryLabel: "Browse Courseware",
  },
  faqs: [
    {
      id: "faq-1",
      q: "What is the Ethiopian freshman Exit Exam?",
      a: "The Exit Exam (formerly Matric Exam) is a national standardized test that all first-year university students in Ethiopia must pass to continue their studies. It covers core subjects including Math, English, Physics, Biology, Chemistry, History, and more.",
    },
    {
      id: "faq-2",
      q: "How do I earn XP and ETB on Study2Earn?",
      a: "You earn XP in two ways: verified reading time (every 30 minutes of PDF reading earns XP) and mock exam performance (up to 200 XP per chapter, with bonus XP for first-time passes). 8 XP = 1 ETB, withdrawable to any major Ethiopian bank.",
    },
    {
      id: "faq-3",
      q: "Is the content from the official curriculum?",
      a: "The course books follow the MoE freshman curriculum. Chapter mock exams are practice questions written in the style of the Exit Exam, not official exam papers. The Library also has extra reading, such as business books, poetry and novels.",
    },
    {
      id: "faq-4",
      q: "How do I withdraw my earnings?",
      a: "Once you reach the minimum withdrawal threshold (50 ETB), go to Rewards → Withdraw and enter your account details. We support CBE, Awash, Dashen, Abyssinia, and 11 other Ethiopian banks, plus USDT via Binance.",
    },
    {
      id: "faq-5",
      q: "Is Study2Earn free to use?",
      a: "Yes — reading the library and taking mock exams is completely free. You earn rewards on top of studying, not by paying. Premium features (AI study packs, extra mock banks) are being planned for a future season.",
    },
    {
      id: "faq-6",
      q: "How does the referral program work?",
      a: "Share your unique referral link with a classmate. When they register and complete their first exam, you both earn bonus XP. There's no limit on how many friends you can refer.",
    },
  ],
};

const STORAGE_KEY = "study2earn-site-content";

function isFaqEntry(x: unknown): x is FaqEntry {
  return (
    !!x &&
    typeof x === "object" &&
    typeof (x as FaqEntry).id === "string" &&
    typeof (x as FaqEntry).q === "string" &&
    typeof (x as FaqEntry).a === "string"
  );
}

function isCohortEntry(x: unknown): x is CohortEntry {
  return (
    !!x &&
    typeof x === "object" &&
    typeof (x as CohortEntry).id === "string" &&
    typeof (x as CohortEntry).name === "string" &&
    typeof (x as CohortEntry).short === "string" &&
    typeof (x as CohortEntry).students === "string"
  );
}

function isTestimonialEntry(x: unknown): x is TestimonialEntry {
  return (
    !!x &&
    typeof x === "object" &&
    typeof (x as TestimonialEntry).id === "string" &&
    typeof (x as TestimonialEntry).quote === "string" &&
    typeof (x as TestimonialEntry).author === "string" &&
    typeof (x as TestimonialEntry).university === "string" &&
    typeof (x as TestimonialEntry).department === "string"
  );
}

/** Merges stored data over the defaults so a partially-old shape (after an app update) never crashes the page. */
export function normalizeSiteContent(raw: Partial<SiteContent> | null | undefined): SiteContent {
  if (!raw) return DEFAULT_SITE_CONTENT;
  const rawHighlights = raw.exitExam?.highlights;
  const highlights =
    Array.isArray(rawHighlights) && rawHighlights.length === 4
      ? (rawHighlights.map((h, i) =>
          typeof h === "string" ? h : DEFAULT_SITE_CONTENT.exitExam.highlights[i],
        ) as [string, string, string, string])
      : DEFAULT_SITE_CONTENT.exitExam.highlights;
  return {
    hero: { ...DEFAULT_SITE_CONTENT.hero, ...raw.hero },
    trustStrip:
      Array.isArray(raw.trustStrip) && raw.trustStrip.length === 3
        ? (raw.trustStrip.map((t, i) =>
            typeof t === "string" ? t : DEFAULT_SITE_CONTENT.trustStrip[i],
          ) as [string, string, string])
        : DEFAULT_SITE_CONTENT.trustStrip,
    announcement: { ...DEFAULT_SITE_CONTENT.announcement, ...raw.announcement },
    cohorts: {
      enabled: raw.cohorts?.enabled ?? DEFAULT_SITE_CONTENT.cohorts.enabled,
      title: raw.cohorts?.title ?? DEFAULT_SITE_CONTENT.cohorts.title,
      items:
        Array.isArray(raw.cohorts?.items) && raw.cohorts.items.every(isCohortEntry)
          ? raw.cohorts.items
          : DEFAULT_SITE_CONTENT.cohorts.items,
    },
    payoutStat: { ...DEFAULT_SITE_CONTENT.payoutStat, ...raw.payoutStat },
    howItWorks: {
      title: raw.howItWorks?.title ?? DEFAULT_SITE_CONTENT.howItWorks.title,
      subtitle: raw.howItWorks?.subtitle ?? DEFAULT_SITE_CONTENT.howItWorks.subtitle,
      steps: DEFAULT_SITE_CONTENT.howItWorks.steps.map((d, i) => ({
        ...d,
        ...raw.howItWorks?.steps?.[i],
      })) as SiteContent["howItWorks"]["steps"],
    },
    exitExam: {
      headline: raw.exitExam?.headline ?? DEFAULT_SITE_CONTENT.exitExam.headline,
      description: raw.exitExam?.description ?? DEFAULT_SITE_CONTENT.exitExam.description,
      primaryLabel: raw.exitExam?.primaryLabel ?? DEFAULT_SITE_CONTENT.exitExam.primaryLabel,
      secondaryLabel: raw.exitExam?.secondaryLabel ?? DEFAULT_SITE_CONTENT.exitExam.secondaryLabel,
      highlights,
    },
    testimonials: {
      badge: raw.testimonials?.badge ?? DEFAULT_SITE_CONTENT.testimonials.badge,
      title: raw.testimonials?.title ?? DEFAULT_SITE_CONTENT.testimonials.title,
      subtitle: raw.testimonials?.subtitle ?? DEFAULT_SITE_CONTENT.testimonials.subtitle,
      cardBadge: raw.testimonials?.cardBadge ?? DEFAULT_SITE_CONTENT.testimonials.cardBadge,
      items:
        Array.isArray(raw.testimonials?.items) && raw.testimonials.items.every(isTestimonialEntry)
          ? raw.testimonials.items.map((item) => ({
              ...item,
              rating: Math.min(5, Math.max(1, Math.round(Number(item.rating) || 5))),
            }))
          : DEFAULT_SITE_CONTENT.testimonials.items,
    },
    faqSection: { ...DEFAULT_SITE_CONTENT.faqSection, ...raw.faqSection },
    finalCta: { ...DEFAULT_SITE_CONTENT.finalCta, ...raw.finalCta },
    faqs:
      Array.isArray(raw.faqs) && raw.faqs.every(isFaqEntry) ? raw.faqs : DEFAULT_SITE_CONTENT.faqs,
  };
}

/**
 * Edits made before the content moved to the server were kept in this browser only. The admin
 * screen offers to publish them once; null when there is nothing worth keeping.
 */
export function readLegacySiteContent(): SiteContent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const content = normalizeSiteContent(JSON.parse(raw) as Partial<SiteContent>);
    return JSON.stringify(content) === JSON.stringify(DEFAULT_SITE_CONTENT) ? null : content;
  } catch {
    return null;
  }
}

export function clearLegacySiteContent() {
  localStorage.removeItem(STORAGE_KEY);
}
