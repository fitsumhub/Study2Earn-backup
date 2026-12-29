/**
 * Single shared source for Smart Notes read progress across Smart Notes, A+ Notes, the Study Set
 * header, and the AI Tutor tab. Backed by an in-memory cache synced directly to Supabase Postgres
 * `ai_study_notes_progress` via `saveNotesProgressFn` (never writes to browser localStorage).
 */
import { useEffect, useState } from "react";

import { saveNotesProgressFn } from "@/lib/api/ai-study-db.functions";
import { getBlob } from "@/lib/aplus/blob";
import type { APlusNoteChapter } from "@/lib/aplus/types";
import type { StudySet } from "@/lib/study-set-store";
import { getActiveStorageUserId, scopedKey } from "@/lib/user-scope";

const EVENT = "s2e-notes-progress-change";

export const notesViewKey = (studySetId: string) =>
  scopedKey(`study2earn-aplus-view:${studySetId}`);

export type StoredNotesView = {
  active?: string;
  read?: string[];
  bookmarks?: string[];
  scroll?: Record<string, number>;
};

const notesViewMemory = new Map<string, StoredNotesView>();

export function hydrateNotesViewFromServer(studySetId: string, view: StoredNotesView | null) {
  if (typeof window === "undefined" || !view) return;
  notesViewMemory.set(notesViewKey(studySetId), view);
  notifyNotesProgressChange(studySetId);
}

export function readStoredNotesView(studySetId: string): StoredNotesView {
  if (typeof window === "undefined") return {};
  return notesViewMemory.get(notesViewKey(studySetId)) ?? {};
}

export function writeStoredNotesView(studySetId: string, view: StoredNotesView): void {
  if (typeof window === "undefined") return;
  notesViewMemory.set(notesViewKey(studySetId), view);
  notifyNotesProgressChange(studySetId);
}

export function readNotesReadPct(studySet: StudySet): number {
  const v = readStoredNotesView(studySet.id);
  const chapters = studySet.aplus?.notesRef
    ? (getBlob<{ chapters: APlusNoteChapter[] }>(studySet.aplus.notesRef)?.chapters ?? [])
    : [];
  if (chapters.length > 0 && Array.isArray(v.read)) {
    const ids = new Set(chapters.map((c) => c.chapterId));
    const count = v.read.filter((id) => ids.has(id)).length;
    return Math.min(100, Math.max(0, Math.round((count / chapters.length) * 100)));
  }
  const savedPct = v.scroll?.overall;
  if (typeof savedPct === "number" && Number.isFinite(savedPct)) {
    return Math.min(100, Math.max(0, Math.round(savedPct)));
  }
  return 0;
}

export function notifyNotesProgressChange(studySetId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { studySetId } }));
}

export function persistNotesReadPct(studySetId: string, pct: number): void {
  if (typeof window === "undefined") return;
  const clamped = Math.min(100, Math.max(0, Math.round(pct)));
  const prev = readStoredNotesView(studySetId);
  const prevPct = typeof prev.scroll?.overall === "number" ? prev.scroll.overall : 0;
  if (clamped <= prevPct) return;
  const next: StoredNotesView = {
    ...prev,
    read: Array.isArray(prev.read) ? prev.read : clamped >= 95 ? ["__notes__"] : [],
    scroll: { ...(prev.scroll ?? {}), overall: clamped },
  };
  writeStoredNotesView(studySetId, next);
  if (getActiveStorageUserId()) {
    void saveNotesProgressFn({
      data: {
        studySetId,
        active: next.active ?? "__notes__",
        read: next.read ?? [],
        bookmarks: next.bookmarks ?? [],
        scroll: next.scroll ?? {},
      },
    }).catch(() => {});
  }
}

export function useNotesReadPct(studySet: StudySet): number {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const sync = () => setPct(readNotesReadPct(studySet));
    sync();
    const onChange = (e: Event) => {
      const id = (e as CustomEvent<{ studySetId?: string }>).detail?.studySetId;
      if (!id || id === studySet.id) sync();
    };
    window.addEventListener(EVENT, onChange);
    return () => {
      window.removeEventListener(EVENT, onChange);
    };
  }, [studySet]);
  return pct;
}
