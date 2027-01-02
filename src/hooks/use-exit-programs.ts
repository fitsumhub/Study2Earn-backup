/**
 * React Query hook for DB-backed Exit Exam programs (`exit_exam_programs`).
 * Automatically uploads browser-local (`local:`) or inline raster (`data:image/...`) cover images
 * via `media-image` (available to all roles with `media.manage`, including `editor`) before saving.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { unwrap } from "@/lib/api/client";
import {
  adminArchiveExitProgramFn,
  adminCreateExitProgramFn,
  adminDeleteDraftExitProgramFn,
  adminImportLocalExitProgramsFn,
  adminListExitProgramsFn,
  adminRestoreExitProgramFn,
  adminUpdateExitProgramFn,
} from "@/lib/api/exit-programs.functions";
import { uploadFile } from "@/lib/api/upload-client";
import type { CustomExitProgram, CustomExitProgramInput } from "@/lib/exit-programs-store";
import { isLocalFileUrl, mediaReady, resolveMediaUrl } from "@/lib/media-store";
import type { DbExitProgram } from "@/server/services/exit-programs.server";

export const EXIT_PROGRAMS_KEY = ["admin", "exit-programs"] as const;

const COVER_MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

async function resolveCoverForServer(coverUrl?: string | null): Promise<string | null> {
  const clean = coverUrl?.trim();
  if (!clean) return null;
  if (isLocalFileUrl(clean) || /^data:/i.test(clean)) {
    if (isLocalFileUrl(clean)) await mediaReady;
    const dataUrl = clean.startsWith("data:") ? clean : resolveMediaUrl(clean);
    if (!dataUrl?.startsWith("data:")) {
      throw new Error(
        "The uploaded cover image is missing from this browser. Upload it again, then save.",
      );
    }
    const mimeMatch = /^data:(image\/[a-z0-9.+-]+);base64,/i.exec(dataUrl);
    const mime = mimeMatch?.[1].toLowerCase();
    const ext = mime ? COVER_MIME_EXT[mime] : undefined;
    if (!mime || !ext) {
      throw new Error("Cover image must be a PNG, JPG, WebP, or GIF image (SVG is not supported).");
    }
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], `exit-program-cover.${ext}`, { type: mime });
    const uploaded = await uploadFile(file, "media-image");
    return uploaded.url;
  }
  return clean;
}

export function dbProgramToCustomShape(p: DbExitProgram): CustomExitProgram {
  return {
    id: p.id,
    code: p.code,
    degree: p.degree,
    name: p.name,
    category: p.category,
    track: p.track,
    durationMinutes: p.durationMinutes,
    questionsPerExam: p.questionsPerExam,
    coreAreas: p.coreAreas,
    coverUrl: p.coverUrl,
    catalogCode: p.catalogCode,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function useExitPrograms(enabled = true) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: EXIT_PROGRAMS_KEY,
    queryFn: () => unwrap(adminListExitProgramsFn()),
    enabled,
    staleTime: 60_000,
    retry: 1,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: EXIT_PROGRAMS_KEY });

  const createMutation = useMutation({
    mutationFn: async (input: CustomExitProgramInput) => {
      const coverUrl = await resolveCoverForServer(input.coverUrl);
      return unwrap(
        adminCreateExitProgramFn({
          data: {
            id: input.id,
            code: input.code,
            degree: input.degree,
            name: input.name,
            category: input.category,
            track: input.track,
            durationMinutes: input.durationMinutes,
            questionsPerExam: input.questionsPerExam,
            coreAreas: input.coreAreas,
            coverUrl: coverUrl ?? null,
            catalogCode: input.catalogCode ?? null,
          },
        }),
      );
    },
    onSuccess: invalidate,
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: Partial<CustomExitProgramInput> }) => {
      const coverUrl =
        input.coverUrl === undefined ? undefined : await resolveCoverForServer(input.coverUrl);
      return unwrap(
        adminUpdateExitProgramFn({
          data: {
            id,
            code: input.code,
            degree: input.degree,
            name: input.name,
            category: input.category,
            track: input.track,
            durationMinutes: input.durationMinutes,
            questionsPerExam: input.questionsPerExam,
            coreAreas: input.coreAreas,
            coverUrl,
            catalogCode: input.catalogCode === undefined ? undefined : input.catalogCode || null,
          },
        }),
      );
    },
    onSuccess: invalidate,
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => unwrap(adminArchiveExitProgramFn({ data: { id } })),
    onSuccess: invalidate,
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => unwrap(adminRestoreExitProgramFn({ data: { id } })),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => unwrap(adminDeleteDraftExitProgramFn({ data: { id } })),
    onSuccess: invalidate,
  });

  const importMutation = useMutation({
    mutationFn: async (locals: CustomExitProgram[]) => {
      const prepared = [];
      for (const item of locals) {
        let coverUrl: string | null = null;
        if (item.coverUrl) {
          try {
            coverUrl = (await resolveCoverForServer(item.coverUrl)) ?? null;
          } catch {
            coverUrl = null;
          }
        }
        prepared.push({
          id: item.id,
          code: item.code,
          degree: item.degree,
          name: item.name,
          category: item.category,
          track: item.track,
          durationMinutes: item.durationMinutes,
          questionsPerExam: item.questionsPerExam,
          coreAreas: item.coreAreas,
          coverUrl,
          catalogCode: item.catalogCode ?? null,
        });
      }
      return unwrap(adminImportLocalExitProgramsFn({ data: { items: prepared } }));
    },
    onSuccess: invalidate,
  });

  return {
    programs: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    createProgram: createMutation.mutateAsync,
    updateProgram: (id: string, input: Partial<CustomExitProgramInput>) =>
      updateMutation.mutateAsync({ id, input }),
    archiveProgram: archiveMutation.mutateAsync,
    restoreProgram: restoreMutation.mutateAsync,
    deleteDraftProgram: deleteMutation.mutateAsync,
    importLocalPrograms: importMutation.mutateAsync,
    isImporting: importMutation.isPending,
  };
}
