/**
 * Canonical catalog of verified PDF assets stored in `/public/pdfs/`.
 *
 * Every primary file and duplicate/mirror file on disk is registered here so
 * the library, AI study engine, exam pages, and admin CMS can display exact
 * page counts, file sizes, resource classifications, and safe URLs without
 * falling back to placeholder text.
 */

export type PdfResourceKind = "module" | "textbook" | "solutions" | "past-exam" | "sample";

export interface PdfAssetEntry {
  bookId: string;
  filename: string;
  pdfUrl: string;
  title: string;
  courseCode?: string;
  kind: PdfResourceKind;
  pages: number;
  bytes: number;
  /** Exact alternate/mirror files in `/public/pdfs/` that hold the same work. */
  alternateFilenames?: string[];
  /**
   * A commercial textbook the site has no confirmed right to publish. The file is left off the
   * deployment (.assetsignore, .vercelignore) and the book shows as "Coming soon" instead of as a
   * broken link. Remove the flag, and the ignore lines, once the right to publish is confirmed.
   */
  withheld?: boolean;
}

export const PDF_RESOURCE_KIND_META: Record<
  PdfResourceKind,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  module: {
    label: "MoE Module",
    shortLabel: "MoE Module",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  textbook: {
    label: "Reference Textbook",
    shortLabel: "Textbook",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  solutions: {
    label: "Solutions & Guide",
    shortLabel: "Solutions",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200",
  },
  "past-exam": {
    label: "Past Exam Paper",
    shortLabel: "Past Exam",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  sample: {
    label: "Sample PDF",
    shortLabel: "Sample",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export const PDF_ASSETS: PdfAssetEntry[] = [
  {
    bookId: "bk-physics",
    filename: "General Physics Phys 1011 Module.pdf",
    pdfUrl: "/pdfs/General Physics Phys 1011 Module.pdf",
    title: "General Physics (Phys 1011)",
    courseCode: "PHYS 1011",
    kind: "module",
    pages: 201,
    bytes: 4_768_641,
  },
  {
    bookId: "bk-chemistry",
    // Smaller copy of General_Chemistry_Module.pdf (images re-compressed, same pages and text).
    filename: "General_Chemistry_Module_web.pdf",
    pdfUrl: "/pdfs/General_Chemistry_Module_web.pdf",
    title: "General Chemistry (Chem 1012)",
    courseCode: "CHEM 1012",
    kind: "module",
    pages: 367,
    bytes: 15_991_338,
  },
  {
    bookId: "bk-biology",
    filename: "biology.pdf",
    pdfUrl: "/pdfs/biology.pdf",
    title: "General Biology (Biol 1012)",
    courseCode: "BIOL 1012",
    kind: "module",
    pages: 245,
    bytes: 5_309_172,
  },
  {
    bookId: "bk-maths",
    filename: "Mathematics for Natural Science.pdf",
    pdfUrl: "/pdfs/Mathematics for Natural Science.pdf",
    title: "Mathematics for Natural Sciences",
    courseCode: "MATH 1011",
    kind: "module",
    pages: 172,
    bytes: 6_952_995,
  },
  {
    bookId: "bk-maths-guide",
    filename: "Maths exercise answer for cha 1-4-1.pdf",
    pdfUrl: "/pdfs/Maths exercise answer for cha 1-4-1.pdf",
    title: "Freshman Maths Exercise Answers & Teacher Guide (Ch. 1–4)",
    courseCode: "MATH 1011-SG",
    kind: "solutions",
    pages: 88,
    bytes: 2_666_164,
    alternateFilenames: ["maths teacher guide.pdf"],
  },
  {
    bookId: "bk-english",
    filename: "Communicative English Language Skills I.pdf",
    pdfUrl: "/pdfs/Communicative English Language Skills I.pdf",
    title: "Communicative English Language Skills I",
    courseCode: "FLEN 1011",
    kind: "module",
    pages: 78,
    bytes: 1_891_010,
    alternateFilenames: ["Communicative_English_Language_Skills.pdf"],
  },
  {
    bookId: "bk-english-ii",
    filename: "Communicative English Language Skills II FINAL-converted(3).pdf",
    pdfUrl: "/pdfs/Communicative English Language Skills II FINAL-converted(3).pdf",
    title: "Communicative English Language Skills II",
    courseCode: "FLEN 1012",
    kind: "module",
    pages: 92,
    bytes: 647_358,
  },
  {
    bookId: "bk-logic",
    filename: "Logic and Critical Thinking (Final) (1)  FINAL.pdf",
    pdfUrl: "/pdfs/Logic and Critical Thinking (Final) (1)  FINAL.pdf",
    title: "Logic & Critical Thinking (Phil 1011)",
    courseCode: "PHIL 1011",
    kind: "module",
    pages: 254,
    bytes: 2_753_014,
  },
  {
    bookId: "bk-hurley-logic",
    filename: "Patrick_J_Hurley_A_concise_introduction_to_logicBookZZ_org.pdf",
    pdfUrl: "/pdfs/Patrick_J_Hurley_A_concise_introduction_to_logicBookZZ_org.pdf",
    title: "A Concise Introduction to Logic (11th Ed.)",
    courseCode: "PHIL-REF",
    kind: "textbook",
    pages: 750,
    bytes: 6_753_388,
    withheld: true,
  },
  {
    bookId: "bk-hurley-answers",
    filename: "ANSWER_Patrick_Hurley_A_Concise_Introduction_To_Logic_Exercise_Answers.pdf",
    pdfUrl: "/pdfs/ANSWER_Patrick_Hurley_A_Concise_Introduction_To_Logic_Exercise_Answers.pdf",
    title: "Hurley Logic Exercise Answers",
    courseCode: "PHIL-KEY",
    kind: "solutions",
    pages: 68,
    bytes: 601_875,
    withheld: true,
  },
  {
    bookId: "bk-fitness",
    filename: "Physical Fitness Module final - FINAL.pdf",
    pdfUrl: "/pdfs/Physical Fitness Module final - FINAL.pdf",
    title: "Physical Fitness (SpSc 1011)",
    courseCode: "SPSC 1011",
    kind: "module",
    pages: 117,
    bytes: 2_522_716,
  },
  {
    bookId: "bk-civics",
    filename: "Moral and Civics Module.pdf",
    pdfUrl: "/pdfs/Moral and Civics Module.pdf",
    title: "Moral and Citizenship Education (MCED 1011)",
    courseCode: "MCED 1011",
    kind: "module",
    pages: 198,
    bytes: 2_078_116,
  },
  {
    bookId: "bk-civics-midexam",
    filename: "CivicMidExam–WolaitaSodoUniversity.pdf",
    pdfUrl: "/pdfs/CivicMidExam–WolaitaSodoUniversity.pdf",
    title: "Moral & Civics Midterm Exam — Wolaita Sodo University",
    courseCode: "WSU-MID",
    kind: "past-exam",
    pages: 4,
    bytes: 665_437,
  },
  {
    bookId: "bk-psych",
    filename: "Pysychology Module (2).pdf",
    pdfUrl: "/pdfs/Pysychology Module (2).pdf",
    title: "General Psychology (Psyc 1011)",
    courseCode: "PSYC 1011",
    kind: "module",
    pages: 148,
    bytes: 1_906_455,
  },
  {
    bookId: "bk-geo",
    filename: "Geography Module Final.pdf",
    pdfUrl: "/pdfs/Geography Module Final.pdf",
    title: "Geography of Ethiopia and the Horn",
    courseCode: "GEOG 1011",
    kind: "module",
    pages: 175,
    bytes: 3_097_706,
    alternateFilenames: ["Geography Module Final (2).pdf"],
  },
  {
    bookId: "bk-anthro",
    filename: "Anthropology Module Final  Version_yet_to_be_Approved.pdf",
    pdfUrl: "/pdfs/Anthropology Module Final  Version_yet_to_be_Approved.pdf",
    title: "Social Anthropology (Anth 1011)",
    courseCode: "ANTH 1011",
    kind: "module",
    pages: 163,
    bytes: 1_706_717,
  },
  {
    bookId: "bk-serway-student",
    filename: "raymond_a_serway_john_w_jewett_student_solutibookzz_org_1.pdf",
    pdfUrl: "/pdfs/raymond_a_serway_john_w_jewett_student_solutibookzz_org_1.pdf",
    title: "Physics Student Solutions Manual & Study Guide (Vol. 1)",
    courseCode: "PHYS-SOL",
    kind: "solutions",
    pages: 418,
    bytes: 12_622_055,
    withheld: true,
  },
  {
    bookId: "bk-serway-instructor",
    filename: "Physics_for_Scientists_and_Engineers_with_Modern_Physics_Instructor.pdf",
    pdfUrl: "/pdfs/Physics_for_Scientists_and_Engineers_with_Modern_Physics_Instructor.pdf",
    title: "Physics for Scientists & Engineers — Instructor Solutions Manual",
    courseCode: "PHYS-INST",
    kind: "solutions",
    pages: 2437,
    bytes: 45_787_506,
    withheld: true,
  },
];

export const ALL_PUBLIC_PDF_FILENAMES: string[] = [
  ...PDF_ASSETS.flatMap((a) => [a.filename, ...(a.alternateFilenames ?? [])]),
  "sample-textbook.pdf",
];

const BY_PDF_URL = new Map<string, PdfAssetEntry>();
const BY_BOOK_ID = new Map<string, PdfAssetEntry>();

for (const entry of PDF_ASSETS) {
  BY_PDF_URL.set(entry.pdfUrl, entry);
  BY_BOOK_ID.set(entry.bookId, entry);
  for (const alt of entry.alternateFilenames ?? []) {
    BY_PDF_URL.set(`/pdfs/${alt}`, entry);
  }
}

export function getPdfAssetByUrl(pdfUrl?: string): PdfAssetEntry | undefined {
  if (!pdfUrl) return undefined;
  return BY_PDF_URL.get(pdfUrl.trim());
}

export function getPdfAssetByBookId(bookId?: string): PdfAssetEntry | undefined {
  if (!bookId) return undefined;
  return BY_BOOK_ID.get(bookId);
}

export function formatPdfBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
