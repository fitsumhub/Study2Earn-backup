import * as Dialog from "@radix-ui/react-dialog";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Clock, Landmark, ShieldCheck, Wallet, X } from "lucide-react";

import { formatLoginText, getLoginCopy } from "@/content/loginI18n";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import { ethiopianBanks } from "@/lib/ethiopian-banks";
import type { Lang } from "@/lib/platform/constants";

/** Accessible dialog explaining minimum withdrawal, timing, payout rails, and anti-cheat rules. */
export function HowPayoutsModal({
  open,
  onOpenChange,
  lang,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lang: Lang;
}) {
  const { config } = useRewardsControl();
  const c = getLoginCopy(lang).payoutsModal;
  const minXp = config.minWithdrawalEtb * config.xpPerEtb;

  const items = [
    {
      icon: Wallet,
      heading: c.rateHeading,
      body: formatLoginText(c.rateBody, {
        rate: config.xpPerEtb,
        minEtb: config.minWithdrawalEtb,
        minXp: minXp.toLocaleString(),
        minUsdt: config.minWithdrawalUsdt,
      }),
    },
    {
      icon: Clock,
      heading: c.timingHeading,
      body: c.timingBody,
    },
    {
      icon: Landmark,
      heading: c.methodsHeading,
      body: formatLoginText(c.methodsBody, { bankCount: ethiopianBanks.length }),
    },
    {
      icon: ShieldCheck,
      heading: c.antiCheatHeading,
      body: c.antiCheatBody,
    },
  ];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs animate-in fade-in duration-150" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[calc(100%-1.5rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-border bg-card p-5 text-foreground shadow-2xl focus:outline-none animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="font-serif text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                {c.title}
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                {c.subtitle}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label={c.closeLabel}
              className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <X aria-hidden="true" className="size-4" />
            </Dialog.Close>
          </div>

          <ul className="mt-3.5 space-y-2">
            {items.map((item) => (
              <li
                key={item.heading}
                className="flex items-start gap-2.5 rounded-2xl border border-border/80 bg-background/80 p-3"
              >
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
                  <item.icon aria-hidden="true" className="size-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-foreground sm:text-sm">{item.heading}</h3>
                  <p className="mt-0.5 text-xs leading-snug text-foreground/85">{item.body}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
            <Link
              to="/rewards"
              onClick={() => onOpenChange(false)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-primary transition hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {c.viewRewards}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
            <Dialog.Close className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-primary px-5 text-xs font-bold text-primary-foreground shadow-sm transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none">
              {c.done}
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
