/**
 * One settings group as a form: tracks what changed, validates the changed fields with the same
 * schema the server uses (instant, per-field messages), and sends only the changed keys.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { getStudioSettingsFn, updateSettingsFn, type SettingsGroup } from "@/lib/api/cms.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { SETTINGS_PATCH_SCHEMAS, type SettingsKeyName } from "@/lib/platform/cms-schemas";
import { Button } from "@/components/ui/button";
import { Panel } from "./cms-shell";

export const SETTINGS_QK = ["platform", "cms", "settings"] as const;

export function useStudioSettings(enabled: boolean) {
  return useQuery({ queryKey: SETTINGS_QK, queryFn: async () => unwrap(getStudioSettingsFn()), enabled });
}

type Value = SettingsGroup[string];
export type SettingsApi = {
  v: SettingsGroup;
  set: (key: string, value: Value) => void;
  err: (key: string) => string | null;
  str: (key: string) => string;
  num: (key: string) => number;
  bool: (key: string) => boolean;
};

export function SettingsSection({
  group,
  initial,
  title,
  description,
  children,
  saveLabel = "Save",
}: {
  group: SettingsKeyName;
  initial: SettingsGroup;
  title: ReactNode;
  description?: ReactNode;
  children: (api: SettingsApi) => ReactNode;
  saveLabel?: string;
}) {
  const qc = useQueryClient();
  const [base, setBase] = useState<SettingsGroup>(initial);
  const [v, setV] = useState<SettingsGroup>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const changed = Object.keys(v).filter((k) => JSON.stringify(v[k]) !== JSON.stringify(base[k]));
  const dirty = changed.length > 0;

  const save = async () => {
    const patch = Object.fromEntries(changed.map((k) => [k, typeof v[k] === "string" ? (v[k] as string).trim() : v[k]]));
    const check = SETTINGS_PATCH_SCHEMAS[group].safeParse(patch);
    if (!check.success) {
      const errs: Record<string, string> = {};
      for (const issue of check.error.issues) {
        const k = String(issue.path[0] ?? "");
        if (k && !errs[k]) errs[k] = issue.message;
      }
      setErrors(errs);
      toast.error("Check the highlighted fields.");
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const next = await unwrap(updateSettingsFn({ data: { key: group, patch: check.data as SettingsGroup } }));
      setBase(next);
      setV(next);
      qc.setQueryData<Record<string, SettingsGroup>>(SETTINGS_QK, (old) => (old ? { ...old, [group]: next } : old));
      void qc.invalidateQueries({ queryKey: ["platform", "site-config"] });
      toast.success("Saved.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const api: SettingsApi = {
    v,
    set: (key, value) => {
      setV((x) => ({ ...x, [key]: value }));
      if (errors[key]) setErrors(({ [key]: _gone, ...rest }) => rest);
    },
    err: (key) => errors[key] ?? null,
    str: (key) => (typeof v[key] === "string" ? (v[key] as string) : v[key] == null ? "" : String(v[key])),
    num: (key) => Number(v[key] ?? 0),
    bool: (key) => v[key] === true,
  };

  return (
    <Panel title={title}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="space-y-4"
      >
        {description && <p className="-mt-1 text-sm text-slate-600 dark:text-slate-400">{description}</p>}
        {children(api)}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          {dirty && <span className="mr-auto text-xs text-amber-700 dark:text-amber-300">Unsaved changes</span>}
          <Button
            type="button"
            variant="ghost"
            disabled={!dirty || saving}
            onClick={() => {
              setV(base);
              setErrors({});
            }}
          >
            Undo changes
          </Button>
          <Button type="submit" disabled={!dirty || saving}>
            {saving && <Loader2 className="mr-1 size-4 animate-spin" />}
            {saveLabel}
          </Button>
        </div>
      </form>
    </Panel>
  );
}
