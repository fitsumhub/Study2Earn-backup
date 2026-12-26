/** Shared pieces of the admin's blog and past-exam screens. */
import { useQuery } from "@tanstack/react-query";
import { type ReactNode } from "react";

import { getCmsBadgesFn } from "@/lib/api/cms.functions";
import { unwrap } from "@/lib/api/client";
import { AppLink } from "@/components/platform/ui";
import { cn } from "@/lib/utils";

export const BADGES_KEY = ["platform", "cms", "badges"] as const;

export function useCmsBadges(enabled = true) {
  return useQuery({
    queryKey: BADGES_KEY,
    queryFn: async () => unwrap(getCmsBadgesFn()),
    enabled,
    refetchInterval: 60_000,
    staleTime: 20_000,
  });
}

export function CmsPageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {back && (
          <AppLink
            href={back.href}
            className="mb-1 inline-flex items-center gap-1 text-sm font-medium text-sky-700 hover:underline dark:text-sky-300"
          >
            ← {back.label}
          </AppLink>
        )}
        <h1 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description && (
          <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/60",
        className,
      )}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          {title && (
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {title}
            </h2>
          )}
          {actions}
        </div>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function NoAccess({ what = "this page" }: { what?: string }) {
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
      <p className="font-semibold">You don't have access to {what}.</p>
      <p className="mt-1 text-sm">
        Ask an administrator if you need it. Your role decides what you can open in the studio.
      </p>
    </div>
  );
}
