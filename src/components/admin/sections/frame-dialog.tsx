import { useEffect, useState } from "react";
import { Sparkles, Trophy, Zap, Crown, Check, X, Layers, Flame } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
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
import { useRewardsControl } from "@/hooks/use-rewards-control";
import {
  THEME_OPTIONS,
  RARITY_ORDER,
  type ProfileFrame,
  type Rarity,
  type EducationTheme,
  type FrameUnlockType,
} from "@/lib/frame-data";
import { calcXpToEtb } from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";

interface FrameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  frame?: ProfileFrame | null;
  onSave: (frame: ProfileFrame) => void;
}

const DEFAULT_THEME: EducationTheme = "crown";

export function FrameDialog({ open, onOpenChange, frame, onSave }: FrameDialogProps) {
  const { config: rewardsControl } = useRewardsControl();
  const isEditing = !!frame;

  // Form State
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [rarity, setRarity] = useState<Rarity>("RARE");
  const [theme, setTheme] = useState<EducationTheme>(DEFAULT_THEME);
  const [themeLabel, setThemeLabel] = useState("");
  const [description, setDescription] = useState("");
  const [unlockType, setUnlockType] = useState<FrameUnlockType>("xp");
  const [price, setPrice] = useState<number>(10_000);
  const [reqLabel, setReqLabel] = useState("");
  const [reqDesc, setReqDesc] = useState("");
  const [active, setActive] = useState(true);

  // Sync state when dialog opens or frame prop changes
  useEffect(() => {
    if (frame) {
      setName(frame.name);
      setSlug(frame.id);
      setRarity(frame.rarity);
      setTheme(frame.theme);
      setThemeLabel(frame.themeLabel);
      setDescription(frame.description);
      setUnlockType(frame.type);
      setPrice(frame.price ?? 10_000);
      setReqLabel(frame.requirement?.label ?? "");
      setReqDesc(frame.requirement?.description ?? "");
      setActive(frame.active !== false);
    } else {
      // Default clean state for creation
      setName("");
      setSlug("");
      setRarity("RARE");
      setTheme("crown");
      setThemeLabel("Imperial Crown of Wisdom");
      setDescription("A regal academic insignia forged for dedicated university exit scholars.");
      setUnlockType("xp");
      setPrice(10_000);
      setReqLabel("");
      setReqDesc("");
      setActive(true);
    }
  }, [frame, open]);

  // Auto-generate slug from name if not manually editing existing
  const handleNameChange = (val: string) => {
    setName(val);
    if (!isEditing) {
      const generated = val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      setSlug(generated);
    }
  };

  // Update theme & suggest appropriate default label
  const handleThemeChange = (newTheme: EducationTheme) => {
    setTheme(newTheme);
    const found = THEME_OPTIONS.find((t) => t.id === newTheme);
    if (found && (!themeLabel || THEME_OPTIONS.some((t) => t.defaultLabel === themeLabel))) {
      setThemeLabel(found.defaultLabel);
    }
  };

  const handlePricePreset = (delta: number) => {
    setPrice((p) => Math.max(100, (p || 0) + delta));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const frameId = slug.trim() || `frame-${Date.now()}`;

    const newFrame: ProfileFrame = {
      id: frameId,
      name: name.trim(),
      rarity,
      theme,
      themeLabel: themeLabel.trim() || "Academic Insignia",
      description: description.trim(),
      type: unlockType,
      active,
      ...(unlockType === "xp"
        ? { price: Number(price) || 1000 }
        : {
            requirement: {
              label: reqLabel.trim() || "Exam Milestone Requirement",
              description:
                reqDesc.trim() || "Achieve the specified academic requirement to unlock.",
            },
          }),
    };

    onSave(newFrame);
    onOpenChange(false);
  };

  // Live ETB equivalent calculation
  const etbValue = unlockType === "xp" && price ? calcXpToEtb(price, rewardsControl) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl">
        <form onSubmit={handleSubmit} className="flex flex-col">
          {/* Header */}
          <DialogHeader className="p-6 pb-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-amber-500/20 to-amber-200/40 text-amber-600 border border-amber-300/40">
                  <Crown className="size-5" />
                </div>
                <div>
                  <DialogTitle className="font-serif text-xl font-bold text-slate-900 dark:text-white">
                    {isEditing ? `Edit "${frame?.name}"` : "Create New 3D Profile Frame"}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500">
                    Configure 3D metallic chassis, rarity tier, insignia theme, and XP economy
                    prices.
                  </DialogDescription>
                </div>
              </div>
            </div>
          </DialogHeader>

          {/* Body: Two Column Responsive Layout */}
          <div className="grid grid-cols-1 md:grid-cols-12 max-h-[75vh] overflow-y-auto">
            {/* ── Left Column: Live 3D Avatar Preview Pedestal ── */}
            <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-slate-100 dark:border-slate-800 p-6 flex flex-col items-center justify-center bg-gradient-to-b from-slate-50 via-white to-slate-100 dark:from-slate-900 dark:via-slate-950 dark:to-slate-900">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-1.5">
                <Sparkles className="size-3 text-amber-500" /> Interactive 3D Preview
              </span>

              {/* Pedestal Box */}
              <div className="relative size-44 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 shadow-md flex items-center justify-center p-4">
                {/* Subtle base shadow */}
                <div className="pointer-events-none absolute bottom-5 h-4 w-28 rounded-full bg-slate-900/20 dark:bg-black/40 blur-xs" />

                <ProfileFrameAvatar initials="ST" size="lg" frameId={frame?.id} equipped />
              </div>

              {/* Live Info Card */}
              <div className="mt-5 w-full rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2 text-center">
                <div className="flex items-center justify-center gap-2">
                  <RarityBadge rarity={rarity} />
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                    <Education3DIcon theme={theme} size={13} />
                    {themeLabel || "Theme Crest"}
                  </span>
                </div>

                <p className="font-serif font-bold text-slate-900 dark:text-white text-base">
                  {name || "Untitled Profile Frame"}
                </p>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-medium">Unlock Method</span>
                  {unlockType === "xp" ? (
                    <span className="font-bold text-slate-900 dark:text-white">
                      {(price || 0).toLocaleString()} XP{" "}
                      {etbValue !== null && (
                        <span className="text-emerald-600 font-semibold text-[11px]">
                          (≈ {etbValue} ETB)
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="font-bold text-violet-600">Achievement Milestone</span>
                  )}
                </div>
              </div>
            </div>

            {/* ── Right Column: Form Controls ── */}
            <div className="md:col-span-7 p-6 space-y-4.5">
              {/* Row 1: Name and Slug */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="frame-name" className="text-xs font-semibold">
                    Frame Name <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="frame-name"
                    required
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
                    placeholder="e.g. imperial-laureate"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    disabled={isEditing}
                    className="text-xs h-9 font-mono"
                  />
                </div>
              </div>

              {/* Row 2: Rarity and Theme */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Rarity Tier</Label>
                  <Select value={rarity} onValueChange={(val) => setRarity(val as Rarity)}>
                    <SelectTrigger className="text-xs h-9">
                      <SelectValue placeholder="Select Rarity" />
                    </SelectTrigger>
                    <SelectContent>
                      {RARITY_ORDER.map((r) => (
                        <SelectItem key={r} value={r} className="text-xs">
                          <span className="font-bold">{r}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">3D Insignia Crest</Label>
                  <Select
                    value={theme}
                    onValueChange={(val) => handleThemeChange(val as EducationTheme)}
                  >
                    <SelectTrigger className="text-xs h-9">
                      <div className="flex items-center gap-2">
                        <Education3DIcon theme={theme} size={16} />
                        <span className="truncate">
                          {THEME_OPTIONS.find((t) => t.id === theme)?.label ?? theme}
                        </span>
                      </div>
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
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
              </div>

              {/* Theme Label */}
              <div className="space-y-1.5">
                <Label htmlFor="theme-label" className="text-xs font-semibold">
                  Insignia Badge Subtitle
                </Label>
                <Input
                  id="theme-label"
                  placeholder="e.g. Honor Diploma & Wax Seal"
                  value={themeLabel}
                  onChange={(e) => setThemeLabel(e.target.value)}
                  className="text-xs h-9"
                />
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <Label htmlFor="frame-desc" className="text-xs font-semibold">
                  Lore & Description
                </Label>
                <Textarea
                  id="frame-desc"
                  rows={2}
                  placeholder="Describe the academic significance and prestige of wearing this frame..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="text-xs resize-none"
                />
              </div>

              {/* Unlock Mechanism Switcher */}
              <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <Label className="text-xs font-semibold">Unlock Mechanism</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUnlockType("xp")}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-semibold transition-all",
                      unlockType === "xp"
                        ? "border-amber-400 bg-amber-50/80 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400",
                    )}
                  >
                    <Zap className="size-3.5 text-amber-500" />
                    XP Purchase
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnlockType("achievement")}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-semibold transition-all",
                      unlockType === "achievement"
                        ? "border-violet-400 bg-violet-50/80 text-violet-800 dark:bg-violet-950/40 dark:text-violet-300"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400",
                    )}
                  >
                    <Trophy className="size-3.5 text-violet-500" />
                    Achievement Milestone
                  </button>
                </div>
              </div>

              {/* Conditional: XP Price Controller */}
              {unlockType === "xp" ? (
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-900/50 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="frame-price"
                      className="text-xs font-bold text-amber-900 dark:text-amber-200"
                    >
                      XP Cost
                    </Label>
                    {etbValue !== null && (
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-md">
                        ≈ {etbValue} ETB
                      </span>
                    )}
                  </div>
                  <Input
                    id="frame-price"
                    type="number"
                    min="100"
                    step="500"
                    value={price || ""}
                    onChange={(e) => setPrice(parseInt(e.target.value, 10) || 0)}
                    className="text-sm font-bold bg-white dark:bg-slate-900"
                  />
                  {/* Quick price increment buttons */}
                  <div className="flex gap-1.5 flex-wrap">
                    {[
                      { label: "+1,000", delta: 1000 },
                      { label: "+5,000", delta: 5000 },
                      { label: "+25,000", delta: 25000 },
                      { label: "+50,000", delta: 50000 },
                      { label: "+100,000", delta: 100000 },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => handlePricePreset(btn.delta)}
                        className="rounded-lg border border-amber-300/80 bg-white dark:bg-slate-800 px-2 py-1 text-[10px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900 transition"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                /* Conditional: Achievement Requirement Controller */
                <div className="rounded-xl border border-violet-200/80 bg-violet-50/50 dark:bg-violet-950/20 dark:border-violet-900/50 p-3.5 space-y-2.5">
                  <div className="space-y-1">
                    <Label
                      htmlFor="req-label"
                      className="text-xs font-bold text-violet-900 dark:text-violet-200"
                    >
                      Requirement Title
                    </Label>
                    <Input
                      id="req-label"
                      placeholder="e.g. Score 90%+ on 10 mock exams"
                      value={reqLabel}
                      onChange={(e) => setReqLabel(e.target.value)}
                      className="text-xs bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor="req-desc"
                      className="text-xs font-bold text-violet-900 dark:text-violet-200"
                    >
                      Requirement Details
                    </Label>
                    <Input
                      id="req-desc"
                      placeholder="e.g. Log at least 10 exams with a 90% or higher grade."
                      value={reqDesc}
                      onChange={(e) => setReqDesc(e.target.value)}
                      className="text-xs bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>
              )}

              {/* Status Switch */}
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    Active in Student Store
                  </p>
                  <p className="text-[11px] text-slate-500">
                    When active, students can browse and unlock this frame in the rewards catalog.
                  </p>
                </div>
                <Switch checked={active} onCheckedChange={setActive} />
              </div>
            </div>
          </div>

          {/* Footer */}
          <DialogFooter className="p-4 px-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-brand-navy hover:bg-brand-navy/90 text-white gap-2 font-bold"
            >
              <Check className="size-4" />
              {isEditing ? "Save Changes" : "Create Frame"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
