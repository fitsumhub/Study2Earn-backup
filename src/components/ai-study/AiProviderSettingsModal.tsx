import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clipboard,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Key,
  Layers,
  Loader2,
  Plug,
  ShieldCheck,
  Sparkles,
  Wand2,
  Zap,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useIntegrations } from "@/hooks/use-integrations";
import { getAiStudyStatus, testAiConnection } from "@/lib/api/ai-study.functions";
import {
  detectProviderFromKey,
  validateProviderApiKey,
  type AiStudyProvider,
} from "@/lib/integrations-store";
import { cn } from "@/lib/utils";

interface AiProviderSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PROVIDERS: Array<{
  id: AiStudyProvider;
  name: string;
  defaultModel: string;
  models: string[];
  keyPlaceholder: string;
  keyUrl: string;
  freeOption?: boolean;
}> = [
  {
    id: "gemini",
    name: "Google Gemini (Official / Recommended)",
    defaultModel: "gemini-3.5-flash-lite",
    models: [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-flash-latest",
      "gemini-flash-lite-latest",
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-2.0-flash",
      "gemini-1.5-flash",
      "gemini-2.5-pro",
    ],
    keyPlaceholder: "AIzaSy... or AQ.Ab...",
    keyUrl: "https://aistudio.google.com/apikey",
    freeOption: true,
  },
  {
    id: "groq",
    name: "Groq (Ultra-Fast & Free Tier)",
    defaultModel: "openai/gpt-oss-120b",
    models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
    keyPlaceholder: "gsk_...",
    keyUrl: "https://console.groq.com/keys",
    freeOption: true,
  },
  {
    id: "openai",
    name: "OpenAI",
    defaultModel: "gpt-4o-mini",
    models: ["gpt-4o-mini", "gpt-4o", "gpt-3.5-turbo"],
    keyPlaceholder: "sk-proj-...",
    keyUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    defaultModel: "deepseek-chat",
    models: ["deepseek-chat", "deepseek-reasoner"],
    keyPlaceholder: "sk-...",
    keyUrl: "https://platform.deepseek.com/api_keys",
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    defaultModel: "claude-3-5-sonnet-20241022",
    models: ["claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022"],
    keyPlaceholder: "sk-ant-...",
    keyUrl: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "custom",
    name: "Custom / Local AI (Ollama, vLLM)",
    defaultModel: "llama3",
    models: ["llama3", "mistral", "qwen2.5"],
    keyPlaceholder: "Optional API key",
    keyUrl: "http://localhost:11434",
  },
];

