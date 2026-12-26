/** Customise everything about one theme, with a live preview of real pages beside the controls. */
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Loader2,
  Megaphone,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Type,
  Wand2,
} from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { autoFixColors, harmonizePalette, isHexColor, normalizeHex } from "@/lib/theme/color";
import { BUILTIN_BY_SLUG, CLASSIC } from "@/lib/theme/builtin-themes";
import {
  CURATED_PALETTES,
  evaluateContrast,
  FONT_PAIRINGS,
  FONTS,
  fontStack,
} from "@/lib/theme/engine";
import { patternUrl } from "@/lib/theme/patterns";
import {
  DECORATION_IDS,
  FONT_KEYS,
  GRADIENT_STYLES,
  INTENSITIES,
  MOTIF_IDS,
  PARTICLE_IDS,
  PATTERN_IDS,
  SHADOW_STYLES,
  type DecorationId,
  type ThemeColorKey,
  type ThemeConfig,
  type ThemeMode,
  type ThemeRecord,
} from "@/lib/theme/types";
import { cn } from "@/lib/utils";

import { Motif, MOTIF_LABELS } from "../motifs";
import { ConfirmDialog, type ConfirmRequest } from "./ConfirmDialog";
import {
  DECORATION_LABELS,
  downloadThemeFile,
  GRADIENT_LABELS,
  PARTICLE_LABELS,
  PATTERN_LABELS,
  SHADOW_LABELS,
} from "./labels";
import { draftTheme, PreviewControls, PreviewFrame, type DeviceKey } from "./PreviewFrame";

type EditorTab = "quick" | "colors" | "style" | "decor" | "banner";

const EDITOR_TABS: { id: EditorTab; label: string; icon: typeof Sparkles }[] = [
  { id: "quick", label: "Quick", icon: Sparkles },
  { id: "colors", label: "Colors", icon: Palette },
  { id: "style", label: "Style", icon: Type },
  { id: "decor", label: "Decor", icon: SlidersHorizontal },
  { id: "banner", label: "Banner", icon: Megaphone },
];

const COLOR_GROUPS: { title: string; hint: string; fields: [ThemeColorKey, string][] }[] = [
  {
    title: "Brand",
    hint: "Primary drives links & focus rings; Accent drives XP & badges; Buttons drives solid CTAs.",
    fields: [
      ["primary", "Primary"],
      ["secondary", "Secondary"],
      ["accent", "Accent / XP"],
      ["button", "Buttons"],
      ["neutral", "Grey tint"],
    ],
  },
  {
    title: "Tibeb threads",
    hint: "The three colours woven into Ethiopian borders, tassels and the logo mark.",
    fields: [
      ["tibeb1", "Main thread"],
      ["tibeb2", "Highlight thread"],
      ["tibeb3", "Edge thread"],
    ],
  },
  {
    title: "Light mode surfaces",
    hint: "Light theme page canvas, elevated cards, body ink and borders.",
    fields: [
      ["background", "Page background"],
      ["surface", "Card surface"],
      ["text", "Body text"],
      ["mutedText", "Muted text"],
      ["border", "Borders"],
    ],
  },
  {
    title: "Dark mode",
    hint: "Dark night canvas, elevated cards and readable light ink.",
    fields: [
      ["darkBackground", "Dark background"],
      ["darkSurface", "Dark cards"],
      ["darkText", "Dark text"],
    ],
  },
  {
    title: "Navigation bar",
    hint: "Top header bar surface and link text in both modes.",
    fields: [
      ["navBackground", "Nav (light)"],
      ["navText", "Nav ink (light)"],
      ["darkNavBackground", "Nav (dark)"],
      ["darkNavText", "Nav ink (dark)"],
    ],
  },
];

const RADIUS_PRESETS = [
  { label: "Sharp", value: 4 },
  { label: "Balanced", value: 10 },
  { label: "Soft", value: 14 },
  { label: "Pill", value: 22 },
] as const;

