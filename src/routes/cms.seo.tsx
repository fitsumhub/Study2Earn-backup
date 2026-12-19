import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, ExternalLink, ImagePlus, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { deleteRedirectFn, getZeroResultSearchesFn, listRedirectsFn, saveRedirectFn } from "@/lib/api/cms.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { uploadFile } from "@/lib/api/upload-client";
import { LIMITS, roleCan } from "@/lib/platform/constants";
import { SITE_URL } from "@/lib/seo-metadata";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CmsPageHeader, NoAccess, Panel } from "@/components/cms/cms-shell";
import { ConfirmAction, EmptyRow, Field, MiniPager, NativeSelect, Pill, SearchField, TabBar, Toggle, fmtDateTime, useDebounced } from "@/components/cms/cms-ui";
import { SettingsSection, useStudioSettings, type SettingsApi } from "@/components/cms/settings-form";
import { AppLink, ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

type Tab = "settings" | "redirects" | "searches";
type Search = { tab?: Tab; q?: string; page?: number; days?: 7 | 30 | 90 };

export const Route = createFileRoute("/cms/seo")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    tab: s.tab === "redirects" || s.tab === "searches" ? s.tab : undefined,
    q: typeof s.q === "string" ? s.q.slice(0, 120) : undefined,
    page: typeof s.page === "number" && s.page > 1 ? Math.floor(s.page) : undefined,
    days: s.days === 7 || s.days === 90 ? s.days : undefined,
  }),
  head: () => ({ meta: [{ title: "SEO & analytics | Study2Earn Studio" }] }),
  component: SeoPage,
});

function SeoPage() {
  const { user } = usePlatformSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/cms/seo" });
  if (!user) return null;
  if (!roleCan(user.role, "seo.manage")) return <NoAccess what="SEO settings" />;
  const tab = search.tab ?? "settings";
  return (
    <div>
      <CmsPageHeader title="SEO & analytics" description="How the site appears in Google, Bing and when shared — plus analytics, ads, redirects and what readers searched for but didn't find." />
      <TabBar<Tab>
        tabs={[
          { key: "settings", label: "Search & analytics" },
          { key: "redirects", label: "Redirects" },
          { key: "searches", label: "Missed searches" },
        ]}
        value={tab}
        onChange={(t) => void navigate({ search: { tab: t === "settings" ? undefined : t } })}
      />
      {tab === "settings" && <SettingsTab canUpload={roleCan(user.role, "media.manage")} />}
      {tab === "redirects" && <RedirectsTab />}
      {tab === "searches" && <SearchesTab />}
    </div>
  );
}

// ── Settings ────────────────────────────────────────────────────────────────

