/**
 * The editable public copy (homepage text, announcement, reviews, FAQ). One document with a
 * revision number, so a save made from an out-of-date screen is refused instead of overwriting.
 */
import { ApiError } from "../../lib/platform/constants";
import { siteContentSchema } from "../../lib/platform/site-content-schema";
import { normalizeSiteContent, type SiteContent } from "../../lib/site-content-store";
import { requirePerm, type Ctx } from "../auth/ctx.server";
import { q1 } from "../db/client.server";
import { audit } from "./audit.server";
import { cached, invalidateCache } from "./cache.server";

const KEY = "home.content";
const CACHE_KEY = "site:home-content";

export type StoredSiteContent = { content: SiteContent; revision: number };

export async function getSiteContent(): Promise<StoredSiteContent> {
  return cached(CACHE_KEY, 60_000, async () => {
    const row = await q1<{ value: { content?: Partial<SiteContent>; revision?: number } }>(
      `select value from site_settings where key = $1`,
      [KEY],
    );
    return {
      content: normalizeSiteContent(row?.value?.content),
      revision: row?.value?.revision ?? 0,
    };
  });
}

export async function saveSiteContent(
  ctx: Ctx,
  content: unknown,
  baseRevision: number,
): Promise<{ revision: number }> {
  const user = requirePerm(ctx, "academics.manage");
  const parsed = siteContentSchema.safeParse(content);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new ApiError(400, "invalid_content", `${issue.path.join(".")}: ${issue.message}`);
  }
  const revision = baseRevision + 1;
  // Atomic: the row only changes if nobody saved since this editor loaded it.
  const saved = await q1(
    `insert into site_settings (key, value, updated_by, updated_at)
     select $1, $2::jsonb, $3, now() where $4::int = 0
        or exists (select 1 from site_settings where key = $1)
     on conflict (key) do update
       set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()
       where coalesce((site_settings.value->>'revision')::int, 0) = $4::int
     returning key`,
    [KEY, JSON.stringify({ content: parsed.data, revision }), user.id, baseRevision],
  );
  if (!saved)
    throw new ApiError(
      409,
      "stale_content",
      "Someone else saved while you were editing. Save again to replace theirs, or Discard.",
    );
  invalidateCache(CACHE_KEY);
  await audit(ctx, "content.update", { type: "setting", id: KEY }, `revision ${revision}`);
  return { revision };
}
