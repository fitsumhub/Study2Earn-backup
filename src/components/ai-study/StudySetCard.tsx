import {
  Archive,
  BookOpen,
  Brain,
  Clock,
  Copy,
  Edit2,
  FileText,
  Folder,
  HelpCircle,
  MoreVertical,
  Share2,
  Star,
  Trash2,
} from "lucide-react";
import React, { useState } from "react";
import {
  type StudySet,
  type StudySetFolder,
  toggleArchiveStudySet,
  toggleFavoriteStudySet,
} from "@/lib/study-set-store";
import { cn } from "@/lib/utils";

export interface DisciplineTheme {
  accentBar: string;
  leftBorder: string;
  codeBadge: string;
  ctaGradient: string;
}

export function getDisciplineTheme(
  studySet: Pick<StudySet, "title" | "subject" | "courseCode">,
): DisciplineTheme {
  const token = `${studySet.courseCode || ""} ${studySet.subject} ${studySet.title}`.toLowerCase();

  if (/(cosc|net|data|comp|soft|hci|network|database|program|cyber|web)/.test(token)) {
    return {
      accentBar: "from-cyan-500 via-blue-600 to-indigo-600",
      leftBorder: "border-l-cyan-500",
      codeBadge:
        "bg-cyan-50 text-cyan-800 border-cyan-200/70 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-900/60",
      ctaGradient: "from-blue-600 to-indigo-600",
    };
  }
  if (/(phys|math|calc|stat|eng|mech|algo|circuit|electr)/.test(token)) {
    return {
      accentBar: "from-amber-500 via-orange-500 to-rose-500",
      leftBorder: "border-l-amber-500",
      codeBadge:
        "bg-amber-50 text-amber-800 border-amber-200/70 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/60",
      ctaGradient: "from-amber-600 to-orange-600",
    };
  }
  if (/(biol|chem|med|health|anat|pharma|nurse|micro|genet)/.test(token)) {
    return {
      accentBar: "from-emerald-500 via-teal-500 to-cyan-500",
      leftBorder: "border-l-emerald-500",
      codeBadge:
        "bg-emerald-50 text-emerald-800 border-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/60",
      ctaGradient: "from-emerald-600 to-teal-600",
    };
  }
  if (/(phil|civic|cest|enla|psyc|econ|trend|law|hist|soc|english|logic)/.test(token)) {
    return {
      accentBar: "from-violet-500 via-purple-600 to-fuchsia-500",
      leftBorder: "border-l-violet-500",
      codeBadge:
        "bg-violet-50 text-violet-800 border-violet-200/70 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-900/60",
      ctaGradient: "from-violet-600 to-purple-600",
    };
  }
  return {
    accentBar: "from-brand-navy via-indigo-600 to-blue-500",
    leftBorder: "border-l-blue-600",
    codeBadge:
      "bg-blue-50 text-blue-800 border-blue-200/70 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900/60",
    ctaGradient: "from-brand-navy to-indigo-700",
  };
}

export function formatStudyTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (diffHours < 1) return "Just now";
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  return `${diffDays}d ago`;
}

/** When the student last used a set. A sample they never opened has no such time. */
export function studyTimeLabel(set: StudySet): string {
  if (set.isSample && !set.lastStudiedAt) return "Sample set";
  return formatStudyTimeAgo(set.lastStudiedAt || set.createdAt);
}

export interface StudySetOptionsMenuProps {
  studySet: StudySet;
  isOpen: boolean;
  onClose: () => void;
  folders?: StudySetFolder[];
  onAssignFolder?: (setId: string, folderId: string | undefined) => void;
  onOpen: (setId: string, tab?: string) => void;
  onRename: (studySet: StudySet) => void;
  onDuplicate: (setId: string) => void;
  onDelete: (setId: string) => void;
  onShare: (studySet: StudySet) => void;
}

export function StudySetOptionsMenu({
  studySet,
  isOpen,
  onClose,
  folders = [],
  onAssignFolder,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
  onShare,
}: StudySetOptionsMenuProps) {
  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-30"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      />
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute right-0 top-9 z-40 w-48 rounded-2xl border border-slate-200 bg-white py-1.5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-in fade-in-0 zoom-in-95 duration-150"
      >
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpen(studySet.id);
          }}
          className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <BookOpen className="size-3.5 text-blue-500" />
          Open Workspace
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onRename(studySet);
          }}
          className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Edit2 className="size-3.5 text-slate-400" />
          Rename Set
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onDuplicate(studySet.id);
          }}
          className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Copy className="size-3.5 text-slate-400" />
          Duplicate
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onShare(studySet);
          }}
          className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Share2 className="size-3.5 text-slate-400" />
          Share Link
        </button>
        {folders.length > 0 && onAssignFolder && (
          <div className="my-1 border-t border-slate-100 dark:border-slate-800 pt-1">
            <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Folder className="size-2.5" /> Move to Folder
            </div>
            {folders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  onAssignFolder(studySet.id, studySet.folderId === f.id ? undefined : f.id);
                  onClose();
                }}
                className={cn(
                  "flex w-full items-center justify-between px-3.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer",
                  studySet.folderId === f.id
                    ? "font-bold text-blue-600 dark:text-blue-400"
                    : "text-slate-600 dark:text-slate-300",
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <span
                    className="size-2 rounded-full shrink-0"
                    style={{ backgroundColor: f.color }}
                  />
                  <span className="truncate">{f.name}</span>
                </span>
                {studySet.folderId === f.id && <span className="text-[10px]">✓</span>}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleArchiveStudySet(studySet.id);
            onClose();
          }}
          className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Archive className="size-3.5 text-amber-500" />
          {studySet.isArchived ? "Unarchive" : "Archive"}
        </button>
        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
        <button
          type="button"
          onClick={() => {
            onClose();
            onDelete(studySet.id);
          }}
          className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
        >
          <Trash2 className="size-3.5" />
          Delete Set
        </button>
      </div>
    </>
  );
}