export function AiProviderSettingsModal({ isOpen, onClose }: AiProviderSettingsModalProps) {
  const { config: integrations, setAiStudy, setAiStudyProviderSettings } = useIntegrations();

  const [provider, setProvider] = useState<AiStudyProvider>(
    integrations.aiStudy.provider || "gemini",
  );
  const [apiKey, setApiKey] = useState(
    integrations.aiStudy.providers?.[provider]?.apiKey || integrations.aiStudy.apiKey || "",
  );
  const [model, setModel] = useState(
    integrations.aiStudy.providers?.[provider]?.model ||
      PROVIDERS.find((p) => p.id === provider)?.defaultModel ||
      "gemini-2.5-flash",
  );
  const [baseUrl, setBaseUrl] = useState(
    integrations.aiStudy.providers?.[provider]?.baseUrl ||
      (provider === "gemini" ? "https://generativelanguage.googleapis.com/v1beta/openai/" : ""),
  );
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [serverHasKey, setServerHasKey] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    latencyMs: number;
    message: string;
  } | null>(null);

  const selectedProviderMeta = PROVIDERS.find((p) => p.id === provider) || PROVIDERS[0];
  const keyValidation = validateProviderApiKey(provider, apiKey);

  // Ask only whether the site already has its own key for this provider — the
  // answer is a yes/no, so no key material ever reaches the browser.
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    getAiStudyStatus()
      .then((status) => {
        if (!cancelled) setServerHasKey(Boolean(status[provider]));
      })
      .catch(() => {
        if (!cancelled) setServerHasKey(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, provider]);

  const handleProviderChange = (newP: AiStudyProvider) => {
    setProvider(newP);
    const existing = integrations.aiStudy.providers?.[newP];
    const meta = PROVIDERS.find((p) => p.id === newP);
    setApiKey(existing?.apiKey || "");
    setModel(existing?.model || meta?.defaultModel || "gemini-2.5-flash");
    setBaseUrl(
      existing?.baseUrl ||
        (newP === "gemini" ? "https://generativelanguage.googleapis.com/v1beta/openai/" : ""),
    );
    setTestResult(null);
  };

  const handleKeyChange = (val: string) => {
    setApiKey(val);
    setTestResult(null);

    const detected = detectProviderFromKey(val);
    if (detected && detected.provider !== provider && detected.confidence === "high") {
      handleProviderChange(detected.provider);
      setApiKey(detected.cleanKey);
      toast.info(`⚡ Auto-switched to ${detected.name} based on pasted key!`);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text?.trim()) {
          handleKeyChange(text.trim());
          toast.success("Pasted API key from clipboard!");
          return;
        }
      }
      toast.info("Please paste using Ctrl+V");
    } catch {
      toast.info("Please paste using Ctrl+V");
    }
  };

  const handleTestConnection = async () => {
    if (!apiKey.trim() && provider !== "custom") {
      toast.error("Please enter an API key first.");
      return;
    }
    if (!keyValidation.ok) {
      toast.error(keyValidation.error);
      return;
    }
    setTesting(true);
    setTestResult(null);

    try {
      const res = await testAiConnection({
        data: {
          provider,
          apiKey: apiKey.trim(),
          model: model.trim() || undefined,
          baseUrl: baseUrl.trim() || undefined,
        },
      });
      setTestResult(res);
      if (res.ok) {
        toast.success(`Connected to ${selectedProviderMeta.name} in ${res.latencyMs}ms!`);
      } else {
        toast.error(`Connection failed: ${res.message}`);
      }
    } catch (err) {
      setTestResult({
        ok: false,
        latencyMs: 0,
        message: err instanceof Error ? err.message : "Network error",
      });
      toast.error("Connection test failed");
    } finally {
      setTesting(false);
    }
  };

  // A student's own key lives only in this browser and is sent with their AI
  // requests. The site-wide keys are managed by admins in Admin → Integrations.
  const handleSave = () => {
    const cleanKey = apiKey.trim();
    const check = validateProviderApiKey(provider, cleanKey);
    if (!check.ok) {
      toast.error(check.error);
      return;
    }
    setAiStudy({ enabled: true, provider, apiKey: cleanKey });
    setAiStudyProviderSettings(provider, {
      apiKey: cleanKey,
      model: model.trim(),
      baseUrl: baseUrl.trim() || undefined,
    });

    if (cleanKey) {
      toast.success(`${selectedProviderMeta.name} key saved`, {
        description: "It's stored only in this browser and used for your AI requests.",
      });
    } else {
      toast.success(`Switched to ${selectedProviderMeta.name}`, {
        description: serverHasKey
          ? "You'll use the site's built-in key."
          : "Add a key to turn on live AI generation.",
      });
    }
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg rounded-3xl p-6">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
              <Zap className="size-4" />
            </div>
            <div>
              <DialogTitle className="font-serif text-lg font-bold text-slate-900 dark:text-white">
                Configure Google Gemini & Real AI
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
                Activate real-time Google Gemini generation for flashcards, practice quizzes, and
                executive notes.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          {/* Free Tier Recommendation Launchers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-sky-200/80 bg-sky-50/70 p-3 dark:border-sky-900/60 dark:bg-sky-950/40 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-900 dark:text-sky-100">
                  <Cpu className="size-3.5 text-sky-600" /> Google Gemini
                </span>
                <span className="rounded-full bg-sky-200/60 dark:bg-sky-900 px-1.5 py-0.2 text-[9px] font-bold text-sky-800 dark:text-sky-300">
                  1,500/day Free
                </span>
              </div>
              <p className="text-[11px] text-sky-800/80 dark:text-sky-300">
                Official Google AI Studio. Best for syllabus understanding & math.
              </p>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:text-sky-900 dark:text-sky-300 underline"
              >
                <span>Get Free Gemini Key</span>
                <ArrowUpRight className="size-3" />
              </a>
            </div>

            <div className="rounded-2xl border border-orange-200/80 bg-orange-50/70 p-3 dark:border-orange-900/60 dark:bg-orange-950/40 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-900 dark:text-orange-100">
                  <Flame className="size-3.5 text-orange-600" /> Groq LPU
                </span>
                <span className="rounded-full bg-orange-200/60 dark:bg-orange-900 px-1.5 py-0.2 text-[9px] font-bold text-orange-800 dark:text-orange-300">
                  14,400/day Free
                </span>
              </div>
              <p className="text-[11px] text-orange-800/80 dark:text-orange-300">
                World's fastest inference (500 tok/s). Ultra-low latency study sets.
              </p>
              <a
                href="https://console.groq.com/keys"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-700 hover:text-orange-900 dark:text-orange-300 underline"
              >
                <span>Get Free Groq Key</span>
                <ArrowUpRight className="size-3" />
              </a>
            </div>
          </div>

          {/* Provider selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Select AI Engine
            </label>
            <Select
              value={provider}
              onValueChange={(v) => handleProviderChange(v as AiStudyProvider)}
            >
              <SelectTrigger className="h-10 rounded-xl text-xs font-bold">
                <Cpu className="mr-2 size-4 text-blue-600 shrink-0" />
                <SelectValue placeholder="Choose provider" />
              </SelectTrigger>
              <SelectContent>
                {PROVIDERS.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="text-xs font-medium">
                    <span className="flex items-center gap-2">
                      <span>{p.name}</span>
                      {p.freeOption && (
                        <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 text-[10px] font-bold text-emerald-800">
                          Free
                        </span>
                      )}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* API Key input */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                <span>{selectedProviderMeta.name} Key</span>
                {serverHasKey && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.2 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Built-in key available
                  </span>
                )}
              </label>
              <a
                href={selectedProviderMeta.keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                <span>Get API key</span>
                <ExternalLink className="size-3" />
              </a>
            </div>

            <div className="relative">
              <Key className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                name="ai-provider-api-key"
                type={showKey ? "text" : "password"}
                autoComplete="new-password"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                value={apiKey}
                onChange={(e) => handleKeyChange(e.target.value)}
                placeholder={selectedProviderMeta.keyPlaceholder}
                aria-invalid={!keyValidation.ok}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-24 text-xs font-mono outline-none focus:border-blue-600 focus:bg-white dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  className="px-2 py-1 rounded-md text-[10px] font-bold bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1 transition cursor-pointer"
                  title="Paste from clipboard"
                >
                  <Clipboard className="size-3" />
                  <span>Paste</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="p-1 text-slate-400 hover:text-slate-600"
                  title={showKey ? "Hide key" : "Show key"}
                >
                  {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="size-3 shrink-0" />
              {serverHasKey
                ? "Optional — leave blank to use the site's key. Yours stays only in this browser."
                : "Your key stays only in this browser and is never stored on our servers."}
            </p>

            {/* Auto-detected signature / validation error */}
            {apiKey.trim() && (
              <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
                {(() => {
                  if (!keyValidation.ok) {
                    return (
                      <span role="alert" className="font-semibold text-rose-600 dark:text-rose-400">
                        {keyValidation.error}
                      </span>
                    );
                  }
                  const det = detectProviderFromKey(apiKey);
                  if (det && det.confidence !== "low") {
                    return (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="size-3" /> Auto-detected: {det.name} ({det.hint})
                      </span>
                    );
                  }
                  return <span>Key format looks valid — use Test Connection to verify it.</span>;
                })()}
              </div>
            )}
          </div>

          {/* Model selector */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Model Selection
              </label>
              <span className="text-[10px] text-slate-400">1-click presets</span>
            </div>
            <div className="space-y-1.5">
              <Select value={model} onValueChange={setModel}>
                <SelectTrigger className="h-9 rounded-xl text-xs font-semibold w-full">
                  <SelectValue placeholder="Choose model" />
                </SelectTrigger>
                <SelectContent>
                  {selectedProviderMeta.models.map((m) => (
                    <SelectItem key={m} value={m} className="text-xs">
                      {m} {m === "gemini-2.5-flash" && "★ (Recommended)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* 1-Click Model Chips */}
              <div className="flex flex-wrap gap-1.5">
                {selectedProviderMeta.models.slice(0, 3).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModel(m)}
                    className={cn(
                      "px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-all cursor-pointer",
                      model === m
                        ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                        : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
                    )}
                  >
                    {m.replace("gemini-", "").replace("-versatile", "")}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Custom base url if custom */}
          {provider === "custom" && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Custom Base URL
              </label>
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="http://localhost:11434/v1"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 px-3 text-xs outline-none focus:border-blue-600 dark:border-slate-800 dark:bg-slate-900"
              />
            </div>
          )}

          {/* Test connection result pill */}
          {testResult && (
            <div
              className={`rounded-xl p-3 text-xs flex items-start gap-2 ${
                testResult.ok
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                  : "bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600 mt-0.5" />
              ) : (
                <Plug className="size-4 shrink-0 text-rose-600 mt-0.5" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {testResult.ok ? "Connected Successfully" : "Connection Failed"}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed">{testResult.message}</p>
              </div>
            </div>
          )}

          {/* Footer buttons */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={testing || !keyValidation.ok || (!apiKey.trim() && provider !== "custom")}
              onClick={handleTestConnection}
              className="rounded-xl text-xs"
            >
              {testing ? (
                <>
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  Testing...
                </>
              ) : (
                <>
                  <Plug className="mr-1.5 size-3.5 text-blue-600" />
                  Test Connection
                </>
              )}
            </Button>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClose}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!keyValidation.ok}
                onClick={handleSave}
                className="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 font-bold text-white hover:from-blue-700 hover:to-indigo-700 text-xs shadow-xs disabled:opacity-50"
              >
                <Check className="mr-1.5 size-3.5" />
                Save & Activate
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
