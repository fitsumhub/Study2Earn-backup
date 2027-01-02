/**
 * The sections an admin publishes with "Save changes". Student records, withdrawals, referral
 * ledgers, incident logs and API keys are deliberately absent: this document is public.
 */
export const PUBLISH_SLICES = [
  { id: "library", label: "Library books", key: "study2earn-library" },
  { id: "library-deleted", label: "Removed books", key: "study2earn-library-deleted" },
  { id: "categories", label: "Categories", key: "study2earn-categories" },
  { id: "admin.content", label: "Content list", key: "study2earn-admin-data", field: "content" },
  { id: "model-exams", label: "Model exams", key: "study2earn-model-exams" },
  { id: "mock-courses", label: "Mock exam courses", key: "study2earn-mock-courses" },
  { id: "admin.exams", label: "Mock & exit exams", key: "study2earn-admin-data", field: "exams" },
  { id: "admin.rewards", label: "Reward catalog", key: "study2earn-admin-data", field: "rewards" },
  { id: "admin.settings", label: "Settings", key: "study2earn-admin-data", field: "settings" },
  { id: "certificates", label: "Certificates", key: "study2earn-certificates-catalog" },
  {
    id: "certificates-version",
    label: "Certificates",
    key: "study2earn-certificates-catalog-version",
  },
  { id: "certificates-on", label: "Certificates", key: "study2earn-certificates-global-enabled" },
  { id: "rewards-control", label: "Rewards hub and frames", key: "study2earn-rewards-control" },
  { id: "prizes", label: "Leaderboard prizes", key: "study2earn-leaderboard-prizes" },
  { id: "referral-control", label: "Referral rules", key: "study2earn-referral-control" },
  { id: "referral-tiers", label: "Referral tiers", key: "study2earn-referral-tiers" },
  { id: "ads", label: "Sponsor ads", key: "study2earn-ads" },
  { id: "frames", label: "Profile frames", key: "study2earn-frames-catalog" },
  { id: "coming-soon", label: "Coming soon pages", key: "study2earn-coming-soon" },
  { id: "integrity-rules", label: "Anti-cheating rules", key: "study2earn-integrity-rules" },
] as const;

export type SliceId = (typeof PUBLISH_SLICES)[number]["id"];
export const SLICE_IDS: readonly string[] = PUBLISH_SLICES.map((s) => s.id);
export const SHARED_FILE_PREFIX = "/api/shared/";
