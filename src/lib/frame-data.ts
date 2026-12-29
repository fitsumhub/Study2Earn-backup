// ─── Types ────────────────────────────────────────────────────────────────────

export type Rarity = "COMMON" | "RARE" | "EPIC" | "LEGENDARY" | "MYTHIC" | "SSR";
export type FrameUnlockType = "xp" | "achievement";

export type EducationTheme =
  | "seedling"
  | "compass"
  | "lightning"
  | "mortarboard"
  | "diploma"
  | "tome"
  | "crown"
  | "platinum-cap"
  | "phoenix-sun"
  | "shield"
  | "sword-quill"
  | "diamond-star"
  | "quantum-brain"
  | "eternal-torch"
  | "trophy-cup"
  | "laurel-crown";

export type FrameCollectionId =
  | "foundations"
  | "honors"
  | "ethiopian-royal"
  | "celestial"
  | "achievement-exclusives"
  | "apex";

export type FrameCollectionMeta = {
  id: FrameCollectionId;
  label: string;
  shortLabel: string;
  description: string;
  accentHex: string;
  badgeClass: string;
};

export const FRAME_COLLECTIONS: FrameCollectionMeta[] = [
  {
    id: "foundations",
    label: "Scholar Foundations",
    shortLabel: "Foundations",
    description: "Core prestige frames for every scholar beginning their Study2Earn ascent.",
    accentHex: "#10b981",
    badgeClass:
      "border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  {
    id: "honors",
    label: "Dean's Honors",
    shortLabel: "Honors",
    description: "High-discipline academic emblems forged for speed, stamina, and mastery.",
    accentHex: "#7c3aed",
    badgeClass:
      "border-violet-200/80 bg-violet-50 text-violet-700 dark:border-violet-800/70 dark:bg-violet-950/50 dark:text-violet-300",
  },
  {
    id: "ethiopian-royal",
    label: "Ethiopian Imperial",
    shortLabel: "Imperial",
    description: "Sovereign gold and Axumite heritage crests honoring national excellence.",
    accentHex: "#d97706",
    badgeClass:
      "border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-300",
  },
  {
    id: "celestial",
    label: "Celestial Arcana",
    shortLabel: "Celestial",
    description: "Astral manuscripts and starlight insignia for masters of deep literature.",
    accentHex: "#06b6d4",
    badgeClass:
      "border-cyan-200/80 bg-cyan-50 text-cyan-800 dark:border-cyan-800/70 dark:bg-cyan-950/50 dark:text-cyan-300",
  },
  {
    id: "achievement-exclusives",
    label: "Achievement Exclusives",
    shortLabel: "Exclusives",
    description: "Non-purchasable collector crests earned purely through verified milestones.",
    accentHex: "#ea580c",
    badgeClass:
      "border-orange-200/80 bg-orange-50 text-orange-800 dark:border-orange-800/70 dark:bg-orange-950/50 dark:text-orange-300",
  },
  {
    id: "apex",
    label: "Apex Mythos",
    shortLabel: "Apex",
    description: "The pinnacle SSR vault reserved for Study2Earn legends and grandmasters.",
    accentHex: "#f59e0b",
    badgeClass:
      "border-amber-300/90 bg-gradient-to-r from-amber-50 via-yellow-50 to-cyan-50 text-amber-900 dark:border-amber-500/50 dark:from-amber-950/60 dark:via-slate-900 dark:to-cyan-950/60 dark:text-amber-200",
  },
];

export const FRAME_COLLECTION_IDS: FrameCollectionId[] = FRAME_COLLECTIONS.map((c) => c.id);

export const FRAME_ACCENT_PRESETS: { label: string; hex: string }[] = [
  { label: "Jade Sprout", hex: "#10b981" },
  { label: "Sapphire Cobalt", hex: "#2563eb" },
  { label: "Sky Cyan", hex: "#06b6d4" },
  { label: "Royal Amethyst", hex: "#9333ea" },
  { label: "Electric Orange", hex: "#ea580c" },
  { label: "Sovereign Gold", hex: "#f59e0b" },
  { label: "Crimson Ember", hex: "#e11d48" },
  { label: "Platinum Silver", hex: "#94a3b8" },
  { label: "Aurora Violet", hex: "#8b5cf6" },
  { label: "Deep Navy", hex: "#1d3b66" },
];

