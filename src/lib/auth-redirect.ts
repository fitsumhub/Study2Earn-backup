export type RedirectContext = {
  path: string;
  label: string;
  title: string;
  subtitle: string;
  cta: string;
  perks: string[];
};

export function getRedirectContext(path?: string): RedirectContext | null {
  if (!path) return null;

  if (path === "/leaderboard" || path.startsWith("/leaderboard/")) {
    return {
      path: "/leaderboard",
      label: "Leaderboard",
      title: "See where you rank nationally",
      subtitle:
        "The leaderboard ranks students by XP, nationally and by university. Sign in to view rankings and your position.",
      cta: "Sign in to view Leaderboard",
      perks: [
        "National rankings and rankings by university",
        "Compare XP with readers across Ethiopia",
        "Weekly, monthly and annual boards",
      ],
    };
  }

  if (path === "/rewards" || path.startsWith("/rewards/")) {
    return {
      path: "/rewards",
      label: "Rewards",
      title: "Unlock your XP wallet",
      subtitle:
        "Redeem XP for airtime, badges, bank withdrawals, and more. Your account keeps rewards safe and lets admins verify payouts.",
      cta: "Sign in to open Rewards",
      perks: [
        "Redeem XP for real ETB via Ethiopian banks",
        "Refer classmates and earn bonus XP",
        "Withdraw to CBE, Awash, Dashen & 12 more banks",
      ],
    };
  }

  return null;
}
