import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ExternalLink, GitMerge, ImagePlus, Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { deleteTaxonomyFn, listTaxonomyFn, mergeTaxonomyFn, reindexSearchFn, saveTaxonomyFn } from "@/lib/api/cms.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { uploadFile } from "@/lib/api/upload-client";
import { CATEGORY_COLORS, COURSE_LEVELS, TAXONOMY_KINDS, type TaxonomyKind, type TaxonomySaveInput } from "@/lib/platform/cms-schemas";
import { LIMITS, roleCan, type Permission } from "@/lib/platform/constants";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CmsPageHeader, NoAccess } from "@/components/cms/cms-shell";
import { ConfirmAction, EmptyRow, Field, MiniPager, NativeSelect, Pill, SearchField, TabBar, Toggle, useDebounced } from "@/components/cms/cms-ui";
import { ErrorState, Skeleton } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

type Row = Awaited<ReturnType<typeof loadPage>>["items"][number];
const loadPage = async (data: { kind: TaxonomyKind; q?: string; page?: number; pageSize?: number; parentId?: string | null; inactive?: boolean }) =>
  unwrap(listTaxonomyFn({ data }));

type Search = { kind?: TaxonomyKind; q?: string; page?: number; parent?: string; inactive?: boolean };

export const Route = createFileRoute("/cms/taxonomy")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    kind: (TAXONOMY_KINDS as readonly string[]).includes(String(s.kind)) ? (s.kind as TaxonomyKind) : undefined,
    q: typeof s.q === "string" ? s.q.slice(0, 80) : undefined,
    page: typeof s.page === "number" && s.page > 1 ? Math.floor(s.page) : undefined,
    parent: typeof s.parent === "string" && /^[0-9a-f-]{36}$/i.test(s.parent) ? s.parent : undefined,
    inactive: s.inactive === true || s.inactive === "true" ? true : undefined,
  }),
  head: () => ({ meta: [{ title: "Taxonomy | Study2Earn Studio" }] }),
  component: TaxonomyPage,
});

const KINDS: Array<{ key: TaxonomyKind; label: string; one: string; perm: Permission; help: string }> = [
  { key: "university", label: "Universities", one: "university", perm: "taxonomy.manage", help: "Every past paper belongs to a university, and each university has its own landing page." },
  { key: "faculty", label: "Faculties", one: "faculty", perm: "taxonomy.manage", help: "Colleges / faculties group departments in the past-exam filters." },
  { key: "department", label: "Departments", one: "department", perm: "taxonomy.manage", help: "Departments have landing pages and narrow the course list." },
  { key: "course", label: "Courses", one: "course", perm: "taxonomy.manage", help: "The course catalogue students pick from when they upload a paper." },
  { key: "category", label: "Categories", one: "category", perm: "taxonomy.manage", help: "Blog sections. Each has a public page and appears in the blog navigation." },
  { key: "tag", label: "Tags", one: "tag", perm: "taxonomy.manage", help: "Free labels on articles. Deleting a tag only removes it from its articles." },
  { key: "author", label: "Authors", one: "author", perm: "authors.manage", help: "Public writer profiles. Writers get one automatically; add guest authors here." },
];

const COLOR_CLASS: Record<(typeof CATEGORY_COLORS)[number], string> = {
  sky: "bg-sky-500",
  blue: "bg-blue-500",
  indigo: "bg-indigo-500",
  violet: "bg-violet-500",
  emerald: "bg-emerald-500",
  teal: "bg-teal-500",
  amber: "bg-amber-500",
  orange: "bg-orange-500",
  rose: "bg-rose-500",
  slate: "bg-slate-500",
};
const LEVEL_LABEL: Record<(typeof COURSE_LEVELS)[number], string> = { freshman: "Freshman (common course)", department: "Department course", exit: "Exit-exam course" };

const TAX_KEY = ["platform", "cms", "taxonomy"] as const;