interface StudySetCardProps {
  studySet: StudySet;
  folders?: StudySetFolder[];
  onAssignFolder?: (setId: string, folderId: string | undefined) => void;
  onOpen: (setId: string, tab?: string) => void;
  onRename: (studySet: StudySet) => void;
  onDuplicate: (setId: string) => void;
  onDelete: (setId: string) => void;
  onShare: (studySet: StudySet) => void;
}

export function StudySetCard({
  studySet,
  folders = [],
  onAssignFolder,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
  onShare,
}: StudySetCardProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isFav, setIsFav] = useState(studySet.isFavorite);

  React.useEffect(() => {
    setIsFav(studySet.isFavorite);
  }, [studySet.isFavorite]);

  const handleToggleFav = (e: React.MouseEvent) => {
    e.stopPropagation();
    const newFav = toggleFavoriteStudySet(studySet.id);
    setIsFav(newFav);
  };

  const theme = getDisciplineTheme(studySet);
  const assignedFolder = studySet.folderId
    ? folders.find((f) => f.id === studySet.folderId)
    : undefined;

  // Mastery calculations
  const totalCards = studySet.flashcards.length;
  const masteredCards = studySet.flashcards.filter((c) => c.mastery === "mastered").length;
  const familiarCards = studySet.flashcards.filter((c) => c.mastery === "familiar").length;
  const learningCards = studySet.flashcards.filter((c) => c.mastery === "learning").length;
  const unfamiliarCards = totalCards - masteredCards - familiarCards - learningCards;
  const overallScore = studySet.progress.overallPct;

  return (
    <div
      onClick={() => onOpen(studySet.id)}
      className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900/95 dark:hover:border-slate-700 cursor-pointer overflow-hidden"
    >
      {/* Top Discipline Accent Hairline */}
      <div
        className={cn(
          "absolute top-0 inset-x-0 h-1 bg-gradient-to-r opacity-90 group-hover:opacity-100 transition-opacity",
          theme.accentBar,
        )}
      />

      {/* ── Top Content & Header Meta ── */}
      <div>
        <div className="flex items-start justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span
              className={cn(
                "rounded-md border px-2 py-0.5 text-[10px] font-bold font-mono",
                theme.codeBadge,
              )}
            >
              {studySet.courseCode || studySet.subject}
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300 truncate max-w-[130px]">
              {studySet.subject}
            </span>
            {studySet.isSample && (
              <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300">
                Sample set
              </span>
            )}
            {assignedFolder && (
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-950 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                <span
                  className="size-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: assignedFolder.color }}
                />
                <span className="truncate max-w-[72px]">{assignedFolder.name}</span>
              </span>
            )}
            {studySet.isArchived && (
              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-400">
                Archived
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleFav}
              className={cn(
                "rounded-lg p-1.5 transition hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer",
                isFav
                  ? "text-amber-400 hover:text-amber-500"
                  : "text-slate-300 hover:text-slate-500 dark:text-slate-600",
              )}
              title={isFav ? "Remove from favorites" : "Add to favorites"}
            >
              <Star className={cn("size-4", isFav && "fill-amber-400")} />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsMenuOpen((prev) => !prev);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                title="Study set options"
              >
                <MoreVertical className="size-4" />
              </button>

              <StudySetOptionsMenu
                studySet={studySet}
                isOpen={isMenuOpen}
                onClose={() => setIsMenuOpen(false)}
                folders={folders}
                onAssignFolder={onAssignFolder}
                onOpen={onOpen}
                onRename={onRename}
                onDuplicate={onDuplicate}
                onDelete={onDelete}
                onShare={onShare}
              />
            </div>
          </div>
        </div>

        {/* Title & Description */}
        <h3 className="mt-3 font-serif text-[17px] font-bold text-slate-900 group-hover:text-blue-600 dark:text-white dark:group-hover:text-cyan-400 transition-colors line-clamp-2 leading-snug">
          {studySet.title}
        </h3>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
          {studySet.description}
        </p>

        {/* Source indicator */}
        <div className="mt-3 flex items-center gap-2 text-[11px] font-medium text-slate-400 dark:text-slate-500">
          <FileText className="size-3 text-slate-400" />
          <span>
            {studySet.sources.length} {studySet.sources.length === 1 ? "source" : "sources"}
          </span>
          {studySet.sources.length > 0 && (
            <>
              <span>•</span>
              <span className="font-mono text-[10px] uppercase">
                {studySet.sources
                  .map((s) => s.type)
                  .slice(0, 2)
                  .join(", ")}
              </span>
            </>
          )}
        </div>
      </div>

      {/* ── Mastery Bar & 3-Mode Quick Launch Dock ── */}
      <div className="mt-4 space-y-3.5 pt-3.5 border-t border-slate-100 dark:border-slate-800/80">
        {/* Mastery Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <span>Mastery</span>
              {totalCards > 0 && (
                <span className="font-normal text-slate-400">
                  ({masteredCards}/{totalCards} cards)
                </span>
              )}
            </span>
            <span
              className={cn(
                "font-mono font-bold tabular-nums",
                overallScore >= 80
                  ? "text-emerald-600 dark:text-emerald-400"
                  : overallScore > 0
                    ? "text-slate-800 dark:text-slate-200"
                    : "text-slate-400",
              )}
            >
              {overallScore}%
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 flex">
            {totalCards > 0 ? (
              <>
                <div
                  style={{ width: `${(masteredCards / totalCards) * 100}%` }}
                  className="bg-emerald-500"
                  title={`${masteredCards} Mastered`}
                />
                <div
                  style={{ width: `${(familiarCards / totalCards) * 100}%` }}
                  className="bg-blue-500"
                  title={`${familiarCards} Familiar`}
                />
                <div
                  style={{ width: `${(learningCards / totalCards) * 100}%` }}
                  className="bg-amber-400"
                  title={`${learningCards} Learning`}
                />
                <div
                  style={{ width: `${(unfamiliarCards / totalCards) * 100}%` }}
                  className="bg-slate-200 dark:bg-slate-700"
                  title={`${unfamiliarCards} Unfamiliar`}
                />
              </>
            ) : (
              <div style={{ width: `${overallScore}%` }} className="bg-blue-600 dark:bg-blue-500" />
            )}
          </div>
        </div>

        {/* 3-Mode 1-Click Launch Grid */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(studySet.id, "flashcards");
            }}
            className="flex items-center justify-between rounded-xl border border-amber-200/70 bg-amber-50/70 px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 hover:border-amber-300 dark:border-amber-900/50 dark:bg-amber-950/35 dark:text-amber-200 dark:hover:bg-amber-950/65 transition cursor-pointer group/btn"
            title="Launch 3D Flashcards active recall"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Brain className="size-3.5 text-amber-500 shrink-0 group-hover/btn:scale-110 transition-transform" />
              <span className="truncate">Cards</span>
            </span>
            <span className="font-mono text-[10px] text-amber-700 dark:text-amber-300 bg-amber-200/60 dark:bg-amber-900/60 rounded px-1">
              {totalCards}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(studySet.id, "quiz");
            }}
            className="flex items-center justify-between rounded-xl border border-purple-200/70 bg-purple-50/70 px-2.5 py-1.5 text-xs font-bold text-purple-900 hover:bg-purple-100 hover:border-purple-300 dark:border-purple-900/50 dark:bg-purple-950/35 dark:text-purple-200 dark:hover:bg-purple-950/65 transition cursor-pointer group/btn"
            title="Take timed AI practice quiz"
          >
            <span className="flex items-center gap-1.5 truncate">
              <HelpCircle className="size-3.5 text-purple-500 shrink-0 group-hover/btn:scale-110 transition-transform" />
              <span className="truncate">Quiz</span>
            </span>
            <span className="font-mono text-[10px] text-purple-700 dark:text-purple-300 bg-purple-200/60 dark:bg-purple-900/60 rounded px-1">
              {studySet.quizzes.length}Q
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(studySet.id, "notes");
            }}
            className="col-span-2 flex items-center justify-between rounded-xl border border-indigo-200/70 bg-indigo-50/70 px-2.5 py-1.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100 hover:border-indigo-300 dark:border-indigo-900/50 dark:bg-indigo-950/35 dark:text-indigo-200 dark:hover:bg-indigo-950/65 transition cursor-pointer group/btn"
            title="Read Harvard-grade summary notes"
          >
            <span className="flex items-center gap-1.5 truncate">
              <FileText className="size-3.5 text-indigo-500 shrink-0 group-hover/btn:scale-110 transition-transform" />
              <span className="truncate">Notes</span>
            </span>
            <span className="font-mono text-[10px] text-indigo-700 dark:text-indigo-300 bg-indigo-200/60 dark:bg-indigo-900/60 rounded px-1">
              Doc
            </span>
          </button>
        </div>

        {/* Footer: Timestamp & Workspace CTA */}
        <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
            <Clock className="size-3" />
            <span>{studyTimeLabel(studySet)}</span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(studySet.id);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:brightness-110 transition-all cursor-pointer",
              theme.ctaGradient,
            )}
          >
            <span>Open Set</span>
            <span className="transition-transform group-hover:translate-x-0.5">→</span>
          </button>
        </div>
      </div>
    </div>
  );
}
