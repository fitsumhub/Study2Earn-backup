/**
 * Every server function, called signed out and as a student.
 *
 *   public  anyone may call it
 *   user    signed out → 401; a student gets in
 *   owner   signed out → 401; inside, only the owner of the object gets further
 *   staff   signed out → 401, student → 403
 *
 * A function that is not listed here fails the test, so a new one cannot ship unclassified.
 */
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { readdirSync } from "node:fs";

import { makeHarness } from "./lib/test-kit.mjs";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
const root = process.cwd();
register(pathToFileURL(join(root, "scripts/lib/stub-start-loader.mjs")).href);
const load = (p) => import(pathToFileURL(join(root, p)).href);

const t0 = Date.now();
const h = makeHarness();

const uuid = "00000000-0000-4000-8000-000000000000";
const key = "guard-test-key";
const chunk = {
  key: "k",
  chapterId: "c",
  chapterTitle: "t",
  range: "r",
  text: "some study text",
};
const probe = { id: "x" };
// Where the needed permission depends on the input, the service rejects an unknown value first
// (400, nothing runs), so these get a real one.
const taxonomy = { kind: "university" };

/** name → class, or [class, sample input that passes the validators]. */
const EXPECT = {
  "admin-api-config": {
    getAiProvidersFn: "staff",
    saveAiProviderFn: ["staff", probe],
    removeAiProviderFn: ["staff", probe],
    resetAiProviderFn: ["staff", probe],
    clearAiProviderHealthFn: ["staff", { id: "gemini" }],
    orderAiProvidersFn: ["staff", { order: ["x"] }],
    saveAiSettingsFn: "staff",
    testAiProviderFn: ["staff", probe],
    listAiModelsFn: ["staff", probe],
  },
  "admin-stats": {
    adminRecordsFn: "staff",
    adminWithheldExamsFn: "staff",
    adminMessageStudentFn: ["staff", { userId: uuid, message: "Hello" }],
    adminSystemHealthFn: "staff",
  },
  ads: {
    trackSponsorAdFn: ["public", { adId: "ad-test-1", event: "impression" }],
    getSponsorAdStatsFn: ["staff", { days: 14 }],
    resetSponsorAdStatsFn: ["staff", { adId: "ad-test-1" }],
  },
  "ai-prompts": {
    listAiPromptsFn: "staff",
    getAiPromptDetailFn: ["staff", { slug: "smart_notes" }],
    saveAiPromptDraftFn: [
      "staff",
      {
        slug: "smart_notes",
        content: "Sample draft prompt with {{chapter_title}} and {{chapter_content}}",
      },
    ],
    publishAiPromptVersionFn: ["staff", { slug: "smart_notes", versionId: uuid }],
    rollbackAiPromptFn: ["staff", { slug: "smart_notes", targetVersionId: uuid }],
    duplicateAiPromptVersionFn: ["staff", { slug: "smart_notes", versionId: uuid }],
    getAiGenerationConfigsFn: "staff",
    saveAiGenerationConfigFn: ["staff", { feature: "notes", config: {} }],
    listAiPromptTestRunsFn: ["staff", { slug: "smart_notes" }],
    runAiPromptSandboxTestFn: [
      "staff",
      { slug: "smart_notes", variables: { chapter_title: "T", chapter_content: "C" } },
    ],
    getAiQualityDashboardFn: "staff",
  },
  "ai-study-db": {
    listAiStudyStateFn: "user",
    getAiStudySetDetailFn: "user",
    saveAiStudySetFn: "user",
    deleteAiStudySetFn: "user",
    saveAiStudyDocumentFn: "user",
    checkDuplicateDocumentFn: "user",
    upsertAiStudyJobFn: "user",
    getAiStudyJobDetailFn: "user",
    deleteAiStudyJobFn: "user",
    createAiStudyFolderFn: "user",
    syncFlashcardProgressFn: "user",
    recordAiStudyQuizAttemptFn: "user",
    listAiStudyMistakesFn: "user",
    resolveAiStudyMistakeFn: "user",
    saveNotesProgressFn: "user",
    upsertAiStudyChatSessionFn: "user",
    deleteAiStudyChatSessionFn: "user",
    getUserStateFn: "user",
    setUserStateFn: "user",
    deleteUserStateFn: "user",
    getAiStudyAnalyticsFn: "user",
    getAiStudyPolicyFn: "public",
    adminGetAiStudyPolicyFn: "staff",
    adminSaveAiStudyPolicyFn: "staff",
    adminAiStudyOverviewFn: "staff",
    adminAiStudySetDetailFn: "staff",
    adminSaveAiStudySetFn: "staff",
    adminDeleteAiStudySetFn: "staff",
    adminDeleteAiStudyJobFn: "staff",
    adminPreviewRebuildStudySetFn: "staff",
    adminApplyRebuildStudySetFn: "staff",
    adminRestoreStudySetSnapshotFn: "staff",
    adminProcessQueuedAiJobsFn: "staff",
    gradeFillBlankFn: "user",
  },
  "ai-study": {
    getAiStudyStatus: "public",
    testAiConnection: ["user", { provider: "openai" }],
    generateStudyPack: ["user", { text: "x", questionCount: 1, provider: "openai" }],
    chatWithAiStudy: ["user", { messages: [] }],
    generateCompleteStudySetFn: ["user", { text: "x" }],
    evaluateWrittenAnswerFn: [
      "user",
      { prompt: "x", modelAnswer: "x", keyRubricPoints: [], userAnswer: "x" },
    ],
    generateMoreFlashcardsFn: ["user", { topic: "x" }],
    generateMoreQuizQuestionsFn: ["user", { topic: "x" }],
    generateMoreWrittenTestsFn: ["user", { topic: "x" }],
    generateMoreFillBlanksFn: ["user", { topic: "x" }],
    generateOverviewFn: ["user", { title: "x" }],
    summarizeNotesFn: ["user", { text: "x" }],
    generateCheatSheetFn: ["user", { title: "x" }],
    deepLearningToolFn: ["user", { tool: "explain", query: "x" }],
  },
  aplus: {
    aplusStatusFn: "public",
    aplusNotesFn: ["user", { chunk, courseTitle: "x" }],
    aplusStudyItemsFn: ["user", { chunk, cardCount: 3, questionCount: 4 }],
    aplusCardsFn: ["user", { chunk, count: 3 }],
    aplusExamFn: ["user", { chunk, count: 4 }],
    aplusRegenerateItemsFn: [
      "user",
      { chunk, kind: "cards", rejected: [{ item: { front: "x", back: "y" }, reasons: ["x"] }] },
    ],
    aplusVerifyFn: [
      "user",
      { sourceText: "x", items: [{ id: "1", question: "q", options: ["a", "b"] }] },
    ],
    aplusLogTimingFn: [
      "user",
      {
        jobId: "j1",
        fileName: "doc.pdf",
        extractionMs: 100,
        aiMs: 500,
        savingMs: 10,
        firstVisibleMs: 400,
        totalMs: 610,
        chunks: 1,
        pageCoveragePct: 100,
      },
    ],
  },
  auth: {
    getSessionFn: "public",
    authProvidersFn: "public",
    registerFn: "public",
    loginFn: "public",
    staffLoginFn: "public",
    logoutFn: "public",
    updateProfileFn: "user",
    changePasswordFn: "user",
    unlinkGoogleFn: "user",
    forgotPasswordFn: "public",
    verifyResetTokenFn: ["public", { token: "invalid-probe-token" }],
    resetPasswordFn: "public",
    adminListUsersFn: "staff",
    adminUpdateUserFn: "staff",
  },
  blog: {
    getBlogHomeFn: "public",
    listArticlesFn: "public",
    getBlogTaxonomyFn: "public",
    getCategoryFn: "public",
    getTagFn: "public",
    getAuthorFn: "public",
    getArticleFn: "public",
    recordArticleViewFn: "public",
    saveArticleFn: "user",
    getArticleForEditFn: "user",
    listAdminArticlesFn: "user",
    reviewArticleFn: "staff",
    reviewArticleEditFn: "staff",
    deleteArticleFn: "user",
    restoreArticleFn: "staff",
    setFeaturedFn: "staff",
    listRevisionsFn: "user",
    restoreRevisionFn: "user",
  },
  cms: {
    getDashboardFn: "staff",
    // Students get { access: false } and no numbers (checked below).
    getCmsBadgesFn: "user",
    listAuditFn: "staff",
    getZeroResultSearchesFn: "staff",
    listTaxonomyFn: ["staff", taxonomy],
    saveTaxonomyFn: ["staff", taxonomy],
    deleteTaxonomyFn: ["staff", taxonomy],
    mergeTaxonomyFn: ["staff", taxonomy],
    reindexSearchFn: "staff",
    listRedirectsFn: "staff",
    saveRedirectFn: "staff",
    deleteRedirectFn: "staff",
    getStudioSettingsFn: "staff",
    updateSettingsFn: ["staff", { key: "features", patch: {} }],
    getPublicSiteConfigFn: "public",
    getHeroCardFn: "public",
    listPromotionsFn: "staff",
    savePromotionFn: "staff",
    deletePromotionFn: "staff",
    getPromotionsFn: "public",
    trackPromotionFn: "public",
    listMediaFn: "staff",
    updateMediaAltFn: "staff",
    deleteMediaFn: "staff",
  },
  broadcasts: {
    previewBroadcastFn: ["staff", { audience: "all" }],
    listBroadcastsFn: "staff",
    sendBroadcastFn: [
      "staff",
      {
        title: "Guard test",
        body: "Testing broadcast permission guard holds.",
        category: "announcement",
        audience: "all",
      },
    ],
    deleteBroadcastFn: ["staff", { id: uuid }],
  },
  contact: {
    submitInquiryFn: [
      "public",
      {
        topic: "other",
        name: "Test User",
        email: "test@example.com",
        subject: "Guard check message",
        message: "This message is long enough to pass inquiry validation.",
      },
    ],
    listInquiriesFn: "staff",
    getInquiryCountsFn: "staff",
    updateInquiryFn: ["staff", { id: uuid, status: "replied" }],
    deleteInquiryFn: ["staff", { id: uuid }],
  },
  roles: {
    submitRoleRequestFn: [
      "user",
      {
        requestedRole: "contributor",
        reason: "I want to contribute verified past exam papers for my university.",
      },
    ],
    getMyRoleRequestsFn: "user",
    cancelRoleRequestFn: ["user", { id: uuid }],
    listRoleRequestsFn: "staff",
    reviewRoleRequestFn: ["staff", { id: uuid, decision: "rejected" }],
    savePermissionMatrixFn: ["staff", { changes: [] }],
    getRbacPolicyFn: "public",
    saveRbacPolicyFn: [
      "staff",
      {
        roleRequestsEnabled: true,
        roleRequestsClosedMessage: "Paused for maintenance.",
        requestableRoles: {
          contributor: true,
          author: true,
          payment_manager: true,
          editor: true,
          admin: true,
        },
        consoleAccess: {
          admin: true,
          editor: true,
          payment_manager: true,
          author: true,
        },
      },
    ],
  },
  content: {
    getSiteContentFn: "public",
    saveSiteContentFn: "staff",
  },
  engagement: {
    listCommentsFn: "public",
    addCommentFn: "user",
    editCommentFn: "user",
    deleteCommentFn: "user",
    toggleCommentLikeFn: "user",
    setReactionFn: "user",
    setBookmarkFn: "user",
    saveReadingProgressFn: "user",
    createReportFn: "user",
    listCommentsAdminFn: "staff",
    moderateCommentFn: "staff",
    listReportsFn: "staff",
    resolveReportFn: "staff",
  },
  example: { getGreeting: "public" },
  exams: {
    listExamsFn: "public",
    getExamFacetsFn: "public",
    getExamTaxonomyFn: "public",
    getExamFn: "public",
    recordExamViewFn: "public",
    getExamLandingFn: "public",
    submitExamFn: "user",
    updateExamFn: "user",
    getExamForEditFn: "user",
    listMyExamsFn: "user",
    deleteExamFn: "user",
    reviewExamFn: "staff",
    restoreExamFn: "staff",
    listAdminExamsFn: "staff",
  },
  "exit-programs": {
    adminListExitProgramsFn: "staff",
    adminCreateExitProgramFn: "staff",
    adminUpdateExitProgramFn: "staff",
    adminArchiveExitProgramFn: "staff",
    adminRestoreExitProgramFn: "staff",
    adminDeleteDraftExitProgramFn: "staff",
    adminImportLocalExitProgramsFn: "staff",
    publicListPublishedExitProgramsFn: "public",
  },
  files: { startUploadFn: "user", finalizeUploadFn: "owner" },
  hub: {
    getHubSummaryFn: "user",
    getUnreadCountFn: "public",
    listNotificationsFn: "user",
    markNotificationsReadFn: "user",
    listBookmarksFn: "user",
    listReadingHistoryFn: "user",
    clearReadingHistoryFn: "user",
    listDownloadsFn: "user",
    listContributionsFn: "user",
    getSearchHistoryFn: "user",
  },
  leaderboard: {
    getLeaderboardConfigFn: "public",
    leaderboardHallOfFameFn: "public",
    leaderboardFn: ["user", { period: "weekly" }],
    universityBoardFn: ["user", { period: "weekly", university: "Addis Ababa University" }],
    adminLeaderboardOverviewFn: ["staff", { period: "weekly", rangeDays: 30 }],
    adminLeaderboardStandingsFn: ["staff", { period: "weekly", page: 1, pageSize: 25 }],
    adminExportLeaderboardCsvFn: ["staff", { period: "weekly" }],
    adminSaveLeaderboardConfigFn: ["staff", { maxRows: 50 }],
    adminToggleLeaderboardUserFn: ["staff", { userId: uuid, action: "exclude" }],
    adminBulkLeaderboardUsersFn: ["staff", { userIds: [uuid], action: "exclude" }],
    adminLeaderboardStudentDetailFn: ["staff", { userId: uuid, period: "weekly" }],
    adminPreviewLeaderboardRulesFn: ["staff", { period: "weekly", patch: { minXpToRank: 10 } }],
    adminLeaderboardAuditFn: ["staff", { page: 1, pageSize: 20 }],
    adminListLeaderboardSnapshotsFn: "staff",
    adminCreateLeaderboardSnapshotFn: ["staff", { period: "weekly", label: "Guard Snapshot" }],
    adminUpdatePrizeAwardFn: ["staff", { awardId: uuid, status: "contacted" }],
    adminRestoreSnapshotConfigFn: ["staff", { snapshotId: uuid }],
    adminDeleteLeaderboardSnapshotFn: ["staff", { snapshotId: uuid }],
    adminAwardSnapshotBonusFn: ["staff", { awardId: uuid, amount: 50 }],
  },
  moderation: {
    moderationOverviewFn: ["staff", { rangeDays: 30 }],
    saveServerIntegrityRulesFn: ["staff", { rules: {} }],
    toggleServerLockdownFn: ["staff", { engage: true }],
    listModerationAttemptsFn: ["staff", { page: 1, pageSize: 20 }],
    reviewModerationAttemptsFn: ["staff", { attemptIds: [uuid], status: "reviewed" }],
    listModerationOffendersFn: ["staff", { minIncidents: 1 }],
    listUserStrikesFn: ["staff", { onlyOpen: true }],
    issueModerationActionFn: ["staff", { userId: uuid, kind: "warning", reason: "Guard check" }],
    bulkModerationActionFn: ["staff", { userIds: [uuid], kind: "warning", reason: "Guard check" }],
    searchModerationStudentsFn: ["staff", { search: "a", limit: 10 }],
    reopenOrRefundAttemptFn: ["staff", { attemptId: uuid, mode: "reopen" }],
    listSyndicateAlertsFn: ["staff", { minAccounts: 2 }],
    exportModerationCsvFn: ["staff", { reason: "all" }],
    listModerationAuditFn: ["staff", { page: 1, pageSize: 20 }],
  },
  money: {
    getWalletFn: "user",
    examInfoFn: ["public", { courseId: "none", chapterId: "none" }],
    // Signed-out practice is allowed (it pays nothing); ownership is checked inside.
    startExamFn: ["public", { courseId: "none", chapterId: "none" }],
    openExamFn: ["public", { courseId: "none", chapterId: "none" }],
    saveExamAnswersFn: ["public", { attemptId: uuid, answers: {} }],
    submitExamFn: ["public", { attemptId: uuid }],
    examHistoryFn: "user",
    discardExamFn: ["public", { attemptId: uuid }],
    readingBeatFn: "user",
    readingSummaryFn: "user",
    createWithdrawalFn: ["user", { method: "bank", idempotencyKey: key }],
    myWithdrawalsFn: "user",
    recentPayoutsFn: "public",
    adminListWithdrawalsFn: "staff",
    getUsdtRateFn: "staff",
    setUsdtRateFn: ["staff", { rate: 140, expected: 135 }],
    adminSetWithdrawalStatusFn: "staff",
    redeemFn: ["user", { kind: "reward", itemId: "x", key }],
    myRedemptionsFn: "user",
    adminListRedemptionsFn: "staff",
    claimCertificateFn: ["user", { certificateId: "x" }],
    myCertificatesFn: "user",
    myStudyMetricsFn: "user",
    myReferralsFn: "user",
    adminListReferralsFn: "staff",
    adminSetReferralCountedFn: "staff",
    adminSetReferralNoteFn: "staff",
    adminAdjustXpFn: "staff",
    adminListBalancesFn: "staff",
    adminListXpAdjustmentsFn: "staff",
    adminExamBankReportsFn: "staff",
    adminCuratedBankFn: "staff",
    modelCatalogFn: "public",
    examAccessFn: "public",
    examPassStatsFn: "public",
    referralBoardFn: "user",
  },
  published: {
    getPublishedFn: "public",
    getAdminPublishedFn: "staff",
    publishFn: "staff",
    startSharedUploadFn: "staff",
    finishSharedUploadFn: "staff",
  },
  "students-admin": {
    adminStudentsDirectoryFn: ["staff", { category: "all", page: 1, pageSize: 25 }],
    exportStudentsDirectoryCsvFn: ["staff", { category: "all" }],
  },
  search: { searchFn: "public", suggestFn: "public", clearSearchHistoryFn: "user" },
  theme: {
    getPublicThemeFn: "public",
    getThemeStudioFn: "staff",
    activateThemeFn: "staff",
    resetPlatformThemeFn: "staff",
    saveThemeFn: "staff",
    resetThemeCustomisationFn: "staff",
    duplicateThemeFn: "staff",
    deleteThemeFn: "staff",
    setThemeEnabledFn: "staff",
    setThemeOfferedFn: "staff",
    setScheduleOverridesFn: "staff",
    saveScheduleFn: "staff",
    deleteScheduleFn: "staff",
  },
  writing: {
    getSubmissionControlsFn: "staff",
    saveSubmissionControlsFn: "staff",
    canSubmitNowFn: "user",
    getExamControlsFn: "staff",
    saveExamControlsFn: "staff",
    examSubmitClosedFn: "public",
  },
};

