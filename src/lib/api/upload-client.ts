/**
 * Browser-side uploader: ask the server for a slot, PUT the bytes (with progress), then ask the
 * server to inspect and register the file. Works the same whether the slot is our own server
 * route (dev) or a presigned bucket URL (production).
 */
import { ApiError } from "../platform/constants";
import { reportSessionExpired } from "../platform/session-expiry";
import type { UploadPurposeName } from "../platform/schemas";
import { finalizeUploadFn, startUploadFn } from "./files.functions";
import { unwrap } from "./client";

export type UploadedFile = {
  id: string;
  url: string;
  kind: "pdf" | "image";
  mime: string;
  name: string;
  size: number;
  width: number | null;
  height: number | null;
  pageCount: number | null;
  alt: string | null;
};

function putWithProgress(
  url: string,
  file: File,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = `Upload failed (${xhr.status}).`;
      let code = "upload_failed";
      try {
        const body = JSON.parse(xhr.responseText);
        if (body?.error) message = body.error;
        if (body?.code) code = body.code;
      } catch {
        /* storage providers answer with XML; keep the generic message */
      }
      if (xhr.status === 401 && code === "unauthenticated") reportSessionExpired();
      reject(new ApiError(xhr.status, code, message));
    };
    xhr.onerror = () =>
      reject(
        new ApiError(
          0,
          "network",
          "The upload was interrupted. Check your connection and try again.",
        ),
      );
    xhr.onabort = () => reject(new ApiError(0, "aborted", "Upload cancelled."));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

export async function uploadFile(
  file: File,
  purpose: UploadPurposeName,
  opts: { alt?: string; onProgress?: (pct: number) => void; signal?: AbortSignal } = {},
): Promise<UploadedFile> {
  const slot = await unwrap(
    startUploadFn({ data: { purpose, filename: file.name, size: file.size } }),
  );
  await putWithProgress(slot.uploadUrl, file, opts.onProgress, opts.signal);
  opts.onProgress?.(99);
  const { file: done } = await unwrap(
    finalizeUploadFn({ data: { token: slot.token, alt: opts.alt ?? null } }),
  );
  opts.onProgress?.(100);
  return done;
}
