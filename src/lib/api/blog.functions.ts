/**
 * Blog as server functions: public reads (home, lists, article, taxonomy), view counting, and the
 * authoring / review workflow. Every call returns an `ApiResult` envelope — wrap in `unwrap()`.
 * Who may do what is decided by the service layer; the checks here only reject the anonymous.
 */
import { createServerFn } from "@tanstack/react-start";

import type { ArticleInputDto } from "../platform/types";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  ctxMod: await import("../../server/auth/ctx.server"),
  blog: await import("../../server/services/blog.server"),
  articles: await import("../../server/services/articles.server"),
  schemas: await import("../platform/schemas"),
});

// ── Public reads ────────────────────────────────────────────────────────────

export const getBlogHomeFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, blog } = await mods();
  return apiRun(async () => blog.getBlogHome());
});

export const listArticlesFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      category?: string;
      tag?: string;
      author?: string;
      kind?: string;
      q?: string;
      sort?: "latest" | "oldest" | "popular";
      page?: number;
      pageSize?: number;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, blog, schemas } = await mods();
    return apiRun(async () => blog.listArticles(parse(schemas.articleListSchema, data ?? {})));
  });

/** Categories, popular tags and authors for filter bars / the footer. */
export const getBlogTaxonomyFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, blog } = await mods();
  return apiRun(async () => ({
    categories: await blog.listCategories(),
    tags: await blog.listTags(30),
    authors: await blog.listAuthors(),
  }));
});

export const getCategoryFn = createServerFn({ method: "POST" })
  .validator(input<{ slug: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, blog, schemas } = await mods();
    return apiRun(async () => blog.getCategory(parse(schemas.slugSchema, data).slug));
  });

export const getTagFn = createServerFn({ method: "POST" })
  .validator(input<{ slug: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, blog, schemas } = await mods();
    return apiRun(async () => blog.getTag(parse(schemas.slugSchema, data).slug));
  });

export const getAuthorFn = createServerFn({ method: "POST" })
  .validator(input<{ slug: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, blog, schemas } = await mods();
    return apiRun(async () => blog.getAuthor(parse(schemas.slugSchema, data).slug));
  });

/** One article (or the redirect for a renamed one). Drafts are only returned to their writer / editors. */
export const getArticleFn = createServerFn({ method: "POST" })
  .validator(input<{ slug: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, blog, schemas } = await mods();
    return apiRun(async (ctx) => blog.getArticle(ctx, parse(schemas.slugSchema, data).slug));
  });

/** Fire-and-forget read counter (once per visitor per 30 min; crawlers ignored). */
export const recordArticleViewFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      articleId: string;
      visitor?: string | null;
      referrer?: string | null;
      lang?: string | null;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, blog, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.articleViewSchema, data);
      return blog.recordArticleView(ctx, v.articleId, {
        visitor: v.visitor,
        referrer: v.referrer,
        lang: v.lang,
      });
    });
  });

// ── Authoring ───────────────────────────────────────────────────────────────

export const saveArticleFn = createServerFn({ method: "POST" })
  .validator(input<ArticleInputDto>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, articles, schemas } = await mods();
    return apiRun(async (ctx) =>
      articles.saveArticle(
        ctx,
        ctxMod.requireUser(ctx),
        parse(schemas.articleInputSchema, data) as ArticleInputDto,
      ),
    );
  });

export const getArticleForEditFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, articles, schemas } = await mods();
    return apiRun(async (ctx) =>
      articles.getArticleForEdit(ctxMod.requireUser(ctx), parse(schemas.idSchema, data).id),
    );
  });

export const listAdminArticlesFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      status?: string;
      kind?: string;
      q?: string;
      categoryId?: string;
      trash?: boolean;
      mine?: boolean;
      page?: number;
      pageSize?: number;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, articles, schemas } = await mods();
    return apiRun(async (ctx) =>
      articles.listAdminArticles(
        ctxMod.requireUser(ctx),
        parse(schemas.adminArticleListSchema, data ?? {}),
      ),
    );
  });

export const reviewArticleFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string; decision: "approve" | "reject"; note?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, articles, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.reviewDecisionSchema, data);
      return articles.reviewArticle(ctx, ctxMod.requireUser(ctx), v.id, v.decision, v.note);
    });
  });

export const reviewArticleEditFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string; decision: "approve" | "reject"; note?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, articles, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.reviewDecisionSchema, data);
      return articles.reviewArticleEdit(ctx, ctxMod.requireUser(ctx), v.id, v.decision, v.note);
    });
  });

export const deleteArticleFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, articles, schemas } = await mods();
    return apiRun(async (ctx) => {
      await articles.deleteArticle(ctx, ctxMod.requireUser(ctx), parse(schemas.idSchema, data).id);
      return { ok: true as const };
    });
  });

export const restoreArticleFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, articles, schemas } = await mods();
    return apiRun(async (ctx) => {
      await articles.restoreArticle(ctx, ctxMod.requireUser(ctx), parse(schemas.idSchema, data).id);
      return { ok: true as const };
    });
  });

export const setFeaturedFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string; featured: boolean }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, articles, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.featuredSchema, data);
      await articles.setFeatured(ctx, ctxMod.requireUser(ctx), v.id, v.featured);
      return { ok: true as const };
    });
  });

export const listRevisionsFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, articles, schemas } = await mods();
    return apiRun(async (ctx) =>
      articles.listRevisions(ctxMod.requireUser(ctx), parse(schemas.idSchema, data).id),
    );
  });

export const restoreRevisionFn = createServerFn({ method: "POST" })
  .validator(input<{ articleId: string; revisionId: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, articles, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.revisionRestoreSchema, data);
      return articles.restoreRevision(ctx, ctxMod.requireUser(ctx), v.articleId, v.revisionId);
    });
  });