function TaxonomyPage() {
  const { user } = usePlatformSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/cms/taxonomy" });
  const qc = useQueryClient();

  const allowed = user ? KINDS.filter((k) => roleCan(user.role, k.perm)) : [];
  const kind = allowed.find((k) => k.key === search.kind) ?? allowed[0];
  const page = search.page ?? 1;
  const [q, setQ] = useState(search.q ?? "");
  const dq = useDebounced(q.trim(), 300);
  useEffect(() => {
    if ((search.q ?? "") !== dq) void navigate({ search: (s) => ({ ...s, q: dq || undefined, page: undefined }), replace: true });
  }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setQ(search.q ?? ""), [search.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const parentKind: TaxonomyKind | null = kind?.key === "department" ? "faculty" : kind?.key === "course" ? "department" : null;
  const list = useQuery({
    queryKey: [...TAX_KEY, kind?.key, search.q ?? "", page, search.parent ?? "", !!search.inactive],
    queryFn: () => loadPage({ kind: kind!.key, q: search.q || undefined, page, pageSize: 30, parentId: parentKind ? (search.parent ?? null) : null, inactive: search.inactive }),
    enabled: !!kind,
    placeholderData: (prev) => prev,
  });
  const parents = useQuery({
    queryKey: [...TAX_KEY, "parents", parentKind],
    queryFn: () => loadPage({ kind: parentKind!, pageSize: 200 }),
    enabled: !!parentKind,
    staleTime: 60_000,
  });

  const [editing, setEditing] = useState<{ row: Row | null } | null>(null);
  const [merging, setMerging] = useState<Row | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (!user) return null;
  if (!kind) return <NoAccess what="the taxonomy" />;

  const refresh = () => qc.invalidateQueries({ queryKey: TAX_KEY });

  const toggleActive = async (r: Row) => {
    setBusy(`${r.id}:active`);
    try {
      await unwrap(saveTaxonomyFn({ data: { kind: kind.key, id: r.id, name: r.name, isActive: !r.isActive } }));
      toast.success(r.isActive ? `Hidden. “${r.name}” no longer appears in pickers or lists.` : `“${r.name}” is active again.`);
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (r: Row) => {
    setBusy(`${r.id}:delete`);
    try {
      await unwrap(deleteTaxonomyFn({ data: { kind: kind.key, id: r.id } }));
      toast.success(`Deleted “${r.name}”.`);
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const reindex = async () => {
    setBusy("reindex");
    try {
      const r = await unwrap(reindexSearchFn());
      toast.success(`Search index rebuilt in ${(r.ms / 1000).toFixed(1)} s.`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <CmsPageHeader
        title="Taxonomy"
        description="The lists everything is organised by. Renaming keeps old links working; entries in use can be hidden or merged, not deleted."
        actions={
          <>
            {roleCan(user.role, "settings.manage") && (
              <ConfirmAction
                trigger={
                  <Button variant="outline" size="sm" disabled={!!busy} className="gap-1.5">
                    {busy === "reindex" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Rebuild search index
                  </Button>
                }
                title="Rebuild the search index?"
                description="Re-reads every article, past paper and landing page into search. Only needed after a bulk import; it can take a minute on a large site."
                confirmLabel="Rebuild"
                onConfirm={reindex}
              />
            )}
            <Button size="sm" onClick={() => setEditing({ row: null })} className="gap-1.5">
              <Plus className="size-4" /> Add {kind.one}
            </Button>
          </>
        }
      />

      <TabBar<TaxonomyKind> value={kind.key} onChange={(k) => void navigate({ search: { kind: k } })} tabs={allowed.map((k) => ({ key: k.key, label: k.label }))} />
      <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">{kind.help}</p>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchField value={q} onChange={setQ} placeholder={`Search ${kind.label.toLowerCase()}…`} className="w-full sm:w-72" />
        {parentKind && (
          <NativeSelect
            aria-label={parentKind === "faculty" ? "Filter by faculty" : "Filter by department"}
            value={search.parent ?? ""}
            onChange={(e) => void navigate({ search: (s) => ({ ...s, parent: e.target.value || undefined, page: undefined }) })}
            className="w-full sm:w-64"
          >
            <option value="">{parentKind === "faculty" ? "All faculties" : "All departments"}</option>
            {(parents.data?.items ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        )}
        {kind.key !== "tag" && (
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!search.inactive} onChange={(e) => void navigate({ search: (s) => ({ ...s, inactive: e.target.checked || undefined, page: undefined }) })} className="size-4 accent-sky-600" />
            Hidden only
          </label>
        )}
      </div>

      {list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : !list.data ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : list.data.items.length === 0 ? (
        <EmptyRow>{search.q ? "Nothing matches that search." : `No ${kind.label.toLowerCase()} yet.`}</EmptyRow>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.data.items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                {kind.key === "category" && <span className={cn("size-3 shrink-0 rounded-full", COLOR_CLASS[(r.color as keyof typeof COLOR_CLASS) ?? "sky"] ?? "bg-sky-500")} aria-hidden="true" />}
                {kind.key === "author" &&
                  (r.avatarUrl ? (
                    <img src={r.avatarUrl} alt="" className="size-9 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-200 text-xs font-bold dark:bg-slate-700">{r.name.slice(0, 2).toUpperCase()}</span>
                  ))}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {r.code && <span className="mr-1.5 font-mono text-xs text-slate-500">{r.code}</span>}
                    {r.name}
                    {r.shortName && <span className="ml-1.5 text-sm font-normal text-slate-500">({r.shortName})</span>}
                    {!r.isActive && kind.key !== "tag" && (
                      <Pill tone="slate" className="ml-2 align-middle">
                        Hidden
                      </Pill>
                    )}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {[
                      r.nameAm,
                      r.city,
                      r.facultyName && `Faculty: ${r.facultyName}`,
                      r.departmentName && `Department: ${r.departmentName}`,
                      r.level && LEVEL_LABEL[r.level as keyof typeof LEVEL_LABEL],
                      r.title,
                      r.userEmail && `Account: ${r.userEmail}`,
                      `/${r.slug}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <span className="text-sm tabular-nums text-slate-500" title="How many items use it">
                  {r.usage} {usageNoun(kind.key, r.usage)}
                </span>
                <div className="flex items-center gap-1">
                  {r.url && r.isActive && (
                    <Button asChild size="icon" variant="ghost" className="size-8" aria-label={`Open the public page of ${r.name}`}>
                      <a href={r.url} target="_blank" rel="noreferrer">
                        <ExternalLink className="size-4" />
                      </a>
                    </Button>
                  )}
                  <Button size="icon" variant="ghost" className="size-8" aria-label={`Edit ${r.name}`} onClick={() => setEditing({ row: r })}>
                    <Pencil className="size-4" />
                  </Button>
                  <Button size="icon" variant="ghost" className="size-8" aria-label={`Merge ${r.name} into another ${kind.one}`} onClick={() => setMerging(r)}>
                    <GitMerge className="size-4" />
                  </Button>
                  {kind.key !== "tag" && (
                    <Button size="sm" variant="ghost" className="h-8 px-2 text-xs" disabled={!!busy} onClick={() => void toggleActive(r)}>
                      {busy === `${r.id}:active` ? <Loader2 className="size-3.5 animate-spin" /> : r.isActive ? "Hide" : "Show"}
                    </Button>
                  )}
                  <ConfirmAction
                    trigger={
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 text-rose-600 hover:text-rose-700"
                        aria-label={`Delete ${r.name}`}
                        disabled={!!busy || (kind.key !== "tag" && r.usage > 0)}
                        title={kind.key !== "tag" && r.usage > 0 ? "In use — hide or merge it instead" : undefined}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    }
                    title={`Delete “${r.name}”?`}
                    description={kind.key === "tag" && r.usage > 0 ? `It is removed from ${r.usage} article${r.usage === 1 ? "" : "s"}. This can't be undone.` : "This can't be undone."}
                    confirmLabel="Delete"
                    destructive
                    onConfirm={() => remove(r)}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {list.data && (
        <MiniPager page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} label={kind.label.toLowerCase()} onPage={(p) => void navigate({ search: (s) => ({ ...s, page: p > 1 ? p : undefined }) })} />
      )}

      {editing && <EditDialog kind={kind.key} one={kind.one} row={editing.row} canUpload={roleCan(user.role, "media.manage")} onClose={() => setEditing(null)} onSaved={refresh} />}
      {merging && <MergeDialog kind={kind.key} one={kind.one} from={merging} onClose={() => setMerging(null)} onMerged={refresh} />}
    </div>
  );
}

function usageNoun(kind: TaxonomyKind, n: number) {
  const s = n === 1 ? "" : "s";
  if (kind === "category" || kind === "tag" || kind === "author") return `article${s}`;
  if (kind === "faculty" || kind === "department") return `use${s}`;
  return `paper${s}`;
}

// ── Edit / create ───────────────────────────────────────────────────────────

type TaxForm = {
  name: string;
  nameAm: string;
  slug: string;
  shortName: string;
  city: string;
  region: string;
  website: string;
  facultyId: string;
  departmentId: string;
  code: string;
  level: (typeof COURSE_LEVELS)[number];
  description: string;
  descriptionAm: string;
  color: (typeof CATEGORY_COLORS)[number];
  title: string;
  bio: string;
  bioAm: string;
  avatarUrl: string;
  telegram: string;
  twitter: string;
  sortOrder: string;
  isActive: boolean;
};

const formFrom = (r: Row | null): TaxForm => ({
  name: r?.name ?? "",
  nameAm: r?.nameAm ?? "",
  slug: r?.slug ?? "",
  shortName: r?.shortName ?? "",
  city: r?.city ?? "",
  region: r?.region ?? "",
  website: r?.website ?? "",
  facultyId: r?.facultyId ?? "",
  departmentId: r?.departmentId ?? "",
  code: r?.code ?? "",
  level: ((r?.level as TaxForm["level"]) ?? "department") as TaxForm["level"],
  description: r?.description ?? "",
  descriptionAm: r?.descriptionAm ?? "",
  color: ((r?.color as TaxForm["color"]) ?? "sky") as TaxForm["color"],
  title: r?.title ?? "",
  bio: r?.bio ?? "",
  bioAm: r?.bioAm ?? "",
  avatarUrl: r?.avatarUrl ?? "",
  telegram: r?.telegram ?? "",
  twitter: r?.twitter ?? "",
  sortOrder: r?.sortOrder != null ? String(r.sortOrder) : "0",
  isActive: r?.isActive ?? true,
});

function toInput(kind: TaxonomyKind, id: string | null, f: TaxForm): TaxonomySaveInput {
  const base: TaxonomySaveInput = { kind, id, name: f.name.trim(), nameAm: f.nameAm.trim() || null, slug: f.slug.trim() || null };
  const sortOrder = Number.parseInt(f.sortOrder, 10);
  const order = Number.isFinite(sortOrder) ? { sortOrder } : {};
  if (kind !== "tag") base.isActive = f.isActive;
  switch (kind) {
    case "university":
      return { ...base, ...order, shortName: f.shortName || null, city: f.city || null, region: f.region || null, website: f.website || null };
    case "faculty":
      return { ...base, ...order };
    case "department":
      return { ...base, facultyId: f.facultyId || null };
    case "course":
      return { ...base, departmentId: f.departmentId || null, code: f.code || null, level: f.level };
    case "category":
      return { ...base, ...order, description: f.description || null, descriptionAm: f.descriptionAm || null, color: f.color };
    case "author":
      return { ...base, title: f.title || null, bio: f.bio || null, bioAm: f.bioAm || null, avatarUrl: f.avatarUrl || null, website: f.website || null, telegram: f.telegram || null, twitter: f.twitter || null };
    default:
      return base;
  }
}

function EditDialog({ kind, one, row, canUpload, onClose, onSaved }: { kind: TaxonomyKind; one: string; row: Row | null; canUpload: boolean; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const [f, setF] = useState<TaxForm>(() => formFrom(row));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof TaxForm>(k: K, v: TaxForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const parentKind: TaxonomyKind | null = kind === "department" ? "faculty" : kind === "course" ? "department" : null;
  const parents = useQuery({
    queryKey: [...TAX_KEY, "parents", parentKind],
    queryFn: () => loadPage({ kind: parentKind!, pageSize: 200 }),
    enabled: !!parentKind,
    staleTime: 60_000,
  });

  const save = async () => {
    if (f.name.trim().length < 2) return void toast.error("Enter a name (at least 2 characters).");
    setSaving(true);
    try {
      await unwrap(saveTaxonomyFn({ data: toInput(kind, row?.id ?? null, f) }));
      toast.success(row ? "Saved." : `Added “${f.name.trim()}”.`);
      await onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const pickAvatar = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > LIMITS.imageMaxBytes) return void toast.error("That image is too large.");
    setUploading(true);
    try {
      const up = await uploadFile(file, "media-image", { alt: f.name || undefined });
      set("avatarUrl", up.url);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const urlPrefix =
    kind === "university" ? "/past-exams/university/" : kind === "department" ? "/past-exams/department/" : kind === "course" ? "/past-exams/course/" : kind === "category" ? "/blog/category/" : kind === "tag" ? "/blog/tag/" : kind === "author" ? "/blog/author/" : null;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${one}` : `Add a ${one}`}</DialogTitle>
          <DialogDescription>{row && row.usage > 0 ? `Used by ${row.usage} ${usageNoun(kind, row.usage)}. Changes show everywhere straight away.` : "Fields marked optional can be filled in later."}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="tx-name">
              <Input id="tx-name" autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={160} required />
            </Field>
            <Field label="Name in Amharic (optional)" htmlFor="tx-name-am">
              <Input id="tx-name-am" lang="am" value={f.nameAm} onChange={(e) => set("nameAm", e.target.value)} maxLength={160} />
            </Field>
          </div>

          {kind === "university" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Short name (optional)" htmlFor="tx-short" hint="e.g. AAU — used in paper titles.">
                <Input id="tx-short" value={f.shortName} onChange={(e) => set("shortName", e.target.value)} maxLength={30} />
              </Field>
              <Field label="City (optional)" htmlFor="tx-city">
                <Input id="tx-city" value={f.city} onChange={(e) => set("city", e.target.value)} maxLength={80} />
              </Field>
              <Field label="Region (optional)" htmlFor="tx-region">
                <Input id="tx-region" value={f.region} onChange={(e) => set("region", e.target.value)} maxLength={80} />
              </Field>
              <Field label="Website (optional)" htmlFor="tx-web">
                <Input id="tx-web" type="url" value={f.website} onChange={(e) => set("website", e.target.value)} placeholder="https://…" />
              </Field>
            </div>
          )}

          {kind === "department" && (
            <Field label="Faculty / college (optional)" htmlFor="tx-fac">
              <NativeSelect id="tx-fac" value={f.facultyId} onChange={(e) => set("facultyId", e.target.value)}>
                <option value="">None</option>
                {(parents.data?.items ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}

          {kind === "course" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Course code (optional)" htmlFor="tx-code" hint="e.g. MATH 1041">
                <Input id="tx-code" value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} maxLength={30} />
              </Field>
              <Field label="Level" htmlFor="tx-level">
                <NativeSelect id="tx-level" value={f.level} onChange={(e) => set("level", e.target.value as TaxForm["level"])}>
                  {COURSE_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {LEVEL_LABEL[l]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Department (optional)" htmlFor="tx-dep" className="sm:col-span-2" hint="Leave empty for common courses taught across departments.">
                <NativeSelect id="tx-dep" value={f.departmentId} onChange={(e) => set("departmentId", e.target.value)}>
                  <option value="">None (common course)</option>
                  {(parents.data?.items ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
          )}

          {kind === "category" && (
            <>
              <Field label="Description (optional)" htmlFor="tx-desc" hint="Shown at the top of the category page and in search results.">
                <Textarea id="tx-desc" rows={2} value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={400} />
              </Field>
              <Field label="Description in Amharic (optional)" htmlFor="tx-desc-am">
                <Textarea id="tx-desc-am" lang="am" rows={2} value={f.descriptionAm} onChange={(e) => set("descriptionAm", e.target.value)} maxLength={400} />
              </Field>
              <fieldset>
                <legend className="mb-1.5 text-sm font-semibold">Colour</legend>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={c}
                      aria-pressed={f.color === c}
                      onClick={() => set("color", c)}
                      className={cn("size-8 rounded-full ring-offset-2 transition dark:ring-offset-slate-900", COLOR_CLASS[c], f.color === c ? "ring-2 ring-slate-900 dark:ring-white" : "opacity-80 hover:opacity-100")}
                    />
                  ))}
                </div>
              </fieldset>
            </>
          )}

          {kind === "author" && (
            <>
              <div className="flex items-center gap-4">
                {f.avatarUrl ? <img src={f.avatarUrl} alt="" className="size-16 rounded-full object-cover" /> : <span className="grid size-16 place-items-center rounded-full bg-slate-200 text-lg font-bold dark:bg-slate-700">{f.name.slice(0, 2).toUpperCase() || "?"}</span>}
                <div className="flex flex-wrap gap-2">
                  {canUpload && (
                    <label className={cn("inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-input px-3 text-sm font-medium hover:bg-accent", uploading && "pointer-events-none opacity-60")}>
                      {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />} Upload photo
                      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void pickAvatar(e.target.files?.[0])} />
                    </label>
                  )}
                  {f.avatarUrl && (
                    <Button type="button" size="sm" variant="ghost" onClick={() => set("avatarUrl", "")}>
                      Remove photo
                    </Button>
                  )}
                </div>
              </div>
              <Field label="Title (optional)" htmlFor="tx-title" hint="e.g. Medical student, Jimma University">
                <Input id="tx-title" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={120} />
              </Field>
              <Field label="Bio (optional)" htmlFor="tx-bio">
                <Textarea id="tx-bio" rows={3} value={f.bio} onChange={(e) => set("bio", e.target.value)} maxLength={1200} />
              </Field>
              <Field label="Bio in Amharic (optional)" htmlFor="tx-bio-am">
                <Textarea id="tx-bio-am" lang="am" rows={2} value={f.bioAm} onChange={(e) => set("bioAm", e.target.value)} maxLength={1200} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Website" htmlFor="tx-aweb">
                  <Input id="tx-aweb" type="url" value={f.website} onChange={(e) => set("website", e.target.value)} placeholder="https://…" />
                </Field>
                <Field label="Telegram" htmlFor="tx-tg">
                  <Input id="tx-tg" value={f.telegram} onChange={(e) => set("telegram", e.target.value)} placeholder="@username" maxLength={120} />
                </Field>
                <Field label="X / Twitter" htmlFor="tx-tw">
                  <Input id="tx-tw" value={f.twitter} onChange={(e) => set("twitter", e.target.value)} placeholder="@handle" maxLength={60} />
                </Field>
              </div>
              {row?.userEmail && <p className="text-xs text-slate-500">Linked to the account {row.userEmail}.</p>}
            </>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {urlPrefix && (
              <Field label="Address" htmlFor="tx-slug" hint={row ? "Changing it keeps the old link working." : "Leave empty to build it from the name."}>
                <div className="flex items-center rounded-md border border-input focus-within:ring-[3px] focus-within:ring-ring/50">
                  <span className="max-w-[9rem] truncate pl-3 text-xs text-slate-500">{urlPrefix}</span>
                  <input id="tx-slug" value={f.slug} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))} className="h-9 min-w-0 flex-1 bg-transparent pr-3 text-sm outline-none" />
                </div>
              </Field>
            )}
            {(kind === "university" || kind === "faculty" || kind === "category") && (
              <Field label="Order" htmlFor="tx-order" hint="Lower numbers come first.">
                <Input id="tx-order" type="number" min={-1000} max={1000} value={f.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
              </Field>
            )}
          </div>
          {kind !== "tag" && <Toggle checked={f.isActive} onChange={(v) => set("isActive", v)} label="Active" description="Hidden entries keep their content but disappear from pickers, filters and navigation." />}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || uploading}>
              {saving && <Loader2 className="mr-1 size-4 animate-spin" />}
              {row ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Merge ───────────────────────────────────────────────────────────────────

function MergeDialog({ kind, one, from, onClose, onMerged }: { kind: TaxonomyKind; one: string; from: Row; onClose: () => void; onMerged: () => Promise<unknown> }) {
  const [q, setQ] = useState("");
  const dq = useDebounced(q.trim(), 250);
  const [into, setInto] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const options = useQuery({
    queryKey: [...TAX_KEY, "merge", kind, dq],
    queryFn: () => loadPage({ kind, q: dq || undefined, pageSize: 20 }),
  });

  const merge = async () => {
    if (!into) return;
    setBusy(true);
    try {
      const r = await unwrap(mergeTaxonomyFn({ data: { kind, fromId: from.id, intoId: into.id } }));
      toast.success(`Merged. ${r.moved} item${r.moved === 1 ? "" : "s"} moved to “${into.name}”.`);
      await onMerged();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Merge “{from.name}”</DialogTitle>
          <DialogDescription>
            Everything that uses it moves to the {one} you pick, then “{from.name}” is deleted. Its public page (if any) redirects to the other one. This can't be undone.
          </DialogDescription>
        </DialogHeader>
        <SearchField value={q} onChange={setQ} placeholder={`Find the ${one} to keep…`} />
        <ul className="max-h-64 space-y-1 overflow-y-auto" role="listbox" aria-label={`Choose the ${one} to keep`}>
          {(options.data?.items ?? [])
            .filter((o) => o.id !== from.id)
            .map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={into?.id === o.id}
                  onClick={() => setInto(o)}
                  className={cn("flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm", into?.id === o.id ? "bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-100" : "hover:bg-slate-100 dark:hover:bg-slate-800")}
                >
                  <span className="truncate">
                    {o.code && <span className="mr-1.5 font-mono text-xs text-slate-500">{o.code}</span>}
                    {o.name}
                    {o.departmentName && <span className="text-slate-500"> · {o.departmentName}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">{o.usage}</span>
                </button>
              </li>
            ))}
          {options.data && options.data.items.filter((o) => o.id !== from.id).length === 0 && <li className="px-3 py-4 text-center text-sm text-slate-500">Nothing found.</li>}
        </ul>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={!into || busy} onClick={() => void merge()}>
            {busy && <Loader2 className="mr-1 size-4 animate-spin" />}
            {into ? `Merge into “${into.name}”` : "Pick one first"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
