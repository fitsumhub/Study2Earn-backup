import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, ImagePlus, Loader2, Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { deletePromotionFn, getPublicSiteConfigFn, listPromotionsFn, savePromotionFn } from "@/lib/api/cms.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { uploadFile } from "@/lib/api/upload-client";
import { LIMITS, PROMO_KINDS, PROMO_PLACEMENTS, PROMO_PLACEMENT_LABELS, roleCan, type PromoKind, type PromoPlacement } from "@/lib/platform/constants";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CmsPageHeader, NoAccess, Panel } from "@/components/cms/cms-shell";
import { ConfirmAction, EmptyRow, Field, NativeSelect, Pill, STATUS_TONE, Toggle, fmtDateTime, fromLocalInput, toLocalInput } from "@/components/cms/cms-ui";
import { PromoCard } from "@/components/platform/promo-slot";
import { AppLink, ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

export const Route = createFileRoute("/cms/promotions")({
  head: () => ({ meta: [{ title: "Promotions | Study2Earn Studio" }] }),
  component: PromotionsPage,
});

/** Places that are rendered on public pages (the past-papers sidebar has no slot yet). */
const SHOWN_PLACEMENTS = PROMO_PLACEMENTS.filter((p) => p !== "exams_sidebar");

type Row = Awaited<ReturnType<typeof loadPromos>>[number];
const loadPromos = async () => unwrap(listPromotionsFn({ data: {} }));
const PROMO_KEY = ["platform", "cms", "promotions"] as const;

const KIND_LABEL: Record<PromoKind, { label: string; help: string }> = {
  house: { label: "Our own", help: "Point students to something on Study2Earn — a mock exam, the AI tutor, a new course." },
  sponsored: { label: "Sponsored", help: "A paid placement for a partner. Always labelled “Sponsored” with the sponsor's name." },
  adsense: { label: "Google AdSense", help: "Shows an AdSense ad unit. Needs your publisher ID under SEO & analytics." },
};
const STATE_LABEL = { live: "Live", scheduled: "Scheduled", ended: "Ended", off: "Off" } as const;

function PromotionsPage() {
  const { user } = usePlatformSession();
  const qc = useQueryClient();
  const allowed = !!user && roleCan(user.role, "promo.manage");
  const list = useQuery({ queryKey: PROMO_KEY, queryFn: loadPromos, enabled: allowed });
  const site = useQuery({ queryKey: ["platform", "site-config"], queryFn: async () => unwrap(getPublicSiteConfigFn()), enabled: allowed, staleTime: 30_000 });
  const [editing, setEditing] = useState<{ row: Row | null; placement?: PromoPlacement } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (!user) return null;
  if (!allowed) return <NoAccess what="promotions" />;

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: PROMO_KEY }), qc.invalidateQueries({ queryKey: ["platform", "promo"] })]);

  const toggle = async (r: Row) => {
    setBusy(r.id);
    try {
      await unwrap(savePromotionFn({ data: { ...inputFrom(r), isActive: !r.isActive } }));
      toast.success(r.isActive ? "Turned off." : "Turned on.");
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const remove = async (r: Row) => {
    setBusy(r.id);
    try {
      await unwrap(deletePromotionFn({ data: { id: r.id } }));
      toast.success("Deleted.");
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const byPlacement = new Map<PromoPlacement, Row[]>(SHOWN_PLACEMENTS.map((p) => [p, []]));
  for (const r of list.data ?? []) byPlacement.get(r.placement)?.push(r);
  const hasPublisher = !!site.data?.adsensePublisherId;

  return (
    <div>
      <CmsPageHeader
        title="Promotions"
        description="Banners and ad units in fixed places on the blog and the past-exam pages. Each place shows its most recently updated live promotion; empty places show nothing."
        actions={
          <Button size="sm" onClick={() => setEditing({ row: null })} className="gap-1.5">
            <Plus className="size-4" /> New promotion
          </Button>
        }
      />

      {site.data && !hasPublisher && (
        <p className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          Google AdSense is not connected. To show AdSense units, add your publisher ID (ca-pub-…) under{" "}
          <AppLink href="/cms/seo" className="font-semibold text-sky-700 hover:underline dark:text-sky-300">
            SEO & analytics
          </AppLink>
          . Your own and sponsored promotions work without it.
        </p>
      )}

      {list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : !list.data ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {SHOWN_PLACEMENTS.map((p) => {
            const rows = byPlacement.get(p) ?? [];
            // Same rule as the public query: newest live one wins; AdSense units need a publisher ID.
            const live = rows.find((r) => r.state === "live" && (r.kind !== "adsense" || hasPublisher));
            return (
              <Panel
                key={p}
                title={PROMO_PLACEMENT_LABELS[p]}
                actions={
                  <Button size="sm" variant="ghost" className="h-8 gap-1 text-xs" onClick={() => setEditing({ row: null, placement: p })}>
                    <Plus className="size-3.5" /> Add
                  </Button>
                }
              >
                {rows.length === 0 ? (
                  <EmptyRow>Nothing here — this place stays empty.</EmptyRow>
                ) : (
                  <ul className="space-y-2">
                    {rows.map((r) => {
                      const ctr = r.impressions ? ((r.clicks / r.impressions) * 100).toFixed(1) : null;
                      const blockedAd = r.state === "live" && r.kind === "adsense" && !hasPublisher;
                      const shadowed = r.state === "live" && !blockedAd && !!live && live.id !== r.id;
                      return (
                        <li key={r.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{r.name}</p>
                              <p className="text-xs text-slate-500">
                                {KIND_LABEL[r.kind].label}
                                {r.sponsorName ? ` · ${r.sponsorName}` : ""}
                                {r.startsAt ? ` · from ${fmtDateTime(r.startsAt)}` : ""}
                                {r.endsAt ? ` · until ${fmtDateTime(r.endsAt)}` : ""}
                              </p>
                            </div>
                            <Pill tone={blockedAd || shadowed ? "amber" : (STATUS_TONE[r.state] ?? "slate")}>{blockedAd ? "Not shown" : shadowed ? "Waiting" : STATE_LABEL[r.state]}</Pill>
                          </div>
                          <p className="mt-2 text-xs tabular-nums text-slate-600 dark:text-slate-400">
                            {r.impressions.toLocaleString()} views · {r.clicks.toLocaleString()} clicks{ctr ? ` · ${ctr}% click rate` : ""}
                            {shadowed && " · another live promotion in this place was updated more recently, so this one is not shown"}
                            {blockedAd && " · not shown until an AdSense publisher ID is set"}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1">
                            <Button size="sm" variant="ghost" className="h-8 gap-1 px-2 text-xs" onClick={() => setEditing({ row: r })}>
                              <Pencil className="size-3.5" /> Edit
                            </Button>
                            <Button size="sm" variant="ghost" className="h-8 px-2 text-xs" disabled={busy === r.id} onClick={() => void toggle(r)}>
                              {busy === r.id ? <Loader2 className="size-3.5 animate-spin" /> : r.isActive ? "Turn off" : "Turn on"}
                            </Button>
                            <ConfirmAction
                              trigger={
                                <Button size="sm" variant="ghost" className="ml-auto h-8 gap-1 px-2 text-xs text-rose-600 hover:text-rose-700" disabled={busy === r.id}>
                                  <Trash2 className="size-3.5" /> Delete
                                </Button>
                              }
                              title={`Delete “${r.name}”?`}
                              description="Its view and click counts are deleted too. Turn it off instead if you may want it back."
                              confirmLabel="Delete"
                              destructive
                              onConfirm={() => remove(r)}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>
            );
          })}
        </div>
      )}

      {editing && <PromoDialog row={editing.row} placement={editing.placement} hasPublisher={hasPublisher} canUpload={roleCan(user.role, "media.manage")} onClose={() => setEditing(null)} onSaved={refresh} />}
    </div>
  );
}

type PromoForm = {
  name: string;
  kind: PromoKind;
  placement: PromoPlacement;
  title: string;
  body: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  sponsorName: string;
  adsenseSlot: string;
  isActive: boolean;
  startsAt: string;
  endsAt: string;
};

function inputFrom(r: Row) {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    placement: r.placement,
    title: r.title,
    body: r.body,
    imageUrl: r.imageUrl,
    ctaLabel: r.ctaLabel,
    ctaUrl: r.ctaUrl,
    sponsorName: r.sponsorName,
    adsenseSlot: r.adsenseSlot,
    isActive: r.isActive,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
  };
}

function PromoDialog({ row, placement, hasPublisher, canUpload, onClose, onSaved }: { row: Row | null; placement?: PromoPlacement; hasPublisher: boolean; canUpload: boolean; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const [f, setF] = useState<PromoForm>(() => ({
    name: row?.name ?? "",
    kind: row?.kind ?? "house",
    placement: row?.placement ?? placement ?? "blog_sidebar",
    title: row?.title ?? "",
    body: row?.body ?? "",
    imageUrl: row?.imageUrl ?? "",
    ctaLabel: row?.ctaLabel ?? "",
    ctaUrl: row?.ctaUrl ?? "",
    sponsorName: row?.sponsorName ?? "",
    adsenseSlot: row?.adsenseSlot ?? "",
    isActive: row?.isActive ?? true,
    startsAt: toLocalInput(row?.startsAt),
    endsAt: toLocalInput(row?.endsAt),
  }));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof PromoForm>(k: K, v: PromoForm[K]) => setF((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      await unwrap(
        savePromotionFn({
          data: {
            id: row?.id ?? null,
            name: f.name.trim(),
            kind: f.kind,
            placement: f.placement,
            title: f.title.trim() || null,
            body: f.body.trim() || null,
            imageUrl: f.imageUrl.trim() || null,
            ctaLabel: f.ctaLabel.trim() || null,
            ctaUrl: f.ctaUrl.trim() || null,
            sponsorName: f.sponsorName.trim() || null,
            adsenseSlot: f.adsenseSlot.trim() || null,
            isActive: f.isActive,
            startsAt: fromLocalInput(f.startsAt),
            endsAt: fromLocalInput(f.endsAt),
          },
        }),
      );
      toast.success(row ? "Saved." : "Promotion created.");
      await onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > LIMITS.imageMaxBytes) return void toast.error("That image is too large.");
    setUploading(true);
    try {
      const up = await uploadFile(file, "media-image", { alt: f.title || f.name || undefined });
      set("imageUrl", up.url);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{row ? "Edit promotion" : "New promotion"}</DialogTitle>
          <DialogDescription>Readers always see paid placements marked as sponsored. Keep it useful to students.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">Type</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {PROMO_KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={f.kind === k}
                  onClick={() => set("kind", k)}
                  className={cn("rounded-xl border p-3 text-left text-sm transition", f.kind === k ? "border-sky-500 bg-sky-50 ring-1 ring-sky-500 dark:bg-sky-950/40" : "border-slate-200 hover:border-slate-300 dark:border-slate-700")}
                >
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Megaphone className="size-4" /> {KIND_LABEL[k].label}
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">{KIND_LABEL[k].help}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Internal name" htmlFor="pr-name" hint="Only the team sees this.">
              <Input id="pr-name" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={120} required placeholder="e.g. Mock exam push — December" />
            </Field>
            <Field label="Where it shows" htmlFor="pr-place">
              <NativeSelect id="pr-place" value={f.placement} onChange={(e) => set("placement", e.target.value as PromoPlacement)}>
                {SHOWN_PLACEMENTS.map((p) => (
                  <option key={p} value={p}>
                    {PROMO_PLACEMENT_LABELS[p]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>

          {f.kind === "adsense" ? (
            <>
              {!hasPublisher && (
                <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> Add your AdSense publisher ID under SEO & analytics before saving an AdSense unit.
                </p>
              )}
              <Field label="Ad slot ID" htmlFor="pr-slot" hint="From AdSense → Ads → By ad unit (the data-ad-slot number).">
                <Input id="pr-slot" inputMode="numeric" value={f.adsenseSlot} onChange={(e) => set("adsenseSlot", e.target.value.replace(/\D/g, ""))} maxLength={20} placeholder="1234567890" />
              </Field>
            </>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-4">
                {f.kind === "sponsored" && (
                  <Field label="Sponsor" htmlFor="pr-sponsor">
                    <Input id="pr-sponsor" value={f.sponsorName} onChange={(e) => set("sponsorName", e.target.value)} maxLength={120} />
                  </Field>
                )}
                <Field label="Headline" htmlFor="pr-title">
                  <Input id="pr-title" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={120} />
                </Field>
                <Field label="Text (optional)" htmlFor="pr-body">
                  <Textarea id="pr-body" rows={2} value={f.body} onChange={(e) => set("body", e.target.value)} maxLength={400} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Button text" htmlFor="pr-cta">
                    <Input id="pr-cta" value={f.ctaLabel} onChange={(e) => set("ctaLabel", e.target.value)} maxLength={40} placeholder="Try it free" />
                  </Field>
                  <Field label="Link" htmlFor="pr-url">
                    <Input id="pr-url" value={f.ctaUrl} onChange={(e) => set("ctaUrl", e.target.value)} placeholder="/exams or https://…" />
                  </Field>
                </div>
                <Field label="Image (optional)" htmlFor="pr-img">
                  <div className="flex gap-2">
                    <Input id="pr-img" value={f.imageUrl} onChange={(e) => set("imageUrl", e.target.value)} placeholder="https://… or upload" />
                    {canUpload && (
                      <label className={cn("inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-input px-3 text-sm font-medium hover:bg-accent", uploading && "pointer-events-none opacity-60")}>
                        {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                        <span className="sr-only">Upload an image</span>
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void pickImage(e.target.files?.[0])} />
                      </label>
                    )}
                  </div>
                </Field>
              </div>
              <div>
                <p className="mb-1.5 text-sm font-semibold">Preview</p>
                <PromoCard preview promo={{ id: row?.id ?? "preview", kind: f.kind, title: f.title || "Your headline", body: f.body || null, imageUrl: f.imageUrl || null, ctaLabel: f.ctaLabel || null, ctaUrl: f.ctaUrl || "#", sponsorName: f.sponsorName || null }} />
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start (optional)" htmlFor="pr-start" hint="Leave empty to start now.">
              <Input id="pr-start" type="datetime-local" value={f.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
            </Field>
            <Field label="End (optional)" htmlFor="pr-end" hint="Leave empty to run until you turn it off.">
              <Input id="pr-end" type="datetime-local" value={f.endsAt} onChange={(e) => set("endsAt", e.target.value)} />
            </Field>
          </div>
          <Toggle checked={f.isActive} onChange={(v) => set("isActive", v)} label="On" description="Turned-off promotions keep their numbers but never show." />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || uploading || f.name.trim().length < 2}>
              {saving && <Loader2 className="mr-1 size-4 animate-spin" />}
              {row ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
