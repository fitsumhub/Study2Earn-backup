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
    textColor: "text-slate-600",
    bgColor: "bg-slate-100",
    borderColor: "border-slate-300",
    glowColor: "rgba(148, 163, 184, 0.7)",
    auraColor: "rgba(203, 213, 225, 0.5)",
    haloColor: "rgba(241, 245, 249, 0.4)",
    rotationSecs: 10,
    particles: false,
  },
  RARE: {
    label: "Rare",
    textColor: "text-blue-600",
    bgColor: "bg-blue-50",
    borderColor: "border-blue-400",
    glowColor: "rgba(59, 130, 246, 0.85)",
    auraColor: "rgba(96, 165, 250, 0.65)",
    haloColor: "rgba(191, 219, 254, 0.45)",
    rotationSecs: 8,
    particles: false,
  },
  EPIC: {
    label: "Epic",
    textColor: "text-violet-600",
    bgColor: "bg-violet-50",
    borderColor: "border-violet-500",
    glowColor: "rgba(168, 85, 247, 0.9)",
    auraColor: "rgba(192, 132, 252, 0.7)",
    haloColor: "rgba(233, 213, 255, 0.5)",
    rotationSecs: 7,
    particles: true,
  },
  LEGENDARY: {
    label: "Legendary",
    textColor: "text-amber-600",
    bgColor: "bg-amber-50",
    borderColor: "border-amber-500",
    glowColor: "rgba(245, 158, 11, 0.95)",
    auraColor: "rgba(251, 191, 36, 0.75)",
    haloColor: "rgba(254, 240, 138, 0.55)",
    rotationSecs: 6,
    particles: true,
  },
  MYTHIC: {
    label: "Mythic",
    textColor: "text-cyan-600",
    bgColor: "bg-cyan-50",
    borderColor: "border-cyan-500",
    glowColor: "rgba(6, 182, 212, 1)",
    auraColor: "rgba(168, 85, 247, 0.8)",
    haloColor: "rgba(165, 243, 252, 0.6)",
    rotationSecs: 5,
    particles: true,
  },
  SSR: {
    label: "SSR",
    textColor: "text-amber-50",
    bgColor: "bg-gradient-to-r from-amber-500 via-yellow-400 to-cyan-400",
    borderColor: "border-amber-400",
    glowColor: "rgba(245, 158, 11, 1)",
    auraColor: "rgba(6, 182, 212, 0.9)",
    haloColor: "rgba(253, 224, 71, 0.7)",
    rotationSecs: 4,
    particles: true,
  },
};

// ─── Default 10 Curated Frames ────────────────────────────────────────────────

export const DEFAULT_PROFILE_FRAMES: ProfileFrame[] = [
  // ── 1. Common: Genesis Scholar (Starter Milestone) ─────────────────────────
  {
    id: "new-learner",
    name: "Genesis Scholar",
    rarity: "COMMON",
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

  // ── 4. Epic: Mock Exam Titan (Speed & High Performance) ────────────────────
  {
    id: "quiz-champion",
    name: "Mock Exam Titan",
    rarity: "EPIC",
    description:
      "Forged under high-stakes timed exam pressure. For quick analytical minds that dominate competitive test series.",
    type: "xp",
    theme: "lightning",
    themeLabel: "Thunderbolt Crest of Instant Recall",
    price: 15_000,
    active: true,
  },

  // ── 5. Epic: Prometheus Flame (Habit & Study Discipline) ───────────────────
  {
    id: "streak-master",
    name: "Prometheus Flame",
    rarity: "EPIC",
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

  // ── 6. Legendary: Imperial Laureate (Exam Mastery) ─────────────────────────
  {
    id: "exam-master",
    name: "Imperial Laureate",
    rarity: "LEGENDARY",
    description:
      "A testament to supreme academic mastery. Worn by senior university scholars who triumph over the hardest exit standards.",
    type: "xp",
    theme: "diploma",
    themeLabel: "Honor Diploma & Wax Seal",
    price: 50_000,
    active: true,
  },

  // ── 7. Legendary: Codex Sovereign (Master Reader) ──────────────────────────
  {
    id: "book-master",
    name: "Codex Sovereign",
    rarity: "LEGENDARY",
    description:
      "An insatiable master of literature. Devourer of whole libraries, academic monographs, treatises, and syllabus notes.",
    type: "xp",
    theme: "tome",
    themeLabel: "Ancient Rune Tome & Astral Binding",
    price: 100_000,
    active: true,
  },

  // ── 8. Mythic: Solomon's Diadem (Visionary Leadership) ────────────────────
  {
    id: "future-leader",
    name: "Solomon's Diadem",
    rarity: "MYTHIC",
    description:
      "Inspired by King Solomon's legendary wisdom and Ethiopian leadership. For visionary minds destined to lead nation and industry.",
    type: "xp",
    theme: "crown",
    themeLabel: "Imperial Crown of Ethiopian Sovereignty",
    price: 200_000,
    active: true,
  },

  // ── 9. Mythic: Summit Chancellor (University Graduation Zenith) ────────────
  {
    id: "graduation-legend",
    name: "Summit Chancellor",
    rarity: "MYTHIC",
    description:
      "The absolute zenith of university exit achievement. An immortal emblem of scholarly graduation and lifelong accomplishment.",
    type: "xp",
    theme: "platinum-cap",
    themeLabel: "Platinum Mortarboard & Diamond Sunburst",
    price: 400_000,
    active: true,
  },

  // ── 10. SSR: Celestial Phoenix (The Supreme Apex of Study2Earn) ───────────
  {
    id: "xp-legend",
    name: "Celestial Phoenix",
    rarity: "SSR",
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

// ─── Reactive Admin Catalog Store ─────────────────────────────────────────────

const FRAMES_STORAGE_KEY = "study2earn-frames-catalog";

export function readFramesCatalog(): ProfileFrame[] {
  if (typeof window === "undefined") return DEFAULT_PROFILE_FRAMES;
  try {
    const raw = localStorage.getItem(FRAMES_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE_FRAMES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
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

export function updateFramePrice(id: string, price: number): ProfileFrame[] {
  const current = readFramesCatalog();
  const updated = current.map((f) => (f.id === id ? { ...f, price } : f));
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

export function saveFrame(frame: ProfileFrame): ProfileFrame[] {
  const current = readFramesCatalog();
  const idx = current.findIndex((f) => f.id === frame.id);
  let updated: ProfileFrame[];
  const normalized: ProfileFrame = {
    ...frame,
    active: frame.active !== false,
  };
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
  return catalog.find((f) => f.id === id) ?? DEFAULT_PROFILE_FRAMES.find((f) => f.id === id);
}

export function getFramesByRarity(rarity: Rarity): ProfileFrame[] {
  return readFramesCatalog().filter((f) => f.rarity === rarity && f.active !== false);
}

export const RARITY_ORDER: Rarity[] = ["COMMON", "RARE", "EPIC", "LEGENDARY", "MYTHIC", "SSR"];

export function rarityRank(r: Rarity): number {
  return RARITY_ORDER.indexOf(r);
}
