/**
 * In-memory JSON cache for heavy generated content (chapter notes, exam banks, active job
 * scratch buffers). Never touches localStorage — durable copies live in Supabase Postgres
 * (`ai_study_sets.aplus_notes_json`, `aplus_exam_json`, `ai_study_documents`, `ai_study_jobs`).
 */
const memBlobs = new Map<string, string>();
let seq = 0;

export function putBlob(
  value: unknown,
  replace?: string | null,
  kind: "file" | "job" = "file",
): string {
  const id = `mem:${kind}-${Date.now().toString(36)}-${(++seq).toString(36)}`;
  memBlobs.set(id, JSON.stringify(value));
  if (replace && replace !== id) memBlobs.delete(replace);
  return id;
}

export function getBlob<T>(pointer: string | null | undefined): T | null {
  if (!pointer) return null;
  const raw = memBlobs.get(pointer);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function dropBlob(pointer: string | null | undefined) {
  if (pointer) memBlobs.delete(pointer);
}
