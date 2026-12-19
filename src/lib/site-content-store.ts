export type FaqEntry = { id: string; q: string; a: string };

export type SiteContent = {
  hero: {
    eyebrow: string;
    eyebrowFlash: string;
    headline: string;
    headlineAccent: string;
    amharic: string;
    description: string;
    primaryCta: string;
    secondaryCta: string;
  };
  trustStrip: [string, string, string];
  announcement: {
    enabled: boolean;
    message: string;
    linkLabel: string;
    linkUrl: string;
  };
  faqs: FaqEntry[];
  payoutStat: { label: string; value: string; badge: string; sub: string };
  howItWorks: {
    title: string;
    subtitle: string;
    steps: [HowStep, HowStep, HowStep];
  };
  exitExam: { headline: string; description: string };
  finalCta: {
    badge: string;
    headline: string;
    description: string;
    primaryLabel: string;
    secondaryLabel: string;
  };
};

export type HowStep = { title: string; description: string };

// The exact copy that was hardcoded on the homepage before this store existed —
// kept as the default so nothing on the public site changes until an admin
// actually edits something here.
export const DEFAULT_SITE_CONTENT: SiteContent = {
  hero: {
    eyebrow: "2026 Freshman Exit Prep",
    eyebrowFlash: "🔥 Exam season is here",
    headline: "Master your exams,",
    headlineAccent: "Earn your future.",
    amharic: "የፈተናዎን ያሸንፉ፣ የወደፊትዎን ይሰሩ።",
    description:
      "The first gamified preparation platform built specifically for Ethiopian freshman students. Access the full MoE curriculum, practice real exam scenarios, and earn rewards as you learn.",
    primaryCta: "Start Studying — It's Free",
    secondaryCta: "Browse Library",
  },
  trustStrip: ["12,470 students enrolled", "95% first-attempt pass rate", "100% free — always"],
  announcement: {
    enabled: false,
    message: "New: withdraw straight to USDT via Binance — no minimum wait.",
    linkLabel: "Learn more",
    linkUrl: "/rewards",
  },
  payoutStat: {
    label: "Paid to Students",
    value: "48,200+ ETB",
    badge: "15+ Ethiopian Banks",
    sub: "CBE, Telebirr & Awash payouts",
  },
  howItWorks: {
    title: "How Study2Earn Works",
    subtitle: "Three simple steps from opening your first book to receiving your bank transfer.",
    steps: [
      {
        title: "Study Verified MoE Books",
        description:
          "Read official Ministry of Education textbooks organized by chapter. Earn 50 XP for every 30 minutes of verified study time.",
      },
      {
        title: "Take Timed Mock Exams",
        description:
          "Simulate authentic Exit Exam pressure with chapter MCQs, instant explanations, and mistake tracking. Earn up to 200 XP per test.",
      },
      {
        title: "Withdraw Cash to Your Bank",
        description:
          "Exchange your XP for Ethiopian Birr (8 XP = 1 ETB) or USDT and withdraw with zero deductions.",
      },
    ],
  },
  exitExam: {
    headline: "Simulate the Real Ethiopian University Exit Exam Environment",
    description:
      "Practice under strict national exam conditions. Real timed questions, automated grading, instant rationales for wrong answers, and comprehensive mistake review.",
  },
  finalCta: {
    badge: "Empowering 14,800+ Ethiopian University Scholars",
    headline: "Start Preparing for Your Exit Exam Today",
    description:
      "Join thousands of freshman students studying verified MoE curriculum textbooks, passing timed chapter mock exams, and earning instant cash rewards.",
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
      a: "Yes. All textbooks are sourced from the Ministry of Education's official freshman curriculum. We do not add external or unofficial materials. Chapter mock exams mirror the style and difficulty of the real Exit Exam.",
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

/** Merges stored data over the defaults so a partially-old shape (after an app update) never crashes the page. */
export function normalizeSiteContent(raw: Partial<SiteContent> | null | undefined): SiteContent {
  if (!raw) return DEFAULT_SITE_CONTENT;
  return {
    hero: { ...DEFAULT_SITE_CONTENT.hero, ...raw.hero },
    trustStrip:
      Array.isArray(raw.trustStrip) && raw.trustStrip.length === 3
        ? (raw.trustStrip as [string, string, string])
        : DEFAULT_SITE_CONTENT.trustStrip,
    announcement: { ...DEFAULT_SITE_CONTENT.announcement, ...raw.announcement },
    payoutStat: { ...DEFAULT_SITE_CONTENT.payoutStat, ...raw.payoutStat },
    howItWorks: {
      title: raw.howItWorks?.title ?? DEFAULT_SITE_CONTENT.howItWorks.title,
      subtitle: raw.howItWorks?.subtitle ?? DEFAULT_SITE_CONTENT.howItWorks.subtitle,
      steps: DEFAULT_SITE_CONTENT.howItWorks.steps.map((d, i) => ({
        ...d,
        ...raw.howItWorks?.steps?.[i],
      })) as SiteContent["howItWorks"]["steps"],
    },
    exitExam: { ...DEFAULT_SITE_CONTENT.exitExam, ...raw.exitExam },
    finalCta: { ...DEFAULT_SITE_CONTENT.finalCta, ...raw.finalCta },
    faqs:
      Array.isArray(raw.faqs) && raw.faqs.every(isFaqEntry) ? raw.faqs : DEFAULT_SITE_CONTENT.faqs,
  };
}

export function readSiteContent(): SiteContent {
  if (typeof window === "undefined") return DEFAULT_SITE_CONTENT;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeSiteContent(JSON.parse(raw) as Partial<SiteContent>) : DEFAULT_SITE_CONTENT;
  } catch {
    return DEFAULT_SITE_CONTENT;
  }
}

export function writeSiteContent(content: SiteContent) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(content));
  window.dispatchEvent(new Event("site-content-change"));
}

export function subscribeSiteContent(cb: () => void) {
  window.addEventListener("site-content-change", cb);
  return () => window.removeEventListener("site-content-change", cb);
}
