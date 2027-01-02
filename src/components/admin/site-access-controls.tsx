/**
 * Platform access controls: maintenance mode, sign-ups, premium access, comment moderation and
 * the blog / exam submission queues. Each change is saved by the server straight away, checked
 * against the caller's permissions, and written to the audit log.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage, unwrap } from "@/lib/api/client";
import { getStudioSettingsFn, updateSettingsFn } from "@/lib/api/cms.functions";

type Features = {
  registrationOpen: boolean;
  premiumEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
};
type Comments = { enabled: boolean; moderation: "auto" | "all" };
type Submissions = { enabled: boolean; approvalMode: "manual" | "auto" };
type Studio = {
  features?: Features;
  "comments.policy"?: Comments;
  "blog.submissions"?: Submissions;
  "exams.submissions"?: Submissions;
};

const QUERY_KEY = ["studio-settings"] as const;
const MAX_MESSAGE = 280;

function ToggleRow({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4">
      <div>
        <Label htmlFor={id} className="font-semibold text-slate-900 dark:text-white">
          {label}
        </Label>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

export function SiteAccessControls() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => (await unwrap(getStudioSettingsFn())) as unknown as Studio,
  });

  const save = useMutation({
    mutationFn: (args: { key: string; patch: Record<string, unknown> }) =>
      unwrap(updateSettingsFn({ data: args as never })),
    onSuccess: () => {
      toast.success("Saved. Live now.");
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (e) => toast.error("Not saved", { description: errorMessage(e) }),
  });

  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-slate-500">
        <Loader2 className="size-4 animate-spin" /> Loading access controls…
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Card className="admin-3d-card bg-card rounded-2xl">
        <CardContent className="py-6 text-sm text-red-600">
          Could not load the access controls: {errorMessage(query.error)}
        </CardContent>
      </Card>
    );
  }

  const s = query.data;
  const features = s.features ?? {
    registrationOpen: true,
    premiumEnabled: false,
    maintenanceMode: false,
    maintenanceMessage: "",
  };
  const comments = s["comments.policy"] ?? { enabled: true, moderation: "auto" as const };
  const blog = s["blog.submissions"] ?? { enabled: true, approvalMode: "manual" as const };
  const exams = s["exams.submissions"] ?? { enabled: true, approvalMode: "manual" as const };
  const pending = save.isPending;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <MaintenanceCard
        live={features.maintenanceMode}
        message={features.maintenanceMessage}
        pending={pending}
        onSave={(patch) => save.mutate({ key: "features", patch })}
      />

      <Card className="admin-3d-card bg-card rounded-2xl">
        <CardHeader>
          <CardTitle className="font-serif text-slate-900 dark:text-white">
            Sign-ups and premium
          </CardTitle>
          <CardDescription>
            Who can join and what paid features are open. Applied immediately.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ToggleRow
            id="ctl-registration"
            label="New sign-ups"
            hint="When off, new accounts cannot be created. Existing users can still sign in."
            checked={features.registrationOpen}
            disabled={pending}
            onChange={(v) => save.mutate({ key: "features", patch: { registrationOpen: v } })}
          />
          <ToggleRow
            id="ctl-premium"
            label="Premium features"
            hint="Turns the premium gate on for paid-only downloads and exams."
            checked={features.premiumEnabled}
            disabled={pending}
            onChange={(v) => save.mutate({ key: "features", patch: { premiumEnabled: v } })}
          />
        </CardContent>
      </Card>

      <Card className="admin-3d-card bg-card rounded-2xl lg:col-span-2">
        <CardHeader>
          <CardTitle className="font-serif text-slate-900 dark:text-white">
            Community and submissions
          </CardTitle>
          <CardDescription>
            Comment moderation and whether student submissions go live at once or wait for review.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="space-y-4">
            <ToggleRow
              id="ctl-comments"
              label="Comments"
              hint="Allow readers to comment on posts."
              checked={comments.enabled}
              disabled={pending}
              onChange={(v) => save.mutate({ key: "comments.policy", patch: { enabled: v } })}
            />
            <ToggleRow
              id="ctl-comments-review"
              label="Review every comment"
              hint="Hold all comments for review instead of auto-publishing."
              checked={comments.moderation === "all"}
              disabled={pending || !comments.enabled}
              onChange={(v) =>
                save.mutate({
                  key: "comments.policy",
                  patch: { moderation: v ? "all" : "auto" },
                })
              }
            />
          </div>
          <div className="space-y-4">
            <ToggleRow
              id="ctl-blog"
              label="Blog submissions"
              hint="Let students submit blog posts."
              checked={blog.enabled}
              disabled={pending}
              onChange={(v) => save.mutate({ key: "blog.submissions", patch: { enabled: v } })}
            />
            <ToggleRow
              id="ctl-blog-review"
              label="Review blog posts first"
              hint="On: each post waits for your approval. Off: posts publish at once."
              checked={blog.approvalMode === "manual"}
              disabled={pending || !blog.enabled}
              onChange={(v) =>
                save.mutate({
                  key: "blog.submissions",
                  patch: { approvalMode: v ? "manual" : "auto" },
                })
              }
            />
          </div>
          <div className="space-y-4">
            <ToggleRow
              id="ctl-exams"
              label="Past-exam submissions"
              hint="Let students upload past exams."
              checked={exams.enabled}
              disabled={pending}
              onChange={(v) => save.mutate({ key: "exams.submissions", patch: { enabled: v } })}
            />
            <ToggleRow
              id="ctl-exams-review"
              label="Review past exams first"
              hint="On: uploads wait for approval. Off: uploads publish at once."
              checked={exams.approvalMode === "manual"}
              disabled={pending || !exams.enabled}
              onChange={(v) =>
                save.mutate({
                  key: "exams.submissions",
                  patch: { approvalMode: v ? "manual" : "auto" },
                })
              }
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function MaintenanceCard({
  live,
  message,
  pending,
  onSave,
}: {
  live: boolean;
  message: string;
  pending: boolean;
  onSave: (patch: Partial<Features>) => void;
}) {
  const [draft, setDraft] = useState(message);
  const [confirmOn, setConfirmOn] = useState(false);

  useEffect(() => {
    setDraft(message);
  }, [message]);

  const trimmed = draft.trim();
  const canSaveMessage = trimmed.length > 0 && trimmed !== message && !pending;

  return (
    <Card className="admin-3d-card bg-card rounded-2xl">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="font-serif text-slate-900 dark:text-white">
            Maintenance mode
          </CardTitle>
          <span
            className={
              live
                ? "rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
                : "rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
            }
          >
            {live ? "Site closed to visitors" : "Site open"}
          </span>
        </div>
        <CardDescription>
          Visitors see the message below instead of the site. Staff who can change settings still
          get in, so you can always switch it off.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label
            htmlFor="ctl-maint-message"
            className="font-semibold text-slate-900 dark:text-white"
          >
            Message to visitors
          </Label>
          <Textarea
            id="ctl-maint-message"
            value={draft}
            maxLength={MAX_MESSAGE}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
          />
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Keep it short and say when people can come back.</span>
            <span>
              {draft.length}/{MAX_MESSAGE}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={!canSaveMessage}
            onClick={() => onSave({ maintenanceMessage: trimmed })}
            className="cursor-pointer"
          >
            Save message
          </Button>
          {live ? (
            <Button
              disabled={pending}
              onClick={() => onSave({ maintenanceMode: false })}
              className="cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700"
            >
              Reopen the site
            </Button>
          ) : (
            <Button
              disabled={pending || trimmed.length === 0}
              onClick={() => setConfirmOn(true)}
              className="cursor-pointer bg-amber-600 text-white hover:bg-amber-700"
            >
              Close the site for maintenance
            </Button>
          )}
        </div>

        <AlertDialog open={confirmOn} onOpenChange={setConfirmOn}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Close the site to visitors?</AlertDialogTitle>
              <AlertDialogDescription>
                Visitors will see the maintenance message on every page until you reopen the site.
                Sign-in and the admin console stay open.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  onSave({ maintenanceMode: true, maintenanceMessage: trimmed });
                  setConfirmOn(false);
                }}
              >
                Close the site
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}
