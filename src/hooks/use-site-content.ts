import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { errorMessage, unwrap } from "@/lib/api/client";
import { getSiteContentFn, saveSiteContentFn } from "@/lib/api/content.functions";
import { createDraftStore } from "@/lib/draft-store";
import {
  DEFAULT_SITE_CONTENT,
  normalizeSiteContent,
  type CohortEntry,
  type FaqEntry,
  type SiteContent,
  type TestimonialEntry,
} from "@/lib/site-content-store";

export const SITE_CONTENT_KEY = ["s2e", "site-content"] as const;
type Stored = { content: SiteContent; revision: number };

// Edits wait here until the administrator presses Save. `base` is the published revision they
// started from, so a save can't silently replace someone else's.
const drafts = createDraftStore<{ content: SiteContent; base: number }>();
// Editing happens only in the browser, where there is one query client.
let client: QueryClient | null = null;

const published = () => client?.getQueryData<Stored>(SITE_CONTENT_KEY);

function readSiteContent(): SiteContent {
  return drafts.get()?.content ?? published()?.content ?? DEFAULT_SITE_CONTENT;
}

function writeSiteContent(content: SiteContent) {
  const live = published();
  // Typing a value back to what is published leaves nothing to save.
  if (JSON.stringify(content) === JSON.stringify(live?.content)) drafts.set(null);
  else drafts.set({ content, base: drafts.get()?.base ?? live?.revision ?? 0 });
}

function nextEntryId(prefix: string, items: { id: string }[]) {
  const nums = items
    .map((f) => parseInt(f.id.replace(/\D/g, ""), 10))
    .filter((n) => !Number.isNaN(n));
  return `${prefix}-${(nums.length ? Math.max(...nums) : 0) + 1}`;
}

/**
 * Public-facing site copy (hero, trust strip, announcement banner, cohorts,
 * payout stat, explainer steps, exit-exam CTA, testimonials, FAQ, closing CTA)
 * that admins can edit without touching code.
 */