const users = await load("src/server/services/users.server.ts");
const { createSession } = await load("src/server/auth/session.server.ts");
const student = await users.register(
  {
    user: null,
    ipHash: "guards",
    userAgent: null,
    token: null,
    secure: false,
    origin: "http://x",
    ip: "1",
  },
  { name: "Guard Student", email: "guard-student@example.test", password: "guard-pass-123" },
);

/** Run one function for one caller: the HTTP-like status it answered with (200 when it ran). */
async function statusOf(fn, data, token) {
  globalThis.__testRequest = new Request(
    "http://localhost/_serverFn/x",
    token ? { headers: { cookie: `s2e_session=${token}` } } : {},
  );
  try {
    const res = await fn({ data });
    return res && res.ok === false ? res.error.status : 200;
  } catch (e) {
    return e?.status ?? `${e?.name}: ${String(e?.message).slice(0, 80)}`;
  }
}

const files = readdirSync(join(root, "src/lib/api")).filter((f) => f.endsWith(".functions.ts"));
let total = 0;
for (const file of files) {
  const group = file.replace(".functions.ts", "");
  const mod = await load(`src/lib/api/${file}`);
  const expected = EXPECT[group] ?? {};
  await h.check(`${group}: every function is classified`, () => {
    const extra = Object.keys(mod).filter((name) => !expected[name]);
    const gone = Object.keys(expected).filter((name) => !mod[name]);
    h.assert(!extra.length, `not classified: ${extra.join(", ")}`);
    h.assert(!gone.length, `listed but missing: ${gone.join(", ")}`);
  });
  await h.check(`${group}: guards hold for signed-out and student callers`, async () => {
    const problems = [];
    for (const [name, spec] of Object.entries(expected)) {
      const [access, data] = Array.isArray(spec) ? spec : [spec, {}];
      if (access === "public" || !mod[name]) continue;
      total++;
      const anon = await statusOf(mod[name], data, null);
      if (anon !== 401) problems.push(`${name} signed out → ${anon}, want 401`);
      const { token } = await createSession(student.user.id);
      const asStudent = await statusOf(mod[name], data, token);
      if (access === "staff" && asStudent !== 403)
        problems.push(`${name} as a student → ${asStudent}, want 403`);
      if (access === "user" && (asStudent === 401 || asStudent === 403))
        problems.push(`${name} as a signed-in student → ${asStudent}`);
    }
    h.assert(!problems.length, problems.join("; "));
  });
}

