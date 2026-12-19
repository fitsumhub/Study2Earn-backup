import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileText,
  Lock,
  Trash2,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { deleteExamFn, listMyExamsFn } from "@/lib/api/exams.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import type { ExamStatus } from "@/lib/platform/constants";
import type { MyExamRow } from "@/lib/platform/types";
import { buildSeoHead } from "@/lib/seo-metadata";
import { Button } from "@/components/ui/button";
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
import { requestAuth } from "@/components/platform/auth-dialog";
import { BlogHero } from "@/components/platform/blog-parts";
import {
  AppLink,
  Container,
  EmptyState,
  ErrorState,
  PageShell,
  Skeleton,
  formatCount,
  formatDate,
} from "@/components/platform/ui";
import { useLang } from "@/hooks/use-lang";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/past-exams/mine")({
  head: () =>
    buildSeoHead({
      title: "My Submissions | Study2Earn",
      description: "Past exam papers you have shared.",
      path: "/past-exams/mine",
      noindex: true,
    }),
  component: MinePage,
});

const STATUS_STYLE: Record<ExamStatus, string> = {
  pending: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
  verified: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  rejected: "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300",
  archived: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};
const STATUS_ICON = {
  pending: Clock,
  verified: CheckCircle2,
  rejected: XCircle,
  archived: FileText,
} as const;

function MinePage() {
  const { t, lang } = useLang();
  const { user, loading } = usePlatformSession();
  const qc = useQueryClient();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const [withdraw, setWithdraw] = useState<MyExamRow | null>(null);
  const [busy, setBusy] = useState(false);

  const list = useQuery({
    queryKey: ["platform", "my-exams", user?.id ?? null],
    enabled: mounted && !!user,
    queryFn: () => unwrap(listMyExamsFn()),
  });

  const confirmWithdraw = async () => {
    if (!withdraw) return;
    setBusy(true);
    try {
      await unwrap(deleteExamFn({ data: { id: withdraw.id } }));
      toast.success(t("mine.withdrawn"));
      setWithdraw(null);
      await qc.invalidateQueries({
        queryKey: ["platform"],
        predicate: (q) => q.queryKey[1] !== "session",
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  let body;
  if (!mounted || loading || (user && list.isPending)) {
    body = (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 w-full rounded-2xl" />
        ))}
      </div>
    );
  } else if (!user) {
    body = (
      <EmptyState
        icon={Lock}
        title={t("mine.signIn")}
        body={t("submit.signInBody")}
        action={
          <Button onClick={() => void requestAuth(t("submit.signInBody"))}>
            {t("common.signIn")}
          </Button>
        }
      />
    );
  } else if (list.isError) {
    body = <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />;
  } else if (!list.data?.length) {
    body = (
      <EmptyState
        icon={UploadCloud}
        title={t("mine.empty")}
        body={t("mine.emptyHint")}
        action={
          <AppLink
            href="/past-exams/submit"
            className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
          >
            {t("exams.submit")}
          </AppLink>
        }
      />
    );
  } else {
    body = (
      <ul className="space-y-3">
        {list.data.map((x) => {
          const Icon = STATUS_ICON[x.status];
          const editable = x.status === "pending" || x.status === "rejected";
          return (
            <li
              key={x.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                      STATUS_STYLE[x.status],
                    )}
                  >
                    <Icon className="size-3" />{" "}
                    {t(
                      x.status === "pending"
                        ? "exams.pending"
                        : x.status === "verified"
                          ? "exams.verified"
                          : x.status === "rejected"
                            ? "exams.rejected"
                            : "exams.archived",
                    )}
                  </span>
                  <h2 className="font-serif text-base font-bold leading-snug sm:text-lg">
                    <AppLink
                      href={`/past-exams/${x.slug}`}
                      className="hover:text-sky-700 dark:hover:text-sky-300"
                    >
                      {x.title}
                    </AppLink>
                  </h2>
                  <p className="text-xs text-slate-500">
                    {x.verifiedAt
                      ? t("mine.verifiedAt", { date: formatDate(x.verifiedAt, lang) })
                      : t("mine.sentAt", { date: formatDate(x.createdAt, lang) })}
                    {x.status === "verified" && (
                      <>
                        {" · "}
                        <span className="inline-flex items-center gap-1">
                          <Eye className="size-3" /> {formatCount(x.views)}
                        </span>{" "}
                        <span className="inline-flex items-center gap-1">
                          <Download className="size-3" /> {formatCount(x.downloads)}
                        </span>
                      </>
                    )}
                  </p>
                  {x.status === "rejected" && x.rejectReason && (
                    <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-900 dark:bg-red-950/30 dark:text-red-200">
                      <span className="font-semibold">{t("submit.reviewerSaid")}:</span> “
                      {x.rejectReason}”
                    </p>
                  )}
                </div>
                {editable && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <AppLink
                      href={`/past-exams/submit?edit=${x.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900"
                    >
                      <Edit3 className="size-3.5" /> {t("exams.editResubmit")}
                    </AppLink>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5 text-red-600 hover:text-red-700"
                      onClick={() => setWithdraw(x)}
                    >
                      <Trash2 className="size-3.5" /> {t("mine.withdraw")}
                    </Button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <PageShell>
      <BlogHero
        eyebrow={
          <>
            <UploadCloud className="size-3.5" /> {t("exams.heroEyebrow")}
          </>
        }
        title={t("mine.title")}
        subtitle={t("mine.subtitle")}
      >
        <div className="flex flex-wrap items-center gap-2">
          <AppLink
            href="/blog?tab=papers"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            ← {t("exams.backToAll")}
          </AppLink>
          <AppLink
            href="/past-exams/submit"
            className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-sky-700"
          >
            <UploadCloud className="size-4" /> {t("exams.submit")}
          </AppLink>
        </div>
      </BlogHero>
      <Container narrow className="py-8 sm:py-10">
        {body}
      </Container>

      <AlertDialog open={!!withdraw} onOpenChange={(o) => !o && !busy && setWithdraw(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("mine.withdraw")}</AlertDialogTitle>
            <AlertDialogDescription>{t("mine.withdrawConfirm")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void confirmWithdraw();
              }}
              className="bg-red-600 hover:bg-red-700"
            >
              {t("mine.withdraw")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}
