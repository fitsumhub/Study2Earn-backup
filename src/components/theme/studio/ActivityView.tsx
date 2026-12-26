/** What is live, what is coming, and who changed what. */
import { History, Radio } from "lucide-react";
import { useMemo, useState } from "react";

import { allOccurrences } from "@/lib/theme/schedule";
import type { ThemeEventKind } from "@/lib/theme/types";

import { ethiopianInZone, formatInZone, formatRange, relativeDays } from "./format";
import type { ThemeStudio } from "@/server/services/themes.server";

const KIND_LABELS: Record<ThemeEventKind, string> = {
  activate: "Activated",
  reset: "Reset to default",
  schedule_start: "Schedule started",
  schedule_end: "Schedule ended",
  schedule_saved: "Schedule saved",
  schedule_deleted: "Schedule deleted",
  customize: "Customised",
  customize_reset: "Design restored",
  duplicate: "Duplicated",
  delete: "Deleted",
  enable: "Enabled",
  disable: "Disabled",
};

const WHEN: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
};

export function ActivityView({ studio }: { studio: ThemeStudio }) {
  const [filter, setFilter] = useState<"all" | "live" | "edits">("all");
  const nameOf = (slug: string) => studio.themes.find((t) => t.slug === slug)?.name ?? slug;
  const now = Date.parse(studio.now);
  const upcoming = useMemo(
    () =>
      allOccurrences(studio.schedules, now, now + 366 * 86_400_000)
        .filter((o) => Date.parse(o.start) > now)
        .slice(0, 6),
    [studio.schedules, now],
  );
  const events = studio.events.filter((e) =>
    filter === "all"
      ? true
      : filter === "live"
        ? ["activate", "reset", "schedule_start", "schedule_end"].includes(e.kind)
        : !["activate", "reset", "schedule_start", "schedule_end"].includes(e.kind),
  );
  const current = studio.current;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
      <div className="space-y-4">
        <div className="rounded-2xl border border-border bg-card p-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-foreground">
            <Radio className="size-4 text-emerald-600" /> Live now
          </h3>
          <p className="font-serif text-xl font-bold text-foreground">{nameOf(current.slug)}</p>
          {current.occurrence ? (
            <p className="text-xs text-muted-foreground">
              Scheduled “{current.occurrence.title}” · {formatRange(current.occurrence)}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Default theme
              {studio.activation.activatedAt
                ? ` · activated by ${studio.activation.activatedBy ?? "an administrator"} on ${formatInZone(studio.activation.activatedAt, undefined, WHEN)}`
                : " · never changed"}
            </p>
          )}
          {current.occurrence && (
            <p className="mt-1 text-xs text-muted-foreground">
              Returns to {nameOf(studio.activation.slug)} afterwards.
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <h3 className="mb-2 text-sm font-bold text-foreground">Upcoming seasonal themes</h3>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
          ) : (
            <ul className="space-y-2">
              {upcoming.map((o) => (
                <li key={`${o.scheduleId}-${o.start}`} className="text-xs">
                  <span className="font-semibold text-foreground">{nameOf(o.themeSlug)}</span>{" "}
                  <span className="text-muted-foreground">{relativeDays(o.start, now)}</span>
                  <span className="block text-muted-foreground">
                    {formatRange(o)} · {ethiopianInZone(o.start)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <History className="size-4" /> Theme history
          </h3>
          <div
            role="group"
            aria-label="Filter history"
            className="flex rounded-lg border border-border bg-muted/50 p-0.5"
          >
            {(
              [
                ["all", "All"],
                ["live", "Activations"],
                ["edits", "Edits"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${filter === value ? "bg-card shadow-sm" : "text-muted-foreground"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {events.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">No changes recorded yet.</p>
        ) : (
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full min-w-[34rem] text-left text-xs">
              <thead className="sticky top-0 bg-card text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-semibold">When</th>
                  <th className="px-2 py-2 font-semibold">Change</th>
                  <th className="px-2 py-2 font-semibold">Theme</th>
                  <th className="px-4 py-2 font-semibold">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap px-4 py-2 text-muted-foreground">
                      {formatInZone(e.at, undefined, WHEN)}
                    </td>
                    <td className="px-2 py-2">
                      <span className="font-semibold text-foreground">
                        {KIND_LABELS[e.kind] ?? e.kind}
                      </span>
                      {e.note && <span className="block text-muted-foreground">{e.note}</span>}
                    </td>
                    <td className="px-2 py-2 text-foreground">{e.themeName}</td>
                    <td
                      className="max-w-40 truncate px-4 py-2 text-muted-foreground"
                      title={e.actorLabel}
                    >
                      {e.actorLabel.replace(/\s*<.*>$/, "")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
