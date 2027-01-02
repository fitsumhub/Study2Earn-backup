/**
 * "Save changes" for admin-managed sections. This browser's stored data is the draft; the server
 * holds what everyone else sees. Visitors take the published copy. An admin's unsaved edits are
 * never overwritten until they are saved or discarded.
 */
import { useSyncExternalStore } from "react";

import {
  finishSharedUploadFn,
  getAdminPublishedFn,
  getPublishedFn,
  publishFn,
  startSharedUploadFn,
} from "@/lib/api/published.functions";
import { ApiError, unwrap } from "@/lib/api/client";
import { untouchedAdminData } from "@/lib/admin-store";
import { CERTIFICATE_TEMPLATES } from "@/lib/certificate-data";
import { sanitizeExamListForPublic } from "@/lib/custom-courses";
import { parseBlockedExams } from "@/lib/exam-quality";
import { mediaReady, resolveMediaUrl } from "@/lib/media-store";
import { sniffExtension, type LibraryFormat } from "@/lib/library-upload";
import { PUBLISH_SLICES, type SliceId } from "@/lib/publish-keys";

type Slice = (typeof PUBLISH_SLICES)[number];
type Synced = Record<string, { hash: string; revision: number }>;

const SYNC_KEY = "study2earn-published-sync";
/** Set once this browser has been used to administer: its edits are never silently replaced. */
const EDITOR_KEY = "study2earn-editor";
export const markEditorBrowser = () => localStorage.setItem(EDITOR_KEY, "1");
const EVENTS = [
  "admin-data-change",
  "library-change",
  "rewards-control-change",
  "referral-control-change",
  "referral-change",
  "storage",
  "model-exams-change",
  "mock-courses-change",
];
/** Ad view and click counts move on their own; they are not edits. */
const COUNTERS = ["impressions", "clicks", "daily"] as const;

const ADMIN_DATA_STORAGE_KEY = "study2earn-admin-data";
let remote: Record<string, { value: string; revision: number }> = {};
/** True once the published copy has loaded in this page. Until then nothing counts as unsaved. */
let loaded = false;
const publicSlices = new Map<SliceId, unknown>();

const PUBLIC_ADMIN_EXAM_KEYS = [
  "id",
  "title",
  "subject",
  "difficulty",
  "duration",
  "questions",
  "published",
  "courseId",
  "chapterId",
  "chapterTitle",
  "description",
  "passScore",
  "xpReward",
  "etbReward",
  "badge",
  "customCourse",
] as const;

function storePublicSlice(id: SliceId, rawValue: string) {
  try {
    const parsed = JSON.parse(rawValue);
    if (id === "admin.exams") {
      publicSlices.set(id, sanitizeExamListForPublic(parsed, PUBLIC_ADMIN_EXAM_KEYS));
    } else {
      publicSlices.set(id, parsed);
    }
  } catch {
    publicSlices.delete(id);
  }
}

/** True once the published copy has loaded in this page (even if empty). */
export function isPublishedLoaded(): boolean {
  return loaded;
}

/** Read an in-memory published slice (populated on public pull without touching localStorage). */
export function readPublicSlice<T>(id: SliceId): T | null {
  return publicSlices.has(id) ? (publicSlices.get(id) as T) : null;
}

const readJson = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

/** The section as it would be published, or null when this browser has nothing stored for it. */
function read(slice: Slice): string | null {
  const raw = localStorage.getItem(slice.key);
  if (raw === null) return null;
  if ("field" in slice) {
    const all = readJson<Record<string, unknown>>(slice.key, {});
    return slice.field in all ? JSON.stringify(all[slice.field]) : null;
  }
  if (slice.id === "ads") {
    const ads = readJson<Record<string, unknown>[]>(slice.key, []);
    return JSON.stringify(
      ads.map((ad) => {
        const copy = { ...ad };
        for (const k of COUNTERS) delete copy[k];
        return copy;
      }),
    );
  }
  return raw;
}

