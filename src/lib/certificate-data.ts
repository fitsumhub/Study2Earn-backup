export type CertificateCategory =
  | "study-time"
  | "questions-solved"
  | "curriculum-mastery"
  | "national-entrance"
  | "streak-discipline"
  | "applied-finance";

export type CertificateTier =
  | "Gold Honor"
  | "Emerald Master"
  | "Imperial Amethyst"
  | "National Distinction"
  | "Obsidian Legendary";

export type CertificateCriterionKind =
  | "study-seconds"
  | "questions-solved"
  | "chapters-completed"
  | "min-avg-score"
  | "high-score-exams"
  | "course-chapters"
  | "streak-days"
  | "total-xp";

export type CertificateCriterion = {
  id: string;
  kind: CertificateCriterionKind;
  label: string;
  target: number;
  unit: string;
  /** Optional minimum exam score threshold (used by high-score-exams) */
  minScore?: number;
  /** Optional specific course IDs (used by course-chapters) */
  courseIds?: string[];
  /** CTA label to help student fulfill an incomplete requirement */
  actionLabel: string;
  /** Route path to navigate to fulfill this requirement */
  actionTo: string;
  /** Verification source shown in the requirement breakdown */
  source: string;
};

export type CertificateTemplate = {
  id: string;
  title: string;
  subtitle: string;
  category: CertificateCategory;
  categoryLabel: string;
  tier: CertificateTier;
  rewardXp: number; // Bonus XP awarded upon earning & claiming this certificate
  themeColor: {
    primary: string; // e.g. "#1e3a8a"
    accent: string; // e.g. "#f59e0b"
    border: string; // e.g. "#d97706"
    gradient: string; // Tailwind class
    lightBg: string; // Tailwind class
  };
  citation: string;
  requirement: {
    type: "study-seconds" | "questions-count" | "courses-completed" | "entrance-exam" | "streak-xp";
    target: number;
    label: string;
    unit: string;
  };
  /** Multi-factor verification checklist required to unlock this certificate */
  criteria?: CertificateCriterion[];
  /** Key competencies / honors attested on this credential */
  skills?: string[];
  sealText: string;
  signatory1: {
    name: string;
    title: string;
  };
  signatory2: {
    name: string;
    title: string;
  };
};

