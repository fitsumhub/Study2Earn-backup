import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Cpu,
  Database,
  HardDrive,
  Loader2,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";

import { AiProvidersPanel, type AiProvidersView } from "@/components/admin/ai-providers-panel";
import { AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { saveAiSettingsFn } from "@/lib/api/admin-api-config.functions";
import { adminSystemHealthFn } from "@/lib/api/admin-stats.functions";
import { unwrap } from "@/lib/api/client";
import { getStudioSettingsFn, updateSettingsFn } from "@/lib/api/cms.functions";
import { useIntegrations } from "@/hooks/use-integrations";
import { AI_PROVIDERS_META } from "@/lib/ai-providers";
import { isValidAdsensePublisherId } from "@/lib/integrations-store";
import type { AdminSystemHealth } from "@/server/services/system-health.server";
import { cn } from "@/lib/utils";

export function IntegrationsSection({ admin }: { admin?: AdminDashboardState } = {}) {
  const { config, setAdsense, setAiStudy } = useIntegrations();

  // What the server says about the providers, reported by the panel below.
  const [providers, setProviders] = useState<AiProvidersView | null>(null);
  const first = providers?.providers.find((p) => p.usable && p.health?.state !== "down");
  const aiEnabled = providers?.aiEnabled ?? config.aiStudy.enabled;

  // Live runtime + Postgres health diagnostics
  const [health, setHealth] = useState<AdminSystemHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);
  const isCloudflare = health?.runtime === "cloudflare-workers";

  const loadHealth = useCallback(async (showToast = false) => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const res = await unwrap(adminSystemHealthFn());
      setHealth(res);
      if (showToast) toast.success("Live backend & database status refreshed");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not check backend status";
      setHealthError(msg);
      if (showToast) toast.error(msg);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  // Server-backed AdSense publisher ID (`site_settings` → `seo.global.adsensePublisherId`)
  const [serverPubId, setServerPubId] = useState<string>("");
  const [publisherIdDraft, setPublisherIdDraft] = useState("");
  const [savingAdsense, setSavingAdsense] = useState(false);

  useEffect(() => {
    void loadHealth(false);
    void unwrap(getStudioSettingsFn())
      .then((settings) => {
        const raw = settings["seo.global"]?.adsensePublisherId;
        const val = typeof raw === "string" ? raw : "";
        setServerPubId(val);
        setPublisherIdDraft(val);
      })
      .catch(() => {});
  }, [loadHealth]);

  const usableCount = providers?.providers.filter((p) => p.usable).length ?? 0;
  const totalProviders = providers?.providers.length ?? 0;

  async function savePublisherId(overrideValue?: string) {
    const clean = (overrideValue ?? publisherIdDraft).trim();
    if (clean && !isValidAdsensePublisherId(clean)) {
      toast.error("Publisher ID should look like ca-pub-1234567890123456");
      return;
    }
    setSavingAdsense(true);
    try {
      await unwrap(
        updateSettingsFn({
          data: {
            key: "seo.global",
            patch: { adsensePublisherId: clean },
          },
        }),
      );
      setServerPubId(clean);
      setPublisherIdDraft(clean);
      setAdsense({ publisherId: clean, enabled: Boolean(clean) });
      toast.success(
        clean
          ? "AdSense publisher ID saved to database — active for all students"
          : "AdSense disabled site-wide in database",
      );
      void loadHealth(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save AdSense publisher ID");
    } finally {
      setSavingAdsense(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* ── HEADER HERO CARD ── */}
      <AdminSectionBanner
        variant="navy"
        eyebrow="API & Telemetry Hub"
        eyebrowIcon={Sparkles}
        title="AI API Integration Console"
        description="Add AI providers, choose which is tried first, and see usage and errors. Keys stay on the server."
        badges={
          <>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium border",
                aiEnabled
                  ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/30"
                  : "bg-slate-700 text-slate-300 border-slate-600",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  aiEnabled ? "bg-emerald-400" : "bg-slate-400",
                )}
              />
              {aiEnabled ? "AI Engine Active" : "Offline Mode"}
            </span>
            {first && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-xs text-slate-200">
                <Activity className="size-3" />
                First choice:{" "}
                <span className="font-semibold text-white">
                  {AI_PROVIDERS_META[first.id].label}
                </span>
              </span>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-9 items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3">
              <span className="text-xs text-slate-200 font-medium">AI Engine</span>
              <Switch
                checked={aiEnabled}
                onCheckedChange={(val) => {
                  setAiStudy({ enabled: val });
                  void saveAiSettingsFn({ data: { aiEnabled: val } })
                    .then((next) => setProviders(next))
                    .catch(() => {});
                  toast.success(
                    val ? "AI Engine activated" : "Switched to offline curriculum engine",
                  );
                }}
                aria-label="Toggle AI Engine"
              />
            </div>
            {admin && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => admin.setSection("aiStudy")}
                className="h-9 gap-1.5 rounded-xl text-xs border-white/20 text-white bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                AI Console
                <ArrowRight className="size-3.5" />
              </Button>
            )}
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AdminKpiCard
          label="AI Engine"
          value={aiEnabled ? "Active" : "Offline"}
          sub={first ? `Primary: ${AI_PROVIDERS_META[first.id].label}` : "Fallback mode ready"}
          icon={Sparkles}
          accent={aiEnabled ? "emerald" : "amber"}
        />
        <AdminKpiCard
          label="Usable providers"
          value={providers ? `${usableCount}/${totalProviders}` : "Checking…"}
          sub="Server-side API keys"
          icon={Cpu}
          accent="blue"
        />
        <AdminKpiCard
          label="Google AdSense"
          value={serverPubId ? "Live" : "Paused"}
          sub={serverPubId || "Not configured in database"}
          icon={Megaphone}
          accent={serverPubId ? "emerald" : "amber"}
        />
        <AdminKpiCard
          label="Database"
          value={
            healthLoading
              ? "Checking…"
              : health?.database.ok
                ? `v${health.database.schemaVersion ?? "?"} · ${health.database.latencyMs}ms`
                : "Error"
          }
          sub={
            isCloudflare
              ? "Workers + Hyperdrive live"
              : health
                ? "Postgres / PGlite connected"
                : (healthError ?? "Checking connectivity")
          }
          icon={Cloud}
          accent={health?.database.ok ? "emerald" : healthLoading ? "blue" : "amber"}
        />
      </div>

      {/* ── BACKEND & CONNECTION DIAGNOSTICS ── */}
      <Card className="admin-3d-card bg-card rounded-2xl border-sky-500/20">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="font-serif flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Cloud className="size-4 text-sky-500" />
                Backend &amp; Environment Status
              </CardTitle>
              <CardDescription>
                Live server-side check across runtime, Postgres database, R2 / S3 object storage,
                and production secrets.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs cursor-pointer"
              disabled={healthLoading}
              onClick={() => void loadHealth(true)}
            >
              {healthLoading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              Re-check live
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {healthError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="size-4 shrink-0" />
              <span>{healthError}</span>
            </div>
          )}

          {health && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  {
                    label: "Runtime",
                    icon: Cloud,
                    ok: true,
                    badge: isCloudflare ? "Cloudflare Workers" : "Node / Vercel",
                    detail: "Serving APIs, SSR & security headers",
                  },
                  {
                    label: isCloudflare ? "Database (Hyperdrive)" : "Database (Postgres)",
                    icon: Database,
                    ok: health.database.ok,
                    badge: health.database.ok
                      ? `Connected · ${health.database.latencyMs}ms`
                      : "Unavailable",
                    detail: health.database.ok
                      ? `Schema v${health.database.schemaVersion ?? "?"} · ${health.database.counts.users} users · ${health.database.counts.publishedSlices} published slices`
                      : (health.database.error ?? "Check database connection string"),
                  },
                  {
                    label: "R2 / S3 Object Storage",
                    icon: HardDrive,
                    ok: health.storage.configured,
                    badge: health.storage.configured
                      ? health.storage.driver === "s3"
                        ? "R2 / S3 Connected"
                        : "Local disk"
                      : "Missing",
                    detail:
                      health.storage.driver === "s3"
                        ? `${health.database.counts.sharedFiles} shared files recorded`
                        : "Set S3_* secrets for production uploads",
                  },
                  {
                    label: "Google OAuth",
                    icon: ShieldCheck,
                    ok: health.services.googleOAuth,
                    badge: health.services.googleOAuth ? "Configured" : "Not set",
                    detail: "Sign in with Google button",
                  },
                  {
                    label: "Gemini AI Key",
                    icon: Sparkles,
                    ok: health.services.geminiAi,
                    badge: health.services.geminiAi ? "Configured" : "Not set",
                    detail: "AI Study & server-side generation",
                  },
                  {
                    label: "Outbound Email (Resend)",
                    icon: Activity,
                    ok: health.services.emailResend,
                    badge: health.services.emailResend ? "Configured" : "Not set",
                    detail: health.services.emailResend
                      ? "Password resets & role emails active"
                      : "Set RESEND_API_KEY secret to send emails",
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="flex flex-col gap-1.5 rounded-xl border border-border bg-muted/20 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                          <Icon className="size-3.5 text-muted-foreground" />
                          {item.label}
                        </span>
                        <Badge
                          className={cn(
                            "text-[10px]",
                            item.ok
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25"
                              : "bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/25",
                          )}
                        >
                          {item.badge}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">{item.detail}</p>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-[11px] text-muted-foreground tabular-nums">
                <span>
                  <strong className="text-foreground">{health.database.counts.siteSettings}</strong>{" "}
                  settings groups
                </span>
                <span>
                  <strong className="text-foreground">
                    {health.database.counts.pendingRoleRequests}
                  </strong>{" "}
                  pending role requests
                </span>
                <span>
                  <strong className="text-foreground">
                    {health.database.counts.openInquiries}
                  </strong>{" "}
                  open inquiries
                </span>
                <span>
                  <strong className="text-foreground">
                    {health.database.counts.pendingWithdrawals}
                  </strong>{" "}
                  pending payouts
                </span>
                <span>
                  <strong className="text-foreground">{health.database.counts.broadcasts}</strong>{" "}
                  broadcasts
                </span>
                <span className="ml-auto font-mono text-[10px]">
                  Checked {new Date(health.checkedAt).toLocaleTimeString()}
                </span>
              </div>

              {!health.services.emailResend && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Email delivery not active yet:</strong>{" "}
                    <code className="font-mono text-[11px]">RESEND_API_KEY</code> is not set.
                    Password reset and role-approval emails will be logged as unsent until you add
                    it in{" "}
                    {isCloudflare ? (
                      <code className="font-mono text-[11px]">
                        wrangler secret put RESEND_API_KEY
                      </code>
                    ) : (
                      <span>Vercel Environment Variables</span>
                    )}
                    .
                  </span>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <AiProvidersPanel onView={setProviders} />

      {/* ── GOOGLE ADSENSE (Postgres `seo.global`) ── */}
      <Card className="admin-3d-card bg-card rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="font-serif flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <Megaphone className="size-4 text-brand-gold" />
            Google AdSense
          </CardTitle>
          <CardDescription>
            Saved directly to the database (<code className="font-mono text-[11px]">seo.global</code>
            ) so the AdSense loader injects for every student site-wide.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label
              htmlFor="adsense-pub-id"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Publisher ID
            </Label>
            <div className="flex gap-2">
              <Input
                id="adsense-pub-id"
                placeholder="ca-pub-1234567890123456"
                value={publisherIdDraft}
                onChange={(e) => setPublisherIdDraft(e.target.value)}
                className="font-mono text-xs"
              />
              <Button
                variant="outline"
                disabled={savingAdsense}
                onClick={() => void savePublisherId()}
                className="shrink-0 cursor-pointer"
              >
                {savingAdsense ? <Loader2 className="size-3.5 animate-spin" /> : "Save"}
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Find this in AdSense Account settings. Clear and save to disable AdSense globally.
            </p>
          </div>
          {serverPubId ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0" />
                Synced to database: <span className="font-mono font-semibold">{serverPubId}</span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"
                disabled={savingAdsense}
                onClick={() => void savePublisherId("")}
              >
                Disable
              </Button>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              AdSense is currently paused. Enter your <code className="font-mono">ca-pub-…</code>{" "}
              ID and click Save to activate site-wide.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
