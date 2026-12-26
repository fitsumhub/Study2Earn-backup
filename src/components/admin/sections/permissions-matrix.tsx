/** Roles & Access → Permissions Matrix. Administrators tick and untick; the server enforces it. */
import { Check, Loader2, RotateCcw, Save } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { errorMessage, unwrap } from "@/lib/api/client";
import { savePermissionMatrixFn } from "@/lib/api/roles.functions";
import {
  canEditPermissionCell,
  ROLE_LABELS,
  roleCan,
  ROLES,
  setPermissionOverrides,
  type Permission,
  type Role,
} from "@/lib/platform/constants";
import { ROLE_BADGE_STYLES } from "@/lib/platform/role-requests-schemas";

type Draft = Record<string, { role: Role; permission: Permission; allowed: boolean }>;

export function PermissionsMatrix({ labels }: { labels: Record<Permission, string> }) {
  const { user } = usePlatformSession();
  const [draft, setDraft] = useState<Draft>({});
  const [saving, setSaving] = useState(false);
  const permissions = Object.keys(labels) as Permission[];
  const pending = Object.values(draft);
  const mayEdit = permissions.some((p) =>
    ROLES.some((r) => canEditPermissionCell(user?.role, r, p)),
  );

  const toggle = (role: Role, permission: Permission, allowed: boolean) =>
    setDraft((prev) => {
      const next = { ...prev };
      const key = `${role}:${permission}`;
      if (allowed === roleCan(role, permission)) delete next[key];
      else next[key] = { role, permission, allowed };
      return next;
    });

  const save = async (input: Parameters<typeof savePermissionMatrixFn>[0]["data"]) => {
    setSaving(true);
    try {
      const res = await unwrap(savePermissionMatrixFn({ data: input }));
      setPermissionOverrides(res.permissions);
      setDraft({});
      toast.success("Permissions saved.");
    } catch (e) {
      toast.error("Not saved", { description: errorMessage(e) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <CardTitle className="font-serif text-lg">Role Permissions Matrix</CardTitle>
          <CardDescription>
            Enforced by the server. Superadmin always has everything, and only a Superadmin can
            change the Administrator column. Contributors and students never get the staff console.
          </CardDescription>
        </div>
        {mayEdit && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              className="gap-1.5"
              onClick={() => {
                if (window.confirm("Put the permissions you can edit back to their defaults?"))
                  void save({ reset: true });
              }}
            >
              <RotateCcw className="size-3.5" /> Reset to default
            </Button>
            {pending.length > 0 && (
              <Button variant="ghost" size="sm" disabled={saving} onClick={() => setDraft({})}>
                Cancel
              </Button>
            )}
            <Button
              size="sm"
              disabled={saving || !pending.length}
              className="gap-1.5"
              onClick={() => void save({ changes: pending })}
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              Save changes{pending.length ? ` (${pending.length})` : ""}
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Permission</TableHead>
              {ROLES.map((r) => (
                <TableHead key={r} className="whitespace-nowrap text-center">
                  <Badge variant="outline" className={ROLE_BADGE_STYLES[r]}>
                    {ROLE_LABELS[r].en}
                  </Badge>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {permissions.map((p) => (
              <TableRow key={p}>
                <TableCell className="text-sm font-medium">{labels[p]}</TableCell>
                {ROLES.map((r) => {
                  const change = draft[`${r}:${p}`];
                  const allowed = change ? change.allowed : roleCan(r, p);
                  return (
                    <TableCell
                      key={r}
                      className={change ? "bg-amber-100/70 text-center dark:bg-amber-900/30" : "text-center"}
                    >
                      {canEditPermissionCell(user?.role, r, p) ? (
                        <Checkbox
                          className="mx-auto"
                          aria-label={`${labels[p]} for ${ROLE_LABELS[r].en}`}
                          checked={allowed}
                          disabled={saving}
                          onCheckedChange={(v) => toggle(r, p, v === true)}
                        />
                      ) : allowed ? (
                        <Check className="mx-auto size-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <span className="text-slate-300 dark:text-slate-700">—</span>
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
