/**
 * Theme server functions. Reading the current theme is public; everything else needs the
 * `theme.manage` permission, enforced in the service.
 */
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";

import { USER_THEME_COOKIE, type ScheduleRule } from "../theme/types";
import { input } from "./client";

const mods = async () => ({
  ...(await import("../../server/api/wrap.server")),
  themes: await import("../../server/services/themes.server"),
  schemas: await import("../theme/schemas"),
});

export const getPublicThemeFn = createServerFn({ method: "GET" }).handler(async () => {
  const { apiRun, themes } = await mods();
  return apiRun(async () => themes.getPublicTheme(Date.now(), getCookie(USER_THEME_COOKIE)));
});

export const getThemeStudioFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, themes } = await mods();
  return apiRun(async (ctx) => themes.getThemeStudio(ctx));
});

export const activateThemeFn = createServerFn({ method: "POST" })
  .validator(input<{ slug: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, themes, schemas } = await mods();
    return apiRun(async (ctx) =>
      themes.activateTheme(ctx, parse(schemas.slugRefSchema, data).slug),
    );
  });

export const resetPlatformThemeFn = createServerFn({ method: "POST" }).handler(async () => {
  const { apiRun, themes } = await mods();
  return apiRun(async (ctx) => themes.resetToDefault(ctx));
});

export const saveThemeFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      slug: string;
      config: Record<string, unknown>;
      name?: string;
      nameAm?: string;
      description?: string;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, themes, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.saveThemeSchema, data);
      await themes.saveTheme(ctx, v);
      return { ok: true as const };
    });
  });

export const resetThemeCustomisationFn = createServerFn({ method: "POST" })
  .validator(input<{ slug: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, themes, schemas } = await mods();
    return apiRun(async (ctx) => {
      await themes.resetThemeCustomisation(ctx, parse(schemas.slugRefSchema, data).slug);
      return { ok: true as const };
    });
  });

export const duplicateThemeFn = createServerFn({ method: "POST" })
  .validator(input<{ slug: string; name: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, themes, schemas } = await mods();
    return apiRun(async (ctx) => {
      const copy = await themes.duplicateTheme(ctx, parse(schemas.duplicateThemeSchema, data));
      return { slug: copy.slug, name: copy.name };
    });
  });

export const deleteThemeFn = createServerFn({ method: "POST" })
  .validator(input<{ slug: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, themes, schemas } = await mods();
    return apiRun(async (ctx) => {
      await themes.deleteTheme(ctx, parse(schemas.slugRefSchema, data).slug);
      return { ok: true as const };
    });
  });

export const setThemeEnabledFn = createServerFn({ method: "POST" })
  .validator(input<{ slug: string; enabled: boolean }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, themes, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.enableThemeSchema, data);
      await themes.setThemeEnabled(ctx, v.slug, v.enabled);
      return { ok: true as const };
    });
  });

export const setThemeOfferedFn = createServerFn({ method: "POST" })
  .validator(input<{ slug: string; offered: boolean }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, themes, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.offerThemeSchema, data);
      await themes.setThemeOffered(ctx, v.slug, v.offered);
      return { ok: true as const };
    });
  });

export const setScheduleOverridesFn = createServerFn({ method: "POST" })
  .validator(input<{ scheduleOverrides: boolean }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, themes, schemas } = await mods();
    return apiRun(async (ctx) => {
      const v = parse(schemas.scheduleOverrideSchema, data);
      await themes.setScheduleOverrides(ctx, v.scheduleOverrides);
      return { ok: true as const };
    });
  });

export const saveScheduleFn = createServerFn({ method: "POST" })
  .validator(
    input<{
      id?: string | null;
      themeSlug: string;
      title: string;
      rule: ScheduleRule;
      timezone: string;
      priority: number;
      enabled: boolean;
    }>(),
  )
  .handler(async ({ data }) => {
    const { apiRun, parse, themes, schemas } = await mods();
    return apiRun(async (ctx) => {
      const saved = await themes.saveSchedule(ctx, parse(schemas.scheduleSchema, data));
      return { id: saved.id };
    });
  });

export const deleteScheduleFn = createServerFn({ method: "POST" })
  .validator(input<{ id: string }>())
  .handler(async ({ data }) => {
    const { apiRun, parse, themes, schemas } = await mods();
    return apiRun(async (ctx) => {
      await themes.deleteSchedule(ctx, parse(schemas.scheduleRefSchema, data).id);
      return { ok: true as const };
    });
  });