await h.check("a student learns nothing from the studio badges", async () => {
  const cms = await load("src/lib/api/cms.functions.ts");
  const { token } = await createSession(student.user.id);
  globalThis.__testRequest = new Request("http://localhost/_serverFn/x", {
    headers: { cookie: `s2e_session=${token}` },
  });
  const res = await cms.getCmsBadgesFn({});
  h.eq(JSON.stringify(res), JSON.stringify({ ok: true, data: { access: false } }));
});

await h.check("cross-student isolation: student B cannot read/delete student A records or call admin APIs", async () => {
  const usersMod = await load("src/server/services/users.server.ts");
  const studentB = await usersMod.register(
    {
      user: null,
      ipHash: "h2",
      userAgent: "t",
      token: null,
      secure: false,
      origin: "http://x",
      ip: "2",
    },
    { name: "Guard Student Two", email: "guard-student-2@example.test", password: "guard-pass-456" },
  );
  const sessA = await createSession(student.user.id);
  const sessB = await createSession(studentB.user.id);

  const aiDb = await load("src/lib/api/ai-study-db.functions.ts");
  const money = await load("src/lib/api/money.functions.ts");
  const pub = await load("src/lib/api/published.functions.ts");

  // Student A creates a private study set
  globalThis.__testRequest = new Request("http://localhost/_serverFn/x", {
    headers: { cookie: `s2e_session=${sessA.token}` },
  });
  const saved = await aiDb.saveAiStudySetFn({
    data: { id: "set-idor-test-a", title: "Private Set A", subject: "Physics", data: {} },
  });
  h.eq(saved.ok, true, "student A saves own set");

  // Student B tries to read or delete Student A's study set
  const readB = await statusOf(
    aiDb.getAiStudySetDetailFn,
    { setId: "set-idor-test-a" },
    sessB.token,
  );
  h.assert(readB === 404 || readB === 403, `student B read set A → ${readB}`);
  const delB = await statusOf(aiDb.deleteAiStudySetFn, { setId: "set-idor-test-a" }, sessB.token);
  globalThis.__testRequest = new Request("http://localhost/_serverFn/x", {
    headers: { cookie: `s2e_session=${sessA.token}` },
  });
  const checkA = await aiDb.getAiStudySetDetailFn({ data: { setId: "set-idor-test-a" } });
  h.assert(
    checkA && checkA.ok === true && checkA.data?.set?.id === "set-idor-test-a"
      || checkA?.data?.id === "set-idor-test-a",
    `student A set survived student B delete attempt (${delB})`,
  );

  // Student A starts an exam; Student B cannot read/submit/discard it
  globalThis.__testRequest = new Request("http://localhost/_serverFn/x", {
    headers: { cookie: `s2e_session=${sessA.token}` },
  });
  const started = await money.startExamFn({
    data: { courseId: "general-physics", chapterId: "ch-1" },
  });
  h.eq(started.ok, true);
  const subB = await statusOf(
    money.submitExamFn,
    { attemptId: started.data.attemptId, answers: {} },
    sessB.token,
  );
  h.eq(subB, 404, "student B cannot submit student A's attempt");

  // Student B cannot call admin endpoints
  h.eq(await statusOf(money.adminListWithdrawalsFn, {}, sessB.token), 403);
  h.eq(await statusOf(money.adminListBalancesFn, {}, sessB.token), 403);
  h.eq(await statusOf(pub.getAdminPublishedFn, {}, sessB.token), 403);
});

console.log(`(${total} guarded functions called)`);
h.finish(t0);
