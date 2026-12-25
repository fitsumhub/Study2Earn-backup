import { findUniversity } from "@/lib/ethiopian-universities";

/** Maps Ethiopian university names, slugs, or short names to verified logos in /public/universities/. */
export function getUniversityLogo(
  u: { name?: string | null; slug?: string | null; shortName?: string | null } | null | undefined,
): string | null {
  if (!u) return null;
  return (
    findUniversity(u.name)?.logo ??
    findUniversity(u.slug)?.logo ??
    findUniversity(u.shortName)?.logo ??
    null
  );
}
