import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Copy, FileText, Loader2, Lock, Pencil, Trash2, UploadCloud } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";

import { deleteMediaFn, listMediaFn, updateMediaAltFn } from "@/lib/api/cms.functions";
import { errorMessage, unwrap } from "@/lib/api/client";
import { uploadFile } from "@/lib/api/upload-client";
import { LIMITS, roleCan } from "@/lib/platform/constants";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CmsPageHeader, NoAccess } from "@/components/cms/cms-shell";
import { ConfirmAction, EmptyRow, MiniPager, Pill, SearchField, fmtDateTime, useDebounced } from "@/components/cms/cms-ui";
import { AppLink, ErrorState, Skeleton, formatBytes } from "@/components/platform/ui";
import { usePlatformSession } from "@/hooks/use-platform-session";

type Search = { kind?: "image" | "pdf"; q?: string; unused?: boolean; mine?: boolean; page?: number };
type Item = Awaited<ReturnType<typeof load>>["items"][number];
const load = async (data: Search) => unwrap(listMediaFn({ data }));

export const Route = createFileRoute("/cms/media")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    kind: s.kind === "image" || s.kind === "pdf" ? s.kind : undefined,
    q: typeof s.q === "string" ? s.q.slice(0, 120) : undefined,
    unused: s.unused === true || s.unused === "true" ? true : undefined,
    mine: s.mine === true || s.mine === "true" ? true : undefined,
    page: typeof s.page === "number" && s.page > 1 ? Math.floor(s.page) : undefined,
  }),
  head: () => ({ meta: [{ title: "Media | Study2Earn Studio" }] }),
  component: MediaPage,
});

const MEDIA_KEY = ["platform", "cms", "media"] as const;
const USE_LABEL = { exam: "Past exam", article: "Article", avatar: "Profile photo", author: "Author photo", promotion: "Promotion" } as const;

