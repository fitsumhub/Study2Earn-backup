import { csvRow } from "@/lib/csv";
/**
 * Integrity / anti-abuse engine — localStorage-backed configuration for the
 * rules that keep students honest (so people can't just farm rewards without
 * actually studying), plus a log of the violations those rules catch.
 *
 * Admins manage this from Moderation → "Integrity & anti-abuse controls".
 *
 * The `idleReading` rule is enforced live in the app: while a PDF is open, if a
 * student stops interacting for the configured timeout, reward accrual is paused
 * and (optionally) some already-earned reading time is clawed back, and a flag is
 * logged here. The other rules are platform policies surfaced for configuration
 * (their enforcement points live in the exam / withdrawal / decay flows).
 *
 * The rules and events kept here live in the browser and can be edited there, so enforcement
 * that matters is on the server. The admin log also lists the exam passes the server refused XP
 * for (see admin-stats.server.ts); those come from the database.
 */

export type ShieldCategory = "exam" | "reading" | "fraud" | "account" | "bot" | "community";

export type IntegrityRuleId =
  | "idleReading"
  | "speedReading"
  | "examRush"
  | "dailyCap"
  | "inactivityDecay"
  | "withdrawalHold"
  | "tabSwitchProctor"
  | "copyPasteBlock"
  | "devtoolsBlock"
  | "aiPlagiarism"
  | "multiDevice"
  | "bankSyndicate"
  | "fullscreenGuard"
  | "watermarkShield"
  | "examCooldown"
  | "withdrawalCooldown"
  | "dailyPayoutCap"
  | "referralFarmShield"
  | "aiRateShield"
  | "commentSpamShield"
  | "reportAutoHide"
  | "newAccountCommentDelay";

export type ShieldSuiteMeta = {
  id: ShieldCategory;
  title: string;
  tagline: string;
};

export const SHIELD_SUITES: ShieldSuiteMeta[] = [
  {
    id: "exam",
    title: "Exam Shield",
    tagline: "Proctoring, clipboard, DevTools, watermark & cooldowns",
  },
  { id: "reading", title: "Reading Shield", tagline: "Idle pause & chapter skimming detection" },
  {
    id: "fraud",
    title: "Fraud & Payout Shield",
    tagline: "Reading gates, payout caps, cooldowns & syndicate locks",
  },
  { id: "account", title: "Account Shield", tagline: "Daily earning velocity, sessions & decay" },
  { id: "bot", title: "AI & Bot Shield", tagline: "AI request throttling & comment spam defense" },
  {
    id: "community",
    title: "Community Shield",
    tagline: "Report auto-hide & new-account moderation queue",
  },
];

export type IntegrityRuleConfig = {
  enabled: boolean;
  threshold: number;
  penalty: number;
};

export type IntegrityRules = Record<IntegrityRuleId, IntegrityRuleConfig>;

export type IntegrityRuleMeta = {
  id: IntegrityRuleId;
  title: string;
  description: string;
  thresholdLabel: string;
  thresholdUnit: string;
  penaltyLabel?: string;
  penaltyUnit?: string;
  /** true = enforced live on the server or live exam client; false = policy surfaced for config. */
  live: boolean;
  enforcement?: "server" | "client" | "policy";
  category: ShieldCategory;
};