function SettingsTab({ canUpload }: { canUpload: boolean }) {
  const settings = useStudioSettings(true);
  if (settings.isError) return <ErrorState message={errorMessage(settings.error)} onRetry={() => void settings.refetch()} />;
  if (!settings.data) return <Skeleton className="h-96 rounded-2xl" />;
  const seo = settings.data["seo.global"];
  const site = settings.data["site.identity"];
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-4">
        {seo && (
          <SettingsSection group="seo.global" initial={seo} title="Search engines & analytics">
            {(s) => <SearchEngineFields s={s} />}
          </SettingsSection>
        )}
        {seo && (
          <SettingsSection group="seo.global" initial={seo} title="Sharing & ads">
            {(s) => <SharingFields s={s} canUpload={canUpload} />}
          </SettingsSection>
        )}
        {site && (
          <SettingsSection group="site.identity" initial={site} title="Site identity" description="Used in the RSS feed and when pages are shared on social media.">
            {(s) => (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Site name" htmlFor="si-name" error={s.err("name")}>
                  <Input id="si-name" value={s.str("name")} onChange={(e) => s.set("name", e.target.value)} maxLength={60} />
                </Field>
                <Field label="X (Twitter) account" htmlFor="si-tw" error={s.err("twitterHandle")} hint="Shown on link previews shared on X.">
                  <Input id="si-tw" value={s.str("twitterHandle")} onChange={(e) => s.set("twitterHandle", e.target.value)} maxLength={40} placeholder="@Study2EarnET" />
                </Field>
                <Field label="Short description" htmlFor="si-desc" className="sm:col-span-2" error={s.err("description")} hint="The RSS feed's description. One or two sentences.">
                  <Textarea id="si-desc" rows={2} value={s.str("description")} onChange={(e) => s.set("description", e.target.value)} maxLength={300} />
                </Field>
              </div>
            )}
          </SettingsSection>
        )}
        {seo && (
          <SettingsSection group="seo.global" initial={seo} title="robots.txt" description="Built-in rules already keep crawlers out of the studio, accounts and private pages, and list the sitemap. Add your own rules only if you need them.">
            {(s) => (
              <Field label="Extra rules" htmlFor="seo-robots" error={s.err("robotsExtra")} hint="One per line: User-agent, Allow, Disallow, Crawl-delay or Sitemap. Lines starting with # are comments.">
                <Textarea id="seo-robots" rows={5} className="font-mono text-xs" value={s.str("robotsExtra")} onChange={(e) => s.set("robotsExtra", e.target.value)} maxLength={2000} placeholder={"User-agent: GPTBot\nDisallow: /"} spellCheck={false} />
              </Field>
            )}
          </SettingsSection>
        )}
      </div>
      <aside className="space-y-4">
        <Panel title="Feeds & files">
          <ul className="space-y-2 text-sm">
            {[
              { href: "/sitemap.xml", label: "Sitemap", note: "Every published article, verified past exam and landing page." },
              { href: "/rss.xml", label: "RSS feed", note: "The 30 newest articles." },
              { href: "/robots.txt", label: "robots.txt", note: "Built-in rules plus yours." },
              ...(seo?.adsensePublisherId ? [{ href: "/ads.txt", label: "ads.txt", note: "Generated from your AdSense publisher ID." }] : []),
            ].map((f) => (
              <li key={f.href}>
                <a href={f.href} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline dark:text-sky-300">
                  {f.label} <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
                <p className="text-xs text-slate-500">{f.note}</p>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Connect Google Search Console">
          <ol className="list-decimal space-y-2 pl-4 text-sm text-slate-600 dark:text-slate-300">
            <li>
              In Search Console, add the property <span className="font-mono text-xs">{SITE_URL}</span> and choose the <strong>HTML tag</strong> method.
            </li>
            <li>Paste only the tag's content value into “Google Search Console verification”, save, then press Verify in Search Console.</li>
            <li>
              Under Sitemaps, submit <span className="break-all font-mono text-xs">{SITE_URL}/sitemap.xml</span>.
            </li>
          </ol>
        </Panel>
      </aside>
    </div>
  );
}

function SearchEngineFields({ s }: { s: SettingsApi }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        label="Google Analytics 4 measurement ID"
        htmlFor="seo-ga4"
        className="sm:col-span-2"
        error={s.err("ga4MeasurementId")}
        hint="Google Analytics → Admin → Data streams → your web stream. Leave empty to turn analytics off. The studio and admin pages are never tracked."
      >
        <Input id="seo-ga4" value={s.str("ga4MeasurementId")} onChange={(e) => s.set("ga4MeasurementId", e.target.value.toUpperCase())} placeholder="G-XXXXXXXXXX" maxLength={20} autoComplete="off" spellCheck={false} />
      </Field>
      <Field label="Google Search Console verification" htmlFor="seo-gsc" error={s.err("googleSiteVerification")} hint="The content value of the google-site-verification tag.">
        <Input id="seo-gsc" value={s.str("googleSiteVerification")} onChange={(e) => s.set("googleSiteVerification", stripMeta(e.target.value))} maxLength={120} autoComplete="off" spellCheck={false} />
      </Field>
      <Field label="Bing Webmaster verification" htmlFor="seo-bing" error={s.err("bingSiteVerification")} hint="The content value of the msvalidate.01 tag.">
        <Input id="seo-bing" value={s.str("bingSiteVerification")} onChange={(e) => s.set("bingSiteVerification", stripMeta(e.target.value))} maxLength={120} autoComplete="off" spellCheck={false} />
      </Field>
    </div>
  );
}

/** People often paste the whole <meta …> tag: keep only its content value. */
function stripMeta(v: string) {
  const m = v.match(/content\s*=\s*["']([^"']+)["']/i);
  return m ? m[1] : v;
}

function SharingFields({ s, canUpload }: { s: SettingsApi; canUpload: boolean }) {
  const [uploading, setUploading] = useState(false);
  const img = s.str("defaultOgImage");
  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > LIMITS.imageMaxBytes) return void toast.error("That image is too large.");
    setUploading(true);
    try {
      const up = await uploadFile(file, "media-image", { alt: "Study2Earn" });
      s.set("defaultOgImage", up.url);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };
  return (
    <div className="space-y-4">
      <Field label="Default share image" htmlFor="seo-og" error={s.err("defaultOgImage")} hint="Shown when a page without its own image is shared. Best at 1200 × 630.">
        <div className="flex gap-2">
          <Input id="seo-og" value={img} onChange={(e) => s.set("defaultOgImage", e.target.value)} placeholder="/og-image.jpg" maxLength={400} />
          {canUpload && (
            <label className={cn("inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-input px-3 text-sm font-medium hover:bg-accent", uploading && "pointer-events-none opacity-60")}>
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
              <span className="hidden sm:inline">Upload</span>
              <span className="sr-only sm:hidden">Upload an image</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
            </label>
          )}
        </div>
      </Field>
      {img && (img.startsWith("/") || img.startsWith("https://")) && <img src={img} alt="" className="aspect-[1200/630] w-full max-w-sm rounded-xl border border-slate-200 object-cover dark:border-slate-700" />}
      <Field
        label="Google AdSense publisher ID"
        htmlFor="seo-ads"
        error={s.err("adsensePublisherId")}
        hint={
          <>
            AdSense → Account → Account information. Needed for AdSense units under{" "}
            <AppLink href="/cms/promotions" className="font-semibold text-sky-700 hover:underline dark:text-sky-300">
              Promotions
            </AppLink>
            ; /ads.txt is generated from it.
          </>
        }
      >
        <Input id="seo-ads" value={s.str("adsensePublisherId")} onChange={(e) => s.set("adsensePublisherId", e.target.value.trim())} placeholder="ca-pub-1234567890123456" maxLength={40} autoComplete="off" spellCheck={false} />
      </Field>
    </div>
  );
}