function write(slice: Slice, value: string) {
  if ("field" in slice) {
    const all = readJson<Record<string, unknown>>(slice.key, {});
    all[slice.field] = JSON.parse(value);
    localStorage.setItem(slice.key, JSON.stringify(all));
    return;
  }
  if (slice.id === "ads") {
    const mine = new Map(readJson<Record<string, unknown>[]>(slice.key, []).map((a) => [a.id, a]));
    const next = (JSON.parse(value) as Record<string, unknown>[]).map((ad) => ({
      ...ad,
      impressions: mine.get(ad.id)?.impressions ?? 0,
      clicks: mine.get(ad.id)?.clicks ?? 0,
      daily: mine.get(ad.id)?.daily,
    }));
    localStorage.setItem(slice.key, JSON.stringify(next));
    return;
  }
  localStorage.setItem(slice.key, value);
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    const rec = v as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(rec)
        .sort()
        .map((k) => [k, sortKeys(rec[k])]),
    );
  }
  return v;
}

/** The content of a stored section, normalised: key order and exam attempt counts do not count. */
function canonical(raw: string): string {
  const stripped = raw.replace(/"attempts":\d+/g, "");
  try {
    return JSON.stringify(sortKeys(JSON.parse(stripped)));
  } catch {
    return stripped;
  }
}

function hash(raw: string) {
  // Exam attempt counts move on their own; they are not edits.
  const value = raw.replace(/"attempts":\d+/g, "");
  let h = 5381;
  for (let i = 0; i < value.length; i++) h = ((h << 5) + h + value.charCodeAt(i)) | 0;
  return `${value.length}:${h}`;
}

export const ADMIN_DATA_REPLACED_EVENT = "admin-data-replaced";

/** Tell the open screens that stored data changed underneath them. */
function announce(adminDataReplaced = false) {
  for (const name of [
    ...EVENTS,
    "category-change",
    "ad-change",
    "integrity-change",
    "leaderboard-prizes-change",
    "referral-tiers-change",
    "coming-soon-change",
    "frames-change",
    "frames-catalog-change",
  ])
    window.dispatchEvent(new Event(name));
  if (adminDataReplaced) window.dispatchEvent(new Event(ADMIN_DATA_REPLACED_EVENT));
}

/** Load what is published. `keepDrafts` protects an admin's unsaved edits. */
export async function pull(admin: boolean) {
  const keepDrafts = admin || localStorage.getItem(EDITOR_KEY) === "1";
  remote = await unwrap(admin ? getAdminPublishedFn() : getPublishedFn());
  loaded = true;
  const synced = readJson<Synced>(SYNC_KEY, {});
  let touched = false;
  let adminDataReplaced = false;
  // Clear legacy study2earn-admin-data from non-editor browsers so old question dumps are removed.
  if (!keepDrafts && localStorage.getItem(ADMIN_DATA_STORAGE_KEY) !== null) {
    try {
      localStorage.removeItem(ADMIN_DATA_STORAGE_KEY);
      for (const slice of PUBLISH_SLICES) {
        if (slice.key === ADMIN_DATA_STORAGE_KEY) delete synced[slice.id];
      }
      touched = true;
      adminDataReplaced = true;
    } catch {
      // ignore storage errors
    }
  }
  for (const slice of PUBLISH_SLICES) {
    const server = remote[slice.id];
    // Never published on this database, whatever the browser remembers from an earlier one.
    if (!server) {
      delete synced[slice.id];
      publicSlices.delete(slice.id);
      continue;
    }
    // Always populate in-memory public slices (sanitized for admin.exams) so "View as student"
    // inside an admin's browser shows the exact published list, never drafts or answers.
    if (slice.key === ADMIN_DATA_STORAGE_KEY || slice.id === "mock-courses") {
      storePublicSlice(slice.id, server.value);
    }
    // Never write admin.* slices to localStorage for regular visitors — keep sanitized copies in memory only.
    if (!keepDrafts && slice.key === ADMIN_DATA_STORAGE_KEY) {
      delete synced[slice.id];
      touched = true;
      continue;
    }
    const known = synced[slice.id];
    if (known?.revision === server.revision) continue;
    const local = read(slice);
    // Differs from what this browser last took or saved, or was never published from here.
    const edited =
      local !== null &&
      (known ? hash(local) !== known.hash : canonical(local) !== canonical(server.value));
    if (keepDrafts && edited) continue;
    write(slice, server.value);
    synced[slice.id] = { hash: hash(read(slice) ?? server.value), revision: server.revision };
    touched = true;
    if (slice.key === ADMIN_DATA_STORAGE_KEY) adminDataReplaced = true;
  }
  localStorage.setItem(SYNC_KEY, JSON.stringify(synced));
  if (touched) announce(adminDataReplaced);
  refresh();
}

