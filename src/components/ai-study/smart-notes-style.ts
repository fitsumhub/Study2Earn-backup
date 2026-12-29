import {
  AlertTriangle,
  AlignLeft,
  BookA,
  BookOpen,
  Columns2,
  Flag,
  HelpCircle,
  Image,
  Info,
  Lightbulb,
  Link,
  Sigma,
  Star,
  Target,
  type LucideIcon,
} from "lucide-react";

export type NoteKind =
  | "objectives"
  | "intro"
  | "explain"
  | "definitions"
  | "formulas"
  | "examples"
  | "compare"
  | "mistakes"
  | "diagram"
  | "keypoints"
  | "summary"
  | "exam"
  | "questions"
  | "source";

export type NoteRow = "question" | "wrong" | "right";

// Order matters: the first match wins.
const KIND_RULES: [RegExp, NoteKind][] = [
  [/objective/i, "objectives"],
  [/introduc|background/i, "intro"],
  [/definition|terminolog/i, "definitions"],
  [/formula|calculat/i, "formulas"],
  [/misconception|mistake/i, "mistakes"],
  [/example|application/i, "examples"],
  [/compar/i, "compare"],
  [/diagram|figure/i, "diagram"],
  [/key point|remember/i, "keypoints"],
  [/summary/i, "summary"],
  [/question/i, "questions"],
  [/exam/i, "exam"],
  [/source|reference/i, "source"],
];

/** Section type from its heading. Use as data-note-kind on the <section>. */
export function noteKind(title: string): NoteKind {
  return KIND_RULES.find(([re]) => re.test(title))?.[1] ?? "explain";
}

/** Icon shown in each section's header. */
export const NOTE_ICONS: Record<NoteKind, LucideIcon> = {
  objectives: Target,
  intro: Info,
  explain: BookOpen,
  definitions: BookA,
  formulas: Sigma,
  examples: Lightbulb,
  compare: Columns2,
  mistakes: AlertTriangle,
  diagram: Image,
  keypoints: Star,
  summary: AlignLeft,
  exam: Flag,
  questions: HelpCircle,
  source: Link,
};

/** Row type from a list item's plain text. Use as data-note-row. */
export function noteRow(text: string): NoteRow | undefined {
  const t = text.replace(/[*_]/g, "").trim();
  if (/^mistake:/i.test(t)) return "wrong";
  if (/^(correction|answer):/i.test(t)) return "right";
  if (/^(\d+[.)]?\s*)?(multiple choice|true\/false|fill-in-the-blank|short answer):/i.test(t))
    return "question";
  return undefined;
}

/** Remove AI prompt instructions that leaked into headings (display only). */
export function cleanNoteTitle(title: string): string {
  return title.replace(/\s*\((?:Table\b|\d+\s*[-–]\s*\d+\s+mixed)[^)]*\)\s*$/i, "").trim();
}

/** Remove a ```markdown fence wrapped around a whole chapter. Run before splitting into sections. */
export function stripOuterFence(markdown: string): string {
  const opener = /^\s*```(?:markdown|md)[ \t]*\r?\n/i;
  if (!opener.test(markdown)) return markdown;
  const body = markdown.replace(opener, "");
  const fences = body.match(/^\s*```/gm)?.length ?? 0;
  return fences % 2 === 1 ? body.replace(/\r?\n\s*```\s*$/, "") : body;
}

/** True when a block is only a "# Title" / "## Title" line repeating the chapter's own title. */
export function repeatsChapterTitle(block: string, chapterTitle: string): boolean {
  const heading = block.trim().match(/^#{1,2}\s+([^\n]+)$/)?.[1];
  const plain = (s: string) => s.replace(/[*_`]/g, "").trim().toLowerCase();
  return !!heading && plain(heading) === plain(chapterTitle);
}
