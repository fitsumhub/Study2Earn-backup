import { Outlet, createFileRoute } from "@tanstack/react-router";
import { LogIn, ShieldAlert } from "lucide-react";

import { buildSeoHead } from "@/lib/seo-metadata";
import { Button } from "@/components/ui/button";
import { CmsShell } from "@/components/cms/cms-shell";
import { requestAuth } from "@/components/platform/auth-dialog";
import { AppLink, EmptyState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { roleCan } from "@/lib/platform/constants";

export const Route = createFileRoute("/cms")({
  head: () => {
    const seo = buildSeoHead({ title: "Studio | Study2Earn", description: "Manage articles, past exams, moderation, SEO and settings.", path: "/cms", noindex: true });
    return { meta: seo.meta, links: seo.links };
  },
  component: CmsLayout,
});

function CmsLayout() {
  const { user, loading } = usePlatformSession();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 p-6 dark:bg-[color:var(--s2e-night-bar,#070b14)]">
        <div className="mx-auto max-w-6xl space-y-4">
          <Skeleton className="h-10 w-64 rounded-xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 px-4 dark:bg-[color:var(--s2e-night-bar,#070b14)]">
        <div className="w-full max-w-md">
          <EmptyState
            icon={LogIn}
            title="Sign in to the studio"
            body="The studio is where editors, authors and contributors manage articles and past exams."
            action={<Button onClick={() => void requestAuth("Sign in to open the studio.")}>Sign in</Button>}
          />
        </div>
      </div>
    );
  }

  const allowed = ["article.submit", "article.write", "exam.manage", "submissions.review", "comment.moderate", "users.manage"].some((p) => roleCan(user.role, p as never));
  if (!allowed) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 px-4 dark:bg-[color:var(--s2e-night-bar,#070b14)]">
        <div className="w-full max-w-md">
          <EmptyState
            icon={ShieldAlert}
            title="The studio is for the editorial team"
            body="You can still share past exams and follow your submissions from your study space."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild>
                  <AppLink href="/past-exams/submit">Share a past exam</AppLink>
                </Button>
                <Button asChild variant="outline">
                  <AppLink href="/account?tab=contributions">My contributions</AppLink>
                </Button>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <CmsShell user={user}>
      <Outlet />
    </CmsShell>
  );
}