export const INTEGRITY_RULE_META: IntegrityRuleMeta[] = [
  {
    id: "tabSwitchProctor",
    title: "Exam Tab-Switch & Blur Proctor",
    description:
      "Monitors window focus loss and browser tab switching during active exam sessions (e.g. searching Google, ChatGPT, or messaging groups). Triggers warnings and withholds exam XP when threshold is exceeded.",
    thresholdLabel: "Max tab switches allowed",
    thresholdUnit: "switches",
    penaltyLabel: "Score/XP deduction",
    penaltyUnit: "XP",
    live: true,
    enforcement: "server",
    category: "exam",
  },
  {
    id: "copyPasteBlock",
    title: "Question & Clipboard Interceptor",
    description:
      "Blocks copying, cutting, pasting, and right-click context menus during active paid exams, preventing question leaks to Telegram groups and AI solvers.",
    thresholdLabel: "Max copy attempts",
    thresholdUnit: "attempts",
    penaltyLabel: "Integrity penalty",
    penaltyUnit: "XP",
    live: true,
    enforcement: "client",
    category: "exam",
  },
  {
    id: "devtoolsBlock",
    title: "DevTools & DOM Inspector Trap",
    description:
      "Intercepts F12, Ctrl+Shift+I/J/C, and View-Source shortcuts during active paid exams to deter console tampering and DOM scraping.",
    thresholdLabel: "Trigger threshold",
    thresholdUnit: "event",
    penaltyLabel: "Exam void penalty",
    penaltyUnit: "XP",
    live: true,
    enforcement: "client",
    category: "exam",
  },
  {
    id: "fullscreenGuard",
    title: "Fullscreen Exam Lock Shield",
    description:
      "Prompts students into fullscreen mode during active paid exams and alerts whenever they exit fullscreen before submitting.",
    thresholdLabel: "Max fullscreen exits",
    thresholdUnit: "exits",
    live: true,
    enforcement: "client",
    category: "exam",
  },
  {
    id: "watermarkShield",
    title: "Dynamic Identity Watermark Shield",
    description:
      "Overlays a subtle non-interactive diagonal watermark showing the student's name and email across active exam questions to deter screenshots and group leaks.",
    thresholdLabel: "Overlay strength",
    thresholdUnit: "level",
    live: true,
    enforcement: "client",
    category: "exam",
  },
  {
    id: "examCooldown",
    title: "Exam Retake Cooldown Shield",
    description:
      "Server-enforced waiting period between paid exam attempts on the same chapter, blocking rapid brute-force answer farming.",
    thresholdLabel: "Cooldown between attempts",
    thresholdUnit: "seconds",
    live: true,
    enforcement: "server",
    category: "exam",
  },
  {
    id: "examRush",
    title: "Exam Rushing & Random Guesses",
    description:
      "Withhold exam XP and flag the attempt when a mock exam is submitted far too quickly to have been read or solved honestly.",
    thresholdLabel: "Min time per exam",
    thresholdUnit: "seconds",
    penaltyLabel: "Withheld exam XP",
    penaltyUnit: "XP",
    live: true,
    enforcement: "server",
    category: "exam",
  },
  {
    id: "aiPlagiarism",
    title: "Written Test AI Plagiarism Scanner",
    description:
      "Policy threshold for descriptive written answers evaluated for similarity or verbatim AI text.",
    thresholdLabel: "AI confidence threshold",
    thresholdUnit: "% match",
    penaltyLabel: "Score reduction",
    penaltyUnit: "%",
    live: false,
    enforcement: "policy",
    category: "exam",
  },
  {
    id: "idleReading",
    title: "Idle Reading Auto-Pause & Ghost Timer",
    description:
      "If a book is open but the student stops interacting, pause reading accrual and claw back idle minutes. Stops farming reading rewards AFK.",
    thresholdLabel: "Idle timeout",
    thresholdUnit: "minutes",
    penaltyLabel: "Reading time removed",
    penaltyUnit: "minutes",
    live: true,
    enforcement: "client",
    category: "reading",
  },
  {
    id: "speedReading",
    title: "Superhuman Chapter Skimming",
    description: "Policy threshold for chapter skimming minimum duration before marking complete.",
    thresholdLabel: "Min time per chapter",
    thresholdUnit: "seconds",
    penaltyLabel: "Withheld chapter XP",
    penaltyUnit: "XP",
    live: false,
    enforcement: "policy",
    category: "reading",
  },
  {
    id: "dailyCap",
    title: "Daily XP Earning Velocity Cap",
    description:
      "Server-enforced daily cap on reading XP so automated scripts cannot grind reading rewards around the clock.",
    thresholdLabel: "Daily XP cap",
    thresholdUnit: "XP",
    live: true,
    enforcement: "server",
    category: "account",
  },
  {
    id: "multiDevice",
    title: "Concurrent Multi-Device Session Guard",
    description:
      "Policy threshold for maximum simultaneous active study/exam sessions per account.",
    thresholdLabel: "Max active devices",
    thresholdUnit: "devices",
    live: false,
    enforcement: "policy",
    category: "account",
  },
  {
    id: "withdrawalHold",
    title: "Study-Before-Withdrawal Gate",
    description:
      "Server-enforced gate requiring a minimum amount of verified server-recorded reading hours before a student can request a cash-out.",
    thresholdLabel: "Min verified reading",
    thresholdUnit: "hours",
    live: true,
    enforcement: "server",
    category: "fraud",
  },
  {
    id: "bankSyndicate",
    title: "Recycled Bank / USDT Syndicate Lock",
    description:
      "Server-enforced payout guard blocking withdrawals when the same bank account or Binance UID is shared by too many distinct student accounts.",
    thresholdLabel: "Max accounts per destination",
    thresholdUnit: "accounts",
    penaltyLabel: "Audit lock duration",
    penaltyUnit: "hours",
    live: true,
    enforcement: "server",
    category: "fraud",
  },
  {
    id: "withdrawalCooldown",
    title: "Payout Request Cooldown Shield",
    description:
      "Server-enforced waiting period between consecutive withdrawal requests per student, slowing rapid account draining.",
    thresholdLabel: "Cooldown window",
    thresholdUnit: "hours",
    live: true,
    enforcement: "server",
    category: "fraud",
  },
  {
    id: "dailyPayoutCap",
    title: "Daily Per-Student Payout Cap",
    description:
      "Server-enforced maximum total ETB a single student account can request to withdraw within any 24-hour rolling window.",
    thresholdLabel: "Max payout per 24h",
    thresholdUnit: "ETB",
    live: true,
    enforcement: "server",
    category: "fraud",
  },
  {
    id: "referralFarmShield",
    title: "Referral Farm Velocity Shield",
    description:
      "Server-enforced daily limit on counted referrals per invite code in a 24-hour window, neutralizing mass bot sign-up rings.",
    thresholdLabel: "Max counted invites / 24h",
    thresholdUnit: "invites",
    live: true,
    enforcement: "server",
    category: "fraud",
  },
  {
    id: "aiRateShield",
    title: "AI Study Request Rate Shield",
    description:
      "Server-enforced per-user AI generation rate limit per minute, protecting provider quotas from automated scraping and floods.",
    thresholdLabel: "Max AI calls / min",
    thresholdUnit: "calls",
    live: true,
    enforcement: "server",
    category: "bot",
  },
  {
    id: "commentSpamShield",
    title: "Comment Spam & Link-Flood Shield",
    description:
      "Server-enforced cooldown between comments and maximum allowed external links. Comments exceeding the link limit are auto-flagged as spam.",
    thresholdLabel: "Max links allowed",
    thresholdUnit: "links",
    penaltyLabel: "Min cooldown",
    penaltyUnit: "seconds",
    live: true,
    enforcement: "server",
    category: "bot",
  },
  {
    id: "reportAutoHide",
    title: "Report Threshold Auto-Hide Shield",
    description:
      "Automatically hides a comment for moderator review the moment it reaches the configured number of distinct student reports.",
    thresholdLabel: "Reports to auto-hide",
    thresholdUnit: "reports",
    live: true,
    enforcement: "server",
    category: "community",
  },
  {
    id: "newAccountCommentDelay",
    title: "New-Account Comment Sandbox",
    description:
      "Queues comments posted by newly created accounts as pending review until the account passes the configured age in minutes.",
    thresholdLabel: "Account age required",
    thresholdUnit: "minutes",
    live: true,
    enforcement: "server",
    category: "community",
  },
  {
    id: "inactivityDecay",
    title: "Inactivity Point Decay",
    description:
      "Policy threshold for slowly decaying inactive balances so rewards reflect ongoing study.",
    thresholdLabel: "Inactive for",
    thresholdUnit: "days",
    penaltyLabel: "Decay rate",
    penaltyUnit: "XP/day",
    live: false,
    enforcement: "policy",
    category: "account",
  },
];

