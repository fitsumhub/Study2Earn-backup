import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Loader2, MessageCircle, Pencil, Reply, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  addCommentFn,
  deleteCommentFn,
  editCommentFn,
  listCommentsFn,
  moderateCommentFn,
  toggleCommentLikeFn,
} from "@/lib/api/engagement.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { LIMITS, ROLE_LABELS, pick as pickLabel, roleCan } from "@/lib/platform/constants";
import type { CommentDto } from "@/lib/platform/types";
import { cn } from "@/lib/utils";
import { DefaultStudentAvatar } from "@/components/frames/DefaultStudentAvatar";
import { ReportDialog, useEnsureAuth } from "./actions";
import { timeAgo } from "./ui";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function Avatar({ name, url }: { name: string; url: string | null }) {
  return url ? (
    <img src={url} alt="" className="size-9 shrink-0 rounded-full object-cover" loading="lazy" />
  ) : (
    <div className="size-9 shrink-0 overflow-hidden rounded-full ring-1 ring-slate-200 dark:ring-slate-700">
      <DefaultStudentAvatar initials={initials(name)} className="size-full" />
    </div>
  );
}

function Composer({
  articleId,
  parentId,
  initial = "",
  submitLabel,
  autoFocus,
  onDone,
  onCancel,
  editId,
}: {
  articleId: string;
  parentId?: string | null;
  initial?: string;
  submitLabel?: string;
  autoFocus?: boolean;
  onDone: (c?: CommentDto) => void;
  onCancel?: () => void;
  editId?: string;
}) {
  const { t } = useLang();
  const ensure = useEnsureAuth();
  const [body, setBody] = useState(initial);
  const [busy, setBusy] = useState(false);
  const left = LIMITS.commentMax - body.length;

  const submit = async () => {
    const text = body.trim();
    if (text.length < LIMITS.commentMin || busy) return;
    const user = await ensure("Sign in to join the discussion.");
    if (!user) return;
    setBusy(true);
    try {
      if (editId) {
        await unwrap(editCommentFn({ data: { id: editId, body: text } }));
        onDone();
      } else {
        const c = await unwrap(
          addCommentFn({ data: { articleId, body: text, parentId: parentId ?? null } }),
        );
        setBody("");
        if (c.status === "pending")
          toast.message("Thanks! Your comment is waiting for a moderator's approval.");
        onDone(c);
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value.slice(0, LIMITS.commentMax))}
        placeholder={t("blog.writeComment")}
        rows={parentId || editId ? 3 : 4}
        autoFocus={autoFocus}
        aria-label={t("blog.writeComment")}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") void submit();
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn("text-xs", left < 100 ? "text-amber-600" : "text-slate-400")}>
          {left} left
        </span>
        <div className="flex items-center gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              {t("common.cancel")}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={submit}
            disabled={busy || body.trim().length < LIMITS.commentMin}
            className="gap-2"
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            {submitLabel ?? t("blog.postComment")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function CommentItem({
  c,
  replies,
  articleId,
  onChanged,
  depth = 0,
}: {
  c: CommentDto;
  replies: CommentDto[];
  articleId: string;
  onChanged: () => void;
  depth?: number;
}) {
  const { lang, t } = useLang();
  const ensure = useEnsureAuth();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [liked, setLiked] = useState(c.likedByViewer);
  const [likes, setLikes] = useState(c.likeCount);
  const { user: viewer } = usePlatformSession();
  const canModerate = roleCan(viewer?.role, "comment.moderate");

  const moderate = async (action: "approve" | "hide" | "spam") => {
    try {
      await unwrap(moderateCommentFn({ data: { id: c.id, action } }));
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const like = async () => {
    const user = await ensure("Sign in to like comments.");
    if (!user) return;
    try {
      const r = await unwrap(toggleCommentLikeFn({ data: { id: c.id } }));
      setLiked(r.liked);
      setLikes(r.likeCount);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const remove = async () => {
    if (!window.confirm("Delete this comment?")) return;
    try {
      await unwrap(deleteCommentFn({ data: { id: c.id } }));
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const staffBadge =
    c.author.role !== "student" && c.author.role !== "contributor"
      ? pickLabel(ROLE_LABELS[c.author.role], lang)
      : null;

  return (
    <li className={cn("flex gap-3", depth > 0 && "mt-4")}>
      <Avatar name={c.author.name} url={c.author.avatarUrl} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
          <span className="font-semibold">{c.author.name}</span>
          {staffBadge && (
            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
              {staffBadge}
            </span>
          )}
          <time dateTime={c.createdAt} className="text-xs text-slate-400">
            {timeAgo(c.createdAt, lang)}
          </time>
          {c.editedAt && <span className="text-xs text-slate-400">(edited)</span>}
          {c.status === "pending" && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
              Awaiting approval
            </span>
          )}
          {(c.status === "hidden" || c.status === "spam") && (
            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
              {c.status === "spam" ? "Marked as spam" : "Hidden"} · readers can't see this
            </span>
          )}
        </div>

        {editing ? (
          <div className="mt-2">
            <Composer
              articleId={articleId}
              editId={c.id}
              initial={c.body}
              submitLabel={t("common.save")}
              autoFocus
              onCancel={() => setEditing(false)}
              onDone={() => {
                setEditing(false);
                onChanged();
              }}
            />
          </div>
        ) : (
          <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
            {c.body}
          </p>
        )}

        {!editing && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1 text-xs text-slate-500">
            <button
              type="button"
              onClick={like}
              aria-pressed={liked}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-1 transition hover:bg-slate-100 dark:hover:bg-slate-800",
                liked && "text-rose-600",
              )}
            >
              <Heart className={cn("size-3.5", liked && "fill-rose-500")} />{" "}
              {likes > 0 ? likes : ""}
              <span className="sr-only">Like</span>
            </button>
            {depth === 0 && (
              <button
                type="button"
                onClick={() => setReplying((r) => !r)}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 transition hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Reply className="size-3.5" /> {t("blog.reply")}
              </button>
            )}
            {c.mine && (
              <>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 transition hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Pencil className="size-3.5" /> {t("blog.edit")}
                </button>
                <button
                  type="button"
                  onClick={remove}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-red-600 transition hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="size-3.5" /> {t("blog.delete")}
                </button>
              </>
            )}
            {canModerate && (
              <>
                {c.status !== "visible" && (
                  <button
                    type="button"
                    onClick={() => moderate("approve")}
                    className="rounded-full px-2 py-1 font-semibold text-emerald-700 transition hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/30"
                  >
                    Approve
                  </button>
                )}
                {c.status !== "hidden" && (
                  <button
                    type="button"
                    onClick={() => moderate("hide")}
                    className="rounded-full px-2 py-1 font-semibold text-amber-700 transition hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/30"
                  >
                    Hide
                  </button>
                )}
                {c.status !== "spam" && (
                  <button
                    type="button"
                    onClick={() => moderate("spam")}
                    className="rounded-full px-2 py-1 font-semibold text-amber-700 transition hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/30"
                  >
                    Spam
                  </button>
                )}
              </>
            )}
            {!c.mine && (
              <ReportDialog
                entityType="comment"
                entityId={c.id}
                title="Report this comment"
                reasons={["inappropriate", "spam", "incorrect", "other"]}
                trigger={
                  <button
                    type="button"
                    className="rounded-full px-2 py-1 transition hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {t("common.report")}
                  </button>
                }
              />
            )}
          </div>
        )}

        {replying && (
          <div className="mt-3">
            <Composer
              articleId={articleId}
              parentId={c.id}
              autoFocus
              submitLabel={t("blog.reply")}
              onCancel={() => setReplying(false)}
              onDone={() => {
                setReplying(false);
                onChanged();
              }}
            />
          </div>
        )}

        {replies.length > 0 && (
          <ul className="mt-3 space-y-0 border-l-2 border-slate-100 pl-4 dark:border-slate-800">
            {replies.map((r) => (
              <CommentItem
                key={r.id}
                c={r}
                replies={[]}
                articleId={articleId}
                onChanged={onChanged}
                depth={1}
              />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

export function Comments({ articleId, enabled }: { articleId: string; enabled: boolean }) {
  const { t } = useLang();
  const { user } = usePlatformSession();
  const qc = useQueryClient();
  const key = ["platform", "comments", articleId, user?.id ?? "anon"] as const;
  const q = useQuery({
    queryKey: key,
    queryFn: async () => unwrap(listCommentsFn({ data: { articleId } })),
    staleTime: 30_000,
  });
  const refetch = () => qc.invalidateQueries({ queryKey: ["platform", "comments", articleId] });

  const { roots, byParent } = useMemo(() => {
    const items = q.data?.items ?? [];
    const map = new Map<string, CommentDto[]>();
    const top: CommentDto[] = [];
    for (const c of items) {
      if (c.parentId) map.set(c.parentId, [...(map.get(c.parentId) ?? []), c]);
      else top.push(c);
    }
    return { roots: top, byParent: map };
  }, [q.data]);

  return (
    <section aria-labelledby="comments-h" className="space-y-5">
      <h2 id="comments-h" className="flex items-center gap-2 font-serif text-2xl font-bold">
        <MessageCircle className="size-6 text-sky-600" /> {t("blog.comments")}
        {q.data && q.data.total > 0 && (
          <span className="text-base font-medium text-slate-400">({q.data.total})</span>
        )}
      </h2>

      {!enabled ? (
        <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {t("blog.commentsOff")}
        </p>
      ) : (
        <>
          <Composer articleId={articleId} onDone={refetch} />
          <p className="text-xs text-slate-500">{t("blog.commentRules")}</p>
        </>
      )}

      {q.isPending ? (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="size-4 animate-spin" /> {t("common.loading")}
        </p>
      ) : q.isError ? (
        <p className="text-sm text-red-600">{errorMessage(q.error)}</p>
      ) : roots.length === 0 ? (
        enabled && <p className="py-4 text-sm text-slate-500">{t("blog.noComments")}</p>
      ) : (
        <ul className="space-y-6">
          {roots.map((c) => (
            <CommentItem
              key={c.id}
              c={c}
              replies={byParent.get(c.id) ?? []}
              articleId={articleId}
              onChanged={refetch}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
