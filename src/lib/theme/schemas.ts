/** Zod schemas for theme requests (the server is the real gate; the UI reuses them). */
import { z } from "zod";

import { RECURRENCES } from "./types";

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Theme ids use lower-case letters, numbers and hyphens.");

/** Values are checked field by field by `mergeConfig`; here we only bound size and shape. */
export const overridesSchema = z
  .record(z.string(), z.unknown())
  .refine((v) => JSON.stringify(v).length <= 8000, "That customisation is too large.");

export const saveThemeSchema = z.object({
  slug: slugSchema,
  config: overridesSchema,
  name: z.string().trim().min(2, "Give the theme a name.").max(60).optional(),
  nameAm: z.string().trim().max(60).optional(),
  description: z.string().trim().max(240).optional(),
});

export const duplicateThemeSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(2, "Give the copy a name.").max(60),
});

export const slugRefSchema = z.object({ slug: slugSchema });
export const enableThemeSchema = z.object({ slug: slugSchema, enabled: z.boolean() });
export const offerThemeSchema = z.object({ slug: slugSchema, offered: z.boolean() });
export const scheduleOverrideSchema = z.object({ scheduleOverrides: z.boolean() });

const ruleSchema = z.object({
  recurrence: z.enum(RECURRENCES),
  startsAt: z.string().max(20).optional(),
  endsAt: z.string().max(20).optional(),
  month: z.number().int().min(1).max(13).optional(),
  day: z.number().int().min(1).max(31).optional(),
  offsetDays: z.number().int().min(-90).max(90).optional(),
  durationDays: z.number().int().min(1).max(120).optional(),
  adjustDays: z.number().int().min(-5).max(5).optional(),
});

export const scheduleSchema = z.object({
  id: z.string().uuid().nullish(),
  themeSlug: slugSchema,
  title: z.string().trim().min(2, "Name this schedule.").max(80),
  rule: ruleSchema,
  timezone: z.string().trim().min(1).max(60),
  priority: z.number().int().min(1, "Priority is 1 to 100.").max(100, "Priority is 1 to 100."),
  enabled: z.boolean(),
});

export const scheduleRefSchema = z.object({ id: z.string().uuid() });
export const historySchema = z.object({ limit: z.number().int().min(1).max(200).optional() });
