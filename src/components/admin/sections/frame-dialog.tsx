import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Crown,
  Moon,
  Palette,
  Sparkles,
  Star,
  Sun,
  Trophy,
  Zap,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ProfileFrameAvatar } from "@/components/frames/ProfileFrameAvatar";
import { Education3DIcon } from "@/components/frames/Education3DIcon";
import { RarityBadge } from "@/components/frames/RarityBadge";
import { use3DCardTilt } from "@/hooks/use-3d-card-tilt";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import {
  FRAME_ACCENT_PRESETS,
  FRAME_COLLECTIONS,
  RARITY_META,
  RARITY_ORDER,
  THEME_OPTIONS,
  resolveAccentHex,
  type EducationTheme,
  type FrameCollectionId,
  type FrameUnlockType,
  type ProfileFrame,
  type Rarity,
} from "@/lib/frame-data";
import { profileFrameSchema } from "@/lib/platform/schemas";
import { calcXpToEtb } from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";

interface FrameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  frame?: ProfileFrame | null;
  existingIds?: string[];
  onSave: (frame: ProfileFrame) => void;
}

const DEFAULT_THEME: EducationTheme = "crown";
const DEFAULT_COLLECTION: FrameCollectionId = "honors";
const XP_QUICK_VALUES = [500, 2_500, 15_000, 50_000, 100_000, 250_000, 550_000, 750_000];

const ACHIEVEMENT_TEMPLATES = [
  {
    name: "Clean Integrity",
    label: "Zero integrity flags across 10 exams",
    description: "Complete 10 proctored mock or exit exams with zero anti-cheat alerts.",
  },
  {
    name: "Top 10 Podium",
    label: "Finish Top 10 on the leaderboard",
    description: "Rank inside the Top 10 on a frozen weekly or monthly national leaderboard.",
  },
  {
    name: "30-Day Streak",
    label: "Maintain a 30-day study streak",
    description: "Log active study and exam sessions every day for 30 consecutive days.",
  },
  {
    name: "AI Study Master",
    label: "Generate & master 10 AI Study sets",
    description: "Create 10 AI Study packs and complete their generated practice quizzes.",
  },
  {
    name: "Campus Ambassador",
    label: "Refer 15 verified campus scholars",
    description: "Invite 15 fellow university students who verify their accounts and study.",
  },
];

type PreviewBackdrop = "dark" | "light";
type PreviewSize = "sm" | "md" | "lg" | "xl";