export const CERTIFICATE_TEMPLATES: CertificateTemplate[] = [
  // ── 1. Study Time & Diligence Honor ──
  {
    id: "cert-study-diligence",
    title: "Grand Scholar of Academic Diligence",
    subtitle: "Distinction in Focused Curriculum Scholarship & Reading Time",
    category: "study-time",
    categoryLabel: "Study Time & Focus",
    tier: "Gold Honor",
    rewardXp: 150,
    themeColor: {
      primary: "#0f244a",
      accent: "#f59e0b",
      border: "#d97706",
      gradient: "from-[#08152e] via-[#0f2854] to-[#0a1835]",
      lightBg: "bg-amber-50/60",
    },
    citation:
      "Conferred in distinguished recognition of exemplary dedication, disciplined study habits, and completing verified hours of intensive textbook reading and academic coursework on Study2Earn.",
    requirement: {
      type: "study-seconds",
      target: 3600 * 5, // 5 hours target (scalable)
      label: "5+ Hours Active Study Time",
      unit: "Hours",
    },
    criteria: [
      {
        id: "crit-study-hours",
        kind: "study-seconds",
        label: "5+ Hours Verified Textbook Reading",
        target: 3600 * 5,
        unit: "Hours",
        actionLabel: "Read in Library",
        actionTo: "/library",
        source: "Verified Reading Timer",
      },
      {
        id: "crit-study-xp",
        kind: "total-xp",
        label: "100+ Study XP Earned",
        target: 100,
        unit: "XP",
        actionLabel: "Read in Library",
        actionTo: "/library",
        source: "Verified XP Wallet Ledger",
      },
      {
        id: "crit-study-days-1",
        kind: "streak-days",
        label: "2+ Active Study Days Logged",
        target: 2,
        unit: "Days",
        actionLabel: "Study Today",
        actionTo: "/library",
        source: "Daily Activity Ledger",
      },
    ],
    skills: ["Sustained Deep Focus", "Textbook Comprehension", "Consistent Study Habits"],
    sealText: "ACADEMIC DILIGENCE · SCHOLAR SEAL",
    signatory1: {
      name: "Dr. Worku Alemayehu",
      title: "Directorate of Higher Education Standards",
    },
    signatory2: {
      name: "Dean K. Tilahun",
      title: "Academic Registrar, Study2Earn",
    },
  },

  // ── 2. Questions Solved & Analytical Mastery ──
  {
    id: "cert-questions-mastery",
    title: "Grand Master of Problem Solving",
    subtitle: "Excellence in Examination Accuracy & High-Order Reasoning",
    category: "questions-solved",
    categoryLabel: "Examination Mastery",
    tier: "Emerald Master",
    rewardXp: 200,
    themeColor: {
      primary: "#064e3b",
      accent: "#10b981",
      border: "#059669",
      gradient: "from-[#022c22] via-[#064e3b] to-[#021f18]",
      lightBg: "bg-emerald-50/60",
    },
    citation:
      "Awarded for exceptional analytical acuity, problem-solving speed, and successfully passing comprehensive multiple-choice examination questions across natural and social science disciplines.",
    requirement: {
      type: "questions-count",
      target: 50, // 50 questions
      label: "50+ Exam Questions Solved",
      unit: "Questions",
    },
    criteria: [
      {
        id: "crit-qs-50",
        kind: "questions-solved",
        label: "50+ Exam Questions Attempted",
        target: 50,
        unit: "Questions",
        actionLabel: "Practice Exams",
        actionTo: "/exams",
        source: "Exam Engine Telemetry",
      },
      {
        id: "crit-avg-75",
        kind: "min-avg-score",
        label: "75%+ Average Mock Exam Score",
        target: 75,
        unit: "%",
        actionLabel: "Boost Accuracy",
        actionTo: "/exams",
        source: "Graded Assessment Record",
      },
      {
        id: "crit-pass-3",
        kind: "chapters-completed",
        label: "3+ Exam Chapters Passed (≥ 60%)",
        target: 3,
        unit: "Chapters",
        actionLabel: "Take Chapter Exam",
        actionTo: "/exams",
        source: "Chapter Completion Ledger",
      },
    ],
    skills: ["Analytical Reasoning", "Timed MCQ Accuracy", "Error Reduction"],
    sealText: "ANALYTICAL PROFICIENCY · VERIFIED MASTER",
    signatory1: {
      name: "Prof. Bekele Desta",
      title: "Examinations & Assessment Board",
    },
    signatory2: {
      name: "Dean K. Tilahun",
      title: "Academic Registrar, Study2Earn",
    },
  },

  // ── 3. Freshman Core Curriculum Laureate ──
  {
    id: "cert-freshman-core",
    title: "Freshman Core Curriculum Laureate",
    subtitle: "Mastery of Ethiopian Higher Education Common Modules",
    category: "curriculum-mastery",
    categoryLabel: "Curriculum Laureate",
    tier: "Imperial Amethyst",
    rewardXp: 250,
    themeColor: {
      primary: "#3b126e",
      accent: "#c084fc",
      border: "#7c3aed",
      gradient: "from-[#230b42] via-[#3b126e] to-[#1a0833]",
      lightBg: "bg-purple-50/60",
    },
    citation:
      "Awarded to acknowledge distinguished scholastic achievement and comprehensive topic mastery across Ethiopian freshman core university modules including Mathematics, Physics, Logic, and Critical Thinking.",
    requirement: {
      type: "courses-completed",
      target: 5, // 5 chapters/courses
      label: "5+ Core Chapters Mastered",
      unit: "Chapters",
    },
    criteria: [
      {
        id: "crit-core-chapters",
        kind: "chapters-completed",
        label: "5+ University Chapters Passed",
        target: 5,
        unit: "Chapters",
        actionLabel: "Browse Courses",
        actionTo: "/exams",
        source: "Freshman Curriculum Tracker",
      },
      {
        id: "crit-core-reading",
        kind: "study-seconds",
        label: "2+ Hours Curriculum Reading",
        target: 3600 * 2,
        unit: "Hours",
        actionLabel: "Read Modules",
        actionTo: "/library",
        source: "Verified Reading Timer",
      },
      {
        id: "crit-core-avg",
        kind: "min-avg-score",
        label: "70%+ Overall Exam Average",
        target: 70,
        unit: "%",
        actionLabel: "Practice Exams",
        actionTo: "/exams",
        source: "Graded Assessment Record",
      },
    ],
    skills: ["Freshman Common Modules", "Cross-Disciplinary Mastery", "Academic Readiness"],
    sealText: "HIGHER EDUCATION ALLIANCE · LAUREATE",
    signatory1: {
      name: "Dr. Rahel Haile",
      title: "Dean of Academic Affairs, AAU",
    },
    signatory2: {
      name: "Dean K. Tilahun",
      title: "Academic Registrar, Study2Earn",
    },
  },

  // ── 4. MoE National University Entrance Exam Distinction ──
  {
    id: "cert-entrance-excellence",
    title: "National Entrance Exam Scholar of Excellence",
    subtitle: "High Distinction in EUEE University Entrance Curriculum",
    category: "national-entrance",
    categoryLabel: "National MoE Distinction",
    tier: "National Distinction",
    rewardXp: 300,
    themeColor: {
      primary: "#1e3a5f",
      accent: "#f59e0b",
      border: "#10b981",
      gradient: "from-[#08152e] via-[#113867] to-[#0a1f3d]",
      lightBg: "bg-blue-50/60",
    },
    citation:
      "Conferred in recognition of elite competitive examination preparedness, outstanding scoring accuracy, and mastery of the Ethiopian Ministry of Education National University Entrance Examination guidelines.",
    requirement: {
      type: "entrance-exam",
      target: 3, // 3 high-distinction exams
      label: "3+ Exams Scored ≥ 80%",
      unit: "Exams",
    },
    criteria: [
      {
        id: "crit-distinction-exams",
        kind: "high-score-exams",
        label: "3+ Distinct Chapters Scored ≥ 80%",
        target: 3,
        unit: "Exams",
        minScore: 80,
        actionLabel: "Take Honor Exam",
        actionTo: "/exams",
        source: "MoE High-Distinction Audit",
      },
      {
        id: "crit-entrance-qs",
        kind: "questions-solved",
        label: "60+ Exam Questions Solved",
        target: 60,
        unit: "Questions",
        actionLabel: "Solve Questions",
        actionTo: "/exams",
        source: "Exam Engine Telemetry",
      },
      {
        id: "crit-entrance-hours",
        kind: "study-seconds",
        label: "3+ Hours Verified Study Reading",
        target: 3600 * 3,
        unit: "Hours",
        actionLabel: "Read Textbooks",
        actionTo: "/library",
        source: "Verified Reading Timer",
      },
    ],
    skills: ["MoE Exam Readiness", "High-Score Precision (80%+)", "Comprehensive Mastery"],
    sealText: "ETHIOPIAN MOE RECOGNITION · EXCELLENCE",
    signatory1: {
      name: "Hon. Minister Tesfaye G.",
      title: "National Curriculum & Assessment Bureau",
    },
    signatory2: {
      name: "Dean K. Tilahun",
      title: "Academic Registrar, Study2Earn",
    },
  },

  // ── 5. Elite Century Scholar (Streak & XP Discipline) ──
  {
    id: "cert-streak-discipline",
    title: "Elite Century Scholar: Iron Mind & Streak",
    subtitle: "Honoring Unbroken Daily Discipline & Scholastic Momentum",
    category: "streak-discipline",
    categoryLabel: "Discipline & Streak",
    tier: "Obsidian Legendary",
    rewardXp: 200,
    themeColor: {
      primary: "#1c1917",
      accent: "#f97316",
      border: "#ea580c",
      gradient: "from-[#18181b] via-[#27272a] to-[#09090b]",
      lightBg: "bg-orange-50/60",
    },
    citation:
      "Conferred upon demonstrating exceptional persistence, unbroken daily study habits, and achieving master-level scholarship points without breaking academic momentum.",
    requirement: {
      type: "streak-xp",
      target: 300, // 300 XP + streak
      label: "3-Day Streak & 300+ Total XP",
      unit: "XP",
    },
    criteria: [
      {
        id: "crit-xp-300",
        kind: "total-xp",
        label: "300+ Lifetime Academic XP Earned",
        target: 300,
        unit: "XP",
        actionLabel: "Earn XP",
        actionTo: "/exams",
        source: "Verified XP Wallet Ledger",
      },
      {
        id: "crit-streak-3",
        kind: "streak-days",
        label: "3+ Active Study Days Logged",
        target: 3,
        unit: "Days",
        actionLabel: "Log Study Day",
        actionTo: "/library",
        source: "Daily Activity Ledger",
      },
      {
        id: "crit-discipline-pass",
        kind: "chapters-completed",
        label: "2+ Exam Chapters Passed",
        target: 2,
        unit: "Chapters",
        actionLabel: "Take Chapter Exam",
        actionTo: "/exams",
        source: "Chapter Completion Ledger",
      },
    ],
    skills: ["Daily Study Discipline", "Consistent Momentum", "Scholastic Persistence"],
    sealText: "IRON RESOLVE · UNBROKEN SCHOLARSHIP",
    signatory1: {
      name: "Dr. Meron Tadesse",
      title: "Cognitive Sciences & Learning Director",
    },
    signatory2: {
      name: "Dean K. Tilahun",
      title: "Academic Registrar, Study2Earn",
    },
  },

  // ── 6. Bonus: Financial Markets & Economics Associate ──
  {
    id: "cert-financial-markets",
    title: "Financial Markets & Wealth Associate",
    subtitle: "Certification of Competency in Financial Literacy & Trading",
    category: "applied-finance",
    categoryLabel: "Applied Economics",
    tier: "Gold Honor",
    rewardXp: 150,
    themeColor: {
      primary: "#064e3b",
      accent: "#06b6d4",
      border: "#0891b2",
      gradient: "from-[#04242e] via-[#083e4f] to-[#031b22]",
      lightBg: "bg-cyan-50/60",
    },
    citation:
      "Conferred for mastering foundational currency trading mechanics, risk management protocols, technical analysis, and personal investing principles.",
    requirement: {
      type: "questions-count",
      target: 30,
      label: "30+ Questions & 2 Finance Chapters",
      unit: "Questions",
    },
    criteria: [
      {
        id: "crit-fin-chapters",
        kind: "course-chapters",
        label: "2+ Economics or Entrepreneurship Chapters Passed",
        target: 2,
        unit: "Chapters",
        courseIds: ["economics", "entrepreneurship"],
        actionLabel: "Take Economics Exam",
        actionTo: "/exams/economics",
        source: "Domain Curriculum Record",
      },
      {
        id: "crit-fin-qs",
        kind: "questions-solved",
        label: "30+ Exam Questions Solved",
        target: 30,
        unit: "Questions",
        actionLabel: "Practice Questions",
        actionTo: "/exams/economics",
        source: "Exam Engine Telemetry",
      },
      {
        id: "crit-fin-avg",
        kind: "min-avg-score",
        label: "70%+ Average Exam Score",
        target: 70,
        unit: "%",
        actionLabel: "Improve Score",
        actionTo: "/exams/entrepreneurship",
        source: "Graded Assessment Record",
      },
    ],
    skills: ["Economic Principles", "Entrepreneurial Finance", "Quantitative Analysis"],
    sealText: "FINANCIAL INTELLIGENCE · STUDY2EARN",
    signatory1: {
      name: "Ato Henok Girma",
      title: "Chief Market Strategist, Study2Earn",
    },
    signatory2: {
      name: "Dean K. Tilahun",
      title: "Academic Registrar, Study2Earn",
    },
  },
];

export function generateCertificateCode(certId: string, userId: string): string {
  const hash = Math.abs(
    (certId + userId).split("").reduce((acc, char) => (acc << 5) - acc + char.charCodeAt(0), 0),
  )
    .toString(16)
    .toUpperCase()
    .padStart(8, "0");
  return `S2E-ETH-${hash.slice(0, 4)}-${hash.slice(4, 8)}`;
}
