import { useRewardsControl } from "@/hooks/use-rewards-control";
import { liveRateText } from "@/lib/live-rates";
import { calcEtbToXp, calcXpPerUsdt, calcXpToEtb, calcXpToUsdt } from "@/lib/rewards-control-store";

/** Today's XP prices, re-rendering the caller when the admin changes them. */
export function useLiveRates() {
  const { config } = useRewardsControl();
  return {
    rate: config.xpPerEtb,
    etbPerUsdt: config.etbPerUsdt,
    minEtb: config.minWithdrawalEtb,
    minUsdt: config.minWithdrawalUsdt,
    minXp: calcEtbToXp(config.minWithdrawalEtb, config),
    usdtXp: calcXpPerUsdt(config),
    toXp: (etb: number) => calcEtbToXp(etb, config),
    toEtb: (xp: number) => calcXpToEtb(xp, config),
    toUsdt: (xp: number) => calcXpToUsdt(xp, config),
    text: (value: string) => liveRateText(value, config),
  };
}
