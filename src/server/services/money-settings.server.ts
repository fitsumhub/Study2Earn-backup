/**
 * The settings the server applies to money: the shared defaults, replaced by whatever an admin
 * published with "Save changes". Read these BEFORE opening a transaction.
 */
import { RULES } from "../../lib/business-rules";
import type { AdminReward } from "../../lib/admin-types";
import { DEFAULT_PROFILE_FRAMES, type ProfileFrame } from "../../lib/frame-data";
import { rewards as builtInRewards } from "../../lib/mock-data";
import type { SliceId } from "../../lib/publish-keys";
import { q1 } from "../db/client.server";
import { cached } from "./cache.server";

export async function publishedJson<T>(id: SliceId, fallback: T): Promise<T> {
  return cached(`published:json:${id}`, 30_000, async () => {
    const row = await q1<{ value: { json: string } }>(
      `select value from published_state where key = $1`,
      [id],
    );
    if (!row) return fallback;
    try {
      return (JSON.parse(row.value.json) as T) ?? fallback;
    } catch {
      return fallback;
    }
  });
}

const positive = (value: unknown, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const boundedInt = (value: unknown, fallback: number, min: number, max: number) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
};

export async function payoutRules() {
  const saved = await publishedJson<Record<string, unknown>>("rewards-control", {});
  const settings = await publishedJson<{
    withdrawalsEnabled?: boolean;
    usdtWithdrawalsEnabled?: boolean;
    enabledBanks?: string[];
  }>("admin.settings", {});
  const sections =
    saved.sections && typeof saved.sections === "object"
      ? (saved.sections as Record<string, unknown>)
      : {};
  const hubEnabled = saved.hubEnabled !== false;
  const withdrawSectionEnabled = sections.withdraw !== false;
  return {
    xpPerEtb: positive(saved.xpPerEtb, RULES.xpPerEtb),
    etbPerUsdt: positive(saved.etbPerUsdt, RULES.etbPerUsdt),
    minEtb: positive(saved.minWithdrawalEtb, RULES.minWithdrawalEtb),
    maxEtb: positive(saved.maxWithdrawalEtb, RULES.maxWithdrawalEtb),
    minUsdt: positive(saved.minWithdrawalUsdt, RULES.minWithdrawalUsdt),
    maxUsdt: positive(saved.maxWithdrawalUsdt, RULES.maxWithdrawalUsdt),
    monthlyBudgetEtb: positive(saved.monthlyBudgetEtb, RULES.monthlyPayoutBudgetEtb),
    hubEnabled,
    withdrawSectionEnabled,
    bankEnabled: hubEnabled && withdrawSectionEnabled && settings.withdrawalsEnabled !== false,
    usdtEnabled: hubEnabled && withdrawSectionEnabled && settings.usdtWithdrawalsEnabled !== false,
    /** null = every bank. */
    enabledBanks: Array.isArray(settings.enabledBanks) ? settings.enabledBanks : null,
  };
}

/** Server-enforced earning rules managed in Admin -> Rewards -> Hub & Economy. */
export async function earningRules() {
  const saved = await publishedJson<Record<string, unknown>>("rewards-control", {});
  return {
    welcomeXp: boundedInt(saved.welcomeXp, RULES.welcomeXp, 0, 10_000),
    readingXpPerBlock: boundedInt(saved.readingXpPerBlock, RULES.readingXpPerBlock, 0, 5_000),
    readingBlockMinutes: boundedInt(saved.readingBlockMinutes, RULES.readingBlockMinutes, 1, 240),
    examPassPercent: boundedInt(saved.examPassPercent, RULES.examPassPercent, 1, 100),
    examXpPerTenPercent: boundedInt(saved.examXpPerTenPercent, RULES.examXpPerTenPercent, 0, 100),
    firstPassBonusXp: boundedInt(saved.firstPassBonusXp, RULES.firstPassBonusXp, 0, 5_000),
  };
}

/** Server-enforced availability toggles for /rewards hub and its sub-sections. */
export async function rewardsHubRules() {
  const saved = await publishedJson<Record<string, unknown>>("rewards-control", {});
  const sections =
    saved.sections && typeof saved.sections === "object"
      ? (saved.sections as Record<string, unknown>)
      : {};
  return {
    hubEnabled: saved.hubEnabled !== false,
    catalogEnabled: sections.catalog !== false,
    framesEnabled: sections.frames !== false,
    withdrawEnabled: sections.withdraw !== false,
    badgesEnabled: sections.badges !== false,
  };
}

type Rule = { enabled?: boolean; threshold?: number };

export async function integrityRules() {
  const saved = await publishedJson<{
    examRush?: Rule;
    tabSwitchProctor?: Rule;
    dailyCap?: Rule;
  }>("integrity-rules", {});
  const rush = saved.examRush;
  const tabs = saved.tabSwitchProctor;
  const cap = saved.dailyCap;
  return {
    // The 60-second minimum always applies; an admin can only make it stricter.
    minExamSeconds: Math.max(
      RULES.examMinSeconds,
      rush?.enabled === false ? 0 : positive(rush?.threshold, RULES.examMinSeconds),
    ),
    maxTabSwitches: tabs?.enabled === false ? Infinity : positive(tabs?.threshold, 3),
    dailyReadingXpCap: cap?.enabled === false ? Infinity : positive(cap?.threshold, 500),
  };
}

export async function rewardCatalog(): Promise<AdminReward[]> {
  const builtIn: AdminReward[] = builtInRewards.map((r, i) => ({
    ...r,
    id: `RW-${100 + i}`,
    active: true,
  }));
  // Use `null` sentinel so an intentionally published empty / all-paused catalog stays empty
  // instead of silently resurrecting hardcoded mock rewards.
  const saved = await publishedJson<AdminReward[] | null>("admin.rewards", null);
  if (saved === null) return builtIn;
  if (!Array.isArray(saved)) return [];
  return saved.filter((r) => r && r.active !== false);
}

export async function frameCatalog(): Promise<ProfileFrame[]> {
  const saved = await publishedJson<ProfileFrame[]>("frames", DEFAULT_PROFILE_FRAMES);
  return Array.isArray(saved) && saved.length ? saved : DEFAULT_PROFILE_FRAMES;
}
