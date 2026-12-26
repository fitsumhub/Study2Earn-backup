import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  Flag,
  Lightbulb,
  Link2,
  Loader2,
  Mail,
  Send,
  Share2,
  ThumbsUp,
  Wrench,
} from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { createReportFn, setBookmarkFn, setReactionFn } from "@/lib/api/engagement.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import {
  LIMITS,
  REACTION_KINDS,
  REACTION_LABELS,
  REPORT_REASONS,
  REPORT_REASON_LABELS,
  pick as pickLabel,
  type ReactionKind,
  type ReportEntity,
  type ReportReason,
} from "@/lib/platform/constants";
import { cn } from "@/lib/utils";
import { requestAuth } from "./auth-dialog";

/** Resolves with the signed-in user (asking them to sign in first when needed), or null. */
export function useEnsureAuth() {
  const { user } = usePlatformSession();
  const { t } = useLang();
  return useCallback(
    async (reason?: string) => user ?? (await requestAuth(reason ?? t("auth.signInReason"))),
    [user, t],
  );
}

// ── Bookmark ────────────────────────────────────────────────────────────────

export function BookmarkButton({
  type,
  id,
  initial,
  count,
  variant = "outline",
  showLabel = true,
  className,
  onChange,
}: {
  type: "article" | "exam";
  id: string;
  initial: boolean;
  count?: number;
  variant?: "outline" | "ghost";
  showLabel?: boolean;
  className?: string;
  onChange?: (on: boolean) => void;
}) {
  const { t } = useLang();
  const ensure = useEnsureAuth();
  const [on, setOn] = useState(initial);
  const [n, setN] = useState(count ?? 0);
  const [busy, setBusy] = useState(false);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    // The server's answer changed (e.g. after signing in) — follow it.
    setPrevInitial(initial);
    setOn(initial);
  }

  const toggle = async () => {
    if (busy) return;
    const user = await ensure(
      type === "article"
        ? "Sign in to save articles and read them later."
        : "Sign in to bookmark past papers.",
    );
    if (!user) return;
    const next = !on;
    setBusy(true);
    setOn(next);
    try {
      const res = await unwrap(setBookmarkFn({ data: { type, id, on: next } }));
      setOn(res.bookmarked);
      setN(res.count);
      onChange?.(res.bookmarked);
      toast.success(
        res.bookmarked
          ? type === "article"
            ? "Saved to your reading list"
            : "Paper bookmarked"
          : "Removed from your saved items",
      );
    } catch (e) {
      setOn(!next);
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const Icon = on ? BookmarkCheck : Bookmark;
  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? t("blog.unsaveArticle") : t("blog.saveArticle")}
      className={cn("gap-1.5", on && "border-sky-300 text-sky-700 dark:text-sky-300", className)}
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <Icon className={cn("size-4", on && "fill-sky-500/20")} />
      )}
      {showLabel && <span>{on ? t("blog.unsaveArticle") : t("blog.saveArticle")}</span>}
      {n > 0 && <span className="text-xs text-slate-500">{n}</span>}
    </Button>
  );
}

// ── Share ───────────────────────────────────────────────────────────────────

