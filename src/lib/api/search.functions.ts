/** Unified search, live suggestions and the member's search history. */
import { createServerFn } from "@tanstack/react-start";

import type { SearchEntity } from "../platform/types";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  ctxMod: await import("../../server/auth/ctx.server"),
  search: await import("../../server/services/search.server"),
  schemas: await import("../platform/schemas"),
});

export type SearchQuery = {
  q: string;
  type?: SearchEntity | "topic" | "all";
  sort?: "relevance" | "newest";
  page?: number;
  pageSize?: number;
  university?: string;
  department?: string;
  course?: string;
  year?: number;
  examType?: string;
  answers?: boolean;
  category?: string;
  kind?: string;
  tag?: string;
  author?: string;
};

export const searchFn = createServerFn({ method: "POST" })
  .validator(input<SearchQuery>())
  .handler(async ({ data }) => {
    const { apiRun, parse, search, schemas } = await mods();
    return apiRun(async (ctx) => search.search(ctx, parse(schemas.searchSchema, data)));
  });

/** Typeahead: matches for what's being typed + the member's recent searches (+ entry points when empty). */
export const suggestFn = createServerFn({ method: "POST" })
  .validator(input<{ q: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, search, schemas } = await mods();
    return apiRun(async (ctx) => search.suggest(ctx, parse(schemas.suggestSchema, data).q));
  });

export const clearSearchHistoryFn = createServerFn({ method: "POST" })
  .validator(input<{ query?: string | null }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, ctxMod, search, schemas } = await mods();
    return apiRun(async (ctx) => {
      await search.clearSearchHistory(
        ctxMod.requireUser(ctx).id,
        parse(schemas.searchHistoryClearSchema, data ?? {}).query ?? null,
      );
      return { ok: true as const };
    });
  });