export type ProfileFrame = {
  id: string;
  name: string;
  rarity: Rarity;
  description: string;
  type: FrameUnlockType;
  /** 3D Education insignia theme */
  theme: EducationTheme;
  /** Human-readable badge for 3D education insignia */
  themeLabel: string;
  /** XP cost — only present when type === "xp" */
  price?: number;
  /** Achievement requirement — only present when type === "achievement" */
  requirement?: {
    label: string;
    description: string;
  };
  /** Whether the frame is active in the student store (default true) */
  active?: boolean;
  /** Curated collector series (additive, optional for backward compatibility) */
  collection?: FrameCollectionId;
  /** Short poetic subtitle displayed beneath the title */
  tagline?: string;
  /** Edition badge such as "Season I", "Genesis", "Exclusive" */
  editionLabel?: string;
  /** Optional custom hex accent used for frame lighting & pedestal glow */
  accentHex?: string;
  /** Whether the frame is pinned/featured in the studio & store */
  featured?: boolean;
  /** Explicit display order hint within the same rarity tier */
  sortOrder?: number;
};

export const THEME_OPTIONS: { id: EducationTheme; label: string; defaultLabel: string }[] = [
  { id: "seedling", label: "Seedling & Quill", defaultLabel: "Sprouting Seedling & Golden Quill" },
  { id: "compass", label: "Wisdom Compass", defaultLabel: "Brass & Sapphire Astrolabe" },
  {
    id: "diamond-star",
    label: "Valedictorian Star",
    defaultLabel: "Star Diamond Medal of Distinction",
  },
  { id: "lightning", label: "Thunder Crest", defaultLabel: "Thunderbolt Crest of Instant Recall" },
  { id: "eternal-torch", label: "Eternal Torch", defaultLabel: "Eternal Torch of Study" },
  { id: "diploma", label: "Honor Diploma", defaultLabel: "Honor Diploma & Wax Seal" },
  { id: "tome", label: "Ancient Tome", defaultLabel: "Ancient Rune Tome & Astral Binding" },
  { id: "crown", label: "Imperial Crown", defaultLabel: "Imperial Crown of Ethiopian Sovereignty" },
  {
    id: "platinum-cap",
    label: "Platinum Mortarboard",
    defaultLabel: "Platinum Mortarboard & Sunburst",
  },
  {
    id: "phoenix-sun",
    label: "Celestial Phoenix",
    defaultLabel: "Majestic Knowledge Phoenix & Solar Flare",
  },
  { id: "shield", label: "Academic Shield", defaultLabel: "Hero's Academic Shield" },
  { id: "sword-quill", label: "Scholar's Blade", defaultLabel: "Scholar's Blade & Emerald Ribbon" },
  { id: "quantum-brain", label: "Quantum Intellect", defaultLabel: "Quantum Intellect & Atoms" },
  { id: "trophy-cup", label: "Champion Trophy", defaultLabel: "Champion Trophy of Honor" },
  { id: "laurel-crown", label: "Golden Laurel", defaultLabel: "Imperial Golden Laurel Wreath" },
  { id: "mortarboard", label: "Scholar Mortarboard", defaultLabel: "Scholar Mortarboard" },
];

// ─── Rarity meta ──────────────────────────────────────────────────────────────

export type RarityMeta = {
  label: string;
  /** Numeric tier 1 (Common) to 6 (SSR) */
  tier: number;
  /** Signature material finish shown in studio & dressing room */
  materialFinish: string;
  /** Primary metallic rim hex */
  rimHex: string;
  /** Secondary highlight / gradient hex */
  secondaryHex: string;
  /** CSS linear-gradient used on top sheen ribbons & bars */
  gradientBar: string;
  /** Self-contained Tailwind classes for crisp light & dark metallic badges */
  badgeClass: string;
  /** Tailwind text color class */
  textColor: string;
  /** Tailwind bg color class */
  bgColor: string;
  /** Tailwind border color class */
  borderColor: string;
  /** CSS color string for primary inline glow styles */
  glowColor: string;
  /** CSS color string for secondary aura conic-gradient */
  auraColor: string;
  /** CSS color string for outer radiant ambient halo */
  haloColor: string;
  /** Aura rotation duration in seconds */
  rotationSecs: number;
  /** Whether to show floating particles */
  particles: boolean;
};

