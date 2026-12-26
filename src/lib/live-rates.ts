/** Keeps every XP price on screen in step with the rate set in Admin → Rewards. */
import {
  calcEtbToXp,
  calcUsdtToXp,
  calcXpPerUsdt,
  type RewardsControlConfig,
} from "@/lib/rewards-control-store";

const n = (value: number) => value.toLocaleString("en-US");

/** Rewrites the standard rate and minimum wording inside stored or written copy. */
export function liveRateText(text: string, c: RewardsControlConfig) {
  const minEtb = c.minWithdrawalEtb;
  if (text === "50 ETB") return `${n(minEtb)} ETB`;
  if (text === "1,080 XP") return `${n(calcXpPerUsdt(c))} XP`;
  return text
    .replace(/50 ETB \(400 XP\)/g, `${n(minEtb)} ETB (${n(calcEtbToXp(minEtb, c))} XP)`)
    .replace(/\b\d[\d,]*( XP (?:=|is) 1(?:\.00)? (?:ETB|Ethiopian Birr|ብር))/g, `${n(c.xpPerEtb)}$1`)
    .replace(/(from |minimum of |threshold \()50 ETB/gi, `$1${n(minEtb)} ETB`)
    .replace(/or 3 USDT/g, `or ${n(c.minWithdrawalUsdt)} USDT`);
}

/** A cash payout costs what its amount is worth today; other rewards keep their own price. */
export function cashRewardXp(
  reward: { title: string; xp: number; tag: string },
  c: RewardsControlConfig,
) {
  const unit = reward.tag === "ETB" || reward.tag === "USDT" ? reward.tag : null;
  if (!unit) return reward.xp;
  const match = reward.title.match(new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*${unit}`, "i"));
  const amount = match ? Number(match[1].replace(/,/g, "")) : 0;
  if (!(amount > 0)) return reward.xp;
  return unit === "ETB" ? calcEtbToXp(amount, c) : calcUsdtToXp(amount, c);
}
