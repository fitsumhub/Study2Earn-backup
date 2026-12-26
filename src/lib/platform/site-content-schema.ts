/** What the server accepts as public site content: every field present, bounded and safe. */
import { z } from "zod";

import { safeUrl } from "./text";

const line = z.string().max(200);
const para = z.string().max(1500);
const id = z.string().min(1).max(40);
const link = z
  .string()
  .max(300)
  .refine((v) => v === "" || !!safeUrl(v), "Use a full https:// address or a /path.");
const step = z.object({ title: line, description: para }).strict();

export const siteContentSchema = z
  .object({
    hero: z
      .object({
        eyebrow: line,
        eyebrowFlash: line,
        headline: line,
        headlineAccent: line,
        amharic: line,
        amharicCaption: line,
        description: para,
        primaryCta: line,
        secondaryCta: line,
        tertiaryCta: line,
        tertiaryBadge: line,
      })
      .strict(),
    trustStrip: z.tuple([line, line, line]),
    announcement: z
      .object({ enabled: z.boolean(), message: line, linkLabel: line, linkUrl: link })
      .strict(),
    cohorts: z
      .object({
        enabled: z.boolean(),
        title: line,
        items: z.array(z.object({ id, name: line, short: line, students: line }).strict()).max(40),
      })
      .strict(),
    payoutStat: z.object({ label: line, value: line, badge: line, sub: line }).strict(),
    howItWorks: z
      .object({ title: line, subtitle: para, steps: z.tuple([step, step, step]) })
      .strict(),
    exitExam: z
      .object({
        headline: line,
        description: para,
        primaryLabel: line,
        secondaryLabel: line,
        highlights: z.tuple([line, line, line, line]),
      })
      .strict(),
    testimonials: z
      .object({
        badge: line,
        title: line,
        subtitle: para,
        cardBadge: line,
        items: z
          .array(
            z
              .object({
                id,
                quote: para,
                author: line,
                university: line,
                department: line,
                rating: z.number().int().min(1).max(5),
              })
              .strict(),
          )
          .max(30),
      })
      .strict(),
    faqSection: z.object({ title: line, subtitle: para }).strict(),
    faqs: z.array(z.object({ id, q: line, a: para }).strict()).max(60),
    finalCta: z
      .object({
        badge: line,
        headline: line,
        description: para,
        primaryLabel: line,
        secondaryLabel: line,
      })
      .strict(),
  })
  .strict();