export const RARITY_META: Record<Rarity, RarityMeta> = {
  COMMON: {
    label: "Common",
    tier: 1,
    materialFinish: "Brushed Slate Steel",
    rimHex: "#94a3b8",
    secondaryHex: "#cbd5e1",
    gradientBar: "linear-gradient(90deg, #94a3b8, #cbd5e1, #64748b)",
    badgeClass:
      "border-slate-300/90 bg-gradient-to-b from-slate-50 to-slate-200/80 text-slate-700 dark:border-slate-600/80 dark:from-slate-800 dark:to-slate-900 dark:text-slate-200",
    textColor: "text-slate-700 dark:text-slate-200",
    bgColor: "bg-slate-100 dark:bg-slate-800",
    borderColor: "border-slate-300 dark:border-slate-600",
    glowColor: "rgba(148, 163, 184, 0.78)",
    auraColor: "rgba(203, 213, 225, 0.55)",
    haloColor: "rgba(241, 245, 249, 0.42)",
    rotationSecs: 10,
    particles: false,
  },
  RARE: {
    label: "Rare",
    tier: 2,
    materialFinish: "Sapphire Anodized Alloy",
    rimHex: "#3b82f6",
    secondaryHex: "#93c5fd",
    gradientBar: "linear-gradient(90deg, #1d4ed8, #3b82f6, #60a5fa)",
    badgeClass:
      "border-blue-300/90 bg-gradient-to-b from-sky-50 to-blue-100/90 text-blue-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:border-blue-500/50 dark:from-blue-950/90 dark:to-sky-950/80 dark:text-sky-200",
    textColor: "text-blue-700 dark:text-sky-300",
    bgColor: "bg-blue-50 dark:bg-blue-950/60",
    borderColor: "border-blue-400 dark:border-blue-500/60",
    glowColor: "rgba(59, 130, 246, 0.88)",
    auraColor: "rgba(96, 165, 250, 0.68)",
    haloColor: "rgba(191, 219, 254, 0.48)",
    rotationSecs: 8,
    particles: false,
  },
  EPIC: {
    label: "Epic",
    tier: 3,
    materialFinish: "Amethyst Crystal Foil",
    rimHex: "#9333ea",
    secondaryHex: "#c084fc",
    gradientBar: "linear-gradient(90deg, #6b21a8, #a855f7, #e879f9)",
    badgeClass:
      "border-violet-300/90 bg-gradient-to-b from-fuchsia-50 via-violet-50 to-purple-100 text-violet-800 shadow-[0_1px_6px_-2px_rgba(147,51,234,0.35),inset_0_1px_0_rgba(255,255,255,0.85)] dark:border-violet-500/60 dark:from-violet-950 dark:to-purple-950 dark:text-violet-200",
    textColor: "text-violet-700 dark:text-violet-300",
    bgColor: "bg-violet-50 dark:bg-violet-950/60",
    borderColor: "border-violet-500 dark:border-violet-500/70",
    glowColor: "rgba(168, 85, 247, 0.92)",
    auraColor: "rgba(192, 132, 252, 0.72)",
    haloColor: "rgba(233, 213, 255, 0.52)",
    rotationSecs: 7,
    particles: true,
  },
  LEGENDARY: {
    label: "Legendary",
    tier: 4,
    materialFinish: "24k Sovereign Gold",
    rimHex: "#f59e0b",
    secondaryHex: "#fde047",
    gradientBar: "linear-gradient(90deg, #b45309, #f59e0b, #fde047, #f59e0b)",
    badgeClass:
      "border-amber-400/90 bg-gradient-to-r from-amber-100 via-yellow-50 to-amber-100 text-amber-900 shadow-[0_2px_10px_-3px_rgba(245,158,11,0.55),inset_0_1px_0_rgba(255,255,255,0.9)] dark:border-amber-500/65 dark:from-amber-950/90 dark:via-yellow-950/75 dark:to-amber-950/90 dark:text-amber-200",
    textColor: "text-amber-700 dark:text-amber-300",
    bgColor: "bg-amber-50 dark:bg-amber-950/60",
    borderColor: "border-amber-500 dark:border-amber-500/75",
    glowColor: "rgba(245, 158, 11, 0.96)",
    auraColor: "rgba(251, 191, 36, 0.78)",
    haloColor: "rgba(254, 240, 138, 0.58)",
    rotationSecs: 6,
    particles: true,
  },
  MYTHIC: {
    label: "Mythic",
    tier: 5,
    materialFinish: "Astral Titanium Prism",
    rimHex: "#06b6d4",
    secondaryHex: "#a855f7",
    gradientBar: "linear-gradient(90deg, #0891b2, #22d3ee, #a855f7, #06b6d4)",
    badgeClass:
      "border-cyan-400/90 bg-gradient-to-r from-cyan-600 via-sky-500 to-violet-600 text-white shadow-[0_2px_12px_-2px_rgba(6,182,212,0.55),inset_0_1px_0_rgba(255,255,255,0.45)] dark:border-cyan-400/70",
    textColor: "text-cyan-700 dark:text-cyan-300",
    bgColor: "bg-cyan-50 dark:bg-cyan-950/60",
    borderColor: "border-cyan-500 dark:border-cyan-400/70",
    glowColor: "rgba(6, 182, 212, 1)",
    auraColor: "rgba(168, 85, 247, 0.84)",
    haloColor: "rgba(165, 243, 252, 0.62)",
    rotationSecs: 5,
    particles: true,
  },
  SSR: {
    label: "SSR",
    tier: 6,
    materialFinish: "Chromatic Solar Foil",
    rimHex: "#f59e0b",
    secondaryHex: "#06b6d4",
    gradientBar: "linear-gradient(90deg, #f59e0b, #fde047, #06b6d4, #ec4899, #f59e0b)",
    badgeClass:
      "border-amber-300/95 bg-gradient-to-r from-amber-500 via-orange-500 via-50% to-cyan-500 text-white shadow-[0_2px_14px_-2px_rgba(234,88,12,0.65),inset_0_1px_0_rgba(255,255,255,0.6)]",
    textColor: "text-amber-50",
    bgColor: "bg-gradient-to-r from-amber-500 via-yellow-400 to-cyan-400",
    borderColor: "border-amber-400",
    glowColor: "rgba(245, 158, 11, 1)",
    auraColor: "rgba(6, 182, 212, 0.92)",
    haloColor: "rgba(253, 224, 71, 0.72)",
    rotationSecs: 4,
    particles: true,
  },
};

