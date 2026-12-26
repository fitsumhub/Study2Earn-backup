/**
 * JSON blobs for heavy generated content (chapter notes, exam banks, job
 * state). Reuses the media store (memory cache + IndexedDB + localStorage) so
 * the study-set record itself stays small.
 */
import { deleteLocalFile, resolveMediaUrl, saveLocalFile } from "@/lib/media-store";

const PREFIX = "data:application/json;charset=utf-8,";

/** `kind` "job" is for data rewritten throughout a run: kept in IndexedDB, not localStorage. */
export function putBlob(
  value: unknown,
  replace?: string | null,
  kind: "file" | "job" = "file",
): string {
  const saved = saveLocalFile(kind, PREFIX + encodeURIComponent(JSON.stringify(value)));
  if (!saved.ok) throw new Error(saved.error);
  if (replace) deleteLocalFile(replace);
  return saved.pointer;
}

export function getBlob<T>(pointer: string | null | undefined): T | null {
  const url = resolveMediaUrl(pointer);
  if (!url || !url.startsWith(PREFIX)) return null;
  try {
    return JSON.parse(decodeURIComponent(url.slice(PREFIX.length))) as T;
  } catch {
    return null;
  }
}

export function dropBlob(pointer: string | null | undefined) {
  if (pointer) deleteLocalFile(pointer);
}
