import {
  BookOpen,
  Check,
  Clock,
  FileText,
  History,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import React, { useMemo, useState } from "react";
import type { StudySet } from "@/lib/study-set-store";
import { cn } from "@/lib/utils";
import type { StudySessionRecord } from "./workspace-types";

export interface StudySidebarProps {
  /** Desktop collapsed state */
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  /** Mobile drawer visibility */
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  /** Study sets / courses */
  studySets: StudySet[];
  activeStudySetId: string | null;
  onSelectStudySet: (setId: string) => void;
  /** Upload / Paste triggers */
  onOpenUploadModal: () => void;
  onOpenPasteNotesModal: () => void;
  onOpenExtraToolsModal: (tool: "written" | "fillblanks" | "library") => void;
  /** Saved sessions history */
  sessions: StudySessionRecord[];
  activeSessionId: string;
  onSelectSession: (sessionId: string) => void;
  onNewSession: () => void;
  onRenameSession: (sessionId: string, newTitle: string) => void;
  onDeleteSession: (sessionId: string) => void;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function StudySidebar({
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  studySets,
  activeStudySetId,
  onSelectStudySet,
  onOpenUploadModal,
  onOpenPasteNotesModal,
  onOpenExtraToolsModal,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  onRenameSession,
  onDeleteSession,
}: StudySidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredStudySets = useMemo(() => {
    if (!normalizedQuery) return studySets;
    return studySets.filter(
      (s) =>
        s.title.toLowerCase().includes(normalizedQuery) ||
        s.subject.toLowerCase().includes(normalizedQuery) ||
        s.courseCode.toLowerCase().includes(normalizedQuery),
    );
  }, [studySets, normalizedQuery]);

  const filteredSessions = useMemo(() => {
    const sorted = [...sessions].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
    if (!normalizedQuery) return sorted;
    return sorted.filter(
      (session) =>
        session.title.toLowerCase().includes(normalizedQuery) ||
        session.pastedNote?.title.toLowerCase().includes(normalizedQuery) ||
        session.messages.some((m) => m.content.toLowerCase().includes(normalizedQuery)),
    );
  }, [sessions, normalizedQuery]);

  const startRename = (session: StudySessionRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(session.id);
    setEditTitle(session.title);
  };

  const commitRename = (sessionId: string) => {
    if (editTitle.trim()) {
      onRenameSession(sessionId, editTitle.trim());
    }
    setEditingId(null);
  };

  const sidebarContent = (
    <div className="flex h-full w-[260px] flex-col bg-card text-card-foreground dark:bg-[color:var(--s2e-night-bar,#0f1624)]">
      {/* Top Brand Header + Collapse Toggle */}
      <div className="flex items-center justify-between border-b border-border px-3.5 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-xs">
            <Sparkles className="size-3.5" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold tracking-tight text-foreground">
              Study Notebook
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              Auto-saved locally
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
          className="hidden lg:inline-flex size-7 items-center justify-center rounded-lg text-slate-500 transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:rounded-lg dark:text-slate-400"
        >
          <PanelLeftClose className="size-4" />
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar drawer"
          className="lg:hidden inline-flex size-7 items-center justify-center rounded-lg text-slate-500 transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:rounded-lg dark:text-slate-400"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Primary Actions: Upload / Paste Notes + New Session + Search */}
      <div className="space-y-2 border-b border-border p-3">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              onOpenUploadModal();
              onCloseMobile();
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-2.5 py-2 text-xs font-semibold text-white shadow-xs shadow-sky-600/20 transition duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:rounded-xl"
          >
            <Upload className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">Upload PDF</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenPasteNotesModal();
              onCloseMobile();
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-muted/40 px-2.5 py-2 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-muted focus-visible:rounded-xl"
          >
            <FileText className="size-3.5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden />
            <span className="truncate">Paste Notes</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onNewSession();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors duration-150 hover:border-sky-500/50 hover:bg-sky-500/10 hover:text-sky-700 focus-visible:rounded-xl dark:text-slate-300 dark:hover:text-sky-300"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>New Study Session</span>
        </button>

        {/* Search / Filter Input */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400"
            aria-hidden
          />
          <input
            id="sidebar-filter-input"
            name="sidebarFilter"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter courses or history..."
            aria-label="Filter courses or study history"
            className="h-8 w-full rounded-lg border border-border bg-background pl-8 pr-7 text-xs text-foreground placeholder:text-slate-500 transition-colors duration-150 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm text-slate-500 hover:text-foreground focus-visible:rounded-sm dark:text-slate-400"
            >
              <X className="size-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Sections: Courses/Chapters + Study Session History */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        {/* Course / Chapter Selector */}
        <section aria-label="Course and chapter selector">
          <div className="mb-2 flex items-center justify-between px-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <BookOpen className="size-3" aria-hidden />
              <span>Courses & Chapters</span>
            </span>
            <span className="text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
              {filteredStudySets.length}
            </span>
          </div>

          <div className="space-y-1">
            {filteredStudySets.length === 0 ? (
              <p className="px-2 py-2 text-xs text-slate-500 dark:text-slate-400">
                No matching courses.
              </p>
            ) : (
              filteredStudySets.map((set) => {
                const isSelected = activeStudySetId === set.id;
                return (
                  <button
                    key={set.id}
                    type="button"
                    onClick={() => {
                      onSelectStudySet(set.id);
                      onCloseMobile();
                    }}
                    className={cn(
                      "group flex w-full flex-col rounded-xl border px-2.5 py-2 text-left transition-colors duration-150 focus-visible:rounded-xl",
                      isSelected
                        ? "border-sky-500/35 bg-sky-500/10 text-foreground"
                        : "border-transparent bg-transparent text-slate-700 hover:border-border hover:bg-muted/50 dark:text-slate-200",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="truncate text-xs font-semibold leading-snug text-foreground">
                        {set.title}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold",
                          isSelected
                            ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                            : "bg-muted text-slate-600 dark:text-slate-300",
                        )}
                      >
                        {set.courseCode || set.subject}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">{set.subject}</span>
                      <span className="shrink-0 tabular-nums font-medium">
                        {set.flashcards.length} cards · {set.progress.overallPct}%
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Saved Study Session History */}
        <section aria-label="Study session history">
          <div className="mb-2 flex items-center justify-between px-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <History className="size-3" aria-hidden />
              <span>Session History</span>
            </span>
            <span className="text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
              {filteredSessions.length}
            </span>
          </div>

          <div className="space-y-1">
            {filteredSessions.length === 0 ? (
              <p className="px-2 py-2 text-xs text-slate-500 dark:text-slate-400">
                {searchQuery ? "No sessions match filter." : "No saved sessions yet."}
              </p>
            ) : (
              filteredSessions.map((session) => {
                const isActive = session.id === activeSessionId;
                const isEditing = editingId === session.id;

                return (
                  <div
                    key={session.id}
                    className={cn(
                      "group relative flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors duration-150",
                      isActive
                        ? "border-border bg-muted/60 text-foreground"
                        : "border-transparent text-slate-600 hover:bg-muted/40 dark:text-slate-300",
                    )}
                  >
                    <MessageSquare
                      className={cn(
                        "size-3.5 shrink-0",
                        isActive
                          ? "text-sky-600 dark:text-sky-400"
                          : "text-slate-500 dark:text-slate-400",
                      )}
                      aria-hidden
                    />

                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitRename(session.id);
                        }}
                        className="flex flex-1 items-center gap-1 min-w-0"
                      >
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onBlur={() => commitRename(session.id)}
                          autoFocus
                          aria-label="Rename study session"
                          className="h-6 flex-1 min-w-0 rounded-md border border-sky-500 bg-card px-1.5 text-xs text-foreground focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Save session title"
                          className="rounded-md p-1 text-emerald-700 hover:bg-emerald-500/10 focus-visible:rounded-md dark:text-emerald-400"
                        >
                          <Check className="size-3" />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSession(session.id);
                          onCloseMobile();
                        }}
                        className="flex flex-1 flex-col text-left min-w-0 focus-visible:rounded-lg"
                      >
                        <span className="truncate text-xs font-medium text-foreground">
                          {session.title}
                        </span>
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <Clock className="size-2.5" aria-hidden />
                          {/* An empty session has no real "last used" moment yet. */}
                          <span>
                            {session.messages.length > 0
                              ? formatRelativeTime(session.updatedAt)
                              : "Not started"}
                          </span>
                          {session.messages.length > 0 && (
                            <span className="tabular-nums">· {session.messages.length} msgs</span>
                          )}
                        </span>
                      </button>
                    )}

                    {!isEditing && (
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={(e) => startRename(session, e)}
                          aria-label={`Rename ${session.title}`}
                          title="Rename session"
                          className="rounded-md p-1 text-slate-500 hover:bg-muted hover:text-foreground focus-visible:rounded-md dark:text-slate-400"
                        >
                          <Pencil className="size-3" />
                        </button>
                        {sessions.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSession(session.id);
                            }}
                            aria-label={`Delete ${session.title}`}
                            title="Delete session"
                            className="rounded-md p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-700 focus-visible:rounded-md dark:text-slate-400 dark:hover:text-rose-400"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Footer Strip: Set Library */}
      <div className="border-t border-border p-2.5 grid">
        <button
          type="button"
          onClick={() => {
            onOpenExtraToolsModal("library");
            onCloseMobile();
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-muted/30 px-2 py-1.5 text-[11px] font-medium text-slate-600 transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:rounded-lg dark:text-slate-300"
        >
          <BookOpen className="size-3 text-amber-600 dark:text-amber-400" aria-hidden />
          <span className="truncate">Manage Sets</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar (260px -> 0px smooth 200ms transition) */}
      <aside
        aria-label="Study workspace navigation"
        className={cn(
          "hidden lg:block shrink-0 overflow-hidden border-r border-border transition-[width] duration-200 ease-out print:hidden",
          isCollapsed ? "w-0 border-r-0" : "w-[260px]",
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay (clears bottom tab bar nicely) */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Study workspace sidebar drawer"
        >
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px] transition-opacity duration-150"
          />
          <div className="relative z-10 h-full border-r border-border shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