export function useSiteContent({ editing = false }: { editing?: boolean } = {}) {
  const draft = drafts.use();
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  if (typeof window !== "undefined") client = queryClient;
  // The root loader already fetched it, so the server renders the published text.
  const initial = useRouterState({
    select: (s) => (s.matches[0]?.loaderData as { content?: Stored } | undefined)?.content,
  });
  const query = useQuery({
    queryKey: SITE_CONTENT_KEY,
    queryFn: async (): Promise<Stored> => unwrap(getSiteContentFn()),
    initialData: initial,
    staleTime: 30_000,
  });
  // Public pages always show what is published; only the editor sees the draft.
  const content = (editing ? draft?.content : null) ?? query.data?.content ?? DEFAULT_SITE_CONTENT;
  const revision = query.data?.revision ?? 0;

  const discard = useCallback(() => drafts.set(null), []);

  /** Publish the draft. Returns whether it worked; a failed save keeps the draft. */
  const save = useCallback(async () => {
    const sent = drafts.get();
    if (!sent) return true;
    setSaving(true);
    try {
      const { revision: next } = await unwrap(
        saveSiteContentFn({ data: { content: sent.content, baseRevision: sent.base } }),
      );
      queryClient.setQueryData<Stored>(SITE_CONTENT_KEY, { content: sent.content, revision: next });
      const now = drafts.get();
      // Anything typed while saving stays as a new draft on top of what was just published.
      drafts.set(now && now.content !== sent.content ? { content: now.content, base: next } : null);
      return true;
    } catch (e) {
      toast.error("Not saved", { description: errorMessage(e) });
      // After a clash, load the other version; saving again then replaces it on purpose.
      await queryClient.refetchQueries({ queryKey: SITE_CONTENT_KEY });
      const now = drafts.get();
      if (now) drafts.set({ ...now, base: published()?.revision ?? now.base });
      return false;
    } finally {
      setSaving(false);
    }
  }, [queryClient]);

  const updateHero = useCallback((patch: Partial<SiteContent["hero"]>) => {
    const current = readSiteContent();
    writeSiteContent({ ...current, hero: { ...current.hero, ...patch } });
  }, []);

  const updateTrustStripItem = useCallback((index: 0 | 1 | 2, value: string) => {
    const current = readSiteContent();
    const next = [...current.trustStrip] as [string, string, string];
    next[index] = value;
    writeSiteContent({ ...current, trustStrip: next });
  }, []);

  const updateAnnouncement = useCallback((patch: Partial<SiteContent["announcement"]>) => {
    const current = readSiteContent();
    writeSiteContent({ ...current, announcement: { ...current.announcement, ...patch } });
  }, []);

  const updateCohorts = useCallback((patch: Partial<Omit<SiteContent["cohorts"], "items">>) => {
    const current = readSiteContent();
    writeSiteContent({ ...current, cohorts: { ...current.cohorts, ...patch } });
  }, []);

  const addCohort = useCallback(() => {
    const current = readSiteContent();
    const entry: CohortEntry = {
      id: nextEntryId("coh", current.cohorts.items),
      name: "New University",
      short: "UNI",
      students: "500",
    };
    writeSiteContent({
      ...current,
      cohorts: { ...current.cohorts, items: [...current.cohorts.items, entry] },
    });
  }, []);

  const updateCohort = useCallback((id: string, patch: Partial<Omit<CohortEntry, "id">>) => {
    const current = readSiteContent();
    writeSiteContent({
      ...current,
      cohorts: {
        ...current.cohorts,
        items: current.cohorts.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      },
    });
  }, []);

  const deleteCohort = useCallback((id: string) => {
    const current = readSiteContent();
    writeSiteContent({
      ...current,
      cohorts: {
        ...current.cohorts,
        items: current.cohorts.items.filter((item) => item.id !== id),
      },
    });
  }, []);

  const updateTestimonialsMeta = useCallback(
    (patch: Partial<Omit<SiteContent["testimonials"], "items">>) => {
      const current = readSiteContent();
      writeSiteContent({ ...current, testimonials: { ...current.testimonials, ...patch } });
    },
    [],
  );

  const addTestimonial = useCallback(() => {
    const current = readSiteContent();
    const entry: TestimonialEntry = {
      id: nextEntryId("rev", current.testimonials.items),
      quote: "Add a real, consented student quote here.",
      author: "Student Name",
      university: "Addis Ababa University",
      department: "Freshman Program",
      rating: 5,
    };
    writeSiteContent({
      ...current,
      testimonials: {
        ...current.testimonials,
        items: [...current.testimonials.items, entry],
      },
    });
  }, []);

  const updateTestimonial = useCallback(
    (id: string, patch: Partial<Omit<TestimonialEntry, "id">>) => {
      const current = readSiteContent();
      writeSiteContent({
        ...current,
        testimonials: {
          ...current.testimonials,
          items: current.testimonials.items.map((item) =>
            item.id === id
              ? {
                  ...item,
                  ...patch,
                  rating:
                    patch.rating !== undefined
                      ? Math.min(5, Math.max(1, Math.round(Number(patch.rating) || 5)))
                      : item.rating,
                }
              : item,
          ),
        },
      });
    },
    [],
  );

  const deleteTestimonial = useCallback((id: string) => {
    const current = readSiteContent();
    writeSiteContent({
      ...current,
      testimonials: {
        ...current.testimonials,
        items: current.testimonials.items.filter((item) => item.id !== id),
      },
    });
  }, []);

  const updateExitExamHighlight = useCallback((index: 0 | 1 | 2 | 3, value: string) => {
    const current = readSiteContent();
    const highlights = [...current.exitExam.highlights] as [string, string, string, string];
    highlights[index] = value;
    writeSiteContent({ ...current, exitExam: { ...current.exitExam, highlights } });
  }, []);

  const addFaq = useCallback(() => {
    const current = readSiteContent();
    const entry: FaqEntry = {
      id: nextEntryId("faq", current.faqs),
      q: "New question",
      a: "New answer",
    };
    writeSiteContent({ ...current, faqs: [...current.faqs, entry] });
  }, []);

  const updateFaq = useCallback((id: string, patch: Partial<Omit<FaqEntry, "id">>) => {
    const current = readSiteContent();
    writeSiteContent({
      ...current,
      faqs: current.faqs.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    });
  }, []);

  const deleteFaq = useCallback((id: string) => {
    const current = readSiteContent();
    writeSiteContent({ ...current, faqs: current.faqs.filter((f) => f.id !== id) });
  }, []);

  const moveFaq = useCallback((id: string, direction: "up" | "down") => {
    const current = readSiteContent();
    const index = current.faqs.findIndex((f) => f.id === id);
    const swapWith = direction === "up" ? index - 1 : index + 1;
    if (index === -1 || swapWith < 0 || swapWith >= current.faqs.length) return;
    const next = [...current.faqs];
    [next[index], next[swapWith]] = [next[swapWith], next[index]];
    writeSiteContent({ ...current, faqs: next });
  }, []);

  const resetToDefaults = useCallback(() => {
    writeSiteContent(DEFAULT_SITE_CONTENT);
  }, []);

  const updateSection = useCallback(
    <K extends "payoutStat" | "exitExam" | "finalCta" | "faqSection">(
      key: K,
      patch: Partial<SiteContent[K]>,
    ) => {
      const current = readSiteContent();
      writeSiteContent({ ...current, [key]: { ...current[key], ...patch } });
    },
    [],
  );

  const updateHowItWorks = useCallback((patch: { title?: string; subtitle?: string }) => {
    const current = readSiteContent();
    writeSiteContent({ ...current, howItWorks: { ...current.howItWorks, ...patch } });
  }, []);

  const updateHowStep = useCallback(
    (index: 0 | 1 | 2, patch: Partial<SiteContent["howItWorks"]["steps"][number]>) => {
      const current = readSiteContent();
      const steps = [...current.howItWorks.steps] as SiteContent["howItWorks"]["steps"];
      steps[index] = { ...steps[index], ...patch };
      writeSiteContent({ ...current, howItWorks: { ...current.howItWorks, steps } });
    },
    [],
  );

  /** Replace everything from an exported JSON backup (validated against defaults). */
  const importContent = useCallback((raw: unknown) => {
    writeSiteContent(normalizeSiteContent(raw as Partial<SiteContent>));
  }, []);

  const replaceContent = useCallback((next: SiteContent) => writeSiteContent(next), []);

  return {
    content,
    revision,
    dirty: !!draft,
    saving,
    save,
    discard,
    replaceContent,
    updateHero,
    updateTrustStripItem,
    updateAnnouncement,
    updateCohorts,
    addCohort,
    updateCohort,
    deleteCohort,
    updateTestimonialsMeta,
    addTestimonial,
    updateTestimonial,
    deleteTestimonial,
    updateExitExamHighlight,
    updateSection,
    updateHowItWorks,
    updateHowStep,
    importContent,
    addFaq,
    updateFaq,
    deleteFaq,
    moveFaq,
    resetToDefaults,
  };
}