/** Original 10 frame IDs preserved forever for database/student redemption compatibility. */
export const LEGACY_FRAME_IDS = [
  "new-learner",
  "knowledge-seeker",
  "top-student",
  "quiz-champion",
  "streak-master",
  "exam-master",
  "book-master",
  "future-leader",
  "graduation-legend",
  "xp-legend",
] as const;

// ─── Default 16 Curated Frames (All 16 3D Education Icons Represented) ────────

export const DEFAULT_PROFILE_FRAMES: ProfileFrame[] = [
  // ── 1. Common: Genesis Scholar (Starter Milestone) ─────────────────────────
  {
    id: "new-learner",
    name: "Genesis Scholar",
    rarity: "COMMON",
    tagline: "First leaf of lifelong mastery",
    editionLabel: "Genesis",
    collection: "foundations",
    accentHex: "#10b981",
    sortOrder: 10,
    description:
      "The spark that ignites a lifetime of wisdom. Marks the proud beginning of your Study2Earn voyage.",
    type: "xp",
    theme: "seedling",
    themeLabel: "Sprouting Seedling & Golden Quill",
    price: 500,
    active: true,
  },

  // ── 2. Rare: Wisdom Navigator (Foundational Explorer) ───────────────────────
  {
    id: "knowledge-seeker",
    name: "Wisdom Navigator",
    rarity: "RARE",
    tagline: "True north across every syllabus",
    editionLabel: "Genesis",
    collection: "foundations",
    accentHex: "#2563eb",
    sortOrder: 20,
    description:
      "Guided by unquenchable curiosity. Worn by scholars who navigate uncharted depths of academic discovery.",
    type: "xp",
    theme: "compass",
    themeLabel: "Brass & Sapphire Astrolabe",
    price: 2_500,
    active: true,
  },

  // ── 3. Rare: Valedictorian Star (Academic Achievement) ─────────────────────
  {
    id: "top-student",
    name: "Valedictorian Star",
    rarity: "RARE",
    tagline: "Distinction carved in crystal",
    editionLabel: "Exclusive",
    collection: "achievement-exclusives",
    accentHex: "#38bdf8",
    sortOrder: 22,
    description:
      "Awarded for exceptional exam performance. Consistency and intellectual rigor are the hallmarks of distinction.",
    type: "achievement",
    theme: "diamond-star",
    themeLabel: "Star Diamond Medal of Distinction",
    requirement: {
      label: "Score 80%+ on 5 mock exams",
      description: "Achieve 80% or higher on 5 different university exit exams.",
    },
    active: true,
  },

  // ── 4. Rare: Aegis Sentinel (NEW — Integrity Achievement Exclusive) ────────
  {
    id: "aegis-guardian",
    name: "Aegis Sentinel",
    rarity: "RARE",
    tagline: "Unblemished academic honor",
    editionLabel: "Season I",
    collection: "achievement-exclusives",
    accentHex: "#3b82f6",
    sortOrder: 24,
    description:
      "Forged for scholars who uphold spotless exam integrity. A living shield signifying honest, verifiable excellence.",
    type: "achievement",
    theme: "shield",
    themeLabel: "Hero's Academic Shield",
    requirement: {
      label: "Zero integrity flags across 10 exams",
      description: "Complete 10 proctored mock or exit exams with zero anti-cheat alerts.",
    },
    active: true,
  },

  // ── 5. Epic: Mock Exam Titan (Speed & High Performance) ────────────────────
  {
    id: "quiz-champion",
    name: "Mock Exam Titan",
    rarity: "EPIC",
    tagline: "Lightning recall under pressure",
    editionLabel: "Genesis",
    collection: "honors",
    accentHex: "#9333ea",
    sortOrder: 30,
    description:
      "Forged under high-stakes timed exam pressure. For quick analytical minds that dominate competitive test series.",
    type: "xp",
    theme: "lightning",
    themeLabel: "Thunderbolt Crest of Instant Recall",
    price: 15_000,
    active: true,
  },

  // ── 6. Epic: Prometheus Flame (Habit & Study Discipline) ───────────────────
  {
    id: "streak-master",
    name: "Prometheus Flame",
    rarity: "EPIC",
    tagline: "Unbroken fire of daily focus",
    editionLabel: "Exclusive",
    collection: "honors",
    accentHex: "#ea580c",
    sortOrder: 32,
    description:
      "Awarded for 30 consecutive days of unwavering study discipline. The sacred flame of curiosity that never extinguishes.",
    type: "achievement",
    theme: "eternal-torch",
    themeLabel: "Eternal Torch of Study",
    requirement: {
      label: "Maintain a 30-day study streak",
      description: "Log active study and exam sessions every day for 30 consecutive days.",
    },
    active: true,
  },

  // ── 7. Epic: Scholar's Blade (NEW — Precision Mastery Exclusive) ───────────
  {
    id: "scholars-blade",
    name: "Scholar's Blade",
    rarity: "EPIC",
    tagline: "Precision sharper than steel",
    editionLabel: "Season I",
    collection: "achievement-exclusives",
    accentHex: "#10b981",
    sortOrder: 34,
    description:
      "A ceremonial quill-blade bound in emerald ribbon, bestowed upon sharp thinkers who slice through the hardest exam blueprints.",
    type: "achievement",
    theme: "sword-quill",
    themeLabel: "Scholar's Blade & Emerald Ribbon",
    requirement: {
      label: "Score 85%+ on 5 full mock exams",
      description: "Complete 5 full-length timed mock exams with a score of 85% or higher.",
    },
    active: true,
  },

  // ── 8. Legendary: Imperial Laureate (Exam Mastery) ─────────────────────────
  {
    id: "exam-master",
    name: "Imperial Laureate",
    rarity: "LEGENDARY",
    tagline: "Sealed in 24-karat distinction",
    editionLabel: "Genesis",
    collection: "ethiopian-royal",
    accentHex: "#f59e0b",
    sortOrder: 40,
    description:
      "A testament to supreme academic mastery. Worn by senior university scholars who triumph over the hardest exit standards.",
    type: "xp",
    theme: "diploma",
    themeLabel: "Honor Diploma & Wax Seal",
    price: 50_000,
    active: true,
  },

  // ── 9. Legendary: Codex Sovereign (Master Reader) ──────────────────────────
  {
    id: "book-master",
    name: "Codex Sovereign",
    rarity: "LEGENDARY",
    tagline: "Keeper of the astral archive",
    editionLabel: "Genesis",
    collection: "celestial",
    accentHex: "#eab308",
    sortOrder: 42,
    description:
      "An insatiable master of literature. Devourer of whole libraries, academic monographs, treatises, and syllabus notes.",
    type: "xp",
    theme: "tome",
    themeLabel: "Ancient Rune Tome & Astral Binding",
    price: 100_000,
    active: true,
  },

  // ── 10. Legendary: Neural Savant (NEW — AI Study Exclusive) ────────────────
  {
    id: "neural-savant",
    name: "Neural Savant",
    rarity: "LEGENDARY",
    tagline: "Quantum mastery of synthesis",
    editionLabel: "AI Vault",
    collection: "achievement-exclusives",
    accentHex: "#06b6d4",
    sortOrder: 44,
    description:
      "An orbital intellect crest crafted for pioneers who transform raw textbooks into mastered AI Study notes, flashcards, and drills.",
    type: "achievement",
    theme: "quantum-brain",
    themeLabel: "Quantum Intellect & Atoms",
    requirement: {
      label: "Generate & master 10 AI Study sets",
      description: "Create 10 AI Study packs and complete their generated practice quizzes.",
    },
    active: true,
  },

  // ── 11. Legendary: National Champion (NEW — Leaderboard Exclusive) ─────────
  {
    id: "national-laureate",
    name: "National Champion",
    rarity: "LEGENDARY",
    tagline: "Ethiopia's Top 10 honor chalice",
    editionLabel: "Hall of Fame",
    collection: "ethiopian-royal",
    accentHex: "#f59e0b",
    featured: true,
    sortOrder: 46,
    description:
      "The coveted chalice of the national podium. Reserved for verified scholars who conquer the weekly or monthly leaderboard.",
    type: "achievement",
    theme: "trophy-cup",
    themeLabel: "Champion Trophy of Honor",
    requirement: {
      label: "Finish Top 10 on the leaderboard",
      description: "Rank inside the Top 10 on a frozen weekly or monthly national leaderboard.",
    },
    active: true,
  },

  // ── 12. Mythic: Solomon's Diadem (Visionary Leadership) ────────────────────
  {
    id: "future-leader",
    name: "Solomon's Diadem",
    rarity: "MYTHIC",
    tagline: "Sovereign wisdom of the highlands",
    editionLabel: "Royal",
    collection: "ethiopian-royal",
    accentHex: "#10b981",
    featured: true,
    sortOrder: 50,
    description:
      "Inspired by King Solomon's legendary wisdom and Ethiopian leadership. For visionary minds destined to lead nation and industry.",
    type: "xp",
    theme: "crown",
    themeLabel: "Imperial Crown of Ethiopian Sovereignty",
    price: 200_000,
    active: true,
  },

  // ── 13. Mythic: Axum Laurel (NEW — Ambassador Exclusive) ───────────────────
  {
    id: "sovereign-laurel",
    name: "Axum Laurel",
    rarity: "MYTHIC",
    tagline: "Wreath of campus ambassadors",
    editionLabel: "Ambassador",
    collection: "ethiopian-royal",
    accentHex: "#eab308",
    sortOrder: 52,
    description:
      "Twin branches of gilded Axumite olive celebrating leaders who grow Study2Earn's national community of verified scholars.",
    type: "achievement",
    theme: "laurel-crown",
    themeLabel: "Imperial Golden Laurel Wreath",
    requirement: {
      label: "Refer 15 verified campus scholars",
      description: "Invite 15 fellow university students who verify their accounts and study.",
    },
    active: true,
  },

  // ── 14. Mythic: Summit Chancellor (University Graduation Zenith) ───────────
  {
    id: "graduation-legend",
    name: "Summit Chancellor",
    rarity: "MYTHIC",
    tagline: "Zenith of academic ascension",
    editionLabel: "Genesis",
    collection: "celestial",
    accentHex: "#06b6d4",
    sortOrder: 54,
    description:
      "The absolute zenith of university exit achievement. An immortal emblem of scholarly graduation and lifelong accomplishment.",
    type: "xp",
    theme: "platinum-cap",
    themeLabel: "Platinum Mortarboard & Diamond Sunburst",
    price: 400_000,
    active: true,
  },

  // ── 15. SSR: Aurora Grandmaster (NEW — Apex Vault Edition) ─────────────────
  {
    id: "apex-chancellor",
    name: "Aurora Grandmaster",
    rarity: "SSR",
    tagline: "Prism of boundless scholarship",
    editionLabel: "Apex Vault",
    collection: "apex",
    accentHex: "#8b5cf6",
    featured: true,
    sortOrder: 60,
    description:
      "A chromatic mortarboard haloed in northern starlight. Crafted for grandmasters whose command spans every discipline and exam.",
    type: "xp",
    theme: "mortarboard",
    themeLabel: "Aurora Grandmaster Mortarboard",
    price: 550_000,
    active: true,
  },

  // ── 16. SSR: Celestial Phoenix (The Supreme Apex of Study2Earn) ────────────
  {
    id: "xp-legend",
    name: "Celestial Phoenix",
    rarity: "SSR",
    tagline: "Reborn in solar brilliance",
    editionLabel: "Apex Vault",
    collection: "apex",
    accentHex: "#f59e0b",
    featured: true,
    sortOrder: 62,
    description:
      "The supreme cosmic apex of Study2Earn. A legendary solar creature reborn through hundreds of hours of relentless intellectual pursuit.",
    type: "xp",
    theme: "phoenix-sun",
    themeLabel: "Majestic Knowledge Phoenix & Solar Flare",
    price: 750_000,
    active: true,
  },
];

