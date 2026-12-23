import m001 from "./001_init";
import m002 from "./002_exam_indexes";
import m003 from "./003_exam_photos";
import m004 from "./004_themes";
import m005 from "./005_exam_text";
import m006 from "./006_ai_study";
import m007 from "./007_article_edits";
import m008 from "./008_published_state";
import m009 from "./009_money";
import m010 from "./010_rls";

/** Ordered, append-only. Never edit a migration that has shipped — add a new one. */
export const MIGRATIONS: { version: number; name: string; sql: string }[] = [
  { version: 1, name: "init", sql: m001 },
  { version: 2, name: "exam_indexes", sql: m002 },
  { version: 3, name: "exam_photos", sql: m003 },
  { version: 4, name: "themes", sql: m004 },
  { version: 5, name: "exam_text", sql: m005 },
  { version: 6, name: "ai_study", sql: m006 },
  { version: 7, name: "article_edits", sql: m007 },
  { version: 8, name: "published_state", sql: m008 },
  { version: 9, name: "money", sql: m009 },
  { version: 10, name: "rls", sql: m010 },
];
