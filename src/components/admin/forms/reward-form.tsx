import { RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { FormField } from "@/components/admin/forms/field";
import { ImageUploadField } from "@/components/admin/forms/media-upload";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import type { AdminReward } from "@/lib/admin-types";
import { cashRewardXp } from "@/lib/live-rates";
import { isLocalFileUrl } from "@/lib/media-store";
import { calcXpToEtb, calcXpToUsdt } from "@/lib/rewards-control-store";

// Every reward is one of five kinds — see src/lib/reward-kind.ts `kindOf()`.
// ETB/USDT redemptions route through the real withdrawal pipeline;
// Theme, Frame, and AdFree apply instantly and client-side.
const REWARD_TAGS = ["ETB", "USDT", "Theme", "Frame", "AdFree"];

export type RewardFormData = {
  title: string;
  xp: string;
  tag: string;
  active: boolean;
  imageUrl: string;
  description: string;
};

const emptyReward: RewardFormData = {
  title: "",
  xp: "500",
  tag: "ETB",
  active: true,
  imageUrl: "",
  description: "",
};

function parseCashAmount(tag: string, title: string): number | null {
  if (tag !== "ETB" && tag !== "USDT") return null;
  const match = title.match(new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*${tag}`, "i"));
  const amount = match ? Number(match[1].replace(/,/g, "")) : 0;
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function RewardForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel = "Save",
}: {
  initial?: Partial<RewardFormData>;
  onSubmit: (data: RewardFormData) => void;
  onCancel?: () => void;
  submitLabel?: string;
}) {
  const { config: control } = useRewardsControl();
  const [form, setForm] = useState<RewardFormData>({ ...emptyReward, ...initial });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setForm({ ...emptyReward, ...initial });
    setError(null);
  }, [initial]);

  const set = (key: keyof RewardFormData, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
  };

  const isCashTag = form.tag === "ETB" || form.tag === "USDT";
  const parsedCashAmount = parseCashAmount(form.tag, form.title);
  const liveCashXp = isCashTag
    ? cashRewardXp(
        {
          title: form.title,
          xp: Math.max(1, parseInt(form.xp, 10) || 0),
          tag: form.tag,
        },
        control,
      )
    : null;
  const parsedXp = parseInt(form.xp, 10);
  const displayXp = Number.isFinite(parsedXp) && parsedXp > 0 ? parsedXp : 0;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = form.title.trim();
    if (cleanTitle.length < 2) {
      setError("Enter a reward title (at least 2 characters).");
      return;
    }
    if (!Number.isFinite(parsedXp) || parsedXp < 1) {
      setError("XP cost must be a whole number of at least 1.");
      return;
    }
    const cleanImg = form.imageUrl.trim();
    if (
      cleanImg &&
      !isLocalFileUrl(cleanImg) &&
      (!/^(https?:\/\/|\/)/i.test(cleanImg) || /^\/\//.test(cleanImg))
    ) {
      setError("Photo URL must start with https://, http://, /, or be an uploaded image.");
      return;
    }
    onSubmit({
      ...form,
      title: cleanTitle,
      xp: String(parsedXp),
      imageUrl: cleanImg,
      description: form.description.trim(),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <FormField
        label="Title"
        id="reward-title"
        value={form.title}
        onChange={(v) => set("title", v)}
        placeholder={
          form.tag === "ETB"
            ? "e.g. 100 ETB Cash Payout"
            : form.tag === "USDT"
              ? "e.g. 5 USDT Binance Payout"
              : "e.g. Cosmic Glow Theme"
        }
        required
      />
      <div className="grid gap-2">
        <Label htmlFor="reward-description">Description (Optional)</Label>
        <Textarea
          id="reward-description"
          rows={2}
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="Custom description (falls back to category default if blank)"
        />
      </div>
      <ImageUploadField
        label="Photo"
        name="imageUrl"
        accept="image/png,image/jpeg,image/webp,image/gif"
        value={form.imageUrl}
        onChange={(v) => set("imageUrl", v)}
        hint="Shown on the reward card — paste an image URL or upload PNG/JPG/WebP/GIF"
      />
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <FormField
            label="XP cost"
            id="reward-xp"
            type="number"
            value={form.xp}
            onChange={(v) => set("xp", v)}
            required
            min={1}
          />
          {displayXp > 0 && !isCashTag && (
            <p className="text-[11px] text-muted-foreground tabular-nums">
              ≈ {calcXpToEtb(displayXp, control)} ETB (${calcXpToUsdt(displayXp, control)} USDT)
            </p>
          )}
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="reward-tag">Category</Label>
          <Select value={form.tag} onValueChange={(v) => set("tag", v)}>
            <SelectTrigger id="reward-tag">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REWARD_TAGS.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isCashTag && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/35 dark:text-emerald-200">
          <span className="leading-snug">
            {parsedCashAmount !== null && liveCashXp !== null ? (
              <>
                Cash rewards auto-price from live rates:{" "}
                <strong className="font-mono">
                  {parsedCashAmount} {form.tag}
                </strong>{" "}
                = <strong className="font-mono">{liveCashXp.toLocaleString()} XP</strong>.
              </>
            ) : (
              <>
                Include an amount like <strong>&ldquo;100 {form.tag}&rdquo;</strong> in the title so
                students see live rate-synced pricing.
              </>
            )}
          </span>
          {parsedCashAmount !== null && liveCashXp !== null && liveCashXp !== displayXp && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => set("xp", String(liveCashXp))}
              className="h-7 gap-1 rounded-lg border-emerald-300 bg-white px-2 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-200 cursor-pointer"
            >
              <RefreshCw className="size-3" />
              Sync XP ({liveCashXp.toLocaleString()})
            </Button>
          )}
        </div>
      )}

      <p className="-mt-1 text-xs text-muted-foreground">
        {form.tag === "Theme"
          ? "Applies an instant avatar glow to the student's profile — no admin action needed."
          : form.tag === "Frame"
            ? "Unlocks and equips a matching collector frame by name — no admin action needed."
            : form.tag === "AdFree"
              ? 'Applies instantly and hides sponsor ads for the student. Include a duration like "1-Month" in the title (defaults to 30 days).'
              : `Sends the student to Withdraw to enter delivery details (${control.payoutTimeLabel}).`}
      </p>
      <div className="flex items-center justify-between rounded-lg border p-3">
        <div>
          <Label htmlFor="reward-active">Active</Label>
          <p className="text-xs text-muted-foreground">Available in the rewards catalog</p>
        </div>
        <Switch
          id="reward-active"
          checked={form.active}
          onCheckedChange={(v) => set("active", v)}
        />
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit">{submitLabel}</Button>
      </div>
    </form>
  );
}

export function rewardToForm(reward: AdminReward): RewardFormData {
  return {
    title: reward.title,
    xp: String(reward.xp),
    tag: reward.tag,
    active: reward.active,
    imageUrl: reward.imageUrl ?? "",
    description: reward.description ?? "",
  };
}

export function formToReward(
  data: RewardFormData,
  id?: string,
): Omit<AdminReward, "id"> & { id?: string } {
  const parsedXp = parseInt(data.xp, 10);
  return {
    id,
    title: data.title.trim(),
    xp: Number.isFinite(parsedXp) && parsedXp > 0 ? parsedXp : 500,
    tag: data.tag,
    active: data.active,
    imageUrl: data.imageUrl.trim() || undefined,
    description: data.description.trim() || undefined,
  };
}