// ── Unsaved state ───────────────────────────────────────────────────────────

let changed: SliceId[] = [];
/** Browser copies that differ from the published ones but were never edited here: Restore or Discard. */
let stale: SliceId[] = [];
let saving = false;
let snapshot = { changed, saving, stale };
const listeners = new Set<() => void>();

const emit = () => {
  snapshot = { changed, saving, stale };
  listeners.forEach((l) => l());
};

let builtIn: Map<SliceId, string> | null = null;
/** Never-published sections that still hold the app's own defaults are not changes. */
function isBuiltIn(slice: Slice, value: string) {
  // The certificate list is written to storage the first time it is read. Its version number
  // travels with it, so visitors don't re-migrate (and lose) a published, edited list.
  if (slice.id === "certificates" || slice.id === "certificates-version") {
    const list = localStorage.getItem("study2earn-certificates-catalog");
    return list === JSON.stringify(CERTIFICATE_TEMPLATES.map((c) => ({ ...c, active: true })));
  }
  if (!("field" in slice)) return false;
  if (!builtIn) {
    const data = untouchedAdminData() as unknown as Record<string, unknown>;
    builtIn = new Map(
      PUBLISH_SLICES.flatMap((s) =>
        "field" in s ? [[s.id, hash(JSON.stringify(data[s.field]))] as const] : [],
      ),
    );
  }
  return builtIn.get(slice.id) === hash(value);
}

export function refresh() {
  // Nothing is unsaved until the published copy has loaded: comparing before that flags every section.
  const synced = readJson<Synced>(SYNC_KEY, {});
  const next: SliceId[] = [];
  const older: SliceId[] = [];
  if (loaded) {
    for (const slice of PUBLISH_SLICES) {
      const local = read(slice);
      if (local === null) continue;
      const known = synced[slice.id];
      if (known) {
        if (hash(local) !== known.hash) next.push(slice.id);
        continue;
      }
      const server = remote[slice.id];
      if (server) {
        // A browser copy this page never took from the server, and that differs from what is
        // published. It may be an old copy or an unsaved draft, so it is offered for Restore or
        // Discard rather than listed as an edit.
        if (canonical(local) !== canonical(server.value)) older.push(slice.id);
        continue;
      }
      if (!isBuiltIn(slice, local)) next.push(slice.id);
    }
  }
  const sameAs = (a: SliceId[], b: SliceId[]) => a.join() === b.join();
  if (sameAs(next, changed) && sameAs(older, stale)) return;
  changed = next;
  stale = older;
  emit();
}

/** Sections whose older browser copy differs from the published one (offered for Restore or Discard). */
export const staleCopies = (): SliceId[] => [...stale];

/** Keep the browser copies that differ from the published ones as unsaved changes. */
export function restoreStale() {
  const synced = readJson<Synced>(SYNC_KEY, {});
  for (const id of stale) {
    const server = remote[id];
    if (server) synced[id] = { hash: hash(server.value), revision: server.revision };
  }
  localStorage.setItem(SYNC_KEY, JSON.stringify(synced));
  refresh();
}

/** Throw away the browser copies that differ, and use what is published. */
export function discardStale() {
  const synced = readJson<Synced>(SYNC_KEY, {});
  for (const slice of PUBLISH_SLICES) {
    const server = remote[slice.id];
    if (!server || !stale.includes(slice.id)) continue;
    write(slice, server.value);
    synced[slice.id] = { hash: hash(read(slice) ?? server.value), revision: server.revision };
  }
  localStorage.setItem(SYNC_KEY, JSON.stringify(synced));
  announce(true);
  refresh();
}

export const usePublishState = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
    () => snapshot,
  );

/** True when every changed section already has a published copy to go back to. */
export const canDiscard = () => changed.length > 0 && changed.every((id) => !!remote[id]);