// ── Redirects ───────────────────────────────────────────────────────────────

type Redirect = Awaited<ReturnType<typeof loadRedirects>>["items"][number];
const loadRedirects = async (data: { q?: string; page?: number }) => unwrap(listRedirectsFn({ data }));
const RED_KEY = ["platform", "cms", "redirects"] as const;
const STATUS_LABEL: Record<number, string> = { 301: "Permanent", 308: "Permanent", 302: "Temporary", 307: "Temporary" };

function RedirectsTab() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/cms/seo" });
  const qc = useQueryClient();
  const [q, setQ] = useState(search.q ?? "");
  const dq = useDebounced(q.trim(), 300);
  useEffect(() => {
    if ((search.q ?? "") !== dq) void navigate({ search: (s) => ({ ...s, q: dq || undefined, page: undefined }), replace: true });
  }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = search.page ?? 1;
  const list = useQuery({ queryKey: [...RED_KEY, search.q ?? "", page], queryFn: () => loadRedirects({ q: search.q, page }), placeholderData: (p) => p });
  const [editing, setEditing] = useState<Redirect | "new" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: RED_KEY });

  const toggle = async (r: Redirect) => {
    setBusy(r.id);
    try {
      await unwrap(saveRedirectFn({ data: { id: r.id, fromPath: r.fromPath, toPath: r.toPath, statusCode: r.statusCode, isActive: !r.isActive } }));
      toast.success(r.isActive ? "Redirect turned off." : "Redirect turned on.");
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const remove = async (r: Redirect) => {
    setBusy(r.id);
    try {
      await unwrap(deleteRedirectFn({ data: { id: r.id } }));
      toast.success("Redirect deleted.");
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchField value={q} onChange={setQ} placeholder="Search paths…" label="Search redirects" className="min-w-0 flex-1 sm:max-w-sm" />
        <Button size="sm" className="ml-auto gap-1.5" onClick={() => setEditing("new")}>
          <Plus className="size-4" /> Add redirect
        </Button>
      </div>
      <p className="mb-3 text-xs text-slate-500">Visitors (and search engines) asking for the old path are sent to the new one. Changes take effect within a minute everywhere.</p>
      {list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : !list.data ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : list.data.items.length === 0 ? (
        <EmptyRow>{search.q ? "No redirects match." : "No redirects yet. Add one when you rename or remove a page that people may still link to."}</EmptyRow>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {list.data.items.map((r) => (
            <li key={r.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 py-3", !r.isActive && "opacity-60")}>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 break-all font-mono text-sm">
                  <span>{r.fromPath}</span>
                  <ArrowRight className="size-3.5 shrink-0 text-slate-400" aria-label="to" />
                  <span className="text-sky-800 dark:text-sky-300">{r.toPath}</span>
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {STATUS_LABEL[r.statusCode]} ({r.statusCode}) · {r.hits.toLocaleString()} {r.hits === 1 ? "visit" : "visits"}
                  {r.lastHitAt ? ` · last ${fmtDateTime(r.lastHitAt)}` : ""}
                  {r.createdBy ? ` · added by ${r.createdBy}` : ""}
                </p>
              </div>
              {!r.isActive && <Pill>Off</Pill>}
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" className="h-8 gap-1 px-2 text-xs" onClick={() => setEditing(r)}>
                  <Pencil className="size-3.5" /> Edit
                </Button>
                <Button size="sm" variant="ghost" className="h-8 px-2 text-xs" disabled={busy === r.id} onClick={() => void toggle(r)}>
                  {r.isActive ? "Turn off" : "Turn on"}
                </Button>
                <ConfirmAction
                  trigger={
                    <Button size="sm" variant="ghost" className="h-8 gap-1 px-2 text-xs text-rose-600 hover:text-rose-700" disabled={busy === r.id}>
                      <Trash2 className="size-3.5" /> Delete
                    </Button>
                  }
                  title="Delete this redirect?"
                  description={`People who open ${r.fromPath} will get “page not found” again.`}
                  confirmLabel="Delete"
                  destructive
                  onConfirm={() => remove(r)}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {list.data && <MiniPager page={page} pageCount={list.data.pageCount} total={list.data.total} label="redirects" onPage={(p) => void navigate({ search: (s) => ({ ...s, page: p > 1 ? p : undefined }) })} />}
      {editing && <RedirectDialog row={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />}
    </Panel>
  );
}

function RedirectDialog({ row, onClose, onSaved }: { row: Redirect | null; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const [from, setFrom] = useState(row?.fromPath ?? "");
  const [to, setTo] = useState(row?.toPath ?? "");
  const [status, setStatus] = useState<301 | 302 | 307 | 308>(row?.statusCode ?? 301);
  const [active, setActive] = useState(row?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const fromErr = from && !from.startsWith("/") ? "Start with “/”, for example /old-page." : null;

  const save = async () => {
    setSaving(true);
    try {
      await unwrap(saveRedirectFn({ data: { id: row?.id ?? null, fromPath: from.trim(), toPath: to.trim(), statusCode: status, isActive: active } }));
      toast.success(row ? "Redirect saved." : "Redirect added.");
      await onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{row ? "Edit redirect" : "Add a redirect"}</DialogTitle>
          <DialogDescription>Use a permanent redirect when a page has moved for good — search engines then move its ranking to the new address.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field label="Old path" htmlFor="rd-from" error={fromErr} hint="Only the path: /blog/old-title. Letter case and a trailing / don't matter.">
            <Input id="rd-from" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="/blog/old-title" required maxLength={300} className="font-mono text-sm" spellCheck={false} />
          </Field>
          <Field label="Send visitors to" htmlFor="rd-to" hint="A path on this site or a full https:// address.">
            <Input id="rd-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="/blog/new-title" required maxLength={500} className="font-mono text-sm" spellCheck={false} />
          </Field>
          <Field label="Type" htmlFor="rd-status">
            <NativeSelect id="rd-status" value={status} onChange={(e) => setStatus(Number(e.target.value) as 301 | 302 | 307 | 308)}>
              <option value={301}>Permanent (301) — the page moved for good</option>
              <option value={302}>Temporary (302) — it will come back</option>
              <option value={308}>Permanent, keep form posts (308)</option>
              <option value={307}>Temporary, keep form posts (307)</option>
            </NativeSelect>
          </Field>
          <Toggle checked={active} onChange={setActive} label="On" />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !from.trim() || !to.trim() || !!fromErr}>
              {saving && <Loader2 className="mr-1 size-4 animate-spin" />}
              {row ? "Save" : "Add redirect"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Missed searches ─────────────────────────────────────────────────────────

function SearchesTab() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/cms/seo" });
  const days = search.days ?? 30;
  const list = useQuery({ queryKey: ["platform", "cms", "zero-searches", days], queryFn: async () => unwrap(getZeroResultSearchesFn({ data: { days } })) });
  return (
    <Panel
      title={`Searches with no results · last ${days} days`}
      actions={
        <div className="flex gap-1" role="group" aria-label="Time range">
          {([7, 30, 90] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days === d}
              onClick={() => void navigate({ search: (s) => ({ ...s, days: d === 30 ? undefined : d }) })}
              className={cn("rounded-full px-3 py-1 text-xs font-semibold", days === d ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "text-slate-600 ring-1 ring-slate-200 dark:text-slate-300 dark:ring-slate-700")}
            >
              {d} days
            </button>
          ))}
        </div>
      }
    >
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">What readers looked for and didn't find — ideas for new articles, papers to upload, or a redirect for a misspelling.</p>
      {list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : !list.data ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : list.data.length === 0 ? (
        <EmptyRow>Every search in this period found something.</EmptyRow>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-3 font-semibold">Search</th>
                <th className="py-2 pr-3 text-right font-semibold">Times</th>
                <th className="py-2 pr-3 font-semibold">Last searched</th>
                <th className="py-2 font-semibold">
                  <span className="sr-only">Try it</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((r) => (
                <tr key={r.query} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="max-w-[18rem] truncate py-2 pr-3 font-medium">{r.query}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{r.searches}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-slate-500">{fmtDateTime(r.lastAt)}</td>
                  <td className="py-2 text-right">
                    <a href={`/search?q=${encodeURIComponent(r.query)}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300">
                      <Search className="size-3.5" aria-hidden="true" /> Try it
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
