/**
 * Extract valid page/slide markers from source excerpts and strip invented citations that refer
 * to pages not present in the provided study material.
 */
const PAGE_MARKER_RE = /(?:\[\s*(?:Page|Slide)\s+(\d+)(?:\s+of\s+\d+)?\s*\])|\bPages?\s+(\d+)(?:\s*[–-]\s*(\d+))?/gi;
const CITATION_CHIP_RE = /\s*\[(?:Page|Slide)\s+(\d+)(?:\s*[–-]\s*(\d+))?(?:\s+of\s+\d+)?\]/gi;

export function extractAllowedPages(text: string): number[] {
  if (!text) return [];
  const pages = new Set<number>();
  PAGE_MARKER_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = PAGE_MARKER_RE.exec(text)) !== null) {
    if (m[1]) {
      const p = Number(m[1]);
      if (Number.isInteger(p) && p >= 1 && p <= 2000) pages.add(p);
    } else if (m[2]) {
      const start = Number(m[2]);
      const end = m[3] ? Number(m[3]) : start;
      if (Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end >= start && end - start <= 100) {
        for (let p = start; p <= end; p++) pages.add(p);
      }
    }
  }
  return [...pages].sort((a, b) => a - b);
}

/** Format a compact page-list constraint string for AI Tutor prompts. */
export function formatAllowedPagesHint(pages: number[]): string {
  if (!pages.length) return "";
  if (pages.length <= 40) return pages.join(", ");
  return `${pages[0]}–${pages[pages.length - 1]} (specifically: ${pages.slice(0, 30).join(", ")}...)`;
}

/** Remove `[Page N]` / `[Page X–Y]` / `[Slide N]` citations not present in `allowedPages`. */
export function stripInvalidCitations(reply: string, allowedPages: number[]): string {
  if (!reply || !allowedPages.length) return reply;
  const allowed = new Set(allowedPages);
  return reply
    .replace(CITATION_CHIP_RE, (full, aStr, bStr) => {
      const start = Number(aStr);
      const end = bStr ? Number(bStr) : start;
      if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) return "";
      for (let p = start; p <= end; p++) {
        if (!allowed.has(p)) return "";
      }
      return full;
    })
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([.,;:!?])/g, "$1");
}