export const DEFAULT_RULES: IntegrityRules = {
  idleReading: { enabled: true, threshold: 10, penalty: 5 },
  speedReading: { enabled: true, threshold: 20, penalty: 0 },
  examRush: { enabled: true, threshold: 60, penalty: 0 },
  dailyCap: { enabled: true, threshold: 500, penalty: 0 },
  inactivityDecay: { enabled: false, threshold: 14, penalty: 10 },
  withdrawalHold: { enabled: false, threshold: 2, penalty: 0 },
  tabSwitchProctor: { enabled: true, threshold: 3, penalty: 50 },
  copyPasteBlock: { enabled: true, threshold: 2, penalty: 20 },
  devtoolsBlock: { enabled: true, threshold: 1, penalty: 100 },
  aiPlagiarism: { enabled: true, threshold: 85, penalty: 30 },
  multiDevice: { enabled: true, threshold: 2, penalty: 0 },
  bankSyndicate: { enabled: false, threshold: 2, penalty: 24 },
  fullscreenGuard: { enabled: false, threshold: 2, penalty: 0 },
  watermarkShield: { enabled: true, threshold: 1, penalty: 0 },
  examCooldown: { enabled: false, threshold: 120, penalty: 0 },
  withdrawalCooldown: { enabled: false, threshold: 6, penalty: 0 },
  dailyPayoutCap: { enabled: false, threshold: 1000, penalty: 0 },
  referralFarmShield: { enabled: false, threshold: 10, penalty: 0 },
  aiRateShield: { enabled: true, threshold: 15, penalty: 0 },
  commentSpamShield: { enabled: true, threshold: 2, penalty: 30 },
  reportAutoHide: { enabled: true, threshold: 3, penalty: 0 },
  newAccountCommentDelay: { enabled: false, threshold: 60, penalty: 0 },
};

