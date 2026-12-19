import { useEffect, useState } from "react";
import {
  BookOpen,
  Brain,
  Flame,
  GraduationCap,
  Landmark,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

import {
  loadCertificateFonts,
  type CertificatePaper,
} from "@/components/certificates/CertificateArtwork";
import type { CertificateCategory, CertificateTier } from "@/lib/certificate-data";
import type { EvaluatedCertificate, EvaluatedCriterion } from "@/lib/certificate-evaluation";

export type FilterKey =
  | "all"
  | "ready"
  | "claimed"
  | "in-progress"
  | "study-time"
  | "questions-solved"
  | "curriculum-mastery"
  | "national-entrance"
  | "streak-discipline"
  | "applied-finance";

export type SortKey = "closest" | "xp" | "default";
export type ModalTab = "requirements" | "diploma";

export const CATEGORY_ICONS: Record<CertificateCategory, LucideIcon> = {
  "study-time": BookOpen,
  "questions-solved": Brain,
  "curriculum-mastery": GraduationCap,
  "national-entrance": Landmark,
  "streak-discipline": Flame,
  "applied-finance": TrendingUp,
};

export type CertificateStatus = "claimed" | "ready" | "progress";

export function certificateStatus(item: EvaluatedCertificate): CertificateStatus {
  if (item.claimed) return "claimed";
  return item.unlocked ? "ready" : "progress";
}

/** Same default the full-size viewer uses: the dark tier gets the dark paper. */
export function paperForTier(tier: CertificateTier): CertificatePaper {
  return tier === "Obsidian Legendary" ? "obsidian" : "parchment";
}

export function todayLong(): string {
  return new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

/** "December 15, 2026" from a stored claim timestamp; undefined when missing or invalid. */
export function formatIssueDate(iso?: string): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return "under a minute";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0 || minutes === 60) return `${hours + (minutes === 60 ? 1 : 0)}h`;
  return `${hours}h ${minutes}m`;
}

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

/** What is still missing for one requirement, in the student's own units ("3 days to go"). */
export function remainingLabel(crit: EvaluatedCriterion): string | null {
  if (crit.met) return null;
  const left = Math.max(0, crit.target - crit.current);
  switch (crit.kind) {
    case "study-seconds":
      return `${formatDuration(left)} of reading to go`;
    case "questions-solved":
      return `${plural(left, "question", "questions")} to go`;
    case "chapters-completed":
    case "course-chapters":
      return `${plural(left, "chapter", "chapters")} to go`;
    case "min-avg-score":
      return crit.current === 0
        ? "Take a mock exam to start"
        : `Raise your average by ${left} ${left === 1 ? "point" : "points"}`;
    case "high-score-exams":
      return `${plural(left, "exam", "exams")} at ≥ ${crit.minScore ?? 80}% to go`;
    case "streak-days":
      return `${plural(left, "day", "days")} to go`;
    case "total-xp":
      return `${left.toLocaleString()} XP to go`;
    default:
      return null;
  }
}

/**
 * Every certificate thumbnail needs the diploma fonts and the registry host.
 * Both are browser-only, so they are resolved after mount.
 */
export function useCertificateStage(): { verifyLabel: string } {
  const [verifyLabel, setVerifyLabel] = useState("Study2Earn registry");
  useEffect(() => {
    void loadCertificateFonts();
    setVerifyLabel(`${window.location.host}/certificates`);
  }, []);
  return { verifyLabel };
}
