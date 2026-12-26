/** The admin's Blog & Articles and Past Papers sections: real server data, list and editor. */
import { LogIn } from "lucide-react";
import type { ReactNode } from "react";

import { requestAuth } from "@/components/platform/auth-dialog";
import { EmptyState, Skeleton } from "@/components/platform/ui";
import { Button } from "@/components/ui/button";
import { usePlatformSession } from "@/hooks/use-platform-session";

import { ArticleEditorScreen } from "./article-editor";
import { ArticlesScreen } from "./articles-list";
import { ExamReviewScreen } from "./exam-review";
import { ExamsScreen } from "./exams-list";
import { useStudioSearch } from "./studio-nav";

function SignedIn({ children }: { children: ReactNode }) {
  const { user, loading } = usePlatformSession();
  if (loading) return <Skeleton className="h-72 rounded-2xl" />;
  if (!user)
    return (
      <EmptyState
        icon={LogIn}
        title="Sign in to manage this"
        body="Articles and past exams are saved on the server, so this needs your admin sign-in."
        action={<Button onClick={() => void requestAuth("Sign in as admin.")}>Sign in</Button>}
      />
    );
  return children;
}

const itemOf = (search: Record<string, unknown>) =>
  typeof search.item === "string" && search.item ? search.item : null;

export function BlogAdminSection() {
  const item = itemOf(useStudioSearch());
  return <SignedIn>{item ? <ArticleEditorScreen id={item} /> : <ArticlesScreen />}</SignedIn>;
}

export function PastExamsAdminSection() {
  const item = itemOf(useStudioSearch());
  return <SignedIn>{item ? <ExamReviewScreen key={item} id={item} /> : <ExamsScreen />}</SignedIn>;
}
