import { createFileRoute } from "@tanstack/react-router";

import { errorMessage } from "@/lib/api/client";
import { roleCan } from "@/lib/platform/constants";
import { Input } from "@/components/ui/input";
import { CmsPageHeader, NoAccess } from "@/components/cms/cms-shell";
import { Field, NativeSelect, Toggle } from "@/components/cms/cms-ui";
import { SettingsSection, useStudioSettings, type SettingsApi } from "@/components/cms/settings-form";
import { ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

export const Route = createFileRoute("/cms/settings")({
  head: () => ({ meta: [{ title: "Settings | Study2Earn Studio" }] }),
  component: SettingsPage,
});

function NumberField({ s, k, label, hint, min, max }: { s: SettingsApi; k: string; label: string; hint?: string; min: number; max: number }) {
  return (
    <Field label={label} htmlFor={`set-${k}`} hint={hint} error={s.err(k)}>
      <Input
        id={`set-${k}`}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={String(s.num(k))}
        onChange={(e) => s.set(k, e.target.value === "" ? 0 : Math.round(Number(e.target.value)))}
        className="w-32"
      />
    </Field>
  );
}

function SettingsPage() {
  const { user } = usePlatformSession();
  const allowed = !!user && roleCan(user.role, "settings.manage");
  const settings = useStudioSettings(allowed);
  if (!user) return null;
  if (!allowed) return <NoAccess what="site settings" />;
  if (settings.isError) return <ErrorState message={errorMessage(settings.error)} onRetry={() => void settings.refetch()} />;
  const d = settings.data;
  return (
    <div>
      <CmsPageHeader title="Settings" description="How submissions, comments and accounts work across the site. Changes apply immediately and are recorded in the audit log." />
      {!d ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {d["blog.submissions"] && (
            <SettingsSection group="blog.submissions" initial={d["blog.submissions"]} title="Article submissions" description="For contributors, whose articles go through review. Authors and editors are not limited by these.">
              {(s) => (
                <>
                  <Toggle checked={s.bool("enabled")} onChange={(v) => s.set("enabled", v)} label="Accept submissions" description="When off, contributors can't submit new articles." />
                  <Field label="Review" htmlFor="set-blog-mode">
                    <NativeSelect id="set-blog-mode" value={s.str("approvalMode")} onChange={(e) => s.set("approvalMode", e.target.value)}>
                      <option value="manual">An editor approves every submission</option>
                      <option value="auto">Publish submissions immediately</option>
                    </NativeSelect>
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <NumberField s={s} k="minWords" label="Minimum length (words)" min={0} max={5000} />
                    <NumberField s={s} k="maxPendingPerUser" label="Waiting for review, per person" min={1} max={50} />
                  </div>
                </>
              )}
            </SettingsSection>
          )}
          {d["exams.submissions"] && (
            <SettingsSection group="exams.submissions" initial={d["exams.submissions"]} title="Past-exam uploads" description="Applies to everyone except exam managers.">
              {(s) => (
                <>
                  <Toggle checked={s.bool("enabled")} onChange={(v) => s.set("enabled", v)} label="Accept uploads" description="When off, the upload form tells students uploads are paused." />
                  <Field label="Review" htmlFor="set-exam-mode">
                    <NativeSelect id="set-exam-mode" value={s.str("approvalMode")} onChange={(e) => s.set("approvalMode", e.target.value)}>
                      <option value="manual">A reviewer verifies every paper</option>
                      <option value="auto">Publish uploads immediately</option>
                    </NativeSelect>
                  </Field>
                  <NumberField s={s} k="maxPendingPerUser" label="Waiting for review, per person" min={1} max={100} />
                </>
              )}
            </SettingsSection>
          )}
          {d["comments.policy"] && (
            <SettingsSection group="comments.policy" initial={d["comments.policy"]} title="Comments">
              {(s) => (
                <>
                  <Toggle checked={s.bool("enabled")} onChange={(v) => s.set("enabled", v)} label="Allow comments" description="Existing comments stay visible when turned off." />
                  <Field label="Moderation" htmlFor="set-com-mod">
                    <NativeSelect id="set-com-mod" value={s.str("moderation")} onChange={(e) => s.set("moderation", e.target.value)}>
                      <option value="auto">Publish right away; hold comments with too many links</option>
                      <option value="all">Hold every comment for review</option>
                    </NativeSelect>
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <NumberField s={s} k="maxLinks" label="Links allowed before holding" min={0} max={10} />
                    <NumberField s={s} k="minSecondsBetween" label="Seconds between comments" hint="Per person — slows down spam." min={0} max={3600} />
                  </div>
                </>
              )}
            </SettingsSection>
          )}
          {d.features && (
            <SettingsSection group="features" initial={d.features} title="Accounts">
              {(s) => (
                <Toggle checked={s.bool("registrationOpen")} onChange={(v) => s.set("registrationOpen", v)} label="Allow new sign-ups" description="When off, the sign-up form explains that registration is closed. Existing members can still sign in." />
              )}
            </SettingsSection>
          )}
        </div>
      )}
    </div>
  );
}