function MediaPage() {
  const { user } = usePlatformSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/cms/media" });
  const qc = useQueryClient();
  const [q, setQ] = useState(search.q ?? "");
  const dq = useDebounced(q.trim(), 300);
  useEffect(() => {
    if ((search.q ?? "") !== dq) void navigate({ search: (s) => ({ ...s, q: dq || undefined, page: undefined }), replace: true });
  }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useQuery({
    queryKey: [...MEDIA_KEY, search],
    queryFn: () => load({ ...search, page: search.page ?? 1 }),
    enabled: !!user && roleCan(user.role, "media.manage"),
    placeholderData: (prev) => prev,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [upload, setUpload] = useState<{ name: string; pct: number } | null>(null);
  const [altFor, setAltFor] = useState<Item | null>(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  if (!user) return null;
  if (!roleCan(user.role, "media.manage")) return <NoAccess what="the media library" />;
  const manager = roleCan(user.role, "article.manage") || roleCan(user.role, "exam.manage");

  const refresh = () => qc.invalidateQueries({ queryKey: MEDIA_KEY });

  const uploadAll = async (files: FileList | File[] | null) => {
    const list = Array.from(files ?? []);
    if (inputRef.current) inputRef.current.value = "";
    let done = 0;
    for (const file of list) {
      const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      const image = /^image\/(jpeg|png|webp|gif)$/.test(file.type);
      if (!pdf && !image) {
        toast.error(`${file.name}: only images (JPG, PNG, WebP, GIF) and PDFs.`);
        continue;
      }
      const max = pdf ? LIMITS.pdfMaxBytes : LIMITS.imageMaxBytes;
      if (file.size > max) {
        toast.error(`${file.name} is larger than ${formatBytes(max)}.`);
        continue;
      }
      setUpload({ name: file.name, pct: 0 });
      try {
        await uploadFile(file, pdf ? "media-pdf" : "media-image", { onProgress: (pct) => setUpload({ name: file.name, pct }) });
        done++;
      } catch (e) {
        toast.error(`${file.name}: ${errorMessage(e)}`);
      }
    }
    setUpload(null);
    if (done) {
      toast.success(done === 1 ? "Uploaded." : `${done} files uploaded.`);
      await refresh();
    }
  };

  const remove = async (m: Item) => {
    setBusy(m.id);
    try {
      await unwrap(deleteMediaFn({ data: { id: m.id } }));
      toast.success("Deleted.");
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const copy = async (m: Item) => {
    const url = new URL(m.url, window.location.origin).toString();
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied.");
    } catch {
      toast.message(url);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    void uploadAll(e.dataTransfer.files);
  };

  const filterBtn = (active: boolean, label: string, onClick: () => void) => (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full px-3 py-1 text-xs font-semibold ring-1 transition",
        active ? "bg-sky-600 text-white ring-sky-600" : "bg-white text-slate-600 ring-slate-200 hover:text-slate-900 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700",
      )}
    >
      {label}
    </button>
  );

  return (
    <div onDragOver={(e) => (e.preventDefault(), setDrag(true))} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
      <CmsPageHeader
        title="Media"
        description="Every image and PDF uploaded to the site, and where each one is used. Files still in use can't be deleted."
        actions={
          <Button size="sm" onClick={() => inputRef.current?.click()} disabled={!!upload} className="gap-1.5">
            {upload ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />} Upload
          </Button>
        }
      />
      <input ref={inputRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,.pdf" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void uploadAll(e.target.files)} />

      {(upload || drag) && (
        <div role="status" className={cn("mb-4 rounded-xl border-2 border-dashed px-4 py-3 text-sm", drag ? "border-sky-500 bg-sky-50 dark:bg-sky-950/30" : "border-slate-200 dark:border-slate-700")}>
          {upload ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" /> Uploading {upload.name}… {upload.pct}%
            </span>
          ) : (
            "Drop images or PDFs to upload them."
          )}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {filterBtn(!search.kind, "Everything", () => void navigate({ search: (s) => ({ ...s, kind: undefined, page: undefined }) }))}
        {filterBtn(search.kind === "image", "Images", () => void navigate({ search: (s) => ({ ...s, kind: "image", page: undefined }) }))}
        {filterBtn(search.kind === "pdf", "PDFs", () => void navigate({ search: (s) => ({ ...s, kind: "pdf", page: undefined }) }))}
        <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
        {filterBtn(!!search.unused, "Not used anywhere", () => void navigate({ search: (s) => ({ ...s, unused: s.unused ? undefined : true, page: undefined }) }))}
        {manager && filterBtn(!!search.mine, "My uploads", () => void navigate({ search: (s) => ({ ...s, mine: s.mine ? undefined : true, page: undefined }) }))}
        <SearchField value={q} onChange={setQ} placeholder="Search file name or alt text…" className="ml-auto w-full sm:w-72" />
      </div>

      {list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : !list.data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-64 rounded-2xl" />
          ))}
        </div>
      ) : list.data.items.length === 0 ? (
        <EmptyRow>{search.q || search.kind || search.unused ? "No files match these filters." : "Nothing uploaded yet. Drop files here or use Upload."}</EmptyRow>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {list.data.items.map((m) => (
            <li key={m.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
              <div className="relative grid aspect-[4/3] place-items-center bg-slate-100 dark:bg-slate-800/60">
                {m.kind === "image" ? (
                  <img src={m.url} alt={m.alt ?? ""} loading="lazy" className="size-full object-contain" />
                ) : (
                  <a href={m.url} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1 text-slate-500 hover:text-sky-700">
                    <FileText className="size-10" />
                    <span className="text-xs">{m.pageCount ? `${m.pageCount} pages` : "PDF"}</span>
                  </a>
                )}
                {m.visibility === "private" && (
                  <Pill tone="slate" className="absolute left-2 top-2">
                    <Lock className="size-3" /> Private
                  </Pill>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-2 p-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-semibold" title={m.name}>
                    {m.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatBytes(m.size)}
                    {m.width && m.height ? ` · ${m.width}×${m.height}` : ""} · {m.uploadedBy ?? "Unknown"} · {fmtDateTime(m.createdAt)}
                  </p>
                  {m.kind === "image" && (
                    <p className={cn("mt-1 truncate text-xs", m.alt ? "text-slate-600 dark:text-slate-300" : "text-amber-700 dark:text-amber-300")}>{m.alt ? `Alt: ${m.alt}` : "No alt text"}</p>
                  )}
                </div>
                <div className="text-xs">
                  {m.uses.length === 0 ? (
                    <span className="text-slate-500">Not used anywhere</span>
                  ) : (
                    <ul className="space-y-0.5">
                      {m.uses.slice(0, 3).map((u) => (
                        <li key={`${u.type}:${u.id}`} className="truncate">
                          <span className="text-slate-500">{USE_LABEL[u.type]}: </span>
                          {u.link ? (
                            <AppLink href={u.link} className="font-medium text-sky-700 hover:underline dark:text-sky-300">
                              {u.title}
                            </AppLink>
                          ) : (
                            u.title
                          )}
                        </li>
                      ))}
                      {m.uses.length > 3 && <li className="text-slate-500">+ {m.uses.length - 3} more</li>}
                    </ul>
                  )}
                </div>
                <div className="mt-auto flex flex-wrap gap-1 pt-1">
                  {m.visibility === "public" && (
                    <Button size="sm" variant="ghost" className="h-8 gap-1 px-2 text-xs" onClick={() => void copy(m)}>
                      <Copy className="size-3.5" /> Copy link
                    </Button>
                  )}
                  {m.kind === "image" && (
                    <Button size="sm" variant="ghost" className="h-8 gap-1 px-2 text-xs" onClick={() => setAltFor(m)}>
                      <Pencil className="size-3.5" /> Alt text
                    </Button>
                  )}
                  <ConfirmAction
                    trigger={
                      <Button size="sm" variant="ghost" className="ml-auto h-8 gap-1 px-2 text-xs text-rose-600 hover:text-rose-700" disabled={busy === m.id || m.uses.length > 0} title={m.uses.length ? "Still in use" : undefined}>
                        {busy === m.id ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />} Delete
                      </Button>
                    }
                    title="Delete this file?"
                    description={`“${m.name}” is removed from storage for good.`}
                    confirmLabel="Delete"
                    destructive
                    onConfirm={() => remove(m)}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {list.data && <MiniPager page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} label="files" onPage={(p) => void navigate({ search: (s) => ({ ...s, page: p > 1 ? p : undefined }) })} />}

      {altFor && <AltDialog item={altFor} onClose={() => setAltFor(null)} onSaved={refresh} />}
    </div>
  );
}

function AltDialog({ item, onClose, onSaved }: { item: Item; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const [alt, setAlt] = useState(item.alt ?? "");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await unwrap(updateMediaAltFn({ data: { id: item.id, alt: alt.trim() || null } }));
      toast.success("Alt text saved.");
      await onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Alt text</DialogTitle>
          <DialogDescription>Describe what the image shows. Images already placed in articles keep the alt text they were inserted with.</DialogDescription>
        </DialogHeader>
        <img src={item.url} alt="" className="max-h-48 w-full rounded-lg object-contain" />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="space-y-3"
        >
          <label htmlFor="media-alt" className="sr-only">
            Alt text
          </label>
          <Input id="media-alt" autoFocus value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="mr-1 size-4 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
