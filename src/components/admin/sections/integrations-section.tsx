import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Database,
  HardDrive,
  Loader2,
  Mail,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";

import { AiProvidersPanel, type AiProvidersView } from "@/components/admin/ai-providers-panel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { saveAiSettingsFn } from "@/lib/api/admin-api-config.functions";
import { adminSystemHealthFn } from "@/lib/api/admin-stats.functions";
import { unwrap } from "@/lib/api/client";
import { getStudioSettingsFn, updateSettingsFn } from "@/lib/api/cms.functions";
import { useIntegrations } from "@/hooks/use-integrations";
import { isValidAdsensePublisherId } from "@/lib/integrations-store";
import type { AdminSystemHealth } from "@/server/services/system-health.server";
import { cn } from "@/lib/utils";

type State = "connected" | "off" | "error" | "checking";

const STATES: Record<State, { text: string; dot: string; tone: string }> = {
  connected: {
    text: "Connected",
    dot: "bg-emerald-500",
    tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  off: {
    text: "Not connected",
    dot: "bg-amber-500",
    tone: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  error: {
    text: "Problem",
    dot: "bg-rose-500",
    tone: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
  checking: {
    text: "Checking…",
    dot: "bg-muted-foreground",
    tone: "border-border bg-muted text-muted-foreground",
  },
};

/** One service: what it is for, whether it works, and (on demand) how to set it up. */
function ServiceRow({
  icon: Icon,
  name,
  purpose,
  state,
  action,
  children,
}: {
  icon: LucideIcon;
  name: string;
  purpose: string;
  state: State;
  action: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const status = STATES[state];
  return (
    <li className="px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40">
          <Icon className="size-4 text-muted-foreground" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{name}</p>
          <p className="text-xs text-muted-foreground">{purpose}</p>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
            status.tone,
          )}
        >
          <span className={cn("size-1.5 rounded-full", status.dot)} />
          {status.text}
        </span>
        {children && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 w-28 justify-end gap-1 px-2 text-xs"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {action}
            <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
          </Button>
        )}
      </div>
      {open && children && (
        <div className="mt-3 rounded-xl border border-border bg-muted/30 p-3.5 text-xs text-muted-foreground sm:ml-12">
          {children}
        </div>
      )}
    </li>
  );
}

/** Secrets are set on the host, never typed into the site. */
function SetupSteps({
  host,
  names,
  first,
}: {
  host: "cloudflare-workers" | "node" | undefined;
  names: string[];
  first?: ReactNode;
}) {
  return (
    <ol className="list-decimal space-y-1.5 pl-4">
      {first && <li>{first}</li>}
      <li>
        {host === "cloudflare-workers" ? (
          <>
            Run <code className="font-mono text-foreground">wrangler secret put NAME</code> for each
            of:
          </>
        ) : (
          <>In Vercel, open Settings → Environment Variables and add:</>
        )}
        <span className="mt-1.5 flex flex-wrap gap-1.5">
          {names.map((n) => (
            <code
              key={n}
              className="rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground"
            >
              {n}
            </code>
          ))}
        </span>
      </li>
      <li>
        {host === "cloudflare-workers"
          ? "The change applies at once. Press Re-check above."
          : "Redeploy the site, then press Re-check above."}
      </li>
    </ol>
  );
}

export function IntegrationsSection({ admin }: { admin?: AdminDashboardState } = {}) {
  const { config, setAdsense, setAiStudy } = useIntegrations();

  // What the server says about the providers, reported by the panel below.
  const [providers, setProviders] = useState<AiProvidersView | null>(null);
  const aiEnabled = providers?.aiEnabled ?? config.aiStudy.enabled;

  const [health, setHealth] = useState<AdminSystemHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  const loadHealth = useCallback(async (showToast = false) => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      setHealth(await unwrap(adminSystemHealthFn()));
      if (showToast) toast.success("Connections checked");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not check the connections";
      setHealthError(msg);
      if (showToast) toast.error(msg);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  // Server-backed AdSense publisher ID (`site_settings` → `seo.global.adsensePublisherId`)
  const [serverPubId, setServerPubId] = useState("");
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

  async function savePublisherId(value: string) {
    const clean = value.trim();
    if (clean && !isValidAdsensePublisherId(clean)) {
      toast.error("Publisher ID should look like ca-pub-1234567890123456");
      return;
    }
    setSavingAdsense(true);
    try {
      await unwrap(
        updateSettingsFn({ data: { key: "seo.global", patch: { adsensePublisherId: clean } } }),
      );
      setServerPubId(clean);
      setPublisherIdDraft(clean);
      setAdsense({ publisherId: clean, enabled: Boolean(clean) });
      toast.success(clean ? "AdSense is on for the whole site" : "AdSense is off");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the publisher ID");
    } finally {
      setSavingAdsense(false);
    }
  }

  async function toggleAi(value: boolean) {
    try {
      setProviders(await saveAiSettingsFn({ data: { aiEnabled: value } }));
      setAiStudy({ enabled: value });
      toast.success(value ? "AI is on" : "AI is off. Students get the offline builder.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not change the AI setting");
    }
  }

  const host = health?.runtime;
  const stateOf = (ok: boolean | undefined): State =>
    ok === undefined ? (healthLoading ? "checking" : "error") : ok ? "connected" : "off";
  const database = health?.database;

  const states: State[] = [
    database ? (database.ok ? "connected" : "error") : stateOf(undefined),
    stateOf(health?.storage.configured),
    stateOf(health?.services.geminiAi),
    stateOf(health?.services.googleOAuth),
    stateOf(health?.services.emailResend),
    serverPubId ? "connected" : "off",
  ];
  const [dbState, storageState, geminiState, googleState, emailState, adsState] = states;
  const connected = states.filter((s) => s === "connected").length;
  const activeChain =
    providers?.providers.filter((p) => p.usable && p.health?.state !== "down") ?? [];
  const freeOnlyActive = providers?.freeOnly ?? true;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5 dark:border-white/[0.08] dark:bg-[#18233B]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-xl font-bold text-foreground">Integrations</h2>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                  freeOnlyActive
                    ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
                )}
              >
                <ShieldCheck className="size-3" />
                {freeOnlyActive ? "Free-only AI mode" : "Paid AI enabled"}
              </span>
            </div>
            <p className="text-sm text-muted-foreground" role="status">
              {health
                ? `${connected} of ${states.length} core services connected`
                : healthLoading
                  ? "Checking your services…"
                  : "Could not check your services"}
              {health &&
                !healthLoading &&
                ` · checked ${new Date(health.checkedAt).toLocaleTimeString()}`}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-xs"
            disabled={healthLoading}
            onClick={() => void loadHealth(true)}
          >
            {healthLoading ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            Re-check
          </Button>
        </div>

        {/* At-a-glance health tiles */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-border/80 bg-muted/30 px-3 py-2.5 dark:border-white/[0.08] dark:bg-[#111A2E]">
            <p className="text-[11px] font-medium text-muted-foreground">Core services</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
              {health ? `${connected}/${states.length}` : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-border/80 bg-muted/30 px-3 py-2.5 dark:border-white/[0.08] dark:bg-[#111A2E]">
            <p className="text-[11px] font-medium text-muted-foreground">DB latency</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
              {database?.ok ? `${database.latencyMs} ms` : database ? "Error" : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-border/80 bg-muted/30 px-3 py-2.5 dark:border-white/[0.08] dark:bg-[#111A2E]">
            <p className="text-[11px] font-medium text-muted-foreground">Active AI routes</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-foreground">
              {providers ? activeChain.length : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-border/80 bg-muted/30 px-3 py-2.5 dark:border-white/[0.08] dark:bg-[#111A2E]">
            <p className="text-[11px] font-medium text-muted-foreground">Runtime</p>
            <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
              {host === "cloudflare-workers" ? "Cloudflare Workers" : host ? "Node / Vercel" : "—"}
            </p>
          </div>
        </div>
      </header>

      {healthError && (
        <p className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
          <AlertTriangle className="size-4 shrink-0" />
          {healthError}
        </p>
      )}

      <Card className="overflow-hidden rounded-2xl dark:border-white/[0.08] dark:bg-[#18233B]">
        <ul className="divide-y divide-border">
          <ServiceRow
            icon={Database}
            name="Database"
            purpose={
              database?.ok
                ? `Accounts and site content · ${database.latencyMs} ms`
                : (database?.error ?? "Accounts and site content")
            }
            state={dbState}
            action="How to fix"
          >
            {dbState === "error" ? (
              <SetupSteps
                host={host}
                first="If the message above names a missing table, run npm run db:migrate. Otherwise check the connection string."
                names={["DATABASE_URL"]}
              />
            ) : undefined}
          </ServiceRow>

          <ServiceRow
            icon={HardDrive}
            name="File storage (R2 / S3)"
            purpose={
              health?.storage.driver === "local"
                ? "Uploads are kept on this computer"
                : "Uploaded books, papers and images"
            }
            state={storageState}
            action="Set up"
          >
            {storageState === "off" ? (
              <SetupSteps
                host={host}
                first="Create an R2 bucket and an API token in the Cloudflare dashboard."
                names={[
                  "S3_ENDPOINT",
                  "S3_BUCKET",
                  "S3_REGION",
                  "S3_ACCESS_KEY_ID",
                  "S3_SECRET_ACCESS_KEY",
                ]}
              />
            ) : undefined}
          </ServiceRow>

          <ServiceRow
            icon={Sparkles}
            name="Google Gemini (AI Study Stack)"
            purpose="Primary free AI · gemini-3.8-flash for notes/MCQs, gemini-3.5-flash-lite for the rest"
            state={geminiState}
            action="Set up"
          >
            {geminiState === "off" ? (
              <SetupSteps
                host={host}
                first="Create free keys at aistudio.google.com (primary), console.groq.com (secondary), and openrouter.ai (fallback)."
                names={["GEMINI_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY"]}
              />
            ) : (
              <SetupSteps
                host={host}
                first="To enable the full 3-tier free failover chain (Gemini → Groq → OpenRouter), keep these environment variables set:"
                names={["GEMINI_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY"]}
              />
            )}
          </ServiceRow>

          <ServiceRow
            icon={ShieldCheck}
            name="Google sign-in"
            purpose="The “Continue with Google” button"
            state={googleState}
            action="Set up"
          >
            {googleState === "off" ? (
              health?.services.googleViaSupabase ? (
                <SetupSteps
                  host={host}
                  first="Turn on the Google provider in Supabase → Authentication."
                  names={["SUPABASE_GOOGLE_ENABLED=true"]}
                />
              ) : (
                <SetupSteps
                  host={host}
                  first={
                    <>
                      Create an OAuth client in Google Cloud with the redirect address{" "}
                      <code className="break-all font-mono text-foreground">
                        {window.location.origin}/api/auth/google/callback
                      </code>
                    </>
                  }
                  names={["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "SITE_URL"]}
                />
              )
            ) : undefined}
          </ServiceRow>

          <ServiceRow
            icon={Mail}
            name="Email (Resend)"
            purpose="Password reset and role approval emails"
            state={emailState}
            action="Set up"
          >
            {emailState === "off" ? (
              <SetupSteps
                host={host}
                first="Create an API key at resend.com."
                names={["RESEND_API_KEY"]}
              />
            ) : undefined}
          </ServiceRow>

          <ServiceRow
            icon={Megaphone}
            name="Google AdSense"
            purpose={serverPubId || "Ads shown to students"}
            state={adsState}
            action={serverPubId ? "Edit" : "Set up"}
          >
            <form
              className="space-y-2"
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                void savePublisherId(publisherIdDraft);
              }}
            >
              <Label htmlFor="adsense-pub-id" className="text-xs font-semibold text-foreground">
                Publisher ID
              </Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="adsense-pub-id"
                  placeholder="ca-pub-1234567890123456"
                  value={publisherIdDraft}
                  onChange={(e) => setPublisherIdDraft(e.target.value)}
                  className="h-9 min-w-48 flex-1 bg-background font-mono text-xs"
                />
                <Button type="submit" size="sm" className="h-9" disabled={savingAdsense}>
                  {savingAdsense ? <Loader2 className="size-3.5 animate-spin" /> : "Save"}
                </Button>
                {serverPubId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-9"
                    disabled={savingAdsense}
                    onClick={() => void savePublisherId("")}
                  >
                    Turn off
                  </Button>
                )}
              </div>
              <p>Found in your AdSense account settings. It applies to the whole site.</p>
            </form>
          </ServiceRow>
        </ul>
      </Card>

      <section className="space-y-3" aria-labelledby="ai-providers-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 id="ai-providers-heading" className="font-serif text-lg font-bold text-foreground">
              AI providers
            </h3>
            <p className="text-xs text-muted-foreground">
              Which AI answers students, and what happens when it fails.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-foreground">
              AI {aiEnabled ? "on" : "off"}
              <Switch checked={aiEnabled} onCheckedChange={(v) => void toggleAi(v)} />
            </label>
            {admin && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => admin.setSection("aiStudy")}
                className="h-9 gap-1.5 text-xs"
              >
                AI Study settings
                <ArrowRight className="size-3.5" />
              </Button>
            )}
          </div>
        </div>
        <AiProvidersPanel onView={setProviders} compact />
      </section>
    </div>
  );
}
