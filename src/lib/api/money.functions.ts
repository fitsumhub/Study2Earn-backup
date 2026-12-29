/**
 * Everything that creates or spends XP, as server functions. The browser asks; the server decides.
 * All return an `ApiResult` envelope; wrap calls in `unwrap()` from ./client.
 *
 * Signed-out callers get 401 and students get 403 on the staff functions (checked inside the
 * services, so it holds however a service is reached).
 */
import { createServerFn } from "@tanstack/react-start";

import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  schemas: await import("../platform/schemas"),
});

/** Staff functions check the permission before anything else, even reading the input. */
const staffOnly = async () => {
  const { requirePerm } = await import("../../server/auth/ctx.server");
  return (ctx: Parameters<typeof requirePerm>[0]) => requirePerm(ctx, "users.manage");
};

const paymentsOnly = async () => {
  const { requirePerm } = await import("../../server/auth/ctx.server");
  return (ctx: Parameters<typeof requirePerm>[0]) => requirePerm(ctx, "payments.manage");
};

// ── Wallet ──────────────────────────────────────────────────────────────────

export const getWalletFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { getWallet } = await import("../../server/services/wallet.server");
  return apiRun((ctx) => getWallet(ctx));
});

// ── Mock exams ──────────────────────────────────────────────────────────────

export const examInfoFn = createServerFn({ method: "POST" })
  .validator(input<{ courseId: string; chapterId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { examInfo } = await import("../../server/services/mock-exams.server");
    return apiRun(async (ctx) => {
      const v = parse(schemas.examRefSchema, data);
      return examInfo(ctx, v.courseId, v.chapterId);
    });
  });

export const startExamFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      courseId: string;
      chapterId: string;
      questionCount?: number;
      restart?: boolean;
      practice?: boolean;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { startAttempt } = await import("../../server/services/mock-exams.server");
    return apiRun(async (ctx) => startAttempt(ctx, parse(schemas.startExamSchema, data)));
  });

export const openExamFn = createServerFn({ method: "POST" })
  .validator(input<{ courseId: string; chapterId: string; attemptId?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { openAttempt } = await import("../../server/services/mock-exams.server");
    return apiRun(async (ctx) => ({
      attempt: await openAttempt(ctx, parse(schemas.openExamSchema, data)),
    }));
  });

export const discardExamFn = createServerFn({ method: "POST" })
  .validator(input<{ attemptId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { discardAttempt } = await import("../../server/services/mock-exams.server");
    return apiRun(async (ctx) => discardAttempt(ctx, parse(schemas.discardExamSchema, data)));
  });

export const saveExamAnswersFn = createServerFn({ method: "POST" })
  .validator(input<{ attemptId: string; answers: Record<string, number> }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { saveAnswers } = await import("../../server/services/mock-exams.server");
    return apiRun(async (ctx) => saveAnswers(ctx, parse(schemas.saveExamSchema, data)));
  });

export const submitExamFn = createServerFn({ method: "POST" })
  .validator(input<{ attemptId: string; answers?: Record<string, number>; tabSwitches?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { submitAttempt } = await import("../../server/services/mock-exams.server");
    return apiRun(async (ctx) => submitAttempt(ctx, parse(schemas.submitExamSchema, data)));
  });

export const examHistoryFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { examHistory } = await import("../../server/services/mock-exams.server");
  return apiRun((ctx) => examHistory(ctx));
});

/** Every model category and its papers, with the signed-in student's own results. No answers. */
export const modelCatalogFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { modelCatalog } = await import("../../server/services/mock-exams.server");
  return apiRun((ctx) => modelCatalog(ctx));
});

/** Which chapters are live right now, for the browser's catalog. Titles and IDs only. */
export const examAccessFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { examAccessStatus } = await import("../../server/services/exam-access.server");
  return apiRun(() => examAccessStatus());
});

/** Pass rates from real attempts. A rate is null until enough different students have graded it. */
export const examPassStatsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { examPassStats } = await import("../../server/services/exam-access.server");
  return apiRun(() => examPassStats());
});

export const adminExamBankReportsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { adminExamBankReports } = await import("../../server/services/mock-exams.server");
  return apiRun((ctx) => adminExamBankReports(ctx));
});

export const adminCuratedBankFn = createServerFn({ method: "POST" })
  .validator(input<{ courseId: string; chapterId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminCuratedChapterQuestions } =
      await import("../../server/services/mock-exams.server");
    return apiRun(async (ctx) => {
      const v = parse(schemas.examRefSchema, data);
      return adminCuratedChapterQuestions(ctx, v.courseId, v.chapterId);
    });
  });

// ── Reading ─────────────────────────────────────────────────────────────────

export const readingBeatFn = createServerFn({ method: "POST" })
  .validator(input<{ start?: boolean }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { heartbeat } = await import("../../server/services/reading.server");
    return apiRun(async (ctx) => heartbeat(ctx, parse(schemas.readingBeatSchema, data)));
  });

export const readingSummaryFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { readingSummary } = await import("../../server/services/reading.server");
  return apiRun((ctx) => readingSummary(ctx));
});

// ── Withdrawals ─────────────────────────────────────────────────────────────