export function discard() {
  const synced = readJson<Synced>(SYNC_KEY, {});
  let adminDataReplaced = false;
  for (const slice of PUBLISH_SLICES) {
    const server = remote[slice.id];
    if (!server || !changed.includes(slice.id)) continue;
    write(slice, server.value);
    synced[slice.id] = { hash: hash(read(slice) ?? server.value), revision: server.revision };
    if (slice.key === ADMIN_DATA_STORAGE_KEY) adminDataReplaced = true;
  }
  localStorage.setItem(SYNC_KEY, JSON.stringify(synced));
  announce(adminDataReplaced);
  refresh();
}

/** Revert only the `published` flag to false for rejected exam IDs, preserving all other edits. */
function revertExamPublishFlags(blockedIds: ReadonlySet<string>): number {
  if (blockedIds.size === 0) return 0;
  const all = readJson<Record<string, unknown>>(ADMIN_DATA_STORAGE_KEY, {});
  const exams = all.exams;
  if (!Array.isArray(exams)) return 0;
  let reverted = 0;
  const next = exams.map((item) => {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as { id?: unknown }).id === "string" &&
      blockedIds.has((item as { id: string }).id) &&
      (item as { published?: unknown }).published === true
    ) {
      reverted += 1;
      return { ...(item as Record<string, unknown>), published: false };
    }
    return item;
  });
  if (reverted > 0) {
    localStorage.setItem(ADMIN_DATA_STORAGE_KEY, JSON.stringify({ ...all, exams: next }));
    announce(true);
    refresh();
  }
  return reverted;
}

/**
 * The USDT rate was saved on its own, outside "Save changes". Show it here straight away, keeping
 * any other unsaved payout edits.
 */
export function adoptUsdtRate(saved: { rate: number; revision: number; previousRevision: number }) {
  const slice = PUBLISH_SLICES.find((s) => s.id === "rewards-control")!;
  const local = read(slice);
  if (local === null) return;
  const synced = readJson<Synced>(SYNC_KEY, {});
  const known = synced[slice.id];
  const next = JSON.stringify({ ...JSON.parse(local), etbPerUsdt: saved.rate });
  write(slice, next);
  // Only move on from the revision the change was made to: anyone else's newer save stays unseen.
  if (known && known.revision === saved.previousRevision) {
    const unsaved = hash(local) !== known.hash;
    synced[slice.id] = { hash: unsaved ? known.hash : hash(next), revision: saved.revision };
    localStorage.setItem(SYNC_KEY, JSON.stringify(synced));
  }
  announce();
  refresh();
}

// ── Files held only in this browser ─────────────────────────────────────────

const FORMAT_OF_PREFIX: Record<string, LibraryFormat> = {
  pdf: "pdf",
  ppt: "ppt",
  doc: "doc",
  epub: "epub",
  xls: "sheet",
  txt: "text",
  pic: "image",
  img: "image",
  aud: "audio",
  vid: "video",
};

function formatOfMime(mime: string): LibraryFormat {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("text/")) return "text";
  if (/sheet|excel/.test(mime)) return "sheet";
  if (/presentation|powerpoint/.test(mime)) return "ppt";
  if (/word/.test(mime)) return "doc";
  if (mime.includes("epub")) return "epub";
  return "pdf";
}

async function upload(pointer: string, done: Map<string, string>): Promise<string> {
  const known = done.get(pointer);
  if (known) return known;
  const dataUrl = pointer.startsWith("data:") ? pointer : resolveMediaUrl(pointer);
  if (!dataUrl?.startsWith("data:"))
    throw new Error(
      "A file in your changes is missing from this browser. Upload it again, then save.",
    );
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const head = Uint8Array.from(atob(base64.slice(0, 64)), (c) => c.charCodeAt(0));
  const prefix = /^local:([a-z]+)-/.exec(pointer)?.[1];
  const mime = dataUrl.slice(5, dataUrl.indexOf(";"));
  const format = (prefix && FORMAT_OF_PREFIX[prefix]) || formatOfMime(mime);
  const ext = sniffExtension(format, head, mime);
  // Straight to storage, not through a server function: Vercel refuses bodies over 4.5 MB.
  const file = await (await fetch(dataUrl)).blob();
  const slot = await unwrap(startSharedUploadFn({ data: { ext, size: file.size } }));
  const sent = await fetch(slot.uploadUrl, { method: "PUT", body: file });
  if (!sent.ok) throw new Error(`A file didn't upload (error ${sent.status}). Save again.`);
  const { url } = await unwrap(finishSharedUploadFn({ data: { token: slot.token } }));
  done.set(pointer, url);
  return url;
}

