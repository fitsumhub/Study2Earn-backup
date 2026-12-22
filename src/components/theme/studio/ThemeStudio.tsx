/**
 * Appearance → Theme Management. Used by both the admin dashboard and the studio (/cms). Saving
 * needs a real administrator account on the server; the browser-only admin login is not enough.
 */
import {
  CalendarClock,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Eye,
  FileJson,
  Loader2,
  LogIn,
  Megaphone,
  Monitor,
  Moon,
  MoreHorizontal,
  Palette,
  Plus,
  Power,
  Radio,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";

import { requestAuth } from "@/components/platform/auth-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { errorMessage } from "@/lib/api/client";
import {
  activateThemeFn,
  deleteScheduleFn,
  deleteThemeFn,
  duplicateThemeFn,
  resetPlatformThemeFn,
  resetThemeCustomisationFn,
  saveScheduleFn,
  saveThemeFn,
  setScheduleOverridesFn,
  setThemeEnabledFn,
  setThemeOfferedFn,
} from "@/lib/api/theme.functions";
import { roleCan } from "@/lib/platform/constants";
import { DEFAULT_THEME, DEFAULT_THEME_SLUG } from "@/lib/theme/builtin-themes";
import { evaluateContrast, FONTS } from "@/lib/theme/engine";
import { MOTIF_LABELS } from "../motifs";
import { allOccurrences } from "@/lib/theme/schedule";
import {
  DECORATION_IDS,
  THEME_CATEGORIES,
  THEME_CATEGORY_LABELS,
  type ThemeCategory,
  type ThemeMode,
  type ThemeRecord,
  type ThemeSchedule,
} from "@/lib/theme/types";
import { cn } from "@/lib/utils";

import { ActivityView } from "./ActivityView";
import { ConfirmDialog, type ConfirmRequest } from "./ConfirmDialog";
import { formatInZone, formatRange } from "./format";
import { downloadThemeFile, PATTERN_LABELS, serializeThemeExport, SHADOW_LABELS } from "./labels";
import { MiniPreview } from "./MiniPreview";
import { PreviewDialog } from "./PreviewDialog";
import { ScheduleDialog, type ScheduleDraft, type ScheduleRequest } from "./ScheduleDialog";
import { ScheduleView } from "./ScheduleView";
import { ThemeCreateDialog, type CreateThemeSubmit } from "./ThemeCreateDialog";
import { ThemeEditor, type EditorSave } from "./ThemeEditor";
import { useCard3DTilt } from "./use-card-3d-tilt";
import { useThemeStudio, type ThemeStudioApi } from "./use-theme-studio";

type PreviewModeFilter = "auto" | ThemeMode;
type SortKey = "featured" | "name" | "active-first";

function GateCard({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof LogIn;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
      <Icon className="mx-auto size-8 text-brand-navy" aria-hidden="true" />
      <h2 className="mt-3 font-serif text-xl font-bold text-foreground">{title}</h2>
      <div className="mt-2 space-y-3 text-sm text-muted-foreground">{children}</div>
    </div>
  );
}

export function ThemeStudio() {
  const { user, loading, signOut } = usePlatformSession();
  const allowed = !!user && roleCan(user.role, "theme.manage");
  const api = useThemeStudio(allowed);

  if (loading) return <Loading />;
  if (!user) {
    return (
      <GateCard icon={LogIn} title="Sign in to manage themes">
        <p>
          Theme changes are saved on the server and shown to every student, so they need an
          administrator account.
        </p>
        <Button
          onClick={() =>
            void requestAuth("Sign in with an administrator account to manage themes.")
          }
        >
          Sign in
        </Button>
      </GateCard>
    );
  }
  if (!allowed) {
    return (
      <GateCard icon={ShieldAlert} title="Administrators only">
        <p>
          You're signed in as {user.name} ({user.role}). Only an administrator can change the
          platform theme.
        </p>
        <Button
          variant="outline"
          onClick={() =>
            void signOut().then(() => requestAuth("Sign in with an administrator account."))
          }
        >
          Use another account
        </Button>
      </GateCard>
    );
  }
  if (api.query.isError) {
    return (
      <GateCard icon={ShieldAlert} title="Couldn't load the themes">
        <p>{errorMessage(api.query.error)}</p>
        <Button onClick={() => void api.query.refetch()}>Try again</Button>
      </GateCard>
    );
  }
  if (!api.data) return <Loading />;
  return <Studio api={api} />;
}

const Loading = () => (
  <div className="grid place-items-center py-24 text-muted-foreground" role="status">
    <Loader2 className="size-6 animate-spin" />
    <span className="sr-only">Loading themes…</span>
  </div>
);

function Studio({ api }: { api: ThemeStudioApi }) {
  const studio = api.data!;
  const [tab, setTab] = useState("gallery");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ThemeCategory | "all">("all");
  const [galleryMode, setGalleryMode] = useState<PreviewModeFilter>("auto");
  const [onlyCustomized, setOnlyCustomized] = useState(false);
  const [onlyBanner, setOnlyBanner] = useState(false);
  const [onlyScheduled, setOnlyScheduled] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>("featured");

  const [previewSlug, setPreviewSlug] = useState<string | null>(null);
  const [editSlug, setEditSlug] = useState<string | null>(null);
  const [createModal, setCreateModal] = useState<"create" | "import" | null>(null);
  const [scheduling, setScheduling] = useState<ScheduleRequest>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest>(null);

  const themes = studio.themes;
  const liveSlug = studio.current.slug;
  const defaultSlug = studio.activation.slug;
  const bySlug = (slug: string | null) => themes.find((t) => t.slug === slug) ?? null;
  const live = bySlug(liveSlug) ?? themes[0];

  const [heroPreviewMode, setHeroPreviewMode] = useState<ThemeMode>(live.config.defaultMode);
  const heroTilt = useCard3DTilt<HTMLDivElement>({ maxTilt: 7.5 });
  useEffect(() => {
    setHeroPreviewMode(live.config.defaultMode);
  }, [live.slug, live.config.defaultMode]);

  const upcomingBySlug = useMemo(() => {
    const now = Date.parse(studio.now);
    const map = new Map<string, string>();
    for (const o of allOccurrences(studio.schedules, now, now + 366 * 86_400_000)) {
      if (!map.has(o.themeSlug) && Date.parse(o.start) > now) map.set(o.themeSlug, o.start);
    }
    return map;
  }, [studio.schedules, studio.now]);

  const activeCategory =
    category === "custom" && !themes.some((t) => t.category === "custom") ? "all" : category;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = themes.filter((t) => {
      if (activeCategory !== "all" && t.category !== activeCategory) return false;
      if (onlyCustomized && !t.customized && t.builtin) return false;
      if (onlyBanner && !t.config.banner.enabled) return false;
      if (onlyScheduled && !upcomingBySlug.has(t.slug)) return false;
      if (!q) return true;
      const fontLabel = FONTS[t.config.headingFont].label;
      const patLabel = PATTERN_LABELS[t.config.pattern];
      return `${t.name} ${t.nameAm} ${t.description} ${fontLabel} ${patLabel}`
        .toLowerCase()
        .includes(q);
    });
    if (sortBy === "name") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === "active-first") {
      return [...list].sort((a, b) => {
        const score = (t: ThemeRecord) =>
          (t.slug === liveSlug ? 4 : 0) +
          (t.slug === defaultSlug ? 2 : 0) +
          (upcomingBySlug.has(t.slug) ? 1 : 0);
        return score(b) - score(a);
      });
    }
    return list;
  }, [
    themes,
    activeCategory,
    onlyCustomized,
    onlyBanner,
    onlyScheduled,
    upcomingBySlug,
    query,
    sortBy,
    liveSlug,
    defaultSlug,
  ]);

  const liveContrast = useMemo(() => evaluateContrast(live.config), [live.config]);
  const showTibebAccent =
    live.category === "ethiopian" || live.category === "campuses" || live.category === "regions";
  const liveActiveDecors = DECORATION_IDS.filter(
    (id) => live.config.decorations[id].enabled,
  ).length;
  const customCount = themes.filter((t) => !t.builtin).length;
  const enabledSchedulesCount = studio.schedules.filter((s) => s.enabled).length;

  const activate = async (slug: string) => {
    const previous = defaultSlug;
    const theme = bySlug(slug)!;
    const ok = await api.act(
      `activate:${slug}`,
      () => activateThemeFn({ data: { slug } }),
      () => {
        toast.success(`${theme.name} is now the platform theme`, {
          description: "Open pages update automatically; new visits see it immediately.",
          action:
            previous !== slug
              ? {
                  label: "Undo",
                  onClick: () =>
                    void api.act(
                      `activate:${previous}`,
                      () => activateThemeFn({ data: { slug: previous } }),
                      "Previous theme restored",
                    ),
                }
              : undefined,
        });
      },
    );
    if (ok) setPreviewSlug(null);
    return ok;
  };

  const save = async (value: EditorSave) => {
    const ok = await api.act(
      `save:${value.slug}`,
      () =>
        saveThemeFn({
          data: {
            slug: value.slug,
            config: value.config as unknown as Record<string, unknown>,
            name: value.name,
            nameAm: value.nameAm,
            description: value.description,
          },
        }),
      value.activate ? undefined : "Theme saved",
    );
    if (ok && value.activate) return activate(value.slug);
    return ok;
  };

  const duplicate = (theme: ThemeRecord) =>
    api.act(
      `duplicate:${theme.slug}`,
      () =>
        duplicateThemeFn({ data: { slug: theme.slug, name: `${theme.name} copy`.slice(0, 60) } }),
      (copy) => {
        toast.success(`Created “${copy.name}”. Make it yours.`);
        setEditSlug(copy.slug);
      },
    );

  const createCustomTheme = async (payload: CreateThemeSubmit) => {
    await api.act(
      "create-theme",
      async () => {
        const dup = await duplicateThemeFn({
          data: { slug: payload.starterSlug, name: payload.name },
        });
        if (!dup.ok) return dup;
        const saved = await saveThemeFn({
          data: {
            slug: dup.data.slug,
            config: payload.config as unknown as Record<string, unknown>,
            name: payload.name,
            nameAm: payload.nameAm,
            description: payload.description,
          },
        });
        if (!saved.ok) return saved;
        if (payload.activate) {
          const act = await activateThemeFn({ data: { slug: dup.data.slug } });
          if (!act.ok) return act;
        }
        return { ok: true as const, data: dup.data };
      },
      (created) => {
        setCreateModal(null);
        toast.success(
          payload.activate
            ? `Created & activated “${created.name}”`
            : `Created theme “${created.name}”`,
        );
        if (payload.openEditor) setEditSlug(created.slug);
      },
    );
  };

  const setEnabled = (theme: ThemeRecord, enabled: boolean) =>
    api.act(
      `enable:${theme.slug}`,
      () => setThemeEnabledFn({ data: { slug: theme.slug, enabled } }),
      `${theme.name} ${enabled ? "enabled" : "disabled"}`,
    );

  const setOffered = (theme: ThemeRecord, offered: boolean) =>
    api.act(
      `offer:${theme.slug}`,
      () => setThemeOfferedFn({ data: { slug: theme.slug, offered } }),
      offered ? `Users can now choose ${theme.name}` : `${theme.name} withdrawn from users`,
    );

  const setOverrides = (scheduleOverrides: boolean) =>
    api.act(
      "schedule-override",
      () => setScheduleOverridesFn({ data: { scheduleOverrides } }),
      scheduleOverrides
        ? "Scheduled themes now override users' picks"
        : "Users keep their own pick during scheduled themes",
    );

  const resetDesign = (theme: ThemeRecord) =>
    api.act(
      `reset:${theme.slug}`,
      () => resetThemeCustomisationFn({ data: { slug: theme.slug } }),
      "Original design restored",
    );

  const resetPlatform = () =>
    setConfirm({
      title: "Reset to the default theme?",
      body: `The platform goes back to ${DEFAULT_THEME.name}. Your customisations and schedules are kept.`,
      action: "Reset",
      onConfirm: () =>
        api.act("reset-platform", () => resetPlatformThemeFn(), `Back to ${DEFAULT_THEME.name}`),
    });

  const saveSchedule = (draft: ScheduleDraft) =>
    api.act(
      "schedule",
      () => saveScheduleFn({ data: draft }),
      draft.id ? "Schedule saved" : "Schedule added",
    );

  const toggleSchedule = (s: ThemeSchedule, enabled: boolean) =>
    void api.act(
      `schedule:${s.id}`,
      () =>
        saveScheduleFn({
          data: {
            id: s.id,
            themeSlug: s.themeSlug,
            title: s.title,
            rule: s.rule,
            timezone: s.timezone,
            priority: s.priority,
            enabled,
          },
        }),
      enabled ? "Schedule resumed" : "Schedule paused",
    );

  const removeSchedule = (s: ThemeSchedule) =>
    setConfirm({
      title: `Delete “${s.title}”?`,
      body: "The theme will no longer switch on by itself for this window.",
      action: "Delete",
      onConfirm: () =>
        api.act(
          `schedule:${s.id}`,
          () => deleteScheduleFn({ data: { id: s.id } }),
          "Schedule deleted",
        ),
    });

  const removeTheme = (theme: ThemeRecord) =>
    setConfirm({
      title: `Delete “${theme.name}”?`,
      body: "The theme and any schedules that use it are removed. This cannot be undone.",
      action: "Delete theme",
      onConfirm: () =>
        api.act(
          `delete:${theme.slug}`,
          () => deleteThemeFn({ data: { slug: theme.slug } }),
          "Theme deleted",
        ),
    });

  const copyHex = (hex: string) => {
    void navigator.clipboard?.writeText(hex);
    toast.success(`Copied ${hex}`);
  };

  return (
    <div className="space-y-6">
      {/* Spotlight Card: Currently Active Platform Theme */}
      <section
        aria-label="Current theme"
        className="relative overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5"
      >
        <div className="grid gap-5 lg:grid-cols-[310px_1fr]">
          <div
            className="s2e-3d-hero-group group relative"
            style={{ "--s2e-card-glow": live.config.colors.primary } as CSSProperties}
          >
            <div
              aria-hidden="true"
              className="s2e-3d-deck-2 pointer-events-none absolute inset-0 rounded-xl border border-border/50"
              style={{ backgroundColor: live.config.colors.secondary }}
            />
            <div
              aria-hidden="true"
              className="s2e-3d-deck-1 pointer-events-none absolute inset-0 rounded-xl border border-border/60"
              style={{ backgroundColor: live.config.colors.accent }}
            />
            <div
              ref={heroTilt.ref}
              {...heroTilt.tiltHandlers}
              className="s2e-3d-hero-card relative overflow-hidden rounded-xl border border-border bg-background"
            >
              <button
                type="button"
                onClick={() => setPreviewSlug(live.slug)}
                className="block w-full text-left"
                aria-label={`Preview ${live.name}`}
              >
                <MiniPreview
                  config={live.config}
                  mode={heroPreviewMode}
                  titleAm={showTibebAccent ? live.nameAm : undefined}
                />
              </button>
              <div className="absolute right-2 top-2 z-30 flex items-center gap-1 rounded-full border border-border/80 bg-card/90 p-0.5 shadow-sm backdrop-blur">
                {(["light", "dark"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setHeroPreviewMode(m)}
                    aria-label={`Show active preview in ${m} mode`}
                    className={cn(
                      "flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize transition",
                      heroPreviewMode === m
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {m === "light" ? <Sun className="size-2.5" /> : <Moon className="size-2.5" />}
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="gap-1.5 bg-emerald-600 text-white">
                  <Radio className="size-3 animate-pulse" /> Live now
                </Badge>
                {studio.current.source === "schedule" ? (
                  <Badge variant="secondary">Scheduled override</Badge>
                ) : (
                  <Badge variant="outline">Default theme</Badge>
                )}
                <Badge
                  variant={liveContrast.grade === "Needs review" ? "secondary" : "outline"}
                  className={cn(
                    "gap-1",
                    liveContrast.grade !== "Needs review" &&
                      "border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
                  )}
                >
                  <ShieldCheck className="size-3" /> Contrast {liveContrast.grade}
                </Badge>
                {live.config.banner.enabled && (
                  <Badge variant="outline" className="gap-1">
                    <Megaphone className="size-3" /> Banner active
                  </Badge>
                )}
              </div>

              <div>
                <h2 className="font-serif text-2xl font-bold tracking-tight text-foreground">
                  {live.name}{" "}
                  {live.nameAm && (
                    <span className="text-base font-semibold text-muted-foreground">
                      {live.nameAm}
                    </span>
                  )}
                </h2>
                <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                  {studio.current.occurrence
                    ? `Running from schedule “${studio.current.occurrence.title}” (${formatRange(studio.current.occurrence)}). Returns to ${bySlug(defaultSlug)?.name}.`
                    : studio.activation.activatedAt
                      ? `Activated by ${studio.activation.activatedBy ?? "an administrator"} on ${formatInZone(studio.activation.activatedAt, undefined, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}.`
                      : "The original Study2Earn design. Activate or schedule any preset below."}
                </p>
              </div>

              {/* Token Inspection Row */}
              <div className="flex flex-wrap items-center gap-3 pt-0.5">
                <div className="flex items-center gap-1.5 rounded-xl border border-border bg-muted/25 px-2.5 py-1.5">
                  <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Palette
                  </span>
                  {(
                    [
                      ["Primary", live.config.colors.primary],
                      ["Secondary", live.config.colors.secondary],
                      ["Accent", live.config.colors.accent],
                      ["Button", live.config.colors.button],
                      ["Surface", live.config.colors.surface],
                      ["Dark", live.config.colors.darkSurface],
                    ] as const
                  ).map(([lbl, hex]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => copyHex(hex)}
                      title={`${lbl}: ${hex} (click to copy)`}
                      aria-label={`Copy ${lbl} hex ${hex}`}
                      className="s2e-3d-swatch size-5 rounded-full border border-black/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <span className="rounded-lg border border-border bg-background px-2 py-1">
                    Fonts:{" "}
                    <strong className="text-foreground">
                      {FONTS[live.config.headingFont].label}
                    </strong>{" "}
                    / {FONTS[live.config.bodyFont].label}
                  </span>
                  <span className="rounded-lg border border-border bg-background px-2 py-1">
                    {live.config.radius}px radius · {SHADOW_LABELS[live.config.shadow]}
                  </span>
                  <span className="rounded-lg border border-border bg-background px-2 py-1">
                    {live.config.pattern === "none"
                      ? "Clean canvas"
                      : `${PATTERN_LABELS[live.config.pattern]} (${Math.round(live.config.patternOpacity * 100)}%)`}
                  </span>
                  {live.config.motif !== "none" && (
                    <span className="rounded-lg border border-border bg-background px-2 py-1">
                      {MOTIF_LABELS[live.config.motif]}
                    </span>
                  )}
                  <span className="rounded-lg border border-border bg-background px-2 py-1">
                    {liveActiveDecors}/{DECORATION_IDS.length} decorations
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                size="sm"
                className="s2e-3d-pill gap-1.5"
                onClick={() => setEditSlug(live.slug)}
              >
                <SlidersHorizontal className="size-3.5" /> Customize in Studio
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="s2e-3d-pill gap-1.5"
                onClick={() => setPreviewSlug(live.slug)}
              >
                <Eye className="size-3.5" /> Live Site Preview
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="s2e-3d-pill gap-1.5"
                onClick={() =>
                  setScheduling({ themeSlug: live.slug === "classic" ? undefined : live.slug })
                }
              >
                <CalendarClock className="size-3.5" /> Schedule
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="s2e-3d-pill gap-1.5"
                onClick={() => downloadThemeFile(live)}
              >
                <Download className="size-3.5" /> Export JSON
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="s2e-3d-pill gap-1.5"
                onClick={resetPlatform}
                disabled={defaultSlug === DEFAULT_THEME_SLUG && studio.current.source === "default"}
              >
                <RotateCcw className="size-3.5" /> Reset to default
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            User choice:{" "}
            {studio.choice.slugs.length
              ? `${studio.choice.slugs.length} theme${studio.choice.slugs.length === 1 ? "" : "s"} offered`
              : "off, everyone sees the platform theme"}
          </p>
          <p className="text-xs text-muted-foreground">
            Turn on “Users can choose” on a theme card to offer it under Profile → Appearance.
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-foreground">
          <Switch
            checked={studio.choice.scheduleOverrides}
            onCheckedChange={(on) => void setOverrides(on)}
            disabled={!!api.busy}
          />
          Scheduled themes override users' picks
        </label>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <TabsList>
              <TabsTrigger value="gallery" className="gap-1.5">
                <Palette className="size-3.5" /> Gallery
                <span className="ml-0.5 rounded bg-muted px-1.5 text-[10px] font-bold">
                  {themes.length}
                </span>
              </TabsTrigger>
              <TabsTrigger value="schedule" className="gap-1.5">
                <CalendarClock className="size-3.5" /> Schedule
                {enabledSchedulesCount > 0 && (
                  <span className="ml-0.5 rounded bg-muted px-1.5 text-[10px] font-bold">
                    {enabledSchedulesCount}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="activity" className="gap-1.5">
                <CheckCircle2 className="size-3.5" /> Activity
              </TabsTrigger>
            </TabsList>

            <div className="hidden items-center gap-2 text-xs text-muted-foreground xl:flex">
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1">
                <Sparkles className="size-3 text-brand-gold" />
                {customCount} custom {customCount === 1 ? "theme" : "themes"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setCreateModal("import")}
            >
              <FileJson className="size-3.5" /> Import JSON
            </Button>
            <Button size="sm" className="gap-1.5" onClick={() => setCreateModal("create")}>
              <Plus className="size-3.5" /> New Theme
            </Button>
          </div>
        </div>

        <TabsContent value="gallery" className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card/70 p-3 sm:p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="theme-gallery-search"
                    name="themeGallerySearch"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search themes, fonts, patterns…"
                    aria-label="Search themes"
                    className="h-9 pl-8"
                  />
                </div>
                <div role="group" aria-label="Category" className="flex flex-wrap gap-1">
                  {(["all", ...THEME_CATEGORIES] as const).map((c) => {
                    const count =
                      c === "all" ? themes.length : themes.filter((t) => t.category === c).length;
                    if (c === "custom" && count === 0) return null;
                    return (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={activeCategory === c}
                        onClick={() => setCategory(c)}
                        className={cn(
                          "s2e-3d-pill rounded-full border px-3 py-1 text-xs font-semibold",
                          activeCategory === c
                            ? "border-transparent bg-brand-navy text-white"
                            : "border-border bg-card text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {c === "all" ? "All" : THEME_CATEGORY_LABELS[c]}{" "}
                        <span className="opacity-70">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold text-muted-foreground">
                  Quick filters:
                </span>
                <button
                  type="button"
                  onClick={() => setOnlyScheduled((v) => !v)}
                  aria-pressed={onlyScheduled}
                  className={cn(
                    "s2e-3d-pill rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                    onlyScheduled
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  Scheduled
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyBanner((v) => !v)}
                  aria-pressed={onlyBanner}
                  className={cn(
                    "s2e-3d-pill rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                    onlyBanner
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  With Banner
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyCustomized((v) => !v)}
                  aria-pressed={onlyCustomized}
                  className={cn(
                    "s2e-3d-pill rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                    onlyCustomized
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  Customised
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Preview all gallery cards in mode"
                  className="flex items-center rounded-lg border border-border bg-background p-0.5"
                >
                  {(
                    [
                      ["auto", "Auto", Monitor],
                      ["light", "Light", Sun],
                      ["dark", "Dark", Moon],
                    ] as const
                  ).map(([val, lbl, Icon]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setGalleryMode(val)}
                      aria-pressed={galleryMode === val}
                      className={cn(
                        "flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition",
                        galleryMode === val
                          ? "bg-muted text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Icon className="size-3" />
                      <span>{lbl}</span>
                    </button>
                  ))}
                </div>

                <label
                  htmlFor="theme-sort-select"
                  className="flex items-center gap-1.5 text-[11px] text-muted-foreground"
                >
                  <span>Sort:</span>
                  <select
                    id="theme-sort-select"
                    name="themeSort"
                    aria-label="Sort themes"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortKey)}
                    className="h-7 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground"
                  >
                    <option value="featured">Featured order</option>
                    <option value="active-first">Live &amp; scheduled first</option>
                    <option value="name">Name (A–Z)</option>
                  </select>
                </label>
              </div>
            </div>
          </div>

          {shown.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
              <p>
                {query.trim()
                  ? `No theme matches “${query.trim()}”.`
                  : "No themes match the selected filters."}
              </p>
              {(onlyBanner ||
                onlyCustomized ||
                onlyScheduled ||
                query ||
                activeCategory !== "all") && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    setQuery("");
                    setCategory("all");
                    setOnlyBanner(false);
                    setOnlyCustomized(false);
                    setOnlyScheduled(false);
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {shown.map((theme) => (
                <li key={theme.slug} className="s2e-3d-stage">
                  <ThemeCard
                    theme={theme}
                    globalPreviewMode={galleryMode}
                    isLive={theme.slug === liveSlug}
                    isDefault={theme.slug === defaultSlug}
                    nextRun={upcomingBySlug.get(theme.slug)}
                    busy={api.busy}
                    onPreview={() => setPreviewSlug(theme.slug)}
                    offered={studio.choice.slugs.includes(theme.slug)}
                    onOffer={(on) => void setOffered(theme, on)}
                    onActivate={() => void activate(theme.slug)}
                    onCustomize={() => setEditSlug(theme.slug)}
                    onSchedule={() => setScheduling({ themeSlug: theme.slug })}
                    onDuplicate={() => void duplicate(theme)}
                    onExport={() => downloadThemeFile(theme)}
                    onCopyJson={() => {
                      void navigator.clipboard?.writeText(serializeThemeExport(theme));
                      toast.success(`Copied ${theme.name} theme JSON`);
                    }}
                    onToggle={() => void setEnabled(theme, !theme.enabled)}
                    onReset={() => void resetDesign(theme)}
                    onDelete={() => removeTheme(theme)}
                  />
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="schedule">
          <ScheduleView
            themes={themes}
            schedules={studio.schedules}
            busy={!!api.busy}
            onAdd={(themeSlug) => setScheduling({ themeSlug })}
            onEdit={(schedule) => setScheduling({ schedule })}
            onToggle={toggleSchedule}
            onDelete={removeSchedule}
          />
        </TabsContent>

        <TabsContent value="activity">
          <ActivityView studio={studio} />
        </TabsContent>
      </Tabs>

      <PreviewDialog
        theme={bySlug(previewSlug)}
        isActive={previewSlug === defaultSlug && studio.current.source === "default"}
        applying={api.busy === `activate:${previewSlug}`}
        onApply={(slug) => void activate(slug)}
        onCustomize={(slug) => {
          setPreviewSlug(null);
          setEditSlug(slug);
        }}
        onClose={() => setPreviewSlug(null)}
      />
      {editSlug && bySlug(editSlug) && (
        <ThemeEditor
          theme={bySlug(editSlug)}
          isActive={editSlug === liveSlug}
          saving={api.busy?.startsWith("save:") ?? false}
          onSave={save}
          onReset={(slug) =>
            api.act(
              `reset:${slug}`,
              () => resetThemeCustomisationFn({ data: { slug } }),
              "Original design restored",
            )
          }
          onClose={() => setEditSlug(null)}
        />
      )}
      <ThemeCreateDialog
        open={createModal !== null}
        initialTab={createModal ?? "create"}
        saving={api.busy === "create-theme"}
        onCreate={createCustomTheme}
        onClose={() => setCreateModal(null)}
      />
      <ScheduleDialog
        request={scheduling}
        themes={themes}
        saving={api.busy === "schedule"}
        onSave={saveSchedule}
        onClose={() => setScheduling(null)}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

function ThemeCard({
  theme,
  globalPreviewMode,
  isLive,
  isDefault,
  nextRun,
  busy,
  onPreview,
  offered,
  onOffer,
  onActivate,
  onCustomize,
  onSchedule,
  onDuplicate,
  onExport,
  onCopyJson,
  onToggle,
  onReset,
  onDelete,
}: {
  theme: ThemeRecord;
  globalPreviewMode: PreviewModeFilter;
  isLive: boolean;
  isDefault: boolean;
  nextRun?: string;
  busy: string | null;
  onPreview: () => void;
  offered: boolean;
  onOffer: (offered: boolean) => void;
  onActivate: () => void;
  onCustomize: () => void;
  onSchedule: () => void;
  onDuplicate: () => void;
  onExport: () => void;
  onCopyJson: () => void;
  onToggle: () => void;
  onReset: () => void;
  onDelete: () => void;
}) {
  const [localFlip, setLocalFlip] = useState<ThemeMode | null>(null);
  const cardTilt = useCard3DTilt<HTMLElement>({ maxTilt: 5.5 });
  useEffect(() => {
    setLocalFlip(null);
  }, [globalPreviewMode, theme.slug]);

  const effectiveMode: ThemeMode =
    localFlip ?? (globalPreviewMode === "auto" ? theme.config.defaultMode : globalPreviewMode);

  const activating = busy === `activate:${theme.slug}`;
  const contrastGrade = useMemo(() => evaluateContrast(theme.config).grade, [theme.config]);
  const showCardTibeb =
    theme.category === "ethiopian" || theme.category === "campuses" || theme.category === "regions";
  const swatches: [string, string][] = [
    ["Primary", theme.config.colors.primary],
    ["Secondary", theme.config.colors.secondary],
    ["Accent", theme.config.colors.accent],
    ["Button", theme.config.colors.button],
    ["Dark surface", theme.config.colors.darkSurface],
  ];

  return (
    <article
      ref={cardTilt.ref}
      {...cardTilt.tiltHandlers}
      style={{ "--s2e-card-glow": theme.config.colors.primary } as CSSProperties}
      className={cn(
        "group s2e-3d-card flex h-full flex-col overflow-hidden rounded-2xl border bg-card",
        isLive
          ? "border-emerald-500 ring-2 ring-emerald-500/40"
          : "border-border hover:border-primary/45",
        !theme.enabled && "opacity-70",
      )}
    >
      {showCardTibeb && (
        <div className="flex h-[3px] w-full shrink-0" aria-hidden="true">
          <span className="w-[44%]" style={{ backgroundColor: theme.config.colors.tibeb1 }} />
          <span className="w-[24%]" style={{ backgroundColor: theme.config.colors.tibeb2 }} />
          <span className="w-[32%]" style={{ backgroundColor: theme.config.colors.tibeb3 }} />
        </div>
      )}
      <div className="relative border-b border-border">
        <button
          type="button"
          onClick={onPreview}
          className="block w-full text-left"
          aria-label={`Preview ${theme.name}`}
        >
          <MiniPreview
            config={theme.config}
            mode={effectiveMode}
            titleAm={showCardTibeb ? theme.nameAm : undefined}
          />
        </button>

        {/* Per-card light/dark toggle overlay */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setLocalFlip((prev) => ((prev ?? effectiveMode) === "dark" ? "light" : "dark"));
          }}
          title={`Flip preview to ${effectiveMode === "dark" ? "light" : "dark"} mode`}
          aria-label={`Flip ${theme.name} preview to ${effectiveMode === "dark" ? "light" : "dark"} mode`}
          className="s2e-3d-pill absolute right-2 top-2 z-30 grid size-7 place-items-center rounded-full border border-border/80 bg-card/85 text-foreground opacity-90 shadow-xs backdrop-blur hover:opacity-100"
        >
          {effectiveMode === "dark" ? (
            <Sun className="size-3.5 text-amber-500" />
          ) : (
            <Moon className="size-3.5" />
          )}
        </button>

        {isLive && (
          <span className="pointer-events-none absolute right-10 top-2 z-30 inline-flex h-7 items-center gap-1 rounded-full bg-emerald-600 px-2 text-[10px] font-bold text-white shadow-sm">
            <Radio className="size-2.5 animate-pulse" /> Live
          </span>
        )}
      </div>

      {/* Swatch & Spec Micro-bar */}
      <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/20 px-3 py-1.5">
        <div className="flex items-center gap-1" aria-label="Theme color swatches">
          {swatches.map(([label, hex]) => (
            <span
              key={label}
              className="s2e-3d-swatch size-3.5 rounded-full border border-black/15"
              style={{ backgroundColor: hex }}
              title={`${label}: ${hex}`}
            />
          ))}
        </div>
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
          <span className="truncate">{FONTS[theme.config.headingFont].label}</span>
          <span>·</span>
          <span>{theme.config.radius}px</span>
          <span
            className={cn(
              "rounded px-1 py-0.2 font-bold",
              contrastGrade === "Needs review"
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
            )}
          >
            {contrastGrade === "Needs review" ? "Warn" : contrastGrade}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <div>
          <h3 className="font-serif text-base font-bold leading-tight text-foreground">
            {theme.name}
          </h3>
          <p className="text-[11px] text-muted-foreground">
            {theme.nameAm ? `${theme.nameAm} · ` : ""}
            {THEME_CATEGORY_LABELS[theme.category]}
          </p>
        </div>
        <p className="line-clamp-2 text-xs text-muted-foreground">{theme.description}</p>
        <div className="flex min-h-5 flex-wrap gap-1">
          {isLive && <Badge className="bg-emerald-600 text-[10px] text-white">Live</Badge>}
          {isDefault && !isLive && (
            <Badge variant="outline" className="text-[10px]">
              Default fallback
            </Badge>
          )}
          {nextRun && (
            <Badge variant="secondary" className="text-[10px]">
              Scheduled {formatInZone(nextRun, undefined, { day: "numeric", month: "short" })}
            </Badge>
          )}
          {theme.config.banner.enabled ? (
            <Badge variant="outline" className="text-[10px]">
              Banner
            </Badge>
          ) : (
            theme.category === "ethiopian" && (
              <Badge variant="outline" className="text-[10px]">
                Year-round
              </Badge>
            )
          )}
          {theme.customized && (
            <Badge variant="secondary" className="text-[10px]">
              Customised
            </Badge>
          )}
          {theme.config.defaultMode === "dark" && (
            <Badge variant="outline" className="text-[10px]">
              Dark default
            </Badge>
          )}
          {!theme.enabled && (
            <Badge variant="outline" className="text-[10px]">
              Disabled
            </Badge>
          )}
        </div>
        <label className="mt-auto flex items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground">
          Users can choose
          <Switch
            checked={offered && theme.enabled}
            onCheckedChange={onOffer}
            disabled={!theme.enabled || !!busy}
            aria-label={`Users can choose ${theme.name}`}
          />
        </label>
        <div className="flex items-center gap-1.5 pt-1">
          <Button
            size="sm"
            className="s2e-3d-pill h-8 flex-1 gap-1.5 text-xs"
            onClick={onActivate}
            disabled={!theme.enabled || (isDefault && isLive) || !!busy}
          >
            {activating ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Power className="size-3.5" />
            )}
            {isDefault && isLive ? "Active" : "Activate"}
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="s2e-3d-pill size-8"
            onClick={onPreview}
            aria-label={`Preview ${theme.name}`}
            title="Preview"
          >
            <Eye className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="s2e-3d-pill size-8"
            onClick={onCustomize}
            aria-label={`Customize ${theme.name}`}
            title="Customize"
          >
            <SlidersHorizontal className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="s2e-3d-pill size-8"
            onClick={onSchedule}
            disabled={!theme.enabled}
            aria-label={`Schedule ${theme.name}`}
            title="Schedule"
          >
            <CalendarClock className="size-3.5" />
          </Button>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="s2e-3d-pill size-8"
                aria-label={`More actions for ${theme.name}`}
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={onDuplicate}>
                <Copy className="mr-2 size-4" /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onExport}>
                <Download className="mr-2 size-4" /> Export JSON file
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onCopyJson}>
                <Code2 className="mr-2 size-4" /> Copy theme JSON
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onToggle}
                disabled={
                  theme.slug === "classic" ||
                  theme.slug === DEFAULT_THEME_SLUG ||
                  (theme.enabled && isDefault)
                }
              >
                <Power className="mr-2 size-4" /> {theme.enabled ? "Disable" : "Enable"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onReset} disabled={theme.builtin && !theme.customized}>
                <RotateCcw className="mr-2 size-4" /> Reset to original design
              </DropdownMenuItem>
              {!theme.builtin && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={onDelete}
                    disabled={isDefault}
                    className="text-destructive"
                  >
                    <Trash2 className="mr-2 size-4" /> Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </article>
  );
}
