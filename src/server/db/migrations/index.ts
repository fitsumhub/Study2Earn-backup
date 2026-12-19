import m001 from "./001_init";
import m002 from "./002_exam_indexes";
import m003 from "./003_exam_photos";
import m004 from "./004_themes";
import m005 from "./005_exam_text";
import m006 from "./006_ai_study";

/** Ordered, append-only. Never edit a migration that has shipped — add a new one. */
export const MIGRATIONS: { version: number; name: string; sql: string }[] = [
  { version: 1, name: "init", sql: m001 },
  { version: 2, name: "exam_indexes", sql: m002 },
  { version: 3, name: "exam_photos", sql: m003 },
  { version: 4, name: "themes", sql: m004 },
  { version: 5, name: "exam_text", sql: m005 },
  { version: 6, name: "ai_study", sql: m006 },
];
