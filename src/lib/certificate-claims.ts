/**
 * Certificates are Study2Earn's own. They must not name, or look signed or sealed by, a ministry, a
 * minister, a university or a person who has not agreed to it. This runs on every template before it
 * is shown or claimed, so wording an admin saved earlier is corrected without editing the record.
 */
import type { CertificateTemplate } from "./certificate-data";

/** Bodies and endorsements Study2Earn cannot speak for. */
const OUTSIDE_AUTHORITY =
  /\bministr(?:y|er|ies)\b|\bMoE\b|\bMoSHE\b|\bEUEE\b|\bAAU\b|\bA?ASTU\b|\buniversity\s+of\b|\b(?:addis ababa|jimma|bahir dar|hawassa|mekelle|haramaya|arba minch|debre berhan)\s+(?:science\b.*)?universit|\bgovernment\b|\bfederal\b|\bnational (?:curriculum|entrance|distinction|exam)|\bhigher education (?:standards|alliance)\b|\bassessment (?:board|bureau)\b|\bofficial(?:ly)?\b|\baccredit/i;

/** Titles that make an invented signature look like a real official's. */
const HONORIFIC = /^\s*(?:hon|dr|prof|dean|minister|president|ato|w\/?ro)\b\.?/i;

export const claimsOutsideAuthority = (text: string | null | undefined): boolean =>
  OUTSIDE_AUTHORITY.test(text ?? "");

export const NEUTRAL_SIGNATORIES = {
  signatory1: { name: "Study2Earn", title: "Learning Team" },
  signatory2: { name: "Study2Earn", title: "Achievement Programme" },
} as const;

const GENERIC: Partial<Record<keyof CertificateTemplate, string>> = {
  title: "Study2Earn Achievement",
  subtitle: "Awarded for study recorded on Study2Earn",
  categoryLabel: "Study2Earn",
  tier: "High Distinction",
  citation: "Awarded by Study2Earn for study and practice recorded on this account.",
  sealText: "STUDY2EARN · ACHIEVEMENT",
};

type Signatory = CertificateTemplate["signatory1"];

/** Only somebody who signs for Study2Earn itself, under a plain name, may sign. */
function neutralSignatory(value: Signatory | undefined, fallback: Signatory): Signatory {
  if (!value?.name || !value.title) return { ...fallback };
  const text = `${value.name} ${value.title}`;
  const own = /study2earn/i.test(text) && !HONORIFIC.test(value.name);
  return own && !claimsOutsideAuthority(text) ? value : { ...fallback };
}

export function neutralCertificate<T extends CertificateTemplate>(
  template: T,
  builtIn?: CertificateTemplate,
): T {
  const text = (field: keyof CertificateTemplate, value: string): string => {
    if (!claimsOutsideAuthority(value)) return value;
    const own = builtIn?.[field];
    return typeof own === "string" && !claimsOutsideAuthority(own) ? own : (GENERIC[field] ?? "");
  };
  return {
    ...template,
    title: text("title", template.title),
    subtitle: text("subtitle", template.subtitle),
    categoryLabel: text("categoryLabel", template.categoryLabel),
    tier: text("tier", template.tier) as T["tier"],
    citation: text("citation", template.citation),
    sealText: text("sealText", template.sealText),
    skills: template.skills?.filter((skill) => !claimsOutsideAuthority(skill)),
    criteria: template.criteria?.map((c) => ({
      ...c,
      ...(claimsOutsideAuthority(c.source) ? { source: "Graded Assessment Record" } : {}),
    })),
    signatory1: neutralSignatory(template.signatory1, NEUTRAL_SIGNATORIES.signatory1),
    signatory2: neutralSignatory(template.signatory2, NEUTRAL_SIGNATORIES.signatory2),
  };
}
