/** Admin control over the public "Share a past exam" page. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, ExternalLink } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { errorMessage, unwrap } from "@/lib/api/client";
import { getExamControlsFn, saveExamControlsFn } from "@/lib/api/writing.functions";

const KEY = ["platform", "cms", "exam-controls"] as const;

type Change = Parameters<typeof saveExamControlsFn>[0]["data"];

function useControls(writerId?: string | null) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: [...KEY, writerId ?? ""],
    queryFn: async () => unwrap(getExamControlsFn({ data: { writerId } })),
  });
  const save = async (change: Change, done: string) => {
    try {
      await unwrap(saveExamControlsFn({ data: change }));
      toast.success(done);
      await qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return { data: query.data, save };
}

function Row({
  title,
  help,
  children,
}: {
  title: string;
  help: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-slate-500">{help}</p>
      </div>
      {children}
    </div>
  );
}

export function ExamControlsPanel() {
  const { data, save } = useControls();
  const [limit, setLimit] = useState<string | null>(null);
  if (!data) return null;

  const saveLimit = () => {
    const n = Number(limit);
    setLimit(null);
    if (limit === null || n === data.maxPendingPerUser) return;
    if (!Number.isInteger(n) || n < 1 || n > 100) return toast.error("Choose 1 to 100.");
    void save({ maxPendingPerUser: n }, "Limit saved.");
  };

  return (
    <details className="mb-4 rounded-2xl border border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
      <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 py-3">
        <span className="text-sm font-bold">Submission page settings</span>
        <span className="text-xs text-slate-500">
          {data.enabled ? "Open to students" : "Paused"} ·{" "}
          {data.approvalMode === "auto" ? "publishes without review" : "you review first"} · limit{" "}
          {data.maxPendingPerUser} waiting
        </span>
        <a
          href="/past-exams/submit"
          target="_blank"
          rel="noreferrer"
          className="ml-auto flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400"
        >
          Open page <ExternalLink className="size-3.5" />
        </a>
      </summary>
      <div className="divide-y divide-slate-200 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        <Row
          title="Accept papers from students"
          help={
            data.enabled
              ? "Students can submit papers."
              : "Paused. The page tells students to come back later."
          }
        >
          <Switch
            checked={data.enabled}
            aria-label="Accept papers from students"
            onCheckedChange={(on) =>
              void save({ enabled: on }, on ? "Submissions are open." : "Submissions are paused.")
            }
          />
        </Row>
        <Row
          title="Publish without review"
          help={
            data.approvalMode === "auto"
              ? "On. New student papers go public immediately."
              : "Off. You approve each paper first."
          }
        >
          <Switch
            checked={data.approvalMode === "auto"}
            aria-label="Publish without review"
            onCheckedChange={(on) => {
              if (on && !window.confirm("Publish new student papers without anyone checking them?"))
                return;
              void save(
                { approvalMode: on ? "auto" : "manual" },
                on ? "New papers publish immediately." : "New papers wait for review.",
              );
            }}
          />
        </Row>
        <Row
          title="Waiting papers per student"
          help="A student at this limit must wait for a review before sending more."
        >
          <Input
            type="number"
            min={1}
            max={100}
            aria-label="Waiting papers per student"
            className="w-20 shrink-0"
            value={limit ?? data.maxPendingPerUser}
            onChange={(e) => setLimit(e.target.value)}
            onBlur={saveLimit}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        </Row>
        {data.blocked.length > 0 && (
          <div className="py-3">
            <p className="text-xs font-semibold text-slate-500">Blocked from submitting</p>
            <ul className="mt-1.5 space-y-1">
              {data.blocked.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">
                    {w.name} <span className="text-slate-500">{w.email}</span>
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void save({ writerId: w.id, blocked: false }, `${w.name} can submit again.`)
                    }
                  >
                    Unblock
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}

/** In the review window. Renders nothing for staff, or for people without settings access. */
export function BlockSubmitter({ writerId }: { writerId: string }) {
  const { data, save } = useControls(writerId);
  const w = data?.writer;
  if (!w) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      className="gap-1.5"
      onClick={() => {
        if (!w.blocked && !window.confirm(`Stop ${w.name} from submitting papers?`)) return;
        void save(
          { writerId: w.id, blocked: !w.blocked },
          w.blocked ? `${w.name} can submit again.` : `${w.name} is blocked from submitting.`,
        );
      }}
    >
      <Ban className="size-4" /> {w.blocked ? "Unblock submitter" : "Block submitter"}
    </Button>
  );
}