/** Upload a single browser-local image/file pointer to shared storage and return its public path. */
export async function uploadLocalFileToShared(pointer: string): Promise<string> {
  return upload(pointer, new Map());
}

/** Upload every browser-only file a value points to and return the value with real addresses. */
async function shareFiles(value: unknown, done: Map<string, string>): Promise<unknown> {
  if (typeof value === "string") {
    const local = /^local:(?!job-)[a-z]+-/.test(value);
    const inline = value.length > 20_000 && /^data:[\w.+/-]+;base64,/.test(value);
    return local || inline ? upload(value, done) : value;
  }
  if (Array.isArray(value)) {
    const out = [];
    for (const v of value) out.push(await shareFiles(v, done));
    return out;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = await shareFiles(v, done);
    return out;
  }
  return value;
}

/** The server refused some newly published exams: a broken bank, or settings out of range. */
export function isExamPublishBlock(e: unknown): boolean {
  return (
    e instanceof ApiError &&
    (e.code === "exam_quality_blocked" || e.code === "invalid_exam_settings")
  );
}

/** True when this browser holds changes that are not live yet, in these sections or in any. */
export function hasUnsavedChanges(only?: readonly SliceId[]): boolean {
  refresh();
  return only ? changed.some((id) => only.includes(id)) : changed.length > 0;
}

/**
 * Publish every changed section, or only the ones named, so a page's own Save button never
 * publishes unfinished work from another page. Throws with a readable message when it can't.
 */
export async function saveChanges(only?: readonly SliceId[]) {
  if (saving || !changed.length) return;
  saving = true;
  emit();
  try {
    await mediaReady;
    const synced = readJson<Synced>(SYNC_KEY, {});
    const files = new Map<string, string>();
    const changes: { id: SliceId; value: string; baseRevision: number }[] = [];
    for (const slice of PUBLISH_SLICES) {
      if (!changed.includes(slice.id) || (only && !only.includes(slice.id))) continue;
      const local = read(slice);
      if (local === null) continue;
      let value = local;
      if (local.includes("local:") || local.includes("data:")) {
        value = JSON.stringify(await shareFiles(JSON.parse(local), files));
        if (value !== local) write(slice, value);
      }
      changes.push({
        id: slice.id,
        value,
        // Never taken from the server: the first save is refused so nothing is replaced unseen.
        baseRevision: synced[slice.id]?.revision ?? 0,
      });
    }
    try {
      const revisions = await unwrap(publishFn({ data: { changes } }));
      // The server keeps its own USDT rate, so take back what it actually stored.
      if (changes.some((c) => c.id === "rewards-control")) {
        const stored = (await unwrap(getPublishedFn()))["rewards-control"];
        const mine = changes.find((c) => c.id === "rewards-control")!;
        if (stored && stored.revision === revisions["rewards-control"]) {
          mine.value = stored.value;
          write(PUBLISH_SLICES.find((s) => s.id === "rewards-control")!, stored.value);
        }
      }
      for (const c of changes) {
        remote[c.id] = { value: c.value, revision: revisions[c.id] };
        synced[c.id] = { hash: hash(c.value), revision: revisions[c.id] };
        if (c.id === "admin.exams" || c.id === "mock-courses") {
          storePublicSlice(c.id, c.value);
        }
      }
      localStorage.setItem(SYNC_KEY, JSON.stringify(synced));
      announce();
    } catch (e) {
      // Server blocked newly-published exams with quality issues: revert only their publish flag
      // so the admin keeps every other unsaved edit intact.
      if (isExamPublishBlock(e)) {
        const blocked = parseBlockedExams(e);
        revertExamPublishFlags(new Set(blocked.map((b) => b.id)));
        throw e;
      }
      // After a clash, remember the newer version so a second save replaces it on purpose.
      remote = await unwrap(getAdminPublishedFn());
      for (const c of changes)
        if (!remote[c.id]) delete synced[c.id];
        else if (synced[c.id]) synced[c.id].revision = remote[c.id].revision;
        else synced[c.id] = { hash: "", revision: remote[c.id].revision };
      localStorage.setItem(SYNC_KEY, JSON.stringify(synced));
      throw e;
    }
  } finally {
    saving = false;
    refresh();
    emit();
  }
}