export const createWithdrawalFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      method: "bank" | "usdt";
      bankId?: string;
      accountNumber?: string;
      accountName?: string;
      amountEtb?: number;
      binanceUid?: string;
      amountUsdt?: number;
      idempotencyKey: string;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { createWithdrawal } = await import("../../server/services/withdrawals.server");
    return apiRun(async (ctx) => createWithdrawal(ctx, parse(schemas.withdrawalSchema, data)));
  });

export const myWithdrawalsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { myWithdrawals } = await import("../../server/services/withdrawals.server");
  return apiRun((ctx) => myWithdrawals(ctx));
});

/** Public: the latest real payouts with no names or account numbers. */
export const recentPayoutsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { recentPayouts } = await import("../../server/services/withdrawals.server");
  return apiRun(() => recentPayouts());
});

export const adminListWithdrawalsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { adminListWithdrawals } = await import("../../server/services/withdrawals.server");
  return apiRun((ctx) => adminListWithdrawals(ctx));
});

export const adminSetWithdrawalStatusFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      ids: string[];
      status: "approved" | "paid" | "rejected";
      note?: string | null;
      transactionReference?: string | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminSetWithdrawalStatus } = await import("../../server/services/withdrawals.server");
    const assertPayments = await paymentsOnly();
    return apiRun(async (ctx) => {
      assertPayments(ctx);
      return adminSetWithdrawalStatus(ctx, parse(schemas.withdrawalStatusSchema, data));
    });
  });

// ── USDT rate (the service checks who is asking) ────────────────────────────

export const getUsdtRateFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { getUsdtRate } = await import("../../server/services/usdt-rate.server");
  return apiRun((ctx) => getUsdtRate(ctx));
});

export const setUsdtRateFn = createServerFn({ method: "POST" })
  .validator(input<{ rate: number; expected: number }>())
  .handler(async ({ data }) => {
    const { apiRun } = await mods();
    const { setUsdtRate } = await import("../../server/services/usdt-rate.server");
    return apiRun((ctx) => setUsdtRate(ctx, data));
  });

// ── Redemptions and certificates ────────────────────────────────────────────

export const redeemFn = createServerFn({ method: "POST" })
  .validator(input<{ kind: "reward" | "frame"; itemId: string; label?: string; key: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { redeem } = await import("../../server/services/redemptions.server");
    return apiRun(async (ctx) => redeem(ctx, parse(schemas.redeemSchema, data)));
  });

export const myRedemptionsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { myRedemptions } = await import("../../server/services/redemptions.server");
  return apiRun((ctx) => myRedemptions(ctx));
});

export const adminListRedemptionsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { adminListRedemptions } = await import("../../server/services/redemptions.server");
  return apiRun((ctx) => adminListRedemptions(ctx));
});

export const claimCertificateFn = createServerFn({ method: "POST" })
  .validator(input<{ certificateId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { claimCertificate } = await import("../../server/services/certificates.server");
    return apiRun(async (ctx) => claimCertificate(ctx, parse(schemas.certificateSchema, data)));
  });

export const myStudyMetricsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { myStudyMetrics } = await import("../../server/services/certificates.server");
  return apiRun((ctx) => myStudyMetrics(ctx));
});

export const myCertificatesFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { myCertificates } = await import("../../server/services/certificates.server");
  return apiRun((ctx) => myCertificates(ctx));
});

// ── Referrals ───────────────────────────────────────────────────────────────

export const myReferralsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { myReferrals } = await import("../../server/services/referrals.server");
  return apiRun((ctx) => myReferrals(ctx));
});

export const referralBoardFn = createServerFn({ method: "POST" })
  .validator(input<{ period: "week" | "month" | "all" }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { referralBoard } = await import("../../server/services/referrals.server");
    return apiRun(async (ctx) => referralBoard(ctx, parse(schemas.referralBoardSchema, data)));
  });

export const adminListReferralsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { adminListReferrals } = await import("../../server/services/referrals.server");
  return apiRun((ctx) => adminListReferrals(ctx));
});

export const adminSetReferralCountedFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string; counted: boolean }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminSetReferralCounted } = await import("../../server/services/referrals.server");
    const assertStaff = await staffOnly();
    return apiRun(async (ctx) => {
      assertStaff(ctx);
      return adminSetReferralCounted(ctx, parse(schemas.referralCountSchema, data));
    });
  });

export const adminSetReferralNoteFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string; note?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminSetReferralNote } = await import("../../server/services/referrals.server");
    const assertStaff = await staffOnly();
    return apiRun(async (ctx) => {
      assertStaff(ctx);
      return adminSetReferralNote(ctx, parse(schemas.referralNoteSchema, data));
    });
  });

// ── XP administration ───────────────────────────────────────────────────────

export const adminAdjustXpFn = createServerFn({ method: "POST" })
  .validator(input<{ userId: string; delta: number; reason: string; key: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, schemas } = await mods();
    const { adminAdjustXp } = await import("../../server/services/wallet.server");
    const assertStaff = await staffOnly();
    return apiRun(async (ctx) => {
      assertStaff(ctx);
      return adminAdjustXp(ctx, parse(schemas.adjustXpSchema, data));
    });
  });

export const adminListXpAdjustmentsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { adminListXpAdjustments } = await import("../../server/services/wallet.server");
  return apiRun((ctx) => adminListXpAdjustments(ctx));
});

export const adminListBalancesFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun } = await mods();
  const { adminListBalances } = await import("../../server/services/wallet.server");
  return apiRun((ctx) => adminListBalances(ctx));
});
