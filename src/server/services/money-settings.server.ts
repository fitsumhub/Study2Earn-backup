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

export async function payoutRules() {
  const saved = await publishedJson<Record<string, unknown>>("rewards-control", {});
  const settings = await publishedJson<{
    withdrawalsEnabled?: boolean;
    usdtWithdrawalsEnabled?: boolean;
    enabledBanks?: string[];
  }>("admin.settings", {});
  return {
    xpPerEtb: positive(saved.xpPerEtb, RULES.xpPerEtb),
    etbPerUsdt: positive(saved.etbPerUsdt, RULES.etbPerUsdt),
    minEtb: positive(saved.minWithdrawalEtb, RULES.minWithdrawalEtb),
    maxEtb: positive(saved.maxWithdrawalEtb, RULES.maxWithdrawalEtb),
    minUsdt: positive(saved.minWithdrawalUsdt, RULES.minWithdrawalUsdt),
    maxUsdt: Math.min(
      RULES.maxWithdrawalUsdt,
      positive(saved.maxWithdrawalUsdt, RULES.maxWithdrawalUsdt),
    ),
    monthlyBudgetEtb: positive(saved.monthlyBudgetEtb, RULES.monthlyPayoutBudgetEtb),
    bankEnabled: settings.withdrawalsEnabled !== false,
    usdtEnabled: settings.usdtWithdrawalsEnabled !== false,
    /** null = every bank. */
    enabledBanks: Array.isArray(settings.enabledBanks) ? settings.enabledBanks : null,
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
  const saved = await publishedJson<AdminReward[]>("admin.rewards", builtIn);
  const active = Array.isArray(saved) ? saved.filter((r) => r && r.active !== false) : [];
  return active.length ? active : builtIn;
}

export async function frameCatalog(): Promise<ProfileFrame[]> {
  const saved = await publishedJson<ProfileFrame[]>("frames", DEFAULT_PROFILE_FRAMES);
  return Array.isArray(saved) && saved.length ? saved : DEFAULT_PROFILE_FRAMES;
}