export const PROFILE_FRAMES: ProfileFrame[] = DEFAULT_PROFILE_FRAMES;

const DEFAULT_FRAME_MAP = new Map<string, ProfileFrame>(
  DEFAULT_PROFILE_FRAMES.map((f) => [f.id, f]),
);

// ─── Color & Metadata Helpers ─────────────────────────────────────────────────

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function resolveAccentHex(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  const trimmed = hex.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return fallback;
  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return trimmed.toLowerCase();
}

export function withHexAlpha(hex: string | undefined, alpha: number, fallbackRgba: string): string {
  if (!hex || !HEX_COLOR_RE.test(hex.trim())) return fallbackRgba;
  const full = resolveAccentHex(hex, "#f59e0b");
  const r = parseInt(full.slice(1, 3), 16);
  const g = parseInt(full.slice(3, 5), 16);
  const b = parseInt(full.slice(5, 7), 16);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

export function getCollectionMeta(id?: FrameCollectionId): FrameCollectionMeta | undefined {
  if (!id) return undefined;
  return FRAME_COLLECTIONS.find((c) => c.id === id);
}

/**
 * Pure metadata enrichment for legacy DB records. Never writes back to storage
 * and never alters admin-customized prices, names, statuses, or requirements.
 */
export function enrichFrameMetadata(frame: ProfileFrame): ProfileFrame {
  const def = DEFAULT_FRAME_MAP.get(frame.id);
  if (!def) return frame;
  return {
    ...frame,
    collection: frame.collection ?? def.collection,
    tagline: frame.tagline ?? def.tagline,
    editionLabel: frame.editionLabel ?? def.editionLabel,
    accentHex: frame.accentHex ?? def.accentHex,
    featured: frame.featured ?? def.featured,
    sortOrder: frame.sortOrder ?? def.sortOrder,
  };
}

export function getMissingDefaultFrames(current: ProfileFrame[]): ProfileFrame[] {
  const existingIds = new Set(current.map((f) => f.id));
  return DEFAULT_PROFILE_FRAMES.filter((f) => !existingIds.has(f.id));
}

// ─── Reactive Admin Catalog Store ─────────────────────────────────────────────

const FRAMES_STORAGE_KEY = "study2earn-frames-catalog";

export function readFramesCatalog(): ProfileFrame[] {
  if (typeof window === "undefined") return DEFAULT_PROFILE_FRAMES;
  try {
    const raw = localStorage.getItem(FRAMES_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE_FRAMES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed
        .filter((item): item is ProfileFrame => !!item && typeof item === "object" && !!item.id)
        .map(enrichFrameMetadata);
    }
    return DEFAULT_PROFILE_FRAMES;
  } catch {
    return DEFAULT_PROFILE_FRAMES;
  }
}

export function writeFramesCatalog(frames: ProfileFrame[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(FRAMES_STORAGE_KEY, JSON.stringify(frames));
  window.dispatchEvent(new Event("frames-catalog-change"));
}

export function subscribeFramesCatalog(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("frames-catalog-change", cb);
  return () => window.removeEventListener("frames-catalog-change", cb);
}

export function resetFramesCatalog(): ProfileFrame[] {
  writeFramesCatalog(DEFAULT_PROFILE_FRAMES);
  return DEFAULT_PROFILE_FRAMES;
}

export function mergeMissingDefaultFrames(): { frames: ProfileFrame[]; added: number } {
  const current = readFramesCatalog();
  const missing = getMissingDefaultFrames(current);
  if (!missing.length) return { frames: current, added: 0 };
  const next = [...current, ...missing];
  writeFramesCatalog(next);
  return { frames: next, added: missing.length };
}

export function updateFramePrice(id: string, price: number): ProfileFrame[] {
  const clamped = Math.max(100, Math.min(5_000_000, Math.round(price)));
  const current = readFramesCatalog();
  const updated = current.map((f) => (f.id === id ? { ...f, price: clamped } : f));
  writeFramesCatalog(updated);
  return updated;
}

export function toggleFrameActive(id: string): ProfileFrame[] {
  const current = readFramesCatalog();
  const updated = current.map((f) =>
    f.id === id ? { ...f, active: f.active === false ? true : false } : f,
  );
  writeFramesCatalog(updated);
  return updated;
}

export function toggleFrameFeatured(id: string): ProfileFrame[] {
  const current = readFramesCatalog();
  const updated = current.map((f) => (f.id === id ? { ...f, featured: !f.featured } : f));
  writeFramesCatalog(updated);
  return updated;
}

export function bulkSetFramesActive(ids: string[], active: boolean): ProfileFrame[] {
  const idSet = new Set(ids);
  const current = readFramesCatalog();
  const updated = current.map((f) => (idSet.has(f.id) ? { ...f, active } : f));
  writeFramesCatalog(updated);
  return updated;
}

export function duplicateFrame(id: string): {
  frames: ProfileFrame[];
  created: ProfileFrame | null;
} {
  const current = readFramesCatalog();
  const source = current.find((f) => f.id === id);
  if (!source) return { frames: current, created: null };
  const existingIds = new Set(current.map((f) => f.id));
  let suffix = 2;
  let newId = `${source.id}-copy`;
  while (existingIds.has(newId)) {
    newId = `${source.id}-copy-${suffix++}`;
  }
  const created: ProfileFrame = {
    ...source,
    id: newId,
    name: `${source.name} Copy`.slice(0, 80),
    active: false,
    featured: false,
    editionLabel: "Draft Copy",
  };
  const next = [created, ...current];
  writeFramesCatalog(next);
  return { frames: next, created };
}

export function saveFrame(frame: ProfileFrame): ProfileFrame[] {
  const current = readFramesCatalog();
  const idx = current.findIndex((f) => f.id === frame.id);
  const normalized: ProfileFrame = {
    ...frame,
    active: frame.active !== false,
  };
  let updated: ProfileFrame[];
  if (idx >= 0) {
    updated = [...current];
    updated[idx] = normalized;
  } else {
    updated = [normalized, ...current];
  }
  writeFramesCatalog(updated);
  return updated;
}

export function deleteFrame(id: string): ProfileFrame[] {
  const current = readFramesCatalog();
  const updated = current.filter((f) => f.id !== id);
  writeFramesCatalog(updated);
  return updated;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function getFrameById(id: string): ProfileFrame | undefined {
  const catalog = readFramesCatalog();
  const found = catalog.find((f) => f.id === id) ?? DEFAULT_FRAME_MAP.get(id);
  return found ? enrichFrameMetadata(found) : undefined;
}

export function getFramesByRarity(rarity: Rarity): ProfileFrame[] {
  return readFramesCatalog().filter((f) => f.rarity === rarity && f.active !== false);
}

export const RARITY_ORDER: Rarity[] = ["COMMON", "RARE", "EPIC", "LEGENDARY", "MYTHIC", "SSR"];

export function rarityRank(r: Rarity): number {
  return RARITY_ORDER.indexOf(r);
}