export type ShieldPresetId = "balanced" | "exam_week" | "payout_guard" | "community_bot";

export type ShieldPreset = {
  id: ShieldPresetId;
  name: string;
  description: string;
  patch: Partial<Record<IntegrityRuleId, IntegrityRuleConfig>>;
};

export const SHIELD_PRESETS: ShieldPreset[] = [
  {
    id: "balanced",
    name: "Standard Balanced",
    description:
      "Recommended daily configuration with core exam, syndicate, and spam shields active.",
    patch: DEFAULT_RULES,
  },
  {
    id: "exam_week",
    name: "Strict Exam Week",
    description:
      "Hardens exam proctoring: 2 tab switches, 90s min exam, fullscreen, watermark, copy/DevTools & 180s cooldown.",
    patch: {
      tabSwitchProctor: { enabled: true, threshold: 2, penalty: 100 },
      examRush: { enabled: true, threshold: 90, penalty: 0 },
      copyPasteBlock: { enabled: true, threshold: 1, penalty: 50 },
      devtoolsBlock: { enabled: true, threshold: 1, penalty: 150 },
      fullscreenGuard: { enabled: true, threshold: 1, penalty: 0 },
      watermarkShield: { enabled: true, threshold: 2, penalty: 0 },
      examCooldown: { enabled: true, threshold: 180, penalty: 0 },
    },
  },
  {
    id: "payout_guard",
    name: "Anti-Fraud Payout Shield",
    description:
      "Protects treasury: 2h reading gate, 12h withdrawal cooldown, 500 ETB daily cap, 2-account syndicate lock & 5/day referrals.",
    patch: {
      withdrawalHold: { enabled: true, threshold: 2, penalty: 0 },
      withdrawalCooldown: { enabled: true, threshold: 12, penalty: 0 },
      dailyPayoutCap: { enabled: true, threshold: 500, penalty: 0 },
      bankSyndicate: { enabled: true, threshold: 2, penalty: 48 },
      referralFarmShield: { enabled: true, threshold: 5, penalty: 0 },
    },
  },
  {
    id: "community_bot",
    name: "Community & Bot Defense",
    description:
      "Hardens forums & AI quotas: 8 AI calls/min, 1 link max / 60s comment cooldown, 2-report auto-hide & 24h new-account queue.",
    patch: {
      aiRateShield: { enabled: true, threshold: 8, penalty: 0 },
      commentSpamShield: { enabled: true, threshold: 1, penalty: 60 },
      reportAutoHide: { enabled: true, threshold: 2, penalty: 0 },
      newAccountCommentDelay: { enabled: true, threshold: 1440, penalty: 0 },
    },
  },
];

export type IntegritySeverity = "low" | "medium" | "high";
export type IntegrityStatus = "auto" | "reviewed" | "dismissed";

