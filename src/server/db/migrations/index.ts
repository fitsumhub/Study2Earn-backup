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
import m013 from "./013_rate_limits";
import m014 from "./014_google_accounts";
import m015 from "./015_contact_inquiries";
import m016 from "./016_role_requests";
import m017 from "./017_broadcast_notifications";
import m018 from "./018_payment_manager_role";
import m019 from "./019_superadmin_role";
import m020 from "./020_supabase_auth";
import m021 from "./021_ad_analytics";
import m022 from "./022_ai_prompt_management";
import m023 from "./023_content_manager_role";
import m024 from "./024_ai_usage_events";
import m025 from "./025_ai_job_generation";
import m026 from "./026_content_manager_role_repair";
import m027 from "./027_ai_provider_settings";
import m028 from "./028_ai_job_fallback_retry";
import m029 from "./029_ai_chunk_cache";
import m030 from "./030_payout_safety";
import m031 from "./031_revoke_client_grants";
import m032 from "./032_exam_attempt_eligibility";
import m033 from "./033_exit_exam_programs";
import m034 from "./034_ai_provider_pacing";
import m035 from "./035_user_state";
import m036 from "./036_leaderboard_snapshots";
import m037 from "./037_leaderboard_enhancements";
import m038 from "./038_moderation_strikes";
import m039 from "./039_moderation_restrictions";
import m040 from "./040_referral_notes";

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
  { version: 13, name: "rate_limits", sql: m013 },
  { version: 14, name: "google_accounts", sql: m014 },
  { version: 15, name: "contact_inquiries", sql: m015 },
  { version: 16, name: "role_requests", sql: m016 },
  { version: 17, name: "broadcast_notifications", sql: m017 },
  { version: 18, name: "payment_manager_role", sql: m018 },
  { version: 19, name: "superadmin_role", sql: m019 },
  { version: 20, name: "supabase_auth", sql: m020 },
  { version: 21, name: "ad_analytics", sql: m021 },
  { version: 22, name: "ai_prompt_management", sql: m022 },
  { version: 23, name: "content_manager_role", sql: m023 },
  { version: 24, name: "ai_usage_events", sql: m024 },
  { version: 25, name: "ai_job_generation", sql: m025 },
  { version: 26, name: "content_manager_role_repair", sql: m026 },
  { version: 27, name: "ai_provider_settings", sql: m027 },
  { version: 28, name: "ai_job_fallback_retry", sql: m028 },
  { version: 29, name: "ai_chunk_cache", sql: m029 },
  { version: 30, name: "payout_safety", sql: m030 },
  { version: 31, name: "revoke_client_grants", sql: m031 },
  { version: 32, name: "exam_attempt_eligibility", sql: m032 },
  { version: 33, name: "exit_exam_programs", sql: m033 },
  { version: 34, name: "ai_provider_pacing", sql: m034 },
  { version: 35, name: "user_state", sql: m035 },
  { version: 36, name: "leaderboard_snapshots", sql: m036 },
  { version: 37, name: "leaderboard_enhancements", sql: m037 },
  { version: 38, name: "moderation_strikes", sql: m038 },
  { version: 39, name: "moderation_restrictions", sql: m039 },
  { version: 40, name: "referral_notes", sql: m040 },
];
