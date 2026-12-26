/** The signed-in student's hub: notifications, saved items, history, downloads and contributions. */
import { createServerFn } from "@tanstack/react-start";

import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  ctxMod: await import("../../server/auth/ctx.server"),
  hub: await import("../../server/services/hub.server"),
  notif: await import("../../server/services/notifications.server"),
  exams: await import("../../server/services/exams.server"),
  articles: await import("../../server/services/articles.server"),
  search: await import("../../server/services/search.server"),
  schemas: await import("../platform/schemas"),
});

export const getHubSummaryFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod, hub } = await mods();
  return apiRun(async (ctx) => hub.getHubSummary(ctxMod.requireUser(ctx)));
});

/** Cheap poll for the header bell. Returns 0 for anonymous visitors instead of an error. */
export const getUnreadCountFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, notif } = await mods();
  return apiRun(async (ctx) => ({ unread: ctx.user ? await notif.unreadCount(ctx.user.id) : 0 }));
});

export const listNotificationsFn = createServerFn({ method: "POST" })
  .validator(input<{ page?: number; pageSize?: number; unreadOnly?: boolean }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, notif, schemas } = await mods();
    return apiRun(async (ctx) =>
      notif.listNotifications(
        ctxMod.requireUser(ctx),
        parse(schemas.notificationListSchema, data ?? {}),
      ),
    );
  });

export const markNotificationsReadFn = createServerFn({ method: "POST" })
  .validator(input<{ ids: string[] | "all" }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, notif, schemas } = await mods();
    return apiRun(async (ctx) => ({
      unread: await notif.markRead(
        ctxMod.requireUser(ctx),
        parse(schemas.notificationReadSchema, data).ids,
      ),
    }));
  });

export const listBookmarksFn = createServerFn({ method: "POST" })
  .validator(input<{ type?: "article" | "exam" | "all"; page?: number; pageSize?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, hub, schemas } = await mods();
    return apiRun(async (ctx) =>
      hub.listBookmarks(ctxMod.requireUser(ctx), parse(schemas.bookmarkListSchema, data ?? {})),
    );
  });

export const listReadingHistoryFn = createServerFn({ method: "POST" })
  .validator(input<{ limit?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, ctxMod, hub } = await mods();
    return apiRun(async (ctx) =>
      hub.listReadingHistory(ctxMod.requireUser(ctx), { limit: data?.limit }),
    );
  });

export const clearReadingHistoryFn = createServerFn({ method: "POST" })
  .validator(input<{ type?: "article" | "exam" | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, hub, schemas } = await mods();
    return apiRun(async (ctx) => {
      await hub.clearReadingHistory(
        ctxMod.requireUser(ctx),
        parse(schemas.historyClearSchema, data ?? {}).type ?? null,
      );
      return { ok: true as const };
    });
  });

export const listDownloadsFn = createServerFn({ method: "POST" })
  .validator(input<{ page?: number; pageSize?: number }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, exams, schemas } = await mods();
    return apiRun(async (ctx) =>
      exams.listDownloadHistory(ctxMod.requireUser(ctx), parse(schemas.pagedSchema, data ?? {})),
    );
  });

/** Everything this member has written or submitted, with review status. */
export const listContributionsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod, exams, articles } = await mods();
  return apiRun(async (ctx) => {
    const user = ctxMod.requireUser(ctx);
    const canWrite = ctxMod.can(user, "article.write") || ctxMod.can(user, "article.submit");
    return {
      articles: canWrite ? (await articles.listAdminArticles(user, { pageSize: 100 })).items : [],
      exams: await exams.listMyExams(user),
    };
  });
});

export const getSearchHistoryFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, ctxMod, search } = await mods();
  return apiRun(async (ctx) => search.listSearchHistory(ctxMod.requireUser(ctx).id, 12));
});