export type IntegrityEvent = {
  id: string;
  rule: IntegrityRuleId;
  student: string;
  detail: string;
  penalty: number; // points/minutes removed
  severity: IntegritySeverity;
  at: string; // display timestamp
  status: IntegrityStatus;
};

/** Earlier builds seeded invented incidents naming people; browsers may still hold them. */
const isSample = (e: IntegrityEvent) => String(e?.id).startsWith("iv-seed-");

const RULES_KEY = "study2earn-integrity-rules";
const EVENTS_KEY = "study2earn-integrity-events";
export const INTEGRITY_CHANGE_EVENT = "integrity-change";

const RULE_IDS = INTEGRITY_RULE_META.map((r) => r.id);

function broadcast() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(INTEGRITY_CHANGE_EVENT));
}

export function subscribeIntegrity(cb: () => void) {
  window.addEventListener(INTEGRITY_CHANGE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(INTEGRITY_CHANGE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/* ── Rules ─────────────────────────────────────────────────────── */

export function readIntegrityRules(): IntegrityRules {
  if (typeof window === "undefined") return DEFAULT_RULES;
  try {
    const raw = localStorage.getItem(RULES_KEY);
    if (!raw) return DEFAULT_RULES;
    const parsed = JSON.parse(raw) as Partial<IntegrityRules>;
    // Merge over defaults so new rules always exist.
    const merged = { ...DEFAULT_RULES };
    for (const id of RULE_IDS) {
      const r = parsed[id];
      if (r && typeof r === "object") {
        merged[id] = {
          enabled: r.enabled !== false,
          threshold: Number.isFinite(r.threshold)
            ? Number(r.threshold)
            : DEFAULT_RULES[id].threshold,
          penalty: Number.isFinite(r.penalty) ? Number(r.penalty) : DEFAULT_RULES[id].penalty,
        };
      }
    }
    return merged;
  } catch {
    return DEFAULT_RULES;
  }
}

export function writeIntegrityRules(rules: IntegrityRules) {
  if (typeof window === "undefined") return;
  localStorage.setItem(RULES_KEY, JSON.stringify(rules));
  broadcast();
}

export function updateIntegrityRule(id: IntegrityRuleId, patch: Partial<IntegrityRuleConfig>) {
  const rules = readIntegrityRules();
  const next = { ...rules, [id]: { ...rules[id], ...patch } };
  // Guard numeric fields.
  next[id].threshold = Math.max(0, Math.round(next[id].threshold) || 0);
  next[id].penalty = Math.max(0, Math.round(next[id].penalty) || 0);
  writeIntegrityRules(next);
}

/** The strict limits of an emergency exam lockdown. */
const LOCKDOWN_RULES: Partial<Record<IntegrityRuleId, Partial<IntegrityRuleConfig>>> = {
  tabSwitchProctor: { threshold: 1, penalty: 100, enabled: true },
  copyPasteBlock: { threshold: 1, penalty: 50, enabled: true },
  examRush: { threshold: 120, enabled: true },
  devtoolsBlock: { threshold: 1, penalty: 200, enabled: true },
};
const BEFORE_LOCKDOWN_KEY = "study2earn-integrity-before-lockdown";

/** Read from the rules themselves, so it is still known after a reload or on another device. */
export function isLockedDown(rules: IntegrityRules): boolean {
  return Object.entries(LOCKDOWN_RULES).every(([id, wanted]) =>
    Object.entries(wanted!).every(
      ([field, value]) =>
        rules[id as IntegrityRuleId][field as keyof IntegrityRuleConfig] === value,
    ),
  );
}

export function engageLockdown() {
  const current = readIntegrityRules();
  if (isLockedDown(current)) return;
  localStorage.setItem(BEFORE_LOCKDOWN_KEY, JSON.stringify(current));
  const next = { ...current };
  for (const [id, patch] of Object.entries(LOCKDOWN_RULES))
    next[id as IntegrityRuleId] = { ...next[id as IntegrityRuleId], ...patch };
  writeIntegrityRules(next);
}

/** Put back the rules from before the lockdown (the defaults if this browser never held them). */
export function liftLockdown() {
  let before: IntegrityRules = DEFAULT_RULES;
  try {
    const saved = JSON.parse(localStorage.getItem(BEFORE_LOCKDOWN_KEY) ?? "null");
    if (saved && typeof saved === "object") before = { ...DEFAULT_RULES, ...saved };
  } catch {
    before = DEFAULT_RULES;
  }
  localStorage.removeItem(BEFORE_LOCKDOWN_KEY);
  writeIntegrityRules(before);
}

export function resetIntegrityRules() {
  writeIntegrityRules(DEFAULT_RULES);
}

/* ── Events / violations ───────────────────────────────────────── */

export function readIntegrityEvents(): IntegrityEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as IntegrityEvent[]).filter((e) => !isSample(e)) : [];
  } catch {
    return [];
  }
}

