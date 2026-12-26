import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { errorMessage, unwrap } from "@/lib/api/client";
import { getSubmissionControlsFn, saveSubmissionControlsFn } from "@/lib/api/writing.functions";

const KEY = ["platform", "cms", "submission-controls"] as const;

function useControls(writerId?: string | null) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: [...KEY, writerId ?? ""],
    queryFn: async () => unwrap(getSubmissionControlsFn({ data: { writerId } })),
  });
  const save = async (
    change: { enabled?: boolean; writerId?: string; blocked?: boolean },
    done: string,
  ) => {
    try {
      await unwrap(saveSubmissionControlsFn({ data: change }));
      toast.success(done);
      await qc.invalidateQueries({ queryKey: KEY });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return { data: query.data, save };
}

/** Pause switch and blocked list, above the article list. */
export function SubmissionControls() {
  const { data, save } = useControls();
  if (!data) return null;
  return (
    <div className="mb-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
      <label className="flex items-center justify-between gap-4">
        <span>
          <span className="block text-sm font-semibold">Student submissions</span>
          <span className="block text-xs text-slate-500">
            {data.enabled
              ? "Students can write and submit articles for your approval."
              : "Paused. Students can't save or submit articles."}
          </span>
        </span>
        <Switch
          checked={data.enabled}
          aria-label="Student submissions"
          onCheckedChange={(on) =>
            void save({ enabled: on }, on ? "Submissions are open." : "Submissions are paused.")
          }
        />
      </label>
      {data.blocked.length > 0 && (
        <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-500">Blocked writers</p>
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
  );
}

/** Shown beside a student's article. */
export function BlockWriter({ writerId }: { writerId: string }) {
  const { data, save } = useControls(writerId);
  const w = data?.writer;
  if (!w) return null;
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="mt-3 gap-1.5"
      onClick={() => {
        if (!w.blocked && !window.confirm(`Stop ${w.name} from writing and submitting articles?`))
          return;
        void save(
          { writerId: w.id, blocked: !w.blocked },
          w.blocked ? `${w.name} can submit again.` : `${w.name} is blocked from submitting.`,
        );
      }}
    >
      <Ban className="size-4" /> {w.blocked ? "Unblock this writer" : "Block this writer"}
    </Button>
  );
}