function ColorField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <div className="space-y-1 rounded-lg border border-border/70 bg-background/60 p-2">
      <Label htmlFor={id} className="block truncate text-[11px] font-medium text-muted-foreground">
        {label}
      </Label>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          aria-label={`${label} colour picker`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="size-7 shrink-0 cursor-pointer rounded-md border border-border bg-transparent p-0.5"
        />
        <Input
          id={id}
          value={text}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            if (isHexColor(e.target.value) && e.target.value.trim().length === 7)
              onChange(normalizeHex(e.target.value));
          }}
          onBlur={() => {
            if (isHexColor(text)) onChange(normalizeHex(text));
            else setText(value);
          }}
          className="h-7 min-w-0 flex-1 px-2 font-mono text-xs"
        />
      </div>
    </div>
  );
}

function Select<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export type EditorSave = {
  slug: string;
  config: ThemeConfig;
  name?: string;
  nameAm?: string;
  description?: string;
  activate: boolean;
};

export function ThemeEditor({
  theme,
  isActive,
  saving,
  onSave,
  onReset,
  onClose,
}: {
  theme: ThemeRecord | null;
  isActive: boolean;
  saving: boolean;
  onSave: (value: EditorSave) => Promise<boolean>;
  onReset: (slug: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [config, setConfig] = useState<ThemeConfig | null>(null);
  const [name, setName] = useState("");
  const [nameAm, setNameAm] = useState("");
  const [description, setDescription] = useState("");
  const [editorTab, setEditorTab] = useState<EditorTab>("quick");
  const [device, setDevice] = useState<DeviceKey>("desktop");
  const [path, setPath] = useState("/");
  const [mode, setMode] = useState<ThemeMode>("light");
  const [panel, setPanel] = useState<"controls" | "preview">("controls");
  const [seedPrimary, setSeedPrimary] = useState("#0284c7");
  const [seedAccent, setSeedAccent] = useState("#d97706");
  const [confirm, setConfirm] = useState<ConfirmRequest>(null);
  const key = theme ? `${theme.slug}:${theme.updatedAt ?? ""}` : "";

  useEffect(() => {
    if (!theme) return;
    setConfig(theme.config);
    setName(theme.name);
    setNameAm(theme.nameAm ?? "");
    setDescription(theme.description);
    setMode(theme.config.defaultMode);
    setSeedPrimary(theme.config.colors.primary);
    setSeedAccent(theme.config.colors.accent);
    setEditorTab("quick");
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const draft = useMemo(
    () => (theme && config ? draftTheme(theme.slug, name || theme.name, config) : null),
    [theme, config, name],
  );
  const contrastReport = useMemo(() => (config ? evaluateContrast(config) : null), [config]);
  const warnings = contrastReport?.warnings ?? [];

  const dirty =
    !!theme &&
    !!config &&
    (JSON.stringify(config) !== JSON.stringify(theme.config) ||
      name !== theme.name ||
      nameAm !== (theme.nameAm ?? "") ||
      description !== theme.description);

  if (!theme || !config || !draft || !contrastReport) return null;

  const set = <K extends keyof ThemeConfig>(field: K, value: ThemeConfig[K]) =>
    setConfig((c) => (c ? { ...c, [field]: value } : c));
  const setBanner = (patch: Partial<ThemeConfig["banner"]>) =>
    set("banner", { ...config.banner, ...patch });
  const setDecoration = (
    id: DecorationId,
    patch: Partial<ThemeConfig["decorations"][DecorationId]>,
  ) => set("decorations", { ...config.decorations, [id]: { ...config.decorations[id], ...patch } });
  const source = theme.builtin
    ? BUILTIN_BY_SLUG.get(theme.slug)!
    : (BUILTIN_BY_SLUG.get(theme.sourceSlug ?? "") ?? CLASSIC);
  const countdownKind =
    config.banner.countdownTo === ""
      ? "none"
      : config.banner.countdownTo.startsWith("next-")
        ? config.banner.countdownTo
        : "custom";

  const close = () => {
    if (!dirty) onClose();
    else
      setConfirm({
        title: "Discard your changes?",
        body: "What you changed in this editor has not been saved.",
        action: "Discard",
        onConfirm: onClose,
      });
  };
  const restore = async () => {
    if (theme.builtin && !theme.customized) {
      setConfig(source.config);
      setMode(source.config.defaultMode);
      return;
    }
    const run = async () => {
      if (await onReset(theme.slug)) onClose();
    };
    if (theme.builtin) return run();
    setConfirm({
      title: `Restore the ${source.name} design?`,
      body: "This replaces everything you customised on this theme.",
      action: "Restore",
      onConfirm: run,
    });
  };
  const save = async (activate: boolean) => {
    const ok = await onSave({
      slug: theme.slug,
      config,
      name: theme.builtin ? undefined : name,
      nameAm: theme.builtin ? undefined : nameAm,
      description: theme.builtin ? undefined : description,
      activate,
    });
    if (ok) onClose();
  };

  const applyMood = (p: (typeof CURATED_PALETTES)[number]) => {
    const colors = harmonizePalette(p.primary, p.accent, p.secondary);
    setSeedPrimary(p.primary);
    setSeedAccent(p.accent);
    setConfig((c) =>
      c
        ? {
            ...c,
            colors,
            ...(p.defaultMode ? { defaultMode: p.defaultMode } : {}),
          }
        : c,
    );
    if (p.defaultMode) setMode(p.defaultMode);
    toast.success(`Applied “${p.name}” palette`);
  };

  const harmonize = () => {
    set("colors", harmonizePalette(seedPrimary, seedAccent));
    toast.success("Generated full light & dark palette from seed colors");
  };

  const fixContrast = () => {
    set("colors", autoFixColors(config.colors));
    toast.success("Contrast adjusted for light & dark readability");
  };

  const applyDecorPreset = (preset: "minimal" | "balanced" | "festive") => {
    if (preset === "minimal") {
      setConfig((c) =>
        c
          ? {
              ...c,
              decorations: {
                headerStrip: { enabled: false, intensity: "subtle" },
                hanging: { enabled: false, intensity: "subtle" },
                heroMotif: { enabled: false, intensity: "subtle" },
                corners: { enabled: false, intensity: "subtle" },
                footerBorder: { enabled: false, intensity: "subtle" },
                logoMark: { enabled: false, intensity: "subtle" },
                particles: { enabled: false, intensity: "subtle" },
                skyline: { enabled: false, intensity: "subtle" },
              },
            }
          : c,
      );
      return;
    }
    if (preset === "balanced") {
      setConfig((c) =>
        c
          ? {
              ...c,
              decorations: {
                headerStrip: { enabled: true, intensity: "subtle" },
                hanging: { enabled: false, intensity: "normal" },
                heroMotif: { enabled: true, intensity: "normal" },
                corners: { enabled: true, intensity: "subtle" },
                footerBorder: { enabled: false, intensity: "subtle" },
                logoMark: { enabled: true, intensity: "normal" },
                particles: { enabled: false, intensity: "subtle" },
                skyline: { enabled: false, intensity: "subtle" },
              },
            }
          : c,
      );
      return;
    }
    setConfig((c) =>
      c
        ? {
            ...c,
            decorations: {
              headerStrip: { enabled: true, intensity: "normal" },
              hanging: { enabled: true, intensity: "normal" },
              heroMotif: { enabled: true, intensity: "rich" },
              corners: { enabled: true, intensity: "normal" },
              footerBorder: { enabled: true, intensity: "normal" },
              logoMark: { enabled: true, intensity: "normal" },
              particles: { enabled: true, intensity: "subtle" },
              skyline: { enabled: true, intensity: "normal" },
            },
          }
        : c,
    );
  };

  const activeDecorCount = DECORATION_IDS.filter((id) => config.decorations[id].enabled).length;

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="flex h-[96dvh] w-[98vw] max-w-[1640px] flex-col gap-3 p-3 sm:p-4"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle className="truncate font-serif text-lg">
                Studio Editor: {name || theme.name}
              </DialogTitle>
              <Badge
                variant={contrastReport.grade === "Needs review" ? "secondary" : "outline"}
                className={cn(
                  "gap-1 text-[10px]",
                  contrastReport.grade !== "Needs review" &&
                    "border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
                )}
              >
                <ShieldCheck className="size-3" /> Contrast {contrastReport.grade}
              </Badge>
              {dirty && (
                <Badge variant="secondary" className="text-[10px]">
                  Unsaved edits
                </Badge>
              )}
            </div>
            <DialogDescription className="text-xs">
              {theme.builtin
                ? "Changes are layered cleanly on top of the built-in design; restore original anytime."
                : `Custom theme derived from ${source.name}.`}
              {isActive && " Live platform theme: saving updates all students."}
            </DialogDescription>
          </div>
          <div
            role="tablist"
            aria-label="Editor panel"
            className="flex rounded-lg border border-border bg-muted/50 p-0.5 lg:hidden"
          >
            {(["controls", "preview"] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={panel === p}
                onClick={() => setPanel(p)}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-semibold capitalize",
                  panel === p ? "bg-card shadow-sm" : "text-muted-foreground",
                )}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[430px_minmax(0,1fr)]">
          {/* Controls Column */}
          <div
            className={cn(
              "flex min-h-0 flex-col gap-2.5 overflow-hidden",
              panel !== "controls" && "hidden lg:flex",
            )}
          >
            {/* Segmented Studio Sub-Tabs */}
            <div
              role="tablist"
              aria-label="Theme studio controls"
              className="grid grid-cols-5 gap-1 rounded-xl border border-border bg-muted/40 p-1"
            >
              {EDITOR_TABS.map((t) => {
                const Icon = t.icon;
                const active = editorTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setEditorTab(t.id)}
                    className={cn(
                      "flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-semibold transition",
                      active
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {warnings.length > 0 && (
              <div
                role="status"
                className="flex items-start justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950"
              >
                <div className="space-y-0.5">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                    {warnings.length} contrast {warnings.length === 1 ? "note" : "notes"}
                  </p>
                  <p className="text-[11px] opacity-90">{warnings[0]}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={fixContrast}
                  className="h-7 shrink-0 border-amber-400 bg-white px-2 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
                >
                  Auto-fix
                </Button>
              </div>
            )}

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
              {editorTab === "quick" && (
                <>
                  <div className="space-y-2.5 rounded-xl border border-border bg-card p-3">
                    <p className="text-xs font-bold text-foreground">Theme identity</p>
                    {theme.builtin ? (
                      <div className="rounded-lg bg-muted/40 p-2.5 text-xs text-muted-foreground">
                        Built-in preset <strong className="text-foreground">{theme.name}</strong> (
                        {theme.nameAm}). Duplicate it from the Gallery to rename or branch your own
                        variant.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label htmlFor="theme-name" className="text-xs text-muted-foreground">
                              Name
                            </Label>
                            <Input
                              id="theme-name"
                              value={name}
                              maxLength={60}
                              onChange={(e) => setName(e.target.value)}
                              className="h-8 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label
                              htmlFor="theme-name-am"
                              className="text-xs text-muted-foreground"
                            >
                              Amharic name
                            </Label>
                            <Input
                              id="theme-name-am"
                              value={nameAm}
                              maxLength={60}
                              onChange={(e) => setNameAm(e.target.value)}
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="theme-desc" className="text-xs text-muted-foreground">
                            Description
                          </Label>
                          <Textarea
                            id="theme-desc"
                            value={description}
                            maxLength={240}
                            rows={2}
                            onChange={(e) => setDescription(e.target.value)}
                            className="text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 rounded-xl border border-border bg-card p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-foreground">Magic Palette Generator</p>
                        <p className="text-[11px] text-muted-foreground">
                          Pick 2 seed colors to derive a contrast-safe light &amp; dark theme.
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-7 gap-1 px-2.5 text-[11px]"
                        onClick={harmonize}
                      >
                        <Wand2 className="size-3" /> Harmonize
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <ColorField
                        id="seed-p"
                        label="Primary Seed"
                        value={isHexColor(seedPrimary) ? seedPrimary : "#0284c7"}
                        onChange={(hex) => setSeedPrimary(hex)}
                      />
                      <ColorField
                        id="seed-a"
                        label="Accent Seed"
                        value={isHexColor(seedAccent) ? seedAccent : "#d97706"}
                        onChange={(hex) => setSeedAccent(hex)}
                      />
                    </div>
                  </div>

                  <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                    <p className="text-xs font-bold text-foreground">Curated Palette Recipes</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CURATED_PALETTES.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyMood(p)}
                          className="flex items-start gap-2 rounded-lg border border-border bg-background/60 p-2 text-left transition hover:border-primary"
                        >
                          <div className="mt-0.5 flex shrink-0 -space-x-1">
                            {[p.primary, p.secondary, p.accent].map((c, idx) => (
                              <span
                                key={idx}
                                className="size-3.5 rounded-full border border-white/80 shadow-xs"
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                          <div className="min-w-0">
                            <span className="block truncate text-[11px] font-semibold text-foreground">
                              {p.name}
                            </span>
                            <span className="block truncate text-[10px] text-muted-foreground">
                              {p.vibe}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                    <p className="text-xs font-bold text-foreground">Font Pairings</p>
                    <div className="grid gap-1.5">
                      {FONT_PAIRINGS.map((pair) => {
                        const selected =
                          config.headingFont === pair.headingFont &&
                          config.bodyFont === pair.bodyFont;
                        return (
                          <button
                            key={pair.id}
                            type="button"
                            onClick={() =>
                              setConfig((c) =>
                                c
                                  ? {
                                      ...c,
                                      headingFont: pair.headingFont,
                                      bodyFont: pair.bodyFont,
                                    }
                                  : c,
                              )
                            }
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition",
                              selected
                                ? "border-primary bg-primary/5 ring-1 ring-primary"
                                : "border-border hover:bg-muted/40",
                            )}
                          >
                            <div className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-foreground">
                                {pair.name}
                              </span>
                              <span className="block truncate text-[10px] text-muted-foreground">
                                {FONTS[pair.headingFont].label} + {FONTS[pair.bodyFont].label}
                              </span>
                            </div>
                            {selected && <Check className="size-3.5 shrink-0 text-primary" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {editorTab === "colors" && (
                <>
                  {/* Contrast Readiness Matrix */}
                  <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                        <CheckCircle2
                          className={cn(
                            "size-3.5",
                            contrastReport.grade === "Needs review"
                              ? "text-amber-500"
                              : "text-emerald-600",
                          )}
                        />
                        WCAG Contrast Readiness ({contrastReport.grade})
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={fixContrast}
                      >
                        Auto-fix colors
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {contrastReport.checks.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-1 rounded-md border border-border/70 bg-background/50 px-2 py-1 text-[11px]"
                        >
                          <span className="truncate text-muted-foreground">{item.label}</span>
                          <span
                            className={cn(
                              "shrink-0 font-mono font-bold",
                              item.pass
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-amber-600",
                            )}
                          >
                            {item.ratio.toFixed(1)}:1
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {COLOR_GROUPS.map((group) => (
                    <div
                      key={group.title}
                      className="space-y-2 rounded-xl border border-border bg-card p-3"
                    >
                      <div>
                        <p className="text-xs font-bold text-foreground">{group.title}</p>
                        <p className="text-[11px] text-muted-foreground">{group.hint}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {group.fields.map(([field, label]) => (
                          <ColorField
                            key={field}
                            id={`c-${field}`}
                            label={label}
                            value={config.colors[field]}
                            onChange={(hex) => set("colors", { ...config.colors, [field]: hex })}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              )}

              {editorTab === "style" && (
                <>
                  <div className="space-y-3 rounded-xl border border-border bg-card p-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-foreground">Default mode</Label>
                      <div className="grid grid-cols-2 gap-2">
                        {(["light", "dark"] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              set("defaultMode", m);
                              setMode(m);
                            }}
                            className={cn(
                              "rounded-lg border px-3 py-2 text-xs font-semibold capitalize transition",
                              config.defaultMode === m
                                ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary"
                                : "border-border text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {m} mode default
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-foreground">Gradient style</Label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {GRADIENT_STYLES.map((g) => {
                          const barStyle =
                            g === "flat"
                              ? config.colors.button
                              : g === "duo"
                                ? `linear-gradient(90deg, ${config.colors.primary}, ${config.colors.button})`
                                : `linear-gradient(90deg, ${config.colors.primary}, ${config.colors.secondary})`;
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => set("gradient", g)}
                              className={cn(
                                "space-y-1.5 rounded-lg border p-2 text-left",
                                config.gradient === g
                                  ? "border-primary ring-1 ring-primary"
                                  : "border-border hover:bg-muted/40",
                              )}
                            >
                              <span
                                className="block h-3 rounded"
                                style={{ background: barStyle }}
                              />
                              <span className="block text-[11px] font-semibold">
                                {GRADIENT_LABELS[g].title}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-border bg-card p-3">
                    <p className="text-xs font-bold text-foreground">Typography specimen</p>
                    <div
                      className="rounded-xl border border-border p-3"
                      style={{
                        backgroundColor:
                          mode === "dark" ? config.colors.darkSurface : config.colors.surface,
                        color: mode === "dark" ? config.colors.darkText : config.colors.text,
                      }}
                    >
                      <p
                        className="text-base font-bold leading-snug"
                        style={{ fontFamily: fontStack(config.headingFont) }}
                      >
                        Master your exit exams
                      </p>
                      <p
                        className="mt-1 text-xs opacity-80"
                        style={{ fontFamily: fontStack(config.bodyFont) }}
                      >
                        Study verified Ethiopian university courses and earn real rewards.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Select
                        id="f-heading"
                        label="Heading font"
                        value={config.headingFont}
                        options={FONT_KEYS.map((k) => [k, FONTS[k].label])}
                        onChange={(v) => set("headingFont", v)}
                      />
                      <Select
                        id="f-body"
                        label="Body font"
                        value={config.bodyFont}
                        options={FONT_KEYS.map((k) => [k, FONTS[k].label])}
                        onChange={(v) => set("bodyFont", v)}
                      />
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-border bg-card p-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-foreground">Corner radius</span>
                        <span className="font-mono font-semibold text-primary">
                          {config.radius}px
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {RADIUS_PRESETS.map((rp) => (
                          <button
                            key={rp.label}
                            type="button"
                            onClick={() => set("radius", rp.value)}
                            className={cn(
                              "rounded-md border py-1 text-[11px] font-semibold",
                              config.radius === rp.value
                                ? "border-primary bg-primary/10 text-foreground"
                                : "border-border text-muted-foreground",
                            )}
                          >
                            {rp.label}
                          </button>
                        ))}
                      </div>
                      <Slider
                        aria-label="Corner radius"
                        min={0}
                        max={24}
                        step={1}
                        value={[config.radius]}
                        onValueChange={([v]) => set("radius", v)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-foreground">Elevation shadow</Label>
                      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                        {SHADOW_STYLES.map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => set("shadow", s)}
                            className={cn(
                              "rounded-lg border px-2 py-1.5 text-[11px] font-semibold capitalize",
                              config.shadow === s
                                ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary"
                                : "border-border text-muted-foreground",
                            )}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {editorTab === "decor" && (
                <>
                  <div className="space-y-2.5 rounded-xl border border-border bg-card p-3">
                    <p className="text-xs font-bold text-foreground">Background tile pattern</p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {PATTERN_IDS.map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            set("pattern", id);
                            if (id !== "none" && config.patternOpacity === 0) {
                              set("patternOpacity", 0.06);
                            }
                          }}
                          aria-pressed={config.pattern === id}
                          className={cn(
                            "h-14 rounded-lg border text-[10px] font-semibold",
                            config.pattern === id
                              ? "border-primary ring-2 ring-primary"
                              : "border-border",
                          )}
                          style={{
                            backgroundColor: config.colors.background,
                            backgroundImage: patternUrl(id, config.colors.primary, 0.35),
                            color: config.colors.text,
                          }}
                        >
                          <span className="rounded bg-card/90 px-1 text-foreground">
                            {PATTERN_LABELS[id]}
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Pattern visibility</span>
                        <span className="font-mono font-semibold text-foreground">
                          {Math.round(config.patternOpacity * 100)}%
                        </span>
                      </div>
                      <Slider
                        aria-label="Pattern strength"
                        min={0}
                        max={25}
                        step={1}
                        value={[Math.round(config.patternOpacity * 100)]}
                        onValueChange={([v]) => set("patternOpacity", v / 100)}
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5 rounded-xl border border-border bg-card p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-foreground">
                        Illustration &amp; layers ({activeDecorCount}/{DECORATION_IDS.length} on)
                      </p>
                      <div className="flex gap-1">
                        {(["minimal", "balanced", "festive"] as const).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => applyDecorPreset(preset)}
                            className="rounded-md border border-border bg-background px-2 py-0.5 text-[10px] font-semibold capitalize text-muted-foreground hover:text-foreground"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {MOTIF_IDS.map((id) => (
                        <button
                          key={id}
                          type="button"
                          title={MOTIF_LABELS[id]}
                          aria-label={MOTIF_LABELS[id]}
                          aria-pressed={config.motif === id}
                          onClick={() => set("motif", id)}
                          className={cn(
                            "grid h-14 place-items-center rounded-lg border bg-background",
                            config.motif === id
                              ? "border-primary ring-2 ring-primary"
                              : "border-border",
                          )}
                          style={
                            {
                              "--s2e-deco-1": config.colors.primary,
                              "--s2e-deco-2": config.colors.secondary,
                              "--s2e-deco-3": config.colors.accent,
                              "--s2e-deco-bg": config.colors.background,
                              "--s2e-tibeb-1": config.colors.tibeb1,
                              "--s2e-tibeb-2": config.colors.tibeb2,
                              "--s2e-tibeb-3": config.colors.tibeb3,
                            } as CSSProperties
                          }
                        >
                          {id === "none" ? (
                            <span className="text-[10px] text-muted-foreground">None</span>
                          ) : (
                            <Motif id={id} className="size-10" />
                          )}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      {DECORATION_IDS.map((id) => (
                        <div
                          key={id}
                          className="flex items-center gap-2.5 rounded-lg border border-border p-2"
                        >
                          <Switch
                            id={`d-${id}`}
                            checked={config.decorations[id].enabled}
                            onCheckedChange={(v) => setDecoration(id, { enabled: v })}
                          />
                          <Label htmlFor={`d-${id}`} className="min-w-0 flex-1 cursor-pointer">
                            <span className="block text-xs font-semibold">
                              {DECORATION_LABELS[id][0]}
                            </span>
                            <span className="block truncate text-[10px] font-normal text-muted-foreground">
                              {DECORATION_LABELS[id][1]}
                            </span>
                          </Label>
                          <select
                            aria-label={`${DECORATION_LABELS[id][0]} strength`}
                            value={config.decorations[id].intensity}
                            onChange={(e) =>
                              setDecoration(id, {
                                intensity: e.target.value as (typeof INTENSITIES)[number],
                              })
                            }
                            disabled={!config.decorations[id].enabled}
                            className="h-7 rounded-md border border-border bg-background px-1.5 text-[11px] disabled:opacity-40"
                          >
                            {INTENSITIES.map((i) => (
                              <option key={i} value={i}>
                                {i}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Select
                        id="f-particle"
                        label="Particle shape"
                        value={config.particle}
                        options={PARTICLE_IDS.map((p) => [p, PARTICLE_LABELS[p]])}
                        onChange={(v) => set("particle", v)}
                      />
                      <Select
                        id="f-speed"
                        label="Animation speed"
                        value={config.animation.speed}
                        options={[
                          ["slow", "Slow"],
                          ["normal", "Normal"],
                        ]}
                        onChange={(v) => set("animation", { ...config.animation, speed: v })}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <Label htmlFor="f-anim" className="text-xs">
                        Enable subtle ambient motion
                      </Label>
                      <Switch
                        id="f-anim"
                        checked={config.animation.enabled}
                        onCheckedChange={(v) =>
                          set("animation", { ...config.animation, enabled: v })
                        }
                      />
                    </div>
                  </div>
                </>
              )}

              {editorTab === "banner" && (
                <div className="space-y-3 rounded-xl border border-border bg-card p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <Label htmlFor="b-on" className="text-xs font-bold">
                        Seasonal announcement banner
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        Shown below navigation on public &amp; student pages.
                      </p>
                    </div>
                    <Switch
                      id="b-on"
                      checked={config.banner.enabled}
                      onCheckedChange={(v) => setBanner({ enabled: v })}
                    />
                  </div>

                  {/* Quick inline banner preview */}
                  <div
                    className="rounded-xl border border-border p-3"
                    style={{
                      background: `linear-gradient(100deg, ${config.colors.surface}, color-mix(in oklab, ${config.colors.accent} 16%, ${config.colors.surface}))`,
                      color: config.colors.text,
                    }}
                  >
                    {config.banner.bilingual && config.banner.titleAm && (
                      <p lang="am" className="s2e-am text-lg font-bold">
                        {config.banner.titleAm}
                      </p>
                    )}
                    <p className="font-serif text-sm font-bold">
                      {config.banner.title || "Seasonal greeting headline"}
                    </p>
                    <p className="text-xs opacity-75">
                      {config.banner.message || "Optional bilingual message for your students."}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <Label htmlFor="b-both" className="text-xs font-bold">
                        Amharic greeting on top
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        English readers see the Amharic title large, with the English under it.
                      </p>
                    </div>
                    <Switch
                      id="b-both"
                      checked={config.banner.bilingual}
                      onCheckedChange={(v) => setBanner({ bilingual: v })}
                    />
                  </div>

                  {(
                    [
                      ["title", "Title (English)", 80],
                      ["message", "Message (English)", 160],
                      ["titleAm", "Title (Amharic)", 80],
                      ["messageAm", "Message (Amharic)", 160],
                    ] as const
                  ).map(([field, label, max]) => (
                    <div key={field} className="space-y-1">
                      <Label htmlFor={`b-${field}`} className="text-xs text-muted-foreground">
                        {label}
                      </Label>
                      <Input
                        id={`b-${field}`}
                        value={config.banner[field]}
                        maxLength={max}
                        onChange={(e) => setBanner({ [field]: e.target.value })}
                      />
                    </div>
                  ))}
                  <Select
                    id="b-count"
                    label="Countdown"
                    value={countdownKind}
                    options={[
                      ["none", "No countdown"],
                      ["next-new-year", "To the next Gregorian New Year"],
                      ["next-enkutatash", "To the next Enkutatash"],
                      ["custom", "To a custom date & time"],
                    ]}
                    onChange={(v) =>
                      setBanner({
                        countdownTo:
                          v === "none"
                            ? ""
                            : v === "custom"
                              ? new Date(Date.now() + 7 * 86_400_000).toISOString()
                              : v,
                      })
                    }
                  />
                  {countdownKind === "custom" && (
                    <div className="space-y-1">
                      <Label htmlFor="b-when" className="text-xs text-muted-foreground">
                        Counts down to (local time)
                      </Label>
                      <Input
                        id="b-when"
                        type="datetime-local"
                        value={toLocalInput(config.banner.countdownTo)}
                        onChange={(e) =>
                          e.target.value &&
                          setBanner({ countdownTo: new Date(e.target.value).toISOString() })
                        }
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label htmlFor="b-link" className="text-xs text-muted-foreground">
                        CTA Link (/path or https)
                      </Label>
                      <Input
                        id="b-link"
                        value={config.banner.linkUrl}
                        placeholder="/rewards"
                        onChange={(e) => setBanner({ linkUrl: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="b-label" className="text-xs text-muted-foreground">
                        CTA Label
                      </Label>
                      <Input
                        id="b-label"
                        value={config.banner.linkLabel}
                        maxLength={40}
                        onChange={(e) => setBanner({ linkLabel: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Multi-Page Preview Column */}
          <div
            className={cn(
              "flex min-h-0 min-w-0 flex-col gap-2",
              panel !== "preview" && "hidden lg:flex",
            )}
          >
            <PreviewControls
              device={device}
              onDevice={setDevice}
              path={path}
              onPath={setPath}
              mode={mode}
              onMode={setMode}
            />
            <PreviewFrame
              theme={draft}
              mode={mode}
              path={path}
              device={device}
              className="flex-1 rounded-xl border border-border bg-muted/40 p-2"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={saving || (theme.builtin && !theme.customized && !dirty)}
              onClick={() => void restore()}
            >
              <RotateCcw className="size-3.5" />{" "}
              {theme.builtin ? "Restore built-in" : `Restore ${source.name}`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5"
              onClick={() =>
                downloadThemeFile({
                  slug: theme.slug,
                  name: name || theme.name,
                  nameAm,
                  description,
                  sourceSlug: theme.sourceSlug,
                  config,
                })
              }
            >
              <Download className="size-3.5" /> Export JSON
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void save(false)}
              disabled={!dirty || saving}
              className="gap-1.5"
            >
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" />
              )}{" "}
              Save
            </Button>
            {!isActive && theme.enabled && (
              <Button
                size="sm"
                onClick={() => void save(true)}
                disabled={saving}
                className="gap-1.5"
              >
                <Check className="size-3.5" /> Save &amp; activate
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </Dialog>
  );
}
