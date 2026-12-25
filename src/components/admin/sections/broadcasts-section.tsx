import {
  ArrowUpRight,
  Bell,
  BookmarkPlus,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Link2,
  Loader2,
  Megaphone,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { AdminEmptyState, AdminKpiCard, AdminSectionBanner } from "@/components/admin/admin-ui";
import { showBroadcastPopup } from "@/components/broadcast-popup";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  deleteBroadcastFn,
  listBroadcastsFn,
  previewBroadcastFn,
  sendBroadcastFn,
} from "@/lib/api/broadcasts.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import {
  BROADCAST_DRAFT_TEMPLATES,
  readCustomBroadcastDrafts,
  writeCustomBroadcastDrafts,
  type BroadcastDraftTemplate,
} from "@/lib/broadcast-templates";
import {
  SOUND_TONES,
  defaultSoundForCategory,
  playNotificationSound,
  soundToneLabel,
  type NotificationSoundTone,
} from "@/lib/notification-sound";
import {
  BROADCAST_AUDIENCES,
  BROADCAST_AUDIENCE_META,
  BROADCAST_CATEGORIES,
  BROADCAST_CATEGORY_META,
  type BroadcastAudience,
  type BroadcastCategory,
  type BroadcastDto,
  type BroadcastUniversityOption,
} from "@/lib/platform/broadcast-schemas";
import { ROLE_LABELS, ROLES } from "@/lib/platform/constants";
import { cn } from "@/lib/utils";

function fmtDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function BroadcastsSection() {
  const [items, setItems] = useState<BroadcastDto[]>([]);
  const [universities, setUniversities] = useState<BroadcastUniversityOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Composer state
  const [category, setCategory] = useState<BroadcastCategory>("announcement");
  const [audience, setAudience] = useState<BroadcastAudience>("all");
  const [targetValue, setTargetValue] = useState<string>("");
  const [soundTone, setSoundTone] = useState<NotificationSoundTone>("chime");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [counting, setCounting] = useState(false);

  // Draft templates & saved custom drafts
  const [showTemplates, setShowTemplates] = useState(false);
  const [templateCat, setTemplateCat] = useState<BroadcastCategory | "all">("all");
  const [customDrafts, setCustomDrafts] = useState<BroadcastDraftTemplate[]>([]);

  const [confirmSend, setConfirmSend] = useState(false);
  const [sending, setSending] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BroadcastDto | null>(null);

  useEffect(() => {
    setCustomDrafts(readCustomBroadcastDrafts());
  }, []);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await unwrap(listBroadcastsFn());
      setItems(res.items);
      setUniversities(res.universities);
    } catch (e) {
      toast.error("Could not load broadcasts", { description: errorMessage(e) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // Reset targetValue when audience type switches
  useEffect(() => {
    if (audience === "role") {
      setTargetValue("student");
    } else if (audience === "university") {
      setTargetValue(universities[0]?.university ?? "");
    } else {
      setTargetValue("");
    }
  }, [audience, universities]);

  // Live recipient count preview from Postgres
  useEffect(() => {
    if ((audience === "role" || audience === "university") && !targetValue) {
      setPreviewCount(0);
      return;
    }
    let cancelled = false;
    setCounting(true);
    void unwrap(
      previewBroadcastFn({
        data: {
          audience,
          targetValue: targetValue || null,
        },
      }),
    )
      .then((res) => {
        if (!cancelled) setPreviewCount(res.count);
      })
      .catch(() => {
        if (!cancelled) setPreviewCount(null);
      })
      .finally(() => {
        if (!cancelled) setCounting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [audience, targetValue]);

  const stats = useMemo(() => {
    const totalDeliveries = items.reduce((s, b) => s + b.recipientCount, 0);
    const totalReads = items.reduce((s, b) => s + b.readCount, 0);
    const avgReadRate = totalDeliveries > 0 ? Math.round((totalReads / totalDeliveries) * 100) : 0;
    return { sent: items.length, totalDeliveries, totalReads, avgReadRate };
  }, [items]);

  const canReviewSend =
    title.trim().length >= 3 &&
    body.trim().length >= 10 &&
    (previewCount === null || previewCount > 0) &&
    ((audience !== "role" && audience !== "university") || Boolean(targetValue));

  const handleSend = async () => {
    setConfirmSend(false);
    setSending(true);
    try {
      const created = await unwrap(
        sendBroadcastFn({
          data: {
            title: title.trim(),
            body: body.trim(),
            link: link.trim() || null,
            category,
            audience,
            targetValue: targetValue || null,
          },
        }),
      );
      toast.success(`Broadcast sent to ${created.recipientCount} users`, {
        description: created.title,
      });
      setTitle("");
      setBody("");
      setLink("");
      await loadHistory();
    } catch (e) {
      toast.error("Broadcast failed", { description: errorMessage(e) });
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    try {
      await unwrap(deleteBroadcastFn({ data: { id: target.id } }));
      toast.success(`Retracted "${target.title}" from all bells`);
      await loadHistory();
    } catch (e) {
      toast.error("Could not retract broadcast", { description: errorMessage(e) });
    }
  };

  const allTemplates = useMemo(
    () => [...customDrafts, ...BROADCAST_DRAFT_TEMPLATES],
    [customDrafts],
  );
  const visibleTemplates = useMemo(
    () =>
      templateCat === "all" ? allTemplates : allTemplates.filter((t) => t.category === templateCat),
    [allTemplates, templateCat],
  );

  const applyDraft = (draft: BroadcastDraftTemplate) => {
    setCategory(draft.category);
    setAudience(draft.audience);
    setSoundTone(draft.soundTone);
    setTitle(draft.title);
    setBody(draft.body);
    setLink(draft.link);
    setShowTemplates(false);
    toast.success(`Loaded draft "${draft.label}" — customize [placeholders] before sending`);
  };

  const previewDraftPopup = (draft: {
    title: string;
    body: string;
    category: BroadcastCategory;
    link?: string | null;
    soundTone: NotificationSoundTone;
  }) => {
    showBroadcastPopup(
      {
        title: draft.title.trim() || "Broadcast popup preview",
        body:
          draft.body.trim() ||
          "This animated card pops up with sound for recipients when a live broadcast arrives.",
        category: draft.category,
        link: draft.link?.trim() || null,
        soundTone: draft.soundTone,
        isPreview: true,
      },
      { soundEnabled: draft.soundTone !== "silent" },
    );
  };

  const saveCurrentAsDraft = () => {
    if (title.trim().length < 3 || body.trim().length < 5) {
      toast.error("Add a headline and short message before saving a draft");
      return;
    }
    const nextDraft: BroadcastDraftTemplate = {
      id: `bc-custom-${Date.now().toString(36)}`,
      label: `Saved Draft (${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })})`,
      category,
      audience,
      soundTone,
      title: title.trim(),
      body: body.trim(),
      link: link.trim(),
      hint: "Custom draft saved in this browser.",
    };
    const next = [nextDraft, ...customDrafts];
    setCustomDrafts(next);
    writeCustomBroadcastDrafts(next);
    toast.success("Saved to your Broadcast Draft Templates");
  };

  const deleteCustomDraft = (id: string) => {
    const next = customDrafts.filter((d) => d.id !== id);
    setCustomDrafts(next);
    writeCustomBroadcastDrafts(next);
    toast.success("Custom draft removed");
  };

  const audienceSummary =
    audience === "role" && targetValue
      ? `Role: ${ROLE_LABELS[targetValue as keyof typeof ROLE_LABELS]?.en ?? targetValue}`
      : audience === "university" && targetValue
        ? targetValue
        : BROADCAST_AUDIENCE_META[audience].label;

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        variant="navy"
        eyebrow="Broadcast Center"
        eyebrowIcon={Radio}
        title="Broadcast Notifications"
        description="Send targeted in-app announcements with animated popup alerts & Web Audio chimes directly to students', staff, or campus notification bells."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-amber-300/40 bg-amber-400/20 text-amber-50 hover:bg-amber-400/30 hover:text-white cursor-pointer"
              onClick={() => setShowTemplates(true)}
            >
              <Sparkles className="size-3.5" />
              Draft Templates ({allTemplates.length})
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadHistory()}
              disabled={loading}
              className="gap-1.5"
            >
              <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Draft Templates Launch Strip */}
      <div className="admin-3d-card flex flex-col gap-3 rounded-2xl border border-amber-500/25 bg-gradient-to-r from-amber-500/10 via-sky-500/5 to-transparent px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <FileText className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-foreground">
                {BROADCAST_DRAFT_TEMPLATES.length} ready-to-customize popup message drafts with
                sound
              </p>
              {customDrafts.length > 0 && (
                <Badge variant="outline" className="text-[10px]">
                  +{customDrafts.length} saved
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Preview the animated popup &amp; chime before loading any template into the composer.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-lg text-xs cursor-pointer"
            onClick={() =>
              previewDraftPopup({
                title: title.trim() || BROADCAST_DRAFT_TEMPLATES[0].title,
                body: body.trim() || BROADCAST_DRAFT_TEMPLATES[0].body,
                category,
                link: link.trim() || BROADCAST_DRAFT_TEMPLATES[0].link,
                soundTone,
              })
            }
          >
            <Volume2 className="size-3.5" />
            Test Popup + Sound
          </Button>
          <Button
            size="sm"
            className="h-8 gap-1.5 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold text-xs cursor-pointer"
            onClick={() => setShowTemplates(true)}
          >
            <Sparkles className="size-3.5" />
            Browse {allTemplates.length} Drafts
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminKpiCard label="Broadcasts Sent" value={stats.sent} icon={Megaphone} accent="blue" />
        <AdminKpiCard
          label="Total Deliveries"
          value={stats.totalDeliveries}
          icon={Users}
          accent="violet"
        />
        <AdminKpiCard label="Total Reads" value={stats.totalReads} icon={Eye} accent="emerald" />
        <AdminKpiCard
          label="Avg Read Rate"
          value={`${stats.avgReadRate}%`}
          icon={CheckCircle2}
          accent="amber"
          progress={stats.avgReadRate}
        />
      </div>

      {/* Composer + Live Bell Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <Card className="xl:col-span-7">
          <CardHeader>
            <CardTitle className="font-serif text-lg flex items-center gap-2">
              <Send className="size-4 text-sky-600 dark:text-sky-400" />
              Compose Broadcast
            </CardTitle>
            <CardDescription>
              Delivered immediately inside the header notification bell (Admin only).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Category pills */}
            <div className="space-y-1.5">
              <Label>Category</Label>
              <div className="flex flex-wrap gap-1.5">
                {BROADCAST_CATEGORIES.map((c) => {
                  const active = category === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setCategory(c);
                        setSoundTone(defaultSoundForCategory(c));
                      }}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer",
                        active
                          ? "border-sky-500 bg-sky-600 text-white shadow-2xs"
                          : "border-slate-200 dark:border-slate-700 bg-background hover:border-sky-300",
                      )}
                    >
                      {BROADCAST_CATEGORY_META[c].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Audience selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="bc-audience">Audience</Label>
                <Select value={audience} onValueChange={(v) => setAudience(v as BroadcastAudience)}>
                  <SelectTrigger id="bc-audience">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BROADCAST_AUDIENCES.map((a) => (
                      <SelectItem key={a} value={a}>
                        {BROADCAST_AUDIENCE_META[a].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {audience === "role" && (
                <div className="space-y-1.5">
                  <Label htmlFor="bc-role">Target role</Label>
                  <Select value={targetValue} onValueChange={setTargetValue}>
                    <SelectTrigger id="bc-role">
                      <SelectValue placeholder="Choose role" />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_LABELS[r].en}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {audience === "university" && (
                <div className="space-y-1.5">
                  <Label htmlFor="bc-uni">Target university</Label>
                  <Select value={targetValue} onValueChange={setTargetValue}>
                    <SelectTrigger id="bc-uni">
                      <SelectValue placeholder="Choose campus" />
                    </SelectTrigger>
                    <SelectContent>
                      {universities.length === 0 ? (
                        <SelectItem value="none" disabled>
                          No campus accounts yet
                        </SelectItem>
                      ) : (
                        universities.map((u) => (
                          <SelectItem key={u.university} value={u.university}>
                            {u.university} ({u.count})
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="bc-title">Headline *</Label>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {title.length}/120
                </span>
              </div>
              <Input
                id="bc-title"
                maxLength={120}
                placeholder="e.g., New Physics Exit Exam Mock Pack is live!"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="bc-body">Message *</Label>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {body.length}/600
                </span>
              </div>
              <Textarea
                id="bc-body"
                rows={4}
                maxLength={600}
                placeholder="Write a concise, actionable notification for your audience…"
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="bc-link">Optional action link</Label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="bc-link"
                    placeholder="/exams or https://..."
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bc-sound">Popup sound tone</Label>
                <div className="flex gap-1.5">
                  <Select
                    value={soundTone}
                    onValueChange={(v) => setSoundTone(v as NotificationSoundTone)}
                  >
                    <SelectTrigger id="bc-sound" className="flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SOUND_TONES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    title="Play selected sound"
                    aria-label="Play notification sound"
                    onClick={() => playNotificationSound(soundTone)}
                    disabled={soundTone === "silent"}
                    className="shrink-0 cursor-pointer"
                  >
                    {soundTone === "silent" ? (
                      <VolumeX className="size-4" />
                    ) : (
                      <Volume2 className="size-4" />
                    )}
                  </Button>
                </div>
                <p className="text-[10.5px] text-muted-foreground">
                  Recipients hear the category chime automatically when the popup arrives (unless
                  muted).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <div className="inline-flex items-center gap-2 rounded-full border bg-muted/40 px-3 py-1.5 text-xs">
                <Users className="size-3.5 text-sky-600 dark:text-sky-400" />
                <span>Estimated recipients:</span>
                <strong className="tabular-nums">
                  {counting ? "…" : previewCount !== null ? previewCount.toLocaleString() : "—"}
                </strong>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={saveCurrentAsDraft}
                  className="gap-1.5 cursor-pointer"
                >
                  <BookmarkPlus className="size-3.5" />
                  Save Draft
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    previewDraftPopup({
                      title,
                      body,
                      category,
                      link,
                      soundTone,
                    })
                  }
                  className="gap-1.5 cursor-pointer"
                >
                  <Volume2 className="size-3.5" />
                  Preview Popup
                </Button>
                <Button
                  disabled={!canReviewSend || sending}
                  onClick={() => setConfirmSend(true)}
                  className="gap-2 bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:brightness-110"
                >
                  {sending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Send className="size-4" />
                  )}
                  Review &amp; Send
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Live Student Bell Preview */}
        <Card className="xl:col-span-5">
          <CardHeader>
            <CardTitle className="font-serif text-lg flex items-center gap-2">
              <Bell className="size-4 text-amber-500" />
              Live Bell Preview
            </CardTitle>
            <CardDescription>
              How recipients will see this inside their notification bell.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="rounded-xl border border-sky-300/80 bg-sky-50/80 p-4 shadow-xs dark:border-sky-700/60 dark:bg-sky-950/40">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300">
                    <Megaphone className="size-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                        {title.trim() || "Your broadcast headline appears here"}
                      </p>
                      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-sky-500" />
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {body.trim() ||
                        "Write your announcement on the left to preview exactly how it looks in students' bells."}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] text-slate-400">
                      <span>Just now</span>
                      {link.trim() && (
                        <span className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400">
                          Open <ExternalLink className="size-2.5" />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Category</span>
                <Badge variant="outline" className={BROADCAST_CATEGORY_META[category].badgeClass}>
                  {BROADCAST_CATEGORY_META[category].label}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Target audience</span>
                <span className="font-semibold text-right truncate max-w-[210px]">
                  {audienceSummary}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Popup sound</span>
                <span className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-300">
                  {soundTone === "silent" ? (
                    <VolumeX className="size-3" />
                  ) : (
                    <Volume2 className="size-3" />
                  )}
                  {soundToneLabel(soundTone)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Retractable</span>
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Yes — deletes from all bells
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* History Table */}
      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-lg">Sent History</CardTitle>
          <CardDescription>
            Live read rates from the <code>notifications</code> table. Retracting removes the alert
            from every recipient&apos;s bell.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {loading && items.length === 0 ? (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading broadcast history…
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <AdminEmptyState
                icon={Radio}
                title="No broadcasts sent yet"
                description="Send your first announcement above to reach students and staff."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Broadcast</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Audience</TableHead>
                    <TableHead>Read Rate</TableHead>
                    <TableHead className="text-right">Sent</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((b) => {
                    const pct =
                      b.recipientCount > 0 ? Math.round((b.readCount / b.recipientCount) * 100) : 0;
                    return (
                      <TableRow key={b.id}>
                        <TableCell className="max-w-[280px]">
                          <p className="font-semibold text-sm truncate">{b.title}</p>
                          <p className="text-xs text-muted-foreground truncate">{b.body}</p>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "whitespace-nowrap text-[11px]",
                              BROADCAST_CATEGORY_META[b.category].badgeClass,
                            )}
                          >
                            {BROADCAST_CATEGORY_META[b.category].label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap">
                          {BROADCAST_AUDIENCE_META[b.audience].label}
                          {b.targetValue ? ` · ${b.targetValue}` : ""}
                        </TableCell>
                        <TableCell className="min-w-[140px]">
                          <div className="flex items-center justify-between text-[11px] tabular-nums mb-1">
                            <span>
                              {b.readCount}/{b.recipientCount} read
                            </span>
                            <span className="font-semibold">{pct}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                          <p>{fmtDate(b.createdAt)}</p>
                          {b.sentByName && <p className="text-[10.5px]">{b.sentByName}</p>}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Retract ${b.title}`}
                            onClick={() => setPendingDelete(b)}
                            className="size-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Send Confirmation */}
      <AlertDialog open={confirmSend} onOpenChange={setConfirmSend}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send broadcast to {previewCount ?? 0} users?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{title}</strong> will appear immediately in the notification bell of{" "}
              <strong>{audienceSummary}</strong>. You can retract it from Sent History anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleSend()}>Send Broadcast</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Retract Confirmation */}
      <AlertDialog open={Boolean(pendingDelete)} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retract broadcast?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes <strong>&ldquo;{pendingDelete?.title}&rdquo;</strong> from{" "}
              {pendingDelete?.recipientCount ?? 0} recipient notification bells immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDelete()}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              Retract
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Broadcast Draft Templates Dialog */}
      <Dialog open={showTemplates} onOpenChange={setShowTemplates}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="size-4.5 text-amber-500" />
              Broadcast Popup Draft Templates ({allTemplates.length})
            </DialogTitle>
            <DialogDescription>
              Click <strong>Preview Popup + Sound</strong> to see and hear the exact animated user
              popup, or <strong>Use &amp; Customize</strong> to load it into the composer and edit
              any [placeholders] before sending.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-1.5 border-y border-border py-2.5">
            {(
              [
                { value: "all", label: `All (${allTemplates.length})` },
                ...BROADCAST_CATEGORIES.map((c) => ({
                  value: c,
                  label: `${BROADCAST_CATEGORY_META[c].label} (${allTemplates.filter((t) => t.category === c).length})`,
                })),
              ] as { value: BroadcastCategory | "all"; label: string }[]
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTemplateCat(opt.value)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer",
                  templateCat === opt.value
                    ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                    : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 py-1 md:grid-cols-2">
            {visibleTemplates.map((draft) => {
              const isCustom = draft.id.startsWith("bc-custom-");
              return (
                <div
                  key={draft.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card p-4 transition hover:border-sky-500/40"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground">{draft.label}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[9px] px-1.5 py-0",
                              BROADCAST_CATEGORY_META[draft.category].badgeClass,
                            )}
                          >
                            {BROADCAST_CATEGORY_META[draft.category].label}
                          </Badge>
                          <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                            {BROADCAST_AUDIENCE_META[draft.audience].label}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="gap-0.5 text-[9px] px-1.5 py-0 text-sky-700 dark:text-sky-300"
                          >
                            <Volume2 className="size-2.5" />
                            {soundToneLabel(draft.soundTone)}
                          </Badge>
                        </div>
                      </div>
                      <Badge className="shrink-0 bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30 text-[9px] px-1.5 py-0">
                        {isCustom ? "SAVED" : "DRAFT"}
                      </Badge>
                    </div>

                    <div>
                      <p className="text-sm font-bold leading-snug text-foreground">
                        {draft.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {draft.body}
                      </p>
                    </div>

                    <p className="text-[10.5px] italic text-muted-foreground">{draft.hint}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 px-2 text-xs cursor-pointer"
                        onClick={() => previewDraftPopup(draft)}
                      >
                        <Volume2 className="size-3.5" />
                        Preview Popup
                      </Button>
                      {isCustom && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          aria-label={`Delete draft ${draft.label}`}
                          onClick={() => deleteCustomDraft(draft.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                    <Button
                      size="sm"
                      className="h-7 gap-1 rounded-lg bg-sky-600 px-2.5 text-xs text-white hover:bg-sky-500 cursor-pointer"
                      onClick={() => applyDraft(draft)}
                    >
                      Use &amp; Customize
                      <ArrowUpRight className="size-3" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTemplates(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