export function ShareMenu({
  path,
  title,
  className,
}: {
  path: string;
  title: string;
  className?: string;
}) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const url = () =>
    typeof window === "undefined" ? path : new URL(path, window.location.origin).toString();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url());
      setCopied(true);
      toast.success(t("common.linkCopied"));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy — long-press the address bar instead.");
    }
  };

  const open = (href: string) => window.open(href, "_blank", "noopener,noreferrer");
  const enc = encodeURIComponent;

  const nativeShare = async () => {
    try {
      await navigator.share({ title, url: url() });
    } catch {
      /* dismissed */
    }
  };
  const canNative = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" className={cn("gap-1.5", className)}>
          <Share2 className="size-4" /> {t("common.share")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {canNative && (
          <DropdownMenuItem onSelect={nativeShare}>
            <Share2 className="mr-2 size-4" /> {t("common.share")}…
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() => open(`https://t.me/share/url?url=${enc(url())}&text=${enc(title)}`)}
        >
          <Send className="mr-2 size-4" /> Telegram
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => open(`https://wa.me/?text=${enc(`${title} ${url()}`)}`)}>
          <Link2 className="mr-2 size-4" /> WhatsApp
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => open(`https://www.facebook.com/sharer/sharer.php?u=${enc(url())}`)}
        >
          <Link2 className="mr-2 size-4" /> Facebook
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() =>
            open(`https://twitter.com/intent/tweet?url=${enc(url())}&text=${enc(title)}`)
          }
        >
          <Link2 className="mr-2 size-4" /> X (Twitter)
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() =>
            (window.location.href = `mailto:?subject=${enc(title)}&body=${enc(url())}`)
          }
        >
          <Mail className="mr-2 size-4" /> Email
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={copy}>
          {copied ? (
            <Check className="mr-2 size-4 text-emerald-600" />
          ) : (
            <Copy className="mr-2 size-4" />
          )}{" "}
          {t("common.copyLink")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ── Report ──────────────────────────────────────────────────────────────────

export function ReportDialog({
  entityType,
  entityId,
  trigger,
  reasons,
  title,
  alreadyReported,
}: {
  entityType: ReportEntity;
  entityId: string;
  trigger?: ReactNode;
  reasons?: readonly ReportReason[];
  title?: string;
  alreadyReported?: boolean;
}) {
  const { lang, t } = useLang();
  const ensure = useEnsureAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | "">("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(!!alreadyReported);
  const list = reasons ?? REPORT_REASONS;

  const openDialog = async () => {
    const user = await ensure("Sign in to send a report to our team.");
    if (user) setOpen(true);
  };

  const send = async () => {
    if (!reason || busy) return;
    setBusy(true);
    try {
      await unwrap(
        createReportFn({ data: { entityType, entityId, reason, details: details.trim() || null } }),
      );
      setDone(true);
      setOpen(false);
      toast.success("Thank you — our team will take a look.");
    } catch (e) {
      const msg = errorMessage(e);
      if (/already reported/i.test(msg)) setDone(true);
      toast.error(msg);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <span onClick={openDialog} role="presentation" className="inline-flex">
        {trigger ?? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 text-slate-500"
            disabled={done}
          >
            <Flag className="size-4" /> {done ? "Reported" : t("common.report")}
          </Button>
        )}
      </span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">{title ?? t("exams.reportProblem")}</DialogTitle>
            <DialogDescription>
              Tell us what's wrong. Reports go to our review team — you don't need to attach
              anything.
            </DialogDescription>
          </DialogHeader>
          <fieldset className="space-y-2">
            <legend className="sr-only">Reason</legend>
            {list.map((r) => (
              <label
                key={r}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition",
                  reason === r
                    ? "border-sky-500 bg-sky-50 dark:bg-sky-950/40"
                    : "border-slate-200 hover:border-sky-300 dark:border-slate-700",
                )}
              >
                <input
                  type="radio"
                  name="report-reason"
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="accent-sky-600"
                />
                {pickLabel(REPORT_REASON_LABELS[r], lang)}
              </label>
            ))}
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="report-details">More detail (optional)</Label>
            <Textarea
              id="report-details"
              value={details}
              onChange={(e) => setDetails(e.target.value.slice(0, LIMITS.reportDetailsMax))}
              rows={3}
              placeholder="e.g. the year on the cover says 2015, not 2016"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={send} disabled={!reason || busy} className="gap-2">
              {busy && <Loader2 className="size-4 animate-spin" />} Send report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ── Article reactions ───────────────────────────────────────────────────────

const REACTION_ICON: Record<ReactionKind, typeof ThumbsUp> = {
  like: ThumbsUp,
  helpful: Wrench,
  insightful: Lightbulb,
};

export function ReactionBar({
  articleId,
  initial,
  total,
}: {
  articleId: string;
  initial: ReactionKind | null;
  total: number;
}) {
  const { lang } = useLang();
  const ensure = useEnsureAuth();
  const [mine, setMine] = useState<ReactionKind | null>(initial);
  const [count, setCount] = useState(total);
  const [busy, setBusy] = useState(false);
  const [prev, setPrev] = useState(initial);
  if (prev !== initial) {
    setPrev(initial);
    setMine(initial);
  }

  const choose = async (kind: ReactionKind) => {
    if (busy) return;
    const user = await ensure("Sign in to react to articles.");
    if (!user) return;
    const next = mine === kind ? null : kind;
    setBusy(true);
    const before = { mine, count };
    setMine(next);
    try {
      const res = await unwrap(setReactionFn({ data: { articleId, kind: next } }));
      setMine(res.reaction);
      setCount(res.count);
    } catch (e) {
      setMine(before.mine);
      setCount(before.count);
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Reactions">
      {REACTION_KINDS.map((k) => {
        const Icon = REACTION_ICON[k];
        const active = mine === k;
        return (
          <button
            key={k}
            type="button"
            onClick={() => choose(k)}
            aria-pressed={active}
            disabled={busy}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition disabled:opacity-60",
              active
                ? "border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
            )}
          >
            <Icon className="size-4" /> {pickLabel(REACTION_LABELS[k], lang)}
          </button>
        );
      })}
      {count > 0 && <span className="text-sm text-slate-500">{count}</span>}
    </div>
  );
}
