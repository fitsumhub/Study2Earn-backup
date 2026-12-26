/**
 * Guided dialog to create a new custom theme (from a starter/mood + seed palette generator)
 * or import a shared `.json` theme file, with a live MiniPreview and WCAG contrast readout.
 */
import {
  FileJson,
  Loader2,
  Moon,
  Palette,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Upload,
  Wand2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { BUILTIN_BY_SLUG, BUILTIN_THEMES, CLASSIC } from "@/lib/theme/builtin-themes";
import { harmonizePalette, isHexColor } from "@/lib/theme/color";
import { CURATED_PALETTES, evaluateContrast, FONT_PAIRINGS, FONTS } from "@/lib/theme/engine";
import { patternUrl } from "@/lib/theme/patterns";
import { PATTERN_IDS, type ThemeConfig, type ThemeMode } from "@/lib/theme/types";
import { cn } from "@/lib/utils";

import { PATTERN_LABELS, parseThemeImportJson } from "./labels";
import { MiniPreview } from "./MiniPreview";
import { useCard3DTilt } from "./use-card-3d-tilt";

export type CreateThemeSubmit = {
  starterSlug: string;
  name: string;
  nameAm: string;
  description: string;
  config: ThemeConfig;
  activate: boolean;
  openEditor: boolean;
};

export function ThemeCreateDialog({
  open,
  initialTab = "create",
  saving,
  onCreate,
  onClose,
}: {
  open: boolean;
  initialTab?: "create" | "import";
  saving: boolean;
  onCreate: (payload: CreateThemeSubmit) => Promise<void>;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"create" | "import">(initialTab);
  const [name, setName] = useState("");
  const [nameAm, setNameAm] = useState("");
  const [description, setDescription] = useState("");
  const [starterSlug, setStarterSlug] = useState(CLASSIC.slug);
  const [config, setConfig] = useState<ThemeConfig>(CLASSIC.config);
  const [seedPrimary, setSeedPrimary] = useState(CLASSIC.config.colors.primary);
  const [seedAccent, setSeedAccent] = useState(CLASSIC.config.colors.accent);
  const [previewMode, setPreviewMode] = useState<ThemeMode>("light");
  const [activate, setActivate] = useState(false);

  const [jsonText, setJsonText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const previewTilt = useCard3DTilt<HTMLDivElement>({ maxTilt: 6.5 });

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setName("");
    setNameAm("");
    setDescription("");
    setStarterSlug(CLASSIC.slug);
    setConfig(CLASSIC.config);
    setSeedPrimary(CLASSIC.config.colors.primary);
    setSeedAccent(CLASSIC.config.colors.accent);
    setPreviewMode(CLASSIC.config.defaultMode);
    setActivate(false);
    setJsonText("");
    setImportError(null);
  }, [open, initialTab]);

  const parsedImport = useMemo(() => {
    if (!jsonText.trim()) return null;
    try {
      const res = parseThemeImportJson(jsonText);
      return { ok: true as const, data: res };
    } catch (err) {
      return { ok: false as const, error: (err as Error).message };
    }
  }, [jsonText]);

  const activeConfig = tab === "import" && parsedImport?.ok ? parsedImport.data.config : config;
  const contrastInfo = useMemo(() => evaluateContrast(activeConfig), [activeConfig]);

  const applyStarter = (slug: string) => {
    const base = BUILTIN_BY_SLUG.get(slug) ?? CLASSIC;
    setStarterSlug(base.slug);
    setConfig(base.config);
    setSeedPrimary(base.config.colors.primary);
    setSeedAccent(base.config.colors.accent);
    setPreviewMode(base.config.defaultMode);
  };

  const applyMood = (p: (typeof CURATED_PALETTES)[number]) => {
    const nextColors = harmonizePalette(p.primary, p.accent, p.secondary);
    setSeedPrimary(p.primary);
    setSeedAccent(p.accent);
    const nextMode = p.defaultMode ?? config.defaultMode;
    setPreviewMode(nextMode);
    setConfig((prev) => ({
      ...prev,
      defaultMode: nextMode,
      colors: nextColors,
    }));
  };

  const runHarmonize = () => {
    const colors = harmonizePalette(seedPrimary, seedAccent);
    setConfig((prev) => ({ ...prev, colors }));
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? "");
      setJsonText(content);
      setImportError(null);
      try {
        const parsed = parseThemeImportJson(content);
        if (!name.trim()) setName(parsed.name);
        if (!nameAm.trim() && parsed.nameAm) setNameAm(parsed.nameAm);
        if (!description.trim() && parsed.description) setDescription(parsed.description);
        setPreviewMode(parsed.config.defaultMode);
      } catch (err) {
        setImportError((err as Error).message);
      }
    };
    reader.readAsText(file);
  };

  const canSubmit =
    tab === "create"
      ? name.trim().length >= 2 && !saving
      : !!parsedImport?.ok &&
        (name.trim().length >= 2 || parsedImport.data.name.length >= 2) &&
        !saving;

  const submit = async (openEditor: boolean) => {
    if (tab === "import") {
      if (!parsedImport?.ok) {
        setImportError(parsedImport?.error ?? "Paste valid theme JSON first.");
        return;
      }
      const data = parsedImport.data;
      const baseExists = BUILTIN_BY_SLUG.has(data.baseSlug) ? data.baseSlug : CLASSIC.slug;
      await onCreate({
        starterSlug: baseExists,
        name: (name.trim() || data.name).slice(0, 60),
        nameAm: (nameAm.trim() || data.nameAm).slice(0, 60),
        description: (description.trim() || data.description).slice(0, 240),
        config: data.config,
        activate,
        openEditor,
      });
      return;
    }

    await onCreate({
      starterSlug,
      name: name.trim(),
      nameAm: nameAm.trim(),
      description:
        description.trim() ||
        `Custom theme built from ${BUILTIN_BY_SLUG.get(starterSlug)?.name ?? "Classic"}.`,
      config,
      activate,
      openEditor,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-4xl overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif text-xl">
            <Sparkles className="size-5 text-brand-gold" /> Create Platform Theme
          </DialogTitle>
          <DialogDescription>
            Build a custom palette with automatic WCAG contrast harmony or import an exported
            Study2Earn theme JSON.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as "create" | "import")}>
          <TabsList className="grid w-full max-w-sm grid-cols-2">
            <TabsTrigger value="create" className="gap-1.5">
              <Palette className="size-3.5" /> Visual Builder
            </TabsTrigger>
            <TabsTrigger value="import" className="gap-1.5">
              <FileJson className="size-3.5" /> Import JSON
            </TabsTrigger>
          </TabsList>

          <div className="mt-4 grid gap-5 lg:grid-cols-[1.25fr_0.95fr]">
            <div className="space-y-4">
              {/* Shared Name / Amharic / Description */}
              <div className="grid gap-3 rounded-xl border border-border bg-muted/20 p-3.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="ct-name" className="text-xs font-semibold">
                    Theme name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="ct-name"
                    value={name}
                    maxLength={60}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      tab === "import" && parsedImport?.ok
                        ? parsedImport.data.name
                        : "e.g., Bahir Dar Spring"
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ct-name-am" className="text-xs font-semibold">
                    Amharic subtitle (optional)
                  </Label>
                  <Input
                    id="ct-name-am"
                    value={nameAm}
                    maxLength={60}
                    onChange={(e) => setNameAm(e.target.value)}
                    placeholder="e.g., ባሕር ዳር ጸደይ"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="ct-desc" className="text-xs font-semibold">
                    Description
                  </Label>
                  <Input
                    id="ct-desc"
                    value={description}
                    maxLength={240}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief note for admins about when to use this theme"
                  />
                </div>
              </div>

              <TabsContent value="create" className="mt-0 space-y-4">
                <div className="space-y-2 rounded-xl border border-border p-3.5">
                  <Label htmlFor="ct-starter" className="text-xs font-semibold">
                    1. Starting blueprint
                  </Label>
                  <select
                    id="ct-starter"
                    value={starterSlug}
                    onChange={(e) => applyStarter(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
                  >
                    {BUILTIN_THEMES.map((t) => (
                      <option key={t.slug} value={t.slug}>
                        {t.name} ({t.config.defaultMode})
                      </option>
                    ))}
                  </select>

                  <p className="pt-1 text-xs font-semibold text-muted-foreground">
                    Or apply a curated palette mood
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {CURATED_PALETTES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyMood(p)}
                        className="s2e-3d-pill flex flex-col gap-1 rounded-lg border border-border bg-card p-2 text-left hover:border-primary"
                      >
                        <div className="flex items-center gap-1">
                          <span
                            className="size-3 rounded-full border border-black/10"
                            style={{ backgroundColor: p.primary }}
                          />
                          <span
                            className="size-3 rounded-full border border-black/10"
                            style={{ backgroundColor: p.secondary }}
                          />
                          <span
                            className="size-3 rounded-full border border-black/10"
                            style={{ backgroundColor: p.accent }}
                          />
                        </div>
                        <span className="truncate text-[11px] font-semibold text-foreground">
                          {p.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-border p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-foreground">
                        2. Magic Seed Color Generator
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Pick primary + accent colors and generate readable light &amp; dark tokens.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-8 gap-1.5 text-xs"
                      onClick={runHarmonize}
                    >
                      <Wand2 className="size-3.5" /> Harmonize Colors
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label="Seed primary colour"
                        value={isHexColor(seedPrimary) ? seedPrimary : "#0284c7"}
                        onChange={(e) => {
                          setSeedPrimary(e.target.value);
                          setConfig((prev) => ({
                            ...prev,
                            colors: harmonizePalette(e.target.value, seedAccent),
                          }));
                        }}
                        className="size-9 shrink-0 cursor-pointer rounded-lg border border-border bg-transparent p-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <Label htmlFor="ct-seed-p" className="text-[11px] text-muted-foreground">
                          Primary Seed
                        </Label>
                        <Input
                          id="ct-seed-p"
                          value={seedPrimary}
                          onChange={(e) => setSeedPrimary(e.target.value)}
                          className="h-7 font-mono text-xs"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label="Seed accent colour"
                        value={isHexColor(seedAccent) ? seedAccent : "#d97706"}
                        onChange={(e) => {
                          setSeedAccent(e.target.value);
                          setConfig((prev) => ({
                            ...prev,
                            colors: harmonizePalette(seedPrimary, e.target.value),
                          }));
                        }}
                        className="size-9 shrink-0 cursor-pointer rounded-lg border border-border bg-transparent p-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <Label htmlFor="ct-seed-a" className="text-[11px] text-muted-foreground">
                          Accent Seed
                        </Label>
                        <Input
                          id="ct-seed-a"
                          value={seedAccent}
                          onChange={(e) => setSeedAccent(e.target.value)}
                          className="h-7 font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 rounded-xl border border-border p-3.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="ct-pairing" className="text-xs font-semibold">
                      3. Font Pairing
                    </Label>
                    <select
                      id="ct-pairing"
                      value={
                        FONT_PAIRINGS.find(
                          (f) =>
                            f.headingFont === config.headingFont && f.bodyFont === config.bodyFont,
                        )?.id ?? "custom"
                      }
                      onChange={(e) => {
                        const pair = FONT_PAIRINGS.find((f) => f.id === e.target.value);
                        if (pair) {
                          setConfig((prev) => ({
                            ...prev,
                            headingFont: pair.headingFont,
                            bodyFont: pair.bodyFont,
                          }));
                        }
                      }}
                      className="h-9 w-full rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                    >
                      {FONT_PAIRINGS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({FONTS[p.headingFont].label} + {FONTS[p.bodyFont].label})
                        </option>
                      ))}
                      <option value="custom">Custom from blueprint</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ct-pattern" className="text-xs font-semibold">
                      Surface Pattern
                    </Label>
                    <select
                      id="ct-pattern"
                      value={config.pattern}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          pattern: e.target.value as (typeof PATTERN_IDS)[number],
                          patternOpacity:
                            e.target.value === "none" ? 0 : Math.max(0.05, prev.patternOpacity),
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                    >
                      {PATTERN_IDS.map((pid) => (
                        <option key={pid} value={pid}>
                          {PATTERN_LABELS[pid]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Corner radius</span>
                      <span className="font-mono font-semibold text-foreground">
                        {config.radius}px
                      </span>
                    </div>
                    <Slider
                      aria-label="New theme corner radius"
                      min={0}
                      max={24}
                      step={1}
                      value={[config.radius]}
                      onValueChange={([r]) => setConfig((prev) => ({ ...prev, radius: r }))}
                    />
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="import" className="mt-0 space-y-3">
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-center">
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => handleFile(e.target.files?.[0])}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    onClick={() => fileRef.current?.click()}
                  >
                    <Upload className="size-4" /> Choose .s2e-theme.json file
                  </Button>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Or paste JSON exported from Study2Earn Theme Studio below.
                  </p>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ct-json" className="text-xs font-semibold">
                    Theme JSON payload
                  </Label>
                  <Textarea
                    id="ct-json"
                    rows={8}
                    value={jsonText}
                    onChange={(e) => {
                      setJsonText(e.target.value);
                      setImportError(null);
                    }}
                    placeholder='{"format":"study2earn-theme-v1","name":"My Theme","config":{...}}'
                    className="font-mono text-xs"
                  />
                  {(importError || (parsedImport && !parsedImport.ok)) && (
                    <p className="text-xs font-medium text-destructive">
                      {importError ?? (parsedImport && !parsedImport.ok ? parsedImport.error : "")}
                    </p>
                  )}
                  {parsedImport?.ok && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      Valid theme detected: <strong>{parsedImport.data.name}</strong> (
                      {FONTS[parsedImport.data.config.headingFont].label} headings,{" "}
                      {PATTERN_LABELS[parsedImport.data.config.pattern]} texture).
                    </p>
                  )}
                </div>
              </TabsContent>
            </div>

            {/* Live Preview & Readiness Column */}
            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Live Preview
                </span>
                <div className="flex rounded-lg border border-border bg-muted/40 p-0.5">
                  {(["light", "dark"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setPreviewMode(m);
                        if (tab === "create") {
                          setConfig((prev) => ({ ...prev, defaultMode: m }));
                        }
                      }}
                      className={cn(
                        "flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold capitalize",
                        previewMode === m
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {m === "light" ? <Sun className="size-3" /> : <Moon className="size-3" />}
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="s2e-3d-stage">
                <div
                  ref={previewTilt.ref}
                  {...previewTilt.tiltHandlers}
                  style={{ "--s2e-card-glow": activeConfig.colors.primary } as CSSProperties}
                  className="s2e-3d-card group overflow-hidden rounded-xl border border-border"
                >
                  <MiniPreview
                    config={activeConfig}
                    mode={previewMode}
                    titleAm={nameAm.trim() || undefined}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Palette strip</span>
                  <Badge
                    variant={contrastInfo.grade === "Needs review" ? "secondary" : "outline"}
                    className={cn(
                      "text-[10px]",
                      contrastInfo.grade !== "Needs review" &&
                        "border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
                    )}
                  >
                    Contrast {contrastInfo.grade}
                  </Badge>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {(
                    [
                      ["Primary", activeConfig.colors.primary],
                      ["Secondary", activeConfig.colors.secondary],
                      ["Accent", activeConfig.colors.accent],
                      ["Button", activeConfig.colors.button],
                      ["Dark", activeConfig.colors.darkSurface],
                    ] as const
                  ).map(([lbl, hex]) => (
                    <div key={lbl} className="space-y-1 text-center">
                      <span
                        className="block h-6 rounded-md border border-black/10"
                        style={{ backgroundColor: hex }}
                        title={`${lbl}: ${hex}`}
                      />
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {lbl}
                      </span>
                    </div>
                  ))}
                </div>
                <div
                  className="flex items-center justify-between rounded-lg border border-border px-2.5 py-2 text-[11px]"
                  style={{
                    backgroundColor: activeConfig.colors.background,
                    backgroundImage: patternUrl(
                      activeConfig.pattern,
                      activeConfig.colors.primary,
                      Math.max(0.18, activeConfig.patternOpacity * 2),
                    ),
                    color: activeConfig.colors.text,
                  }}
                >
                  <span className="rounded bg-card/90 px-1.5 py-0.5 font-semibold text-foreground">
                    {FONTS[activeConfig.headingFont].label} + {FONTS[activeConfig.bodyFont].label}
                  </span>
                  <span className="rounded bg-card/90 px-1.5 py-0.5 text-muted-foreground">
                    {PATTERN_LABELS[activeConfig.pattern]} · {activeConfig.radius}px
                  </span>
                </div>
              </div>

              <label
                htmlFor="ct-activate"
                className="mt-auto flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs"
              >
                <input
                  id="ct-activate"
                  name="activateImmediately"
                  type="checkbox"
                  checked={activate}
                  onChange={(e) => setActivate(e.target.checked)}
                  className="size-4 accent-primary"
                />
                <span>Activate this theme for all students immediately</span>
              </label>
            </div>
          </div>
        </Tabs>

        <DialogFooter className="gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="outline"
            onClick={() => void submit(false)}
            disabled={!canSubmit}
            className="gap-1.5"
          >
            {saving && <Loader2 className="size-4 animate-spin" />}
            Create Theme
          </Button>
          <Button onClick={() => void submit(true)} disabled={!canSubmit} className="gap-1.5">
            {saving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <SlidersHorizontal className="size-4" />
            )}
            Create &amp; Customize
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