export function FrameDialog({
  open,
  onOpenChange,
  frame,
  existingIds = [],
  onSave,
}: FrameDialogProps) {
  const { config: rewardsControl } = useRewardsControl();
  const isEditing = !!frame;

  // Form State
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [rarity, setRarity] = useState<Rarity>("RARE");
  const [theme, setTheme] = useState<EducationTheme>(DEFAULT_THEME);
  const [themeLabel, setThemeLabel] = useState("");
  const [collection, setCollection] = useState<FrameCollectionId>(DEFAULT_COLLECTION);
  const [tagline, setTagline] = useState("");
  const [editionLabel, setEditionLabel] = useState("");
  const [accentHex, setAccentHex] = useState("#2563eb");
  const [description, setDescription] = useState("");
  const [unlockType, setUnlockType] = useState<FrameUnlockType>("xp");
  const [priceDraft, setPriceDraft] = useState("10000");
  const [reqLabel, setReqLabel] = useState("");
  const [reqDesc, setReqDesc] = useState("");
  const [active, setActive] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Live Preview Controls
  const [backdrop, setBackdrop] = useState<PreviewBackdrop>("dark");
  const [previewSize, setPreviewSize] = useState<PreviewSize>("lg");
  const { ref: stageRef, tiltHandlers: stageTiltHandlers } = use3DCardTilt<HTMLDivElement>({
    maxDeg: 5,
  });

  // Sync state when dialog opens or frame prop changes
  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (frame) {
      setName(frame.name);
      setSlug(frame.id);
      setRarity(frame.rarity);
      setTheme(frame.theme);
      setThemeLabel(frame.themeLabel);
      setCollection(frame.collection ?? DEFAULT_COLLECTION);
      setTagline(frame.tagline ?? "");
      setEditionLabel(frame.editionLabel ?? "");
      setAccentHex(resolveAccentHex(frame.accentHex, RARITY_META[frame.rarity].rimHex));
      setDescription(frame.description);
      setUnlockType(frame.type);
      setPriceDraft(String(frame.price ?? 10_000));
      setReqLabel(frame.requirement?.label ?? "");
      setReqDesc(frame.requirement?.description ?? "");
      setActive(frame.active !== false);
      setFeatured(!!frame.featured);
    } else {
      setName("");
      setSlug("");
      setRarity("EPIC");
      setTheme("crown");
      setThemeLabel("Imperial Crown of Ethiopian Sovereignty");
      setCollection("honors");
      setTagline("Forged for dedicated scholars");
      setEditionLabel("Season I");
      setAccentHex("#ea580c");
      setDescription("A regal academic insignia forged for dedicated university exit scholars.");
      setUnlockType("xp");
      setPriceDraft("15000");
      setReqLabel("");
      setReqDesc("");
      setActive(true);
      setFeatured(false);
    }
  }, [frame, open]);

  const parsedPrice = useMemo(() => {
    const cleaned = priceDraft.replace(/[^0-9]/g, "");
    if (!cleaned) return 0;
    return parseInt(cleaned, 10) || 0;
  }, [priceDraft]);

  const clampedPrice = Math.min(5_000_000, Math.max(100, parsedPrice || 100));
  const etbValue =
    unlockType === "xp" && parsedPrice >= 100
      ? calcXpToEtb(Math.min(5_000_000, parsedPrice), rewardsControl)
      : null;

  const rarityMeta = RARITY_META[rarity];

  const livePreviewFrame = useMemo<Partial<ProfileFrame>>(
    () => ({
      id: slug.trim() || "preview-frame",
      name: name.trim() || "Untitled Frame",
      rarity,
      theme,
      themeLabel: themeLabel.trim() || "Academic Insignia",
      description: description.trim(),
      type: unlockType,
      price: unlockType === "xp" ? clampedPrice : undefined,
      accentHex: /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(accentHex.trim())
        ? accentHex.trim()
        : rarityMeta.rimHex,
      collection,
      tagline: tagline.trim() || undefined,
      editionLabel: editionLabel.trim() || undefined,
      featured,
      active,
    }),
    [
      slug,
      name,
      rarity,
      theme,
      themeLabel,
      description,
      unlockType,
      clampedPrice,
      accentHex,
      rarityMeta.rimHex,
      collection,
      tagline,
      editionLabel,
      featured,
      active,
    ],
  );

  // Auto-generate slug from name when creating
  const handleNameChange = (val: string) => {
    setName(val);
    setFormError(null);
    if (!isEditing) {
      const generated = val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64);
      setSlug(generated);
    }
  };

  // Update theme & suggest default subtitle
  const handleThemeChange = (newTheme: EducationTheme) => {
    setTheme(newTheme);
    const found = THEME_OPTIONS.find((t) => t.id === newTheme);
    if (found && (!themeLabel || THEME_OPTIONS.some((t) => t.defaultLabel === themeLabel))) {
      setThemeLabel(found.defaultLabel);
    }
  };

  const handlePriceDelta = (delta: number) => {
    const next = Math.max(100, Math.min(5_000_000, (parsedPrice || 0) + delta));
    setPriceDraft(String(next));
  };

  const handlePriceBlur = () => {
    if (!priceDraft.trim()) {
      setPriceDraft("100");
      return;
    }
    setPriceDraft(String(clampedPrice));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const frameId = slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");

    if (!isEditing && existingIds.includes(frameId)) {
      setFormError(`Frame ID "${frameId}" already exists. Choose a unique slug.`);
      return;
    }

    const candidate: ProfileFrame = {
      id: frameId,
      name: name.trim(),
      rarity,
      theme,
      themeLabel: themeLabel.trim() || "Academic Insignia",
      description: description.trim(),
      type: unlockType,
      active,
      collection,
      featured,
      ...(tagline.trim() ? { tagline: tagline.trim() } : {}),
      ...(editionLabel.trim() ? { editionLabel: editionLabel.trim() } : {}),
      ...(accentHex.trim() ? { accentHex: resolveAccentHex(accentHex, accentHex.trim()) } : {}),
      ...(frame?.sortOrder !== undefined ? { sortOrder: frame.sortOrder } : {}),
      ...(unlockType === "xp"
        ? { price: parsedPrice }
        : {
            requirement: {
              label: reqLabel.trim(),
              description: reqDesc.trim(),
            },
          }),
    };

    const validation = profileFrameSchema.safeParse(candidate);
    if (!validation.success) {
      const issue = validation.error.issues[0];
      setFormError(issue?.message ?? "Please check the frame fields before saving.");
      return;
    }

    onSave(validation.data);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl p-0 overflow-hidden sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl">
        <form onSubmit={handleSubmit} className="flex flex-col">
          {/* Header — 60/30/10 Deep Navy Accent */}
          <DialogHeader className="p-5 sm:p-6 pb-4 border-b border-slate-200/80 dark:border-slate-800 bg-gradient-to-r from-[#0b1f3f] via-[#132b54] to-[#0b1f3f] text-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="grid size-10 place-items-center rounded-xl bg-orange-500/20 text-orange-300 border border-orange-400/35">
                  <Crown className="size-5" />
                </div>
                <div>
                  <DialogTitle className="font-serif text-lg sm:text-xl font-bold text-white">
                    {isEditing ? `Configure "${frame?.name}"` : "Mint New 3D Profile Frame"}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-300">
                    Real-time 3D preview · metallic finish, lighting accent, collection, and XP
                    economy validated by Zod.
                  </DialogDescription>
                </div>
              </div>
              <RarityBadge rarity={rarity} showTier className="shrink-0" />
            </div>
          </DialogHeader>

          {/* Body: Two Column Responsive Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 max-h-[75vh] overflow-y-auto">
            {/* ── Left Column: Live 3D Avatar Preview Stage ── */}
            <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 flex flex-col items-center justify-between gap-4 bg-muted/30">
              {/* Stage controls */}
              <div className="w-full flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="size-3 text-[#ea580c]" /> Live 3D Stage
                </span>

                <div className="flex items-center gap-1.5">
                  {/* Size toggles */}
                  <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
                    {(["sm", "md", "lg", "xl"] as PreviewSize[]).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setPreviewSize(sz)}
                        className={cn(
                          "px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase cursor-pointer transition-colors",
                          previewSize === sz
                            ? "bg-[#0b1f3f] text-white dark:bg-orange-500 dark:text-white"
                            : "text-slate-500 hover:text-slate-900 dark:hover:text-white",
                        )}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                  {/* Backdrop toggle */}
                  <button
                    type="button"
                    onClick={() => setBackdrop((b) => (b === "dark" ? "light" : "dark"))}
                    aria-label={
                      backdrop === "dark" ? "Switch to light stage" : "Switch to dark stage"
                    }
                    className="grid size-7 place-items-center rounded-lg border border-border bg-card text-slate-600 hover:text-[#ea580c] dark:text-slate-300 cursor-pointer transition-colors"
                  >
                    {backdrop === "dark" ? (
                      <Sun className="size-3.5" />
                    ) : (
                      <Moon className="size-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Interactive 3D Pedestal Stage */}
              <div
                ref={stageRef}
                {...stageTiltHandlers}
                data-rarity={rarity}
                style={{
                  ["--frame-accent" as string]: livePreviewFrame.accentHex ?? rarityMeta.rimHex,
                }}
                className={cn(
                  "frame-3d-card frame-3d-stage group relative w-full min-h-[268px] rounded-2xl border flex items-center justify-center p-6 overflow-hidden transition-colors duration-300",
                  backdrop === "dark"
                    ? "border-slate-700/80 bg-[radial-gradient(circle_at_center,#132b54_0%,#080c14_78%)]"
                    : "border-slate-200 bg-[radial-gradient(circle_at_center,#ffffff_0%,#f1f5f9_85%)]",
                )}
              >
                {/* Ambient frame glow bloom on stage */}
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 opacity-45 group-hover:opacity-75 blur-3xl transition-all duration-300"
                  style={{
                    background: `radial-gradient(circle at 50% 50%, ${livePreviewFrame.accentHex ?? rarityMeta.rimHex} 0%, transparent 65%)`,
                  }}
                />
                {/* Stage grid texture */}
                <div
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute inset-0",
                    backdrop === "dark" ? "opacity-[0.07]" : "opacity-[0.04]",
                  )}
                  style={{
                    backgroundImage:
                      "radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)",
                    backgroundSize: "18px 18px",
                  }}
                />
                <span aria-hidden className="frame-3d-orbit-ring" />
                <span aria-hidden className="frame-3d-orbit-ring frame-3d-orbit-ring--secondary" />
                <div className="frame-3d-avatar-lift relative z-10">
                  <ProfileFrameAvatar
                    initials="S2"
                    size={previewSize}
                    previewFrame={livePreviewFrame}
                    equipped
                  />
                </div>
                <span
                  className={cn(
                    "pointer-events-none absolute bottom-2.5 right-3 z-20 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider opacity-70 transition-opacity group-hover:opacity-100",
                    backdrop === "dark"
                      ? "bg-white/10 text-slate-200 border border-white/15"
                      : "bg-slate-900/5 text-slate-600 border border-slate-300/60",
                  )}
                >
                  Hover for 3D
                </span>
              </div>

              {/* Live Info Summary Card */}
              <div className="w-full rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
                <div className="h-1.5 w-full" style={{ background: rarityMeta.gradientBar }} />
                <div className="p-4 space-y-2.5 text-center">
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <RarityBadge rarity={rarity} showTier />
                    {editionLabel.trim() && (
                      <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                        {editionLabel.trim()}
                      </span>
                    )}
                    {featured && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-orange-300/70 bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold text-[#c2410c] dark:border-orange-500/40 dark:bg-orange-950/60 dark:text-orange-300">
                        <Star className="size-2.5 fill-current" /> Featured
                      </span>
                    )}
                  </div>

                  <div>
                    <p className="font-serif font-bold text-slate-900 dark:text-white text-base">
                      {name || "Untitled Profile Frame"}
                    </p>
                    {tagline.trim() && (
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {tagline.trim()}
                      </p>
                    )}
                  </div>

                  <div className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-muted/70 px-2.5 py-1 text-[10px] font-semibold text-slate-700 dark:text-slate-300 border border-border/70">
                    <Education3DIcon theme={theme} size={14} className="shrink-0" />
                    <span className="truncate">{themeLabel || "Theme Crest"}</span>
                  </div>

                  <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                      {rarityMeta.materialFinish}
                    </span>
                    {unlockType === "xp" ? (
                      <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                        {parsedPrice.toLocaleString()} XP{" "}
                        {etbValue !== null && (
                          <span className="text-[#ea580c] dark:text-orange-400 font-semibold text-[11px]">
                            (≈ {etbValue.toLocaleString()} ETB)
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="font-bold text-[#0b1f3f] dark:text-slate-200 flex items-center gap-1">
                        <Trophy className="size-3 text-[#ea580c]" /> Milestone
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* ── Right Column: Form Controls ── */}
            <div className="lg:col-span-7 p-5 sm:p-6 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  <AlertCircle className="size-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Row 1: Name and Slug */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="frame-name" className="text-xs font-semibold">
                    Frame Name <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="frame-name"
                    required
                    maxLength={80}
                    placeholder="e.g. Imperial Laureate"
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="frame-slug" className="text-xs font-semibold">
                    Unique Frame ID
                  </Label>
                  <Input
                    id="frame-slug"
                    required
                    maxLength={64}
                    placeholder="e.g. imperial-laureate"
                    value={slug}
                    onChange={(e) => {
                      setSlug(e.target.value.toLowerCase());
                      setFormError(null);
                    }}
                    disabled={isEditing}
                    className="text-xs h-9 font-mono"
                  />
                </div>
              </div>

              {/* Row 2: Rarity and Collection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Rarity Tier</Label>
                  <Select
                    value={rarity}
                    onValueChange={(val) => {
                      const next = val as Rarity;
                      setRarity(next);
                      if (!isEditing) setAccentHex(RARITY_META[next].rimHex);
                    }}
                  >
                    <SelectTrigger className="text-xs h-9">
                      <SelectValue placeholder="Select Rarity" />
                    </SelectTrigger>
                    <SelectContent>
                      {RARITY_ORDER.map((r) => (
                        <SelectItem key={r} value={r} className="text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className="size-2.5 rounded-full"
                              style={{ background: RARITY_META[r].rimHex }}
                            />
                            <span className="font-bold">{r}</span>
                            <span className="text-[10px] text-slate-400">
                              {RARITY_META[r].materialFinish}
                            </span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Collection Series</Label>
                  <Select
                    value={collection}
                    onValueChange={(val) => setCollection(val as FrameCollectionId)}
                  >
                    <SelectTrigger className="text-xs h-9">
                      <SelectValue placeholder="Select Collection" />
                    </SelectTrigger>
                    <SelectContent>
                      {FRAME_COLLECTIONS.map((col) => (
                        <SelectItem key={col.id} value={col.id} className="text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className="size-2.5 rounded-full"
                              style={{ background: col.accentHex }}
                            />
                            <span>{col.label}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Row 3: 3D Insignia & Subtitle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">3D Insignia Crest</Label>
                  <Select
                    value={theme}
                    onValueChange={(val) => handleThemeChange(val as EducationTheme)}
                  >
                    <SelectTrigger className="text-xs h-9">
                      <div className="flex items-center gap-2 min-w-0">
                        <Education3DIcon theme={theme} size={16} className="shrink-0" />
                        <span className="truncate">
                          {THEME_OPTIONS.find((t) => t.id === theme)?.label ?? theme}
                        </span>
                      </div>
                    </SelectTrigger>
                    <SelectContent className="max-h-60">
                      {THEME_OPTIONS.map((t) => (
                        <SelectItem key={t.id} value={t.id} className="text-xs">
                          <div className="flex items-center gap-2">
                            <Education3DIcon theme={t.id} size={16} />
                            <span>{t.label}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="theme-label" className="text-xs font-semibold">
                    Insignia Badge Subtitle
                  </Label>
                  <Input
                    id="theme-label"
                    maxLength={100}
                    placeholder="e.g. Honor Diploma & Wax Seal"
                    value={themeLabel}
                    onChange={(e) => setThemeLabel(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>
              </div>

              {/* Row 4: Tagline & Edition Label */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="frame-tagline" className="text-xs font-semibold">
                    Poetic Tagline
                  </Label>
                  <Input
                    id="frame-tagline"
                    maxLength={120}
                    placeholder="e.g. Sealed in 24-karat distinction"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="frame-edition" className="text-xs font-semibold">
                    Edition Badge
                  </Label>
                  <Input
                    id="frame-edition"
                    maxLength={40}
                    placeholder="e.g. Season I"
                    value={editionLabel}
                    onChange={(e) => setEditionLabel(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>
              </div>

              {/* Accent Lighting Color Swatches */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="frame-accent"
                    className="text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Palette className="size-3.5 text-[#ea580c]" /> Custom Aura Accent
                  </Label>
                  <Input
                    id="frame-accent"
                    value={accentHex}
                    onChange={(e) => setAccentHex(e.target.value)}
                    placeholder="#f59e0b"
                    className="h-7 w-24 text-[11px] font-mono px-2"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FRAME_ACCENT_PRESETS.map((preset) => {
                    const selected =
                      resolveAccentHex(accentHex, "") === resolveAccentHex(preset.hex, preset.hex);
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() => setAccentHex(preset.hex)}
                        title={`${preset.label} (${preset.hex})`}
                        aria-label={`Select accent ${preset.label}`}
                        className={cn(
                          "size-6 rounded-full border-2 transition-transform cursor-pointer hover:scale-110",
                          selected
                            ? "border-slate-900 ring-2 ring-[#ea580c]/50 scale-110 dark:border-white"
                            : "border-white/80 dark:border-slate-700",
                        )}
                        style={{ background: preset.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <Label htmlFor="frame-desc" className="text-xs font-semibold">
                  Lore & Description
                </Label>
                <Textarea
                  id="frame-desc"
                  rows={2}
                  maxLength={400}
                  placeholder="Describe the academic significance and prestige of wearing this frame..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="text-xs resize-none"
                />
              </div>

              {/* Unlock Mechanism Switcher */}
              <div className="space-y-2 pt-2 border-t border-border">
                <Label className="text-xs font-semibold">Unlock Mechanism</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUnlockType("xp")}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-semibold transition-all cursor-pointer",
                      unlockType === "xp"
                        ? "border-[#ea580c]/60 bg-orange-500/10 text-[#c2410c] dark:text-orange-300"
                        : "border-border bg-card text-slate-600 dark:text-slate-400 hover:border-slate-400",
                    )}
                  >
                    <Zap className="size-3.5 text-[#ea580c]" />
                    XP Purchase
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnlockType("achievement")}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-semibold transition-all cursor-pointer",
                      unlockType === "achievement"
                        ? "border-[#0b1f3f]/60 bg-[#0b1f3f]/8 text-[#0b1f3f] dark:border-slate-500 dark:bg-slate-800 dark:text-slate-100"
                        : "border-border bg-card text-slate-600 dark:text-slate-400 hover:border-slate-400",
                    )}
                  >
                    <Trophy className="size-3.5 text-[#0b1f3f] dark:text-orange-400" />
                    Achievement Milestone
                  </button>
                </div>
              </div>

              {/* Conditional: XP Price Controller */}
              {unlockType === "xp" ? (
                <div className="rounded-xl border border-orange-500/25 bg-orange-500/[0.04] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label
                      htmlFor="frame-price"
                      className="text-xs font-bold text-slate-900 dark:text-white"
                    >
                      XP Cost (100 – 5,000,000 XP)
                    </Label>
                    {etbValue !== null && (
                      <span className="text-[11px] font-bold text-[#c2410c] dark:text-orange-300 bg-orange-500/12 border border-orange-500/30 px-2 py-0.5 rounded-md tabular-nums">
                        ≈ {etbValue.toLocaleString()} ETB
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      id="frame-price"
                      inputMode="numeric"
                      value={priceDraft}
                      onChange={(e) => setPriceDraft(e.target.value)}
                      onBlur={handlePriceBlur}
                      placeholder="15000"
                      className="text-sm font-bold tabular-nums bg-card"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handlePriceDelta(-1000)}
                      className="h-9 px-2.5 text-xs font-bold cursor-pointer shrink-0"
                    >
                      -1k
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handlePriceDelta(1000)}
                      className="h-9 px-2.5 text-xs font-bold cursor-pointer shrink-0"
                    >
                      +1k
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handlePriceDelta(10000)}
                      className="h-9 px-2.5 text-xs font-bold cursor-pointer shrink-0"
                    >
                      +10k
                    </Button>
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    {XP_QUICK_VALUES.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setPriceDraft(String(val))}
                        className={cn(
                          "rounded-lg border px-2 py-1 text-[10px] font-bold tabular-nums transition cursor-pointer",
                          parsedPrice === val
                            ? "border-[#ea580c] bg-[#ea580c] text-white"
                            : "border-border bg-card text-slate-700 dark:text-slate-300 hover:border-[#ea580c]/50",
                        )}
                      >
                        {val >= 1000 ? `${val / 1000}k` : val}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                /* Conditional: Achievement Requirement Controller */
                <div className="rounded-xl border border-[#0b1f3f]/20 bg-[#0b1f3f]/[0.03] dark:border-slate-700 dark:bg-slate-800/40 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {ACHIEVEMENT_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.name}
                        type="button"
                        onClick={() => {
                          setReqLabel(tpl.label);
                          setReqDesc(tpl.description);
                        }}
                        className="rounded-lg border border-border bg-card px-2 py-1 text-[10px] font-semibold text-slate-700 dark:text-slate-300 hover:border-[#ea580c]/50 hover:text-[#ea580c] cursor-pointer transition"
                      >
                        {tpl.name}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="req-label" className="text-xs font-bold">
                      Requirement Title <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="req-label"
                      maxLength={120}
                      placeholder="e.g. Score 90%+ on 10 mock exams"
                      value={reqLabel}
                      onChange={(e) => setReqLabel(e.target.value)}
                      className="text-xs bg-card"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="req-desc" className="text-xs font-bold">
                      Requirement Details <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="req-desc"
                      maxLength={300}
                      placeholder="e.g. Log at least 10 exams with a 90% or higher grade."
                      value={reqDesc}
                      onChange={(e) => setReqDesc(e.target.value)}
                      className="text-xs bg-card"
                    />
                  </div>
                </div>
              )}

              {/* Store Status & Featured Switches */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Active in Store
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      Visible to students right away
                    </p>
                  </div>
                  <Switch checked={active} onCheckedChange={setActive} />
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1">
                      <Star className="size-3 text-[#ea580c] fill-[#ea580c]" /> Featured
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      Spotlight in vault & sorting
                    </p>
                  </div>
                  <Switch checked={featured} onCheckedChange={setFeatured} />
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <DialogFooter className="p-4 px-5 sm:px-6 border-t border-border bg-muted/30 flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="admin-sheen-btn bg-[#ea580c] hover:bg-[#c2410c] text-white gap-2 font-bold cursor-pointer"
            >
              <Check className="size-4" />
              {isEditing ? "Save Frame" : "Mint Frame"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
