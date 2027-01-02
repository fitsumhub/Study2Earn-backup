import {
  Archive,
  Check,
  Copy,
  ExternalLink,
  Inbox,
  Loader2,
  Mail,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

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
import { Card, CardContent } from "@/components/ui/card";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { unwrap } from "@/lib/api/client";
import { deleteInquiryFn, listInquiriesFn, updateInquiryFn } from "@/lib/api/contact.functions";
import {
  INQUIRY_PLACEMENT_LABELS,
  INQUIRY_STATUSES,
  INQUIRY_STATUS_LABELS,
  INQUIRY_TOPICS,
  INQUIRY_TOPIC_META,
  type InquiryAdminDto,
  type InquiryCountsDto,
  type InquiryStatus,
  type InquiryTopic,
} from "@/lib/platform/contact-schemas";
import { cn } from "@/lib/utils";

/** A stat card shows this when its number is unknown (not loaded yet, or loading failed). Never 0. */
const UNKNOWN_COUNT = "—";
const shownCount = (counts: InquiryCountsDto | null, pick: (c: InquiryCountsDto) => number) =>
  counts ? pick(counts).toLocaleString() : UNKNOWN_COUNT;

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

export function InquiriesSection() {
  const [items, setItems] = useState<InquiryAdminDto[]>([]);
  // null until a load succeeds, so a failed load shows "—" rather than a false zero.
  const [counts, setCounts] = useState<InquiryCountsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<InquiryStatus | "all">("all");
  const [topicFilter, setTopicFilter] = useState<InquiryTopic | "all">("all");
  const [query, setQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");

  const [selected, setSelected] = useState<InquiryAdminDto | null>(null);
  const [draftStatus, setDraftStatus] = useState<InquiryStatus>("new");
  const [draftNotes, setDraftNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<InquiryAdminDto | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQ(query.trim()), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await unwrap(
        listInquiriesFn({
          data: {
            status: statusFilter === "all" ? null : statusFilter,
            topic: topicFilter === "all" ? null : topicFilter,
            q: debouncedQ || null,
            page: 1,
            pageSize: 50,
          },
        }),
      );
      setItems(res.items);
      setCounts(res.counts);
    } catch (e) {
      setCounts(null);
      setError((e as Error)?.message || "Could not load inquiries.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, topicFilter, debouncedQ]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = (item: InquiryAdminDto) => {
    setSelected(item);
    setDraftStatus(item.status);
    setDraftNotes(item.adminNotes ?? "");
  };

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await unwrap(
        updateInquiryFn({
          data: {
            id: selected.id,
            status: draftStatus,
            adminNotes: draftNotes.trim() || null,
          },
        }),
      );
      setSelected(updated);
      toast.success(`Updated ${updated.refCode} to ${INQUIRY_STATUS_LABELS[updated.status].label}`);
      await load();
    } catch (e) {
      toast.error((e as Error)?.message || "Could not update inquiry.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    try {
      await unwrap(deleteInquiryFn({ data: { id: target.id } }));
      if (selected?.id === target.id) setSelected(null);
      toast.success(`Deleted ${target.refCode}`);
      await load();
    } catch (e) {
      toast.error((e as Error)?.message || "Could not delete inquiry.");
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success("Copied");
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      toast.error("Could not copy");
    }
  };

  return (
    <div className="space-y-6">
      <AdminSectionBanner
        title="Contact & Promotion Inquiries"
        description="Sponsor requests, university partnerships, support messages, and feedback submitted via /contact."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load()}
            disabled={loading}
            className="gap-1.5"
          >
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
            Refresh
          </Button>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminKpiCard
          label="Total Inquiries"
          value={shownCount(counts, (c) => c.total)}
          icon={Inbox}
          accent="blue"
        />
        <AdminKpiCard
          label="New / Unread"
          value={shownCount(counts, (c) => c.newCount)}
          icon={Mail}
          accent="violet"
        />
        <AdminKpiCard
          label="Promotion Requests"
          value={shownCount(counts, (c) => c.promotionCount)}
          icon={Megaphone}
          accent="amber"
        />
        <AdminKpiCard
          label="Replied"
          value={shownCount(counts, (c) => c.repliedCount)}
          icon={MessageSquare}
          accent="emerald"
        />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search name, email, ref code, subject…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as InquiryStatus | "all")}
            >
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {INQUIRY_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {INQUIRY_STATUS_LABELS[s].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={topicFilter}
              onValueChange={(v) => setTopicFilter(v as InquiryTopic | "all")}
            >
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Topic" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All topics</SelectItem>
                {INQUIRY_TOPICS.map((t) => (
                  <SelectItem key={t} value={t}>
                    {INQUIRY_TOPIC_META[t].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* List */}
      <Card>
        <CardContent className="p-0">
          {error ? (
            <div className="p-8 text-center text-sm text-rose-600 dark:text-rose-400">{error}</div>
          ) : loading && items.length === 0 ? (
            <div className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading inquiries…
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <AdminEmptyState
                icon={Inbox}
                title="No inquiries yet"
                description="Messages submitted from /contact (including promotion and sponsorship requests) will appear here."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ref</TableHead>
                    <TableHead>Topic</TableHead>
                    <TableHead>Sender</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Received</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const topicInfo = INQUIRY_TOPIC_META[item.topic];
                    const statusInfo = INQUIRY_STATUS_LABELS[item.status];
                    return (
                      <TableRow
                        key={item.id}
                        onClick={() => openDetail(item)}
                        className="cursor-pointer hover:bg-muted/50"
                      >
                        <TableCell className="font-mono text-xs font-semibold whitespace-nowrap">
                          {item.refCode}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn("whitespace-nowrap text-[11px]", topicInfo.badgeClass)}
                          >
                            {topicInfo.short}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <p className="font-semibold text-sm leading-tight">{item.name}</p>
                          <p className="text-xs text-muted-foreground truncate max-w-[200px]">
                            {item.organization || item.email}
                          </p>
                        </TableCell>
                        <TableCell className="max-w-[280px]">
                          <p className="font-medium text-sm truncate">{item.subject}</p>
                          {item.budgetEtb != null && (
                            <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                              Est. {item.budgetEtb.toLocaleString()} ETB
                              {item.durationDays ? ` · ${item.durationDays}d` : ""}
                            </p>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn("whitespace-nowrap text-[11px]", statusInfo.badgeClass)}
                          >
                            {statusInfo.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                          {fmtDate(item.createdAt)}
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

      {/* Detail Sheet */}
      <Sheet open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          {selected && (
            <div className="space-y-5">
              <SheetHeader className="text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className={INQUIRY_TOPIC_META[selected.topic].badgeClass}
                  >
                    {INQUIRY_TOPIC_META[selected.topic].label}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => void copyText("ref", selected.refCode)}
                    className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {selected.refCode}
                    {copiedKey === "ref" ? (
                      <Check className="size-3 text-emerald-600" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                  </button>
                </div>
                <SheetTitle className="font-serif text-xl">{selected.subject}</SheetTitle>
                <SheetDescription>Received {fmtDate(selected.createdAt)}</SheetDescription>
              </SheetHeader>

              {/* Sender Info */}
              <div className="rounded-xl border bg-muted/30 p-4 space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Name</span>
                  <span className="font-semibold">{selected.name}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Email</span>
                  <button
                    type="button"
                    onClick={() => void copyText("email", selected.email)}
                    className="inline-flex items-center gap-1 font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    {selected.email}
                    {copiedKey === "email" ? (
                      <Check className="size-3 text-emerald-600" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                  </button>
                </div>
                {selected.phone && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Phone / Telegram</span>
                    <span className="font-medium">{selected.phone}</span>
                  </div>
                )}
                {selected.organization && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Organization</span>
                    <span className="font-medium">{selected.organization}</span>
                  </div>
                )}
              </div>

              {/* Promotion Metadata */}
              {selected.topic === "promotion" &&
                (selected.placement ||
                  selected.budgetEtb != null ||
                  selected.durationDays != null ||
                  selected.websiteUrl) && (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-2 text-sm">
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      Campaign Details
                    </p>
                    {selected.placement && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Placement</span>
                        <span className="font-medium text-right">
                          {INQUIRY_PLACEMENT_LABELS[selected.placement] ?? selected.placement}
                        </span>
                      </div>
                    )}
                    {selected.budgetEtb != null && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Est. Budget</span>
                        <span className="font-bold">{selected.budgetEtb.toLocaleString()} ETB</span>
                      </div>
                    )}
                    {selected.durationDays != null && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Duration</span>
                        <span className="font-medium">{selected.durationDays} days</span>
                      </div>
                    )}
                    {selected.websiteUrl && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Link</span>
                        <a
                          href={selected.websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-sky-600 dark:text-sky-400 hover:underline truncate max-w-[240px]"
                        >
                          {selected.websiteUrl}
                          <ExternalLink className="size-3 shrink-0" />
                        </a>
                      </div>
                    )}
                  </div>
                )}

              {/* Message */}
              <div className="space-y-1.5">
                <Label>Message</Label>
                <div className="rounded-xl border bg-background p-4 text-sm whitespace-pre-wrap leading-relaxed">
                  {selected.message}
                </div>
              </div>

              {/* Status & Notes */}
              <div className="space-y-3 border-t pt-4">
                <div className="space-y-1.5">
                  <Label htmlFor="inquiry-status">Status</Label>
                  <Select
                    value={draftStatus}
                    onValueChange={(v) => setDraftStatus(v as InquiryStatus)}
                  >
                    <SelectTrigger id="inquiry-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {INQUIRY_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {INQUIRY_STATUS_LABELS[s].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="inquiry-notes">Internal notes</Label>
                  <Textarea
                    id="inquiry-notes"
                    rows={3}
                    placeholder="Record follow-up details, quoted price, or campaign link…"
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => void handleSave()} disabled={saving} className="gap-1.5">
                      {saving && <Loader2 className="size-3.5 animate-spin" />}
                      Save
                    </Button>
                    <Button variant="outline" asChild className="gap-1.5">
                      <a
                        href={`mailto:${encodeURIComponent(selected.email)}?subject=${encodeURIComponent(`Re: ${selected.subject} [${selected.refCode}]`)}`}
                      >
                        <Mail className="size-3.5" /> Reply via email
                      </a>
                    </Button>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPendingDelete(selected)}
                    className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 gap-1"
                  >
                    <Trash2 className="size-3.5" /> Delete
                  </Button>
                </div>

                {selected.status !== "archived" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDraftStatus("archived");
                    }}
                    className="w-full gap-1.5 text-muted-foreground"
                  >
                    <Archive className="size-3.5" /> Mark as archived (click Save)
                  </Button>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Delete confirm */}
      <AlertDialog open={Boolean(pendingDelete)} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete inquiry {pendingDelete?.refCode}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the message from {pendingDelete?.name}. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDelete()}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
