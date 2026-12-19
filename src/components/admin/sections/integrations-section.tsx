import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Key,
  Megaphone,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";

import { AiProvidersPanel, type AiProvidersView } from "@/components/admin/ai-providers-panel";
import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { saveAiSettingsFn } from "@/lib/api/admin-api-config.functions";
import { useIntegrations } from "@/hooks/use-integrations";
import { AI_PROVIDERS_META } from "@/lib/ai-providers";
import { cn } from "@/lib/utils";

export function IntegrationsSection({ admin }: { admin?: AdminDashboardState } = {}) {
  const { config, setAdsense, setAiStudy, addCustomKey, updateCustomKey, removeCustomKey } =
    useIntegrations();

  // What the server says about the providers, reported by the panel below.
  const [providers, setProviders] = useState<AiProvidersView | null>(null);
  const first = providers?.providers.find((p) => p.usable && p.health?.state !== "down");
  const aiEnabled = providers?.aiEnabled ?? config.aiStudy.enabled;

  // AdSense
  const [publisherIdDraft, setPublisherIdDraft] = useState(config.googleAdsense.publisherId);
  const [newKeyLabel, setNewKeyLabel] = useState("");
  const [newKeyValue, setNewKeyValue] = useState("");
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [pendingDeleteKey, setPendingDeleteKey] = useState<{ id: string; label: string } | null>(
    null,
  );

  const usableCount = providers?.providers.filter((p) => p.usable).length ?? 0;
  const totalProviders = providers?.providers.length ?? 0;

  function savePublisherId() {
    const result = setAdsense({ publisherId: publisherIdDraft.trim() });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("AdSense publisher ID saved");
  }

  function handleAddKey() {
    if (!newKeyLabel.trim()) {
      toast.error("Give the key a label first");
      return;
    }
    const result = addCustomKey(newKeyLabel, newKeyValue);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setNewKeyLabel("");
    setNewKeyValue("");
    toast.success("Key added");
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
          value={
            config.googleAdsense.enabled && config.googleAdsense.publisherId ? "Live" : "Paused"
          }
          sub={config.googleAdsense.publisherId || "No publisher ID"}
          icon={Megaphone}
          accent={
            config.googleAdsense.enabled && config.googleAdsense.publisherId ? "emerald" : "amber"
          }
        />
        <AdminKpiCard
          label="Custom secrets"
          value={config.customKeys.length}
          sub="Analytics & gateways"
          icon={Key}
          accent="violet"
        />
      </div>

      <AiProvidersPanel onView={setProviders} />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ── GOOGLE ADSENSE ── */}
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="font-serif flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Megaphone className="size-4 text-brand-gold" />
              Google AdSense
            </CardTitle>
            <CardDescription>
              Enable the AdSense loader site-wide. Individual ad placements are managed in the
              Sponsors section.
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
                  onClick={savePublisherId}
                  className="shrink-0 cursor-pointer"
                >
                  Save
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Find this in AdSense Account settings under Account information.
              </p>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 p-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Enable AdSense script
                </p>
                <p className="text-xs text-muted-foreground">
                  Injects the loader script on every page once publisher ID is set
                </p>
              </div>
              <Switch
                checked={config.googleAdsense.enabled}
                disabled={!config.googleAdsense.publisherId}
                onCheckedChange={(enabled) => {
                  const result = setAdsense({ enabled });
                  if (!result.ok) {
                    toast.error(result.error);
                    return;
                  }
                  toast.success(enabled ? "AdSense enabled site-wide" : "AdSense disabled");
                }}
              />
            </div>
            {config.googleAdsense.enabled && config.googleAdsense.publisherId && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-4 shrink-0" />
                Live — injected with publisher:{" "}
                <span className="font-mono font-semibold">{config.googleAdsense.publisherId}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ── CUSTOM API KEYS ── */}
        <Card className="admin-3d-card bg-card rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="font-serif flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Key className="size-4 text-amber-500" />
              Custom API Keys &amp; Secrets
            </CardTitle>
            <CardDescription>
              Store any other third-party key or config value (Analytics, Firebase, payment gateway)
              without code changes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {config.customKeys.length === 0 ? (
              <AdminEmptyState
                icon={Key}
                title="No custom keys stored"
                description="Add Analytics, Firebase, or third-party payment secrets below."
              />
            ) : (
              <div className="space-y-2">
                {config.customKeys.map((key) => {
                  const revealed = !!revealedKeys[key.id];
                  return (
                    <div
                      key={key.id}
                      className="flex items-center gap-2 rounded-xl border border-border bg-muted/20 p-3"
                    >
                      <div className="grid flex-1 gap-2 sm:grid-cols-2">
                        <Input
                          value={key.label}
                          onChange={(e) => updateCustomKey(key.id, { label: e.target.value })}
                          placeholder="Label"
                          className="text-xs"
                        />
                        <div className="relative">
                          <Input
                            type={revealed ? "text" : "password"}
                            value={key.value}
                            onChange={(e) => updateCustomKey(key.id, { value: e.target.value })}
                            placeholder="Value"
                            className="pr-8 font-mono text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => setRevealedKeys((p) => ({ ...p, [key.id]: !p[key.id] }))}
                            aria-label={revealed ? "Hide key value" : "Show key value"}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            {revealed ? (
                              <EyeOff className="size-3.5" />
                            ) : (
                              <Eye className="size-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="shrink-0 text-destructive hover:bg-destructive/10 cursor-pointer"
                        aria-label={`Remove ${key.label}`}
                        onClick={() => setPendingDeleteKey({ id: key.id, label: key.label })}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <Badge variant="secondary" className="shrink-0">
                New
              </Badge>
              <Input
                value={newKeyLabel}
                onChange={(e) => setNewKeyLabel(e.target.value)}
                placeholder="e.g. Google Analytics ID"
                className="flex-1 min-w-[140px] text-xs"
              />
              <Input
                value={newKeyValue}
                onChange={(e) => setNewKeyValue(e.target.value)}
                placeholder="G-XXXXXXX"
                className="flex-1 min-w-[120px] font-mono text-xs"
              />
              <Button
                className="shrink-0 gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 text-white cursor-pointer"
                onClick={handleAddKey}
              >
                <Plus className="size-4" />
                Add
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <AlertDialog
        open={!!pendingDeleteKey}
        onOpenChange={(open) => !open && setPendingDeleteKey(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete custom key &ldquo;{pendingDeleteKey?.label}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the saved key from Admin integrations configuration.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (pendingDeleteKey) {
                  removeCustomKey(pendingDeleteKey.id);
                  toast.success(`"${pendingDeleteKey.label}" removed`);
                }
                setPendingDeleteKey(null);
              }}
            >
              Delete key
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