/* ── Server records ────────────────────────────────────────────── */

/** A rushed or tab-switched exam pass, as the server recorded it (admin-stats.server.ts). */
export type ServerExamRecord = {
  id: string;
  student: string;
  exam: string;
  score: number;
  reason: "too_fast" | "tab_switches";
  at: string;
  xpWithheld: number;
};

const REVIEWS_KEY = "study2earn-integrity-reviews";

/** The admin's review marks on server records; the records themselves are never changed here. */
export function readServerReviews(): Record<string, IntegrityStatus> {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(REVIEWS_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function markServerEvents(ids: string[], status: IntegrityStatus) {
  if (typeof window === "undefined" || !ids.length) return;
  const next = readServerReviews();
  for (const id of ids) next[id] = status;
  localStorage.setItem(REVIEWS_KEY, JSON.stringify(next));
  broadcast();
}

export function serverExamEvent(
  record: ServerExamRecord,
  status: IntegrityStatus = "auto",
): IntegrityEvent {
  const rushed = record.reason === "too_fast";
  const what = rushed ? "Finished under the minimum time" : "Switched away from the exam";
  return {
    id: `srv-${record.id}`,
    rule: rushed ? "examRush" : "tabSwitchProctor",
    student: record.student,
    detail: `${what}: ${record.exam} (${record.score}%), XP withheld`,
    penalty: record.xpWithheld,
    severity: rushed ? "high" : "medium",
    at: new Date(record.at).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
    status,
  };
}

function writeIntegrityEvents(events: IntegrityEvent[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
  broadcast();
}

export function recordIntegrityEvent(
  input: Omit<IntegrityEvent, "id" | "at" | "status"> & { status?: IntegrityStatus },
) {
  const events = readIntegrityEvents();
  const event: IntegrityEvent = {
    id: `iv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
    status: input.status ?? "auto",
    rule: input.rule,
    student: input.student,
    detail: input.detail,
    penalty: input.penalty,
    severity: input.severity,
  };
  writeIntegrityEvents([event, ...events].slice(0, 100));
}

export function setIntegrityEventStatus(id: string, status: IntegrityStatus) {
  writeIntegrityEvents(readIntegrityEvents().map((e) => (e.id === id ? { ...e, status } : e)));
}

export function resolveAllIntegrityEvents() {
  writeIntegrityEvents(
    readIntegrityEvents().map((e) => (e.status === "auto" ? { ...e, status: "reviewed" } : e)),
  );
}

export function dismissAllIntegrityEvents() {
  writeIntegrityEvents(
    readIntegrityEvents().map((e) => (e.status === "auto" ? { ...e, status: "dismissed" } : e)),
  );
}

export function clearIntegrityEvents() {
  writeIntegrityEvents([]);
}

export function downloadIntegrityAuditCsv(events: IntegrityEvent[] = readIntegrityEvents()) {
  if (typeof window === "undefined") return;
  const rows = [
    [
      "Event ID",
      "Rule ID",
      "Student Name",
      "Severity",
      "Penalty",
      "Timestamp",
      "Status",
      "Details",
    ],
    ...events.map((e) => [
      e.id,
      e.rule,
      e.student,
      e.severity,
      e.penalty,
      e.at,
      e.status,
      e.detail,
    ]),
  ];
  // A blob, not a data: address, which would end at the first "#" in a detail.
  const url = URL.createObjectURL(
    new Blob([rows.map(csvRow).join("\n")], { type: "text/csv;charset=utf-8;" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute(
    "download",
    `study2earn-anti-cheat-audit-${new Date().toISOString().slice(0, 10)}.csv`,
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
