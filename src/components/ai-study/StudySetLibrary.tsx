import {
  Archive,
  BookOpen,
  Brain,
  Check,
  CheckSquare,
  ChevronDown,
  Copy,
  Edit2,
  Eye,
  FileText,
  Folder,
  FolderPlus,
  HelpCircle,
  LayoutGrid,
  List,
  MoreHorizontal,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Star,
  Trash2,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  createStudySetFolder,
  deleteStudySet,
  duplicateStudySet,
  getStudySetFolders,
  getStudySets,
  resetToDefaultSeedStudySets,
  subscribeStudySets,
  toggleArchiveStudySet,
  updateStudySet,
  type StudySet,
  type StudySetFolder,
} from "@/lib/study-set-store";
import { cn } from "@/lib/utils";
import { CreateStudySetModal, type IngestionTab } from "./CreateStudySetModal";
import { LibraryInsights, SetStrip } from "./LibraryInsights";
import { getDisciplineTheme, StudySetCard, studyTimeLabel } from "./StudySetCard";

interface StudySetLibraryProps {
  onOpenStudySet: (setId: string, tab?: string) => void;
  onStartStudyingWithAi?: () => void;
  createModalTab?: IngestionTab;
  isCreateModalOpen?: boolean;
  onCloseCreateModal?: () => void;
  onOpenCreateWithTab?: (tab: IngestionTab) => void;
}

type FilterTab =
  | "all"
  | "natural_science"
  | "social_science"
  | "in_progress"
  | "mastered"
  | "favorites"
  | "archived";

type SortOption = "recent" | "mastery" | "cards" | "alphabetical";

const SORT_LABELS: Record<SortOption, string> = {
  recent: "Last viewed",
  mastery: "Highest mastery",
  cards: "Most flashcards",
  alphabetical: "Title (A-Z)",
};

const FOLDER_COLORS = [
  "#3B82F6", // Blue
  "#8B5CF6", // Violet
  "#10B981", // Emerald
  "#F59E0B", // Amber
  "#EF4444", // Rose
  "#06B6D4", // Cyan
];

export function StudySetLibrary({
  onOpenStudySet,
  createModalTab: externalCreateTab,
  isCreateModalOpen: externalIsCreateOpen,
  onCloseCreateModal: externalOnCloseCreate,
  onOpenCreateWithTab,
}: StudySetLibraryProps) {
  const [studySets, setStudySets] = useState<StudySet[]>(() => getStudySets());
  const [folders, setFolders] = useState<StudySetFolder[]>(() => getStudySetFolders());
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);

  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");
  const [sortOption, setSortOption] = useState<SortOption>("recent");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const toggleSelected = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const exitSelect = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  // Search & Sort UI state
  const [searchQuery, setSearchQuery] = useState("");
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);

  // Folder creator UI state
  const [isFolderCreatorOpen, setIsFolderCreatorOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderColor, setNewFolderColor] = useState(FOLDER_COLORS[0]);

  // Fallback internal create modal state when used standalone without page-level handler
  const [internalCreateOpen, setInternalCreateOpen] = useState(false);
  const [internalCreateTab, setInternalCreateTab] = useState<IngestionTab>("files");

  const isModalOpen = externalIsCreateOpen ?? internalCreateOpen;
  const activeCreateTab = externalCreateTab ?? internalCreateTab;

  const handleOpenCreate = (tab: IngestionTab = "files") => {
    if (onOpenCreateWithTab) {
      onOpenCreateWithTab(tab);
    } else {
      setInternalCreateTab(tab);
      setInternalCreateOpen(true);
    }
  };

  const handleCloseCreate = () => {
    if (externalOnCloseCreate) {
      externalOnCloseCreate();
    } else {
      setInternalCreateOpen(false);
    }
  };

  // Modals for rename and share
  const [renameTarget, setRenameTarget] = useState<StudySet | null>(null);
  const [renameText, setRenameText] = useState("");
  const [shareTarget, setShareTarget] = useState<StudySet | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  const reloadData = () => {
    setStudySets(getStudySets());
    setFolders(getStudySetFolders());
  };

  useEffect(() => {
    return subscribeStudySets(() => {
      reloadData();
    });
  }, []);

  const handleDuplicate = (id: string) => {
    duplicateStudySet(id);
    reloadData();
    toast.success("Study set duplicated successfully");
  };

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this study set?")) {
      deleteStudySet(id);
      reloadData();
      toast.success("Study set deleted");
    }
  };

  const handleRename = (set: StudySet) => {
    setRenameTarget(set);
    setRenameText(set.title);
  };

  const handleSaveRename = () => {
    if (!renameTarget || !renameText.trim()) return;
    updateStudySet(renameTarget.id, { title: renameText.trim() });
    reloadData();
    setRenameTarget(null);
    toast.success("Study set renamed");
  };

  const handleAssignFolder = (setId: string, folderId: string | undefined) => {
    updateStudySet(setId, { folderId });
    reloadData();
    const targetFolder = folders.find((f) => f.id === folderId);
    toast.success(targetFolder ? `Moved to "${targetFolder.name}"` : "Removed from folder");
  };

  const handleCreateFolder = () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const created = createStudySetFolder(trimmed, newFolderColor);
    reloadData();
    setSelectedFolderId(created.id);
    setNewFolderName("");
    setIsFolderCreatorOpen(false);
    toast.success(`Folder "${created.name}" created!`);
  };

  const handleShare = (set: StudySet) => {
    setShareTarget(set);
    setShareCopied(false);
  };

  const handleCopyShareLink = () => {
    if (!shareTarget) return;
    const url = `${window.location.origin}/ai-study?set=${shareTarget.id}`;
    navigator.clipboard.writeText(url);
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
    toast.success("Share link copied to clipboard");
  };

  const handleRestoreSeedSets = () => {
    resetToDefaultSeedStudySets();
    reloadData();
    toast.success("Restored Ethiopian University MoE Study Sets!");
  };

  // Filtered & Sorted study sets
  const filteredSets = useMemo(() => {
    let list = studySets;

    if (activeFilter === "favorites") {
      list = list.filter((s) => s.isFavorite && !s.isArchived);
    } else if (activeFilter === "natural_science") {
      const natKeywords = [
        "physics",
        "math",
        "biology",
        "chem",
        "computer",
        "cosc",
        "phys",
        "net",
        "eng",
        "data",
      ];
      list = list.filter((s) => {
        const text = `${s.subject} ${s.title} ${s.courseCode || ""}`.toLowerCase();
        return natKeywords.some((k) => text.includes(k)) && !s.isArchived;
      });
    } else if (activeFilter === "social_science") {
      const socKeywords = [
        "logic",
        "phil",
        "civic",
        "psych",
        "trend",
        "econ",
        "english",
        "enla",
        "cest",
      ];
      list = list.filter((s) => {
        const text = `${s.subject} ${s.title} ${s.courseCode || ""}`.toLowerCase();
        return socKeywords.some((k) => text.includes(k)) && !s.isArchived;
      });
    } else if (activeFilter === "in_progress") {
      list = list.filter(
        (s) => s.progress.overallPct > 0 && s.progress.overallPct < 80 && !s.isArchived,
      );
    } else if (activeFilter === "mastered") {
      list = list.filter((s) => s.progress.overallPct >= 80 && !s.isArchived);
    } else if (activeFilter === "archived") {
      list = list.filter((s) => s.isArchived);
    } else {
      list = list.filter((s) => !s.isArchived);
    }

    if (selectedFolderId) {
      list = list.filter((s) => s.folderId === selectedFolderId);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.subject.toLowerCase().includes(q) ||
          (s.courseCode && s.courseCode.toLowerCase().includes(q)) ||
          s.description.toLowerCase().includes(q) ||
          s.sources.some((src) => src.title.toLowerCase().includes(q)),
      );
    }

    return [...list].sort((a, b) => {
      if (sortOption === "recent") {
        return (
          new Date(b.lastStudiedAt || b.createdAt).getTime() -
          new Date(a.lastStudiedAt || a.createdAt).getTime()
        );
      }
      if (sortOption === "mastery") {
        return b.progress.overallPct - a.progress.overallPct;
      }
      if (sortOption === "cards") {
        return b.flashcards.length - a.flashcards.length;
      }
      if (sortOption === "alphabetical") {
        return a.title.localeCompare(b.title);
      }
      return 0;
    });
  }, [studySets, activeFilter, selectedFolderId, searchQuery, sortOption]);

  // Dynamic counts for filter chips
  const filterCounts = useMemo(() => {
    const unarchived = studySets.filter((s) => !s.isArchived);
    const natKeywords = [
      "physics",
      "math",
      "biology",
      "chem",
      "computer",
      "cosc",
      "phys",
      "net",
      "eng",
      "data",
    ];
    const socKeywords = [
      "logic",
      "phil",
      "civic",
      "psych",
      "trend",
      "econ",
      "english",
      "enla",
      "cest",
    ];
    return {
      all: unarchived.length,
      natural_science: unarchived.filter((s) => {
        const text = `${s.subject} ${s.title} ${s.courseCode || ""}`.toLowerCase();
        return natKeywords.some((k) => text.includes(k));
      }).length,
      social_science: unarchived.filter((s) => {
        const text = `${s.subject} ${s.title} ${s.courseCode || ""}`.toLowerCase();
        return socKeywords.some((k) => text.includes(k));
      }).length,
      in_progress: unarchived.filter((s) => s.progress.overallPct > 0 && s.progress.overallPct < 80)
        .length,
      mastered: unarchived.filter((s) => s.progress.overallPct >= 80).length,
      favorites: unarchived.filter((s) => s.isFavorite).length,
      archived: studySets.filter((s) => s.isArchived).length,
    };
  }, [studySets]);

  // Most recent unarchived set for Resume Studying spotlight banner
  const resumeSet = useMemo(() => {
    const unarchived = studySets.filter((s) => !s.isArchived);
    if (unarchived.length === 0) return null;
    return [...unarchived].sort(
      (a, b) =>
        new Date(b.lastStudiedAt || b.createdAt).getTime() -
        new Date(a.lastStudiedAt || a.createdAt).getTime(),
    )[0];
  }, [studySets]);

  const resumeTheme = resumeSet ? getDisciplineTheme(resumeSet) : null;
  const resumeDueCards = resumeSet
    ? resumeSet.flashcards.filter((c) => c.mastery === "unfamiliar" || c.mastery === "learning")
        .length
    : 0;

  const bulk = (fn: (id: string) => void, message: string) => {
    selectedIds.forEach(fn);
    setStudySets(getStudySets());
    toast.success(message);
    exitSelect();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <LibraryInsights sets={studySets} onOpen={onOpenStudySet} />

      {/* ── 1. RESUME STUDYING SPOTLIGHT CARD ── */}
      {resumeSet && resumeTheme && !searchQuery && activeFilter === "all" && !selectedFolderId && (
        <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div
            className={cn(
              "absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b",
              resumeTheme.accentBar,
            )}
          />
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pl-2">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  <Play className="size-2.5 fill-current" />{" "}
                  {resumeSet.isSample && !resumeSet.lastStudiedAt ? "Try a sample" : "Jump Back In"}
                </span>
                <span
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-[10px] font-mono font-bold",
                    resumeTheme.codeBadge,
                  )}
                >
                  {resumeSet.courseCode || resumeSet.subject}
                </span>
                <span className="text-[11px] text-slate-400">
                  {resumeSet.isSample && !resumeSet.lastStudiedAt
                    ? "Not studied yet"
                    : `Last active ${studyTimeLabel(resumeSet)}`}
                </span>
              </div>

              <h3
                onClick={() => onOpenStudySet(resumeSet.id)}
                className="font-serif text-lg sm:text-xl font-bold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-cyan-400 transition-colors truncate cursor-pointer"
              >
                {resumeSet.title}
              </h3>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                  {resumeSet.progress.overallPct}% Mastery
                </span>
                <span>•</span>
                <span>
                  {resumeDueCards > 0
                    ? `${resumeDueCards} cards due for active recall`
                    : `${resumeSet.flashcards.length} flashcards & ${resumeSet.quizzes.length} quizzes ready`}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onOpenStudySet(resumeSet.id, "flashcards")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200 transition cursor-pointer"
              >
                <Brain className="size-3.5 text-amber-500" />
                <span>Flashcards</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenStudySet(resumeSet.id, "quiz")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-900 hover:bg-purple-100 dark:border-purple-900/60 dark:bg-purple-950/50 dark:text-purple-200 transition cursor-pointer"
              >
                <HelpCircle className="size-3.5 text-purple-500" />
                <span>Practice Quiz</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenStudySet(resumeSet.id, "notes")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r px-4 py-2 text-xs font-bold text-white shadow-sm hover:brightness-110 transition cursor-pointer",
                  resumeTheme.ctaGradient,
                )}
              >
                <FileText className="size-3.5" />
                <span>Continue Study →</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 2. LIBRARY SECTION HEADER & INLINE ACTION TOOLBAR ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
        <div className="flex items-center gap-2.5">
          <span className="h-6 w-1.5 rounded-full bg-gradient-to-b from-blue-600 to-indigo-600 inline-block" />
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Academic Study Sets
          </h2>
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-mono font-bold text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70">
            {filteredSets.length}
          </span>
        </div>

        {/* Right Toolbar: Inline Search, Sort, View Toggle, Create */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Always-visible inline search input */}
          <div className="relative flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-slate-400" />
            <input
              id="ai-study-search"
              name="aiStudySearch"
              aria-label="Search study sets, codes, or sources"
              type="text"
              placeholder="Search sets, codes, sources..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 w-full sm:w-56 md:w-64 rounded-xl border border-slate-200/90 bg-white pl-8 pr-7 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-800 dark:bg-slate-900 dark:text-white shadow-2xs transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                title="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Sort Dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-label={`Sort study sets: ${SORT_LABELS[sortOption]}`}
              onClick={() => setIsSortMenuOpen((prev) => !prev)}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 transition cursor-pointer shadow-2xs"
            >
              <Eye className="size-3.5 text-slate-400" />
              <span className="hidden sm:inline">{SORT_LABELS[sortOption]}</span>
              <ChevronDown className="size-3 text-slate-400" />
            </button>

            {isSortMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsSortMenuOpen(false)} />
                <div className="absolute right-0 top-10 z-40 w-44 rounded-2xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900 animate-in fade-in-0 zoom-in-95 duration-100">
                  {(Object.keys(SORT_LABELS) as SortOption[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setSortOption(key);
                        setIsSortMenuOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between px-3.5 py-2 text-xs text-left cursor-pointer transition",
                        sortOption === key
                          ? "bg-slate-50 font-bold text-slate-900 dark:bg-slate-800 dark:text-white"
                          : "text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/60",
                      )}
                    >
                      <span>{SORT_LABELS[key]}</span>
                      {sortOption === key && <Check className="size-3.5 text-blue-600" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* View Mode Toggle: Grid & List */}
          <div className="flex h-9 items-center rounded-xl border border-slate-200/90 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={cn(
                "rounded-lg p-1.5 transition cursor-pointer",
                viewMode === "grid"
                  ? "bg-slate-900 text-white dark:bg-slate-700"
                  : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200",
              )}
              title="Grid View"
            >
              <LayoutGrid className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "rounded-lg p-1.5 transition cursor-pointer",
                viewMode === "list"
                  ? "bg-slate-900 text-white dark:bg-slate-700"
                  : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200",
              )}
              title="List View"
            >
              <List className="size-3.5" />
            </button>
          </div>

          {/* Primary Create Set CTA */}
          <Button
            type="button"
            size="sm"
            onClick={() => handleOpenCreate("files")}
            className="hidden sm:inline-flex bg-gradient-to-r from-brand-navy to-indigo-700 hover:brightness-110 text-white font-bold text-xs h-9 rounded-xl shadow-xs transition cursor-pointer"
          >
            <Plus className="size-3.5 mr-1 text-amber-300" />
            Create Set
          </Button>
        </div>
      </div>

      {/* ── 3. CATEGORY FILTER CHIPS & CUSTOM FOLDER ORGANIZER ── */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {[
            { id: "all", label: "All Sets", count: filterCounts.all },
            {
              id: "natural_science",
              label: "🔬 Natural Science",
              count: filterCounts.natural_science,
            },
            {
              id: "social_science",
              label: "📚 Social Science",
              count: filterCounts.social_science,
            },
            { id: "in_progress", label: "In Progress", count: filterCounts.in_progress },
            { id: "mastered", label: "Mastered", count: filterCounts.mastered },
            { id: "favorites", label: "Favorites", count: filterCounts.favorites },
            { id: "archived", label: "Archived", count: filterCounts.archived },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFilter(f.id as FilterTab)}
              className={cn(
                "flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer shrink-0",
                activeFilter === f.id
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-bold shadow-xs"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400",
              )}
            >
              <span>{f.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.2 text-[10px] font-mono font-bold",
                  activeFilter === f.id
                    ? "bg-white/20 text-white dark:bg-slate-900/20 dark:text-slate-900"
                    : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
                )}
              >
                {f.count}
              </span>
            </button>
          ))}

          <span className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />

          {folders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              onClick={() => setSelectedFolderId(selectedFolderId === folder.id ? null : folder.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer shrink-0 border",
                selectedFolderId === folder.id
                  ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 font-bold shadow-xs"
                  : "border-slate-200/80 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400",
              )}
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: folder.color }} />
              <span>{folder.name}</span>
            </button>
          ))}

          {/* "+ New Folder" Trigger */}
          <button
            type="button"
            onClick={() => setIsFolderCreatorOpen((prev) => !prev)}
            className={cn(
              "flex items-center gap-1 rounded-xl border border-dashed px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer shrink-0",
              isFolderCreatorOpen
                ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                : "border-slate-300 text-slate-500 hover:border-slate-400 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:text-slate-200",
            )}
            title="Create custom course folder"
          >
            <FolderPlus className="size-3.5" />
            <span>New Folder</span>
          </button>
        </div>

        {/* Inline Compact Folder Creator Bar */}
        {isFolderCreatorOpen && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-blue-200/80 bg-blue-50/50 p-3 dark:border-blue-900/50 dark:bg-blue-950/20 animate-in fade-in duration-150">
            <Folder className="size-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <input
              id="ai-study-new-folder"
              name="aiStudyNewFolder"
              aria-label="New folder name"
              type="text"
              placeholder="Folder name (e.g. Semester 2 Finals, Physics Labs)..."
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreateFolder();
                if (e.key === "Escape") setIsFolderCreatorOpen(false);
              }}
              autoFocus
              className="h-8 flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-1.5">
              {FOLDER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewFolderColor(c)}
                  className={cn(
                    "size-5 rounded-full transition-transform cursor-pointer",
                    newFolderColor === c
                      ? "scale-115 ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-slate-900"
                      : "opacity-75 hover:opacity-100",
                  )}
                  style={{ backgroundColor: c }}
                  title="Pick folder color"
                />
              ))}
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleCreateFolder}
              disabled={!newFolderName.trim()}
              className="h-8 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              Add Folder
            </Button>
            <button
              type="button"
              onClick={() => setIsFolderCreatorOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
            selectMode
              ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
              : "border-border bg-card text-muted-foreground hover:text-foreground",
          )}
        >
          <CheckSquare className="size-3.5" /> {selectMode ? "Done selecting" : "Select"}
        </button>
        {selectMode && (
          <button
            type="button"
            onClick={() =>
              setSelectedIds(
                selectedIds.size === filteredSets.length
                  ? new Set()
                  : new Set(filteredSets.map((x) => x.id)),
              )
            }
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            {selectedIds.size === filteredSets.length
              ? "Clear selection"
              : `Select all ${filteredSets.length}`}
          </button>
        )}
      </div>

      {selectMode && selectedIds.size > 0 && (
        <div
          role="toolbar"
          aria-label="Bulk actions"
          className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-2xl flex-wrap items-center gap-2 rounded-2xl border border-border bg-card/95 p-3 shadow-xl backdrop-blur md:bottom-6"
        >
          <span className="text-sm font-bold">{selectedIds.size} selected</span>
          <select
            aria-label="Move selected to folder"
            defaultValue=""
            onChange={(e) => {
              const v = e.target.value;
              if (!v) return;
              bulk((id) => updateStudySet(id, { folderId: v === "none" ? undefined : v }), "Moved");
              e.target.value = "";
            }}
            className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
          >
            <option value="" disabled>
              Move to folder…
            </option>
            <option value="none">No folder</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              bulk((id) => updateStudySet(id, { isFavorite: true }), "Added to favorites")
            }
          >
            <Star className="size-3.5" /> Favorite
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => bulk((id) => toggleArchiveStudySet(id), "Archive toggled")}
          >
            <Archive className="size-3.5" /> Archive
          </Button>
          <Button
            size="sm"
            variant="destructive"
            className="ml-auto"
            onClick={() => {
              if (!window.confirm(`Delete ${selectedIds.size} study set(s)? This can't be undone.`))
                return;
              bulk((id) => deleteStudySet(id), "Deleted");
            }}
          >
            <Trash2 className="size-3.5" /> Delete
          </Button>
        </div>
      )}

      {/* ── 4. STUDY SETS DISPLAY (GRID VS LIST) ── */}
      {filteredSets.length > 0 ? (
        viewMode === "grid" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredSets.map((set) => (
              <div key={set.id} className="relative">
                <StudySetCard
                  studySet={set}
                  folders={folders}
                  onAssignFolder={handleAssignFolder}
                  onOpen={(setId, tab) => onOpenStudySet(setId, tab)}
                  onRename={handleRename}
                  onDuplicate={handleDuplicate}
                  onDelete={handleDelete}
                  onShare={handleShare}
                />
                <SetStrip set={set} />
                {selectMode && (
                  <SelectOverlay
                    checked={selectedIds.has(set.id)}
                    onToggle={() => toggleSelected(set.id)}
                    title={set.title}
                  />
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSets.map((set) => (
              <div key={set.id} className="relative">
                <StudySetListRow
                  studySet={set}
                  folders={folders}
                  onAssignFolder={handleAssignFolder}
                  onOpen={(setId, tab) => onOpenStudySet(setId, tab)}
                  onRename={handleRename}
                  onDuplicate={handleDuplicate}
                  onDelete={handleDelete}
                  onShare={handleShare}
                />
                {selectMode && (
                  <SelectOverlay
                    checked={selectedIds.has(set.id)}
                    onToggle={() => toggleSelected(set.id)}
                    title={set.title}
                  />
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <BookOpen className="mx-auto size-12 text-slate-300 dark:text-slate-600" />
          <div className="space-y-1">
            <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-white">
              No Study Sets Found
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {searchQuery
                ? `No study sets matching "${searchQuery}". Try another keyword or clear filters.`
                : "No study sets in this filter view. Load the MoE Ethiopian Curriculum starter sets or create a new pack."}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setSearchQuery("");
                setActiveFilter("all");
                setSelectedFolderId(null);
              }}
              variant="outline"
              className="text-xs font-semibold rounded-xl"
            >
              Clear Filters
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleRestoreSeedSets}
              variant="outline"
              className="text-xs font-semibold rounded-xl"
            >
              <RotateCcw className="size-3.5 mr-1" />
              Restore Curriculum Sets
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => handleOpenCreate("files")}
              className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl dark:bg-white dark:text-slate-950"
            >
              <Plus className="size-3.5 mr-1 text-amber-400" />
              Create Study Set
            </Button>
          </div>
        </div>
      )}

      {/* Standalone fallback creation modal when parent doesn't supply one */}
      {!onOpenCreateWithTab && (
        <CreateStudySetModal
          isOpen={isModalOpen}
          initialTab={activeCreateTab}
          onClose={handleCloseCreate}
          onSuccess={(newSetId) => {
            reloadData();
            onOpenStudySet(newSetId);
          }}
        />
      )}

      {/* ── Rename Modal ── */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
              Rename Study Set
            </h3>
            <input
              id="ai-study-search"
              name="aiStudySearch"
              aria-label="Search study sets, codes, or sources"
              type="text"
              value={renameText}
              onChange={(e) => setRenameText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveRename();
              }}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setRenameTarget(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSaveRename}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Share Modal ── */}
      {shareTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
              Share Study Set
            </h3>
            <p className="text-xs text-slate-500">
              Anyone with this link can practice and review this study set:
            </p>
            <div className="flex items-center gap-2 rounded-xl bg-slate-100 p-2 dark:bg-slate-800 text-xs">
              <span className="flex-1 truncate text-slate-700 dark:text-slate-300 font-mono">
                {typeof window !== "undefined"
                  ? `${window.location.origin}/ai-study?set=${shareTarget.id}`
                  : ""}
              </span>
              <Button
                size="sm"
                onClick={handleCopyShareLink}
                className="shrink-0 bg-slate-900 text-white text-xs font-bold"
              >
                {shareCopied ? (
                  <>
                    <Check className="size-3.5 mr-1 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5 mr-1" /> Copy Link
                  </>
                )}
              </Button>
            </div>
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setShareTarget(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   StudySetListRow Component (Executive Modern List View)
───────────────────────────────────────────────────────────────────────────── */
interface StudySetListRowProps {
  studySet: StudySet;
  folders?: StudySetFolder[];
  onAssignFolder?: (setId: string, folderId: string | undefined) => void;
  onOpen: (setId: string, tab?: string) => void;
  onRename: (studySet: StudySet) => void;
  onDuplicate: (setId: string) => void;
  onDelete: (setId: string) => void;
  onShare: (studySet: StudySet) => void;
}

function StudySetListRow({
  studySet,
  folders = [],
  onAssignFolder,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
  onShare,
}: StudySetListRowProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const theme = getDisciplineTheme(studySet);
  const assignedFolder = studySet.folderId
    ? folders.find((f) => f.id === studySet.folderId)
    : undefined;

  const totalCards = studySet.flashcards.length;
  const masteredCards = studySet.flashcards.filter((c) => c.mastery === "mastered").length;
  const familiarCards = studySet.flashcards.filter((c) => c.mastery === "familiar").length;
  const learningCards = studySet.flashcards.filter((c) => c.mastery === "learning").length;
  const unfamiliarCards = totalCards - masteredCards - familiarCards - learningCards;
  const overallScore = studySet.progress.overallPct;

  return (
    <div
      onClick={() => onOpen(studySet.id)}
      className={cn(
        "group relative flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-l-4 border-slate-200/90 bg-white px-5 sm:px-6 py-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 cursor-pointer",
        theme.leftBorder,
      )}
    >
      {/* Left: Course Badge, Title & Progress Bar */}
      <div className="space-y-1.5 min-w-0 flex-1 max-w-lg">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={cn(
              "rounded-md border px-2 py-0.5 text-[10px] font-bold font-mono",
              theme.codeBadge,
            )}
          >
            {studySet.courseCode || studySet.subject}
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {studySet.subject}
          </span>
          {studySet.isSample && (
            <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300">
              Sample set
            </span>
          )}
          {assignedFolder && (
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: assignedFolder.color }}
              />
              <span>{assignedFolder.name}</span>
            </span>
          )}
          <span className="text-[11px] text-slate-400">• {studyTimeLabel(studySet)}</span>
        </div>

        <h3 className="font-serif text-base font-bold text-slate-900 group-hover:text-blue-600 dark:text-white dark:group-hover:text-cyan-400 transition-colors truncate">
          {studySet.title}
        </h3>

        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
            {overallScore}%
          </span>
          <div className="h-1.5 w-36 sm:w-48 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 flex">
            {totalCards > 0 ? (
              <>
                <div
                  style={{ width: `${(masteredCards / totalCards) * 100}%` }}
                  className="bg-emerald-500"
                />
                <div
                  style={{ width: `${(familiarCards / totalCards) * 100}%` }}
                  className="bg-blue-500"
                />
                <div
                  style={{ width: `${(learningCards / totalCards) * 100}%` }}
                  className="bg-amber-400"
                />
                <div
                  style={{ width: `${(unfamiliarCards / totalCards) * 100}%` }}
                  className="bg-slate-200 dark:bg-slate-700"
                />
              </>
            ) : (
              <div style={{ width: `${overallScore}%` }} className="bg-blue-600" />
            )}
          </div>
          {studySet.isFavorite && (
            <Star className="size-3.5 text-amber-400 fill-amber-400 shrink-0" />
          )}
        </div>
      </div>

      {/* Middle: Mastery Pills */}
      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-100 bg-rose-50/90 px-2 py-0.5 text-[11px] text-rose-700 dark:border-rose-950 dark:bg-rose-950/40 dark:text-rose-300 font-bold">
          <span>{unfamiliarCards}</span>
          <span className="font-medium opacity-80">New</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-100 bg-amber-50/90 px-2 py-0.5 text-[11px] text-amber-700 dark:border-amber-950 dark:bg-amber-950/40 dark:text-amber-300 font-bold">
          <span>{learningCards}</span>
          <span className="font-medium opacity-80">Learning</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-100 bg-emerald-50/90 px-2 py-0.5 text-[11px] text-emerald-700 dark:border-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-300 font-bold">
          <span>{masteredCards}</span>
          <span className="font-medium opacity-80">Mastered</span>
        </span>
      </div>

      {/* Right: 4-Mode Action Buttons + Menu */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen(studySet.id, "flashcards");
          }}
          className="flex h-8.5 items-center gap-1 rounded-xl border border-amber-200/80 bg-amber-50/80 px-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200 transition cursor-pointer"
        >
          <Brain className="size-3.5 text-amber-500" />
          <span className="hidden sm:inline">{totalCards}</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen(studySet.id, "quiz");
          }}
          className="flex h-8.5 items-center gap-1 rounded-xl border border-purple-200/80 bg-purple-50/80 px-2.5 text-xs font-bold text-purple-900 hover:bg-purple-100 dark:border-purple-900/50 dark:bg-purple-950/40 dark:text-purple-200 transition cursor-pointer"
        >
          <HelpCircle className="size-3.5 text-purple-500" />
          <span className="hidden sm:inline">Quiz</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen(studySet.id, "notes");
          }}
          className="flex h-8.5 items-center gap-1 rounded-xl border border-indigo-200/80 bg-indigo-50/80 px-2.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-200 transition cursor-pointer"
        >
          <FileText className="size-3.5 text-indigo-500" />
          <span className="hidden sm:inline">Notes</span>
        </button>

        <div className="relative">
          <button
            type="button"
            aria-label={`More options for ${studySet.title}`}
            title="More options"
            onClick={(e) => {
              e.stopPropagation();
              setIsMenuOpen((prev) => !prev);
            }}
            className="flex size-8.5 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
          >
            <MoreHorizontal className="size-4.5" />
          </button>

          {isMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsMenuOpen(false);
                }}
              />
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-10 z-40 w-48 rounded-2xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900 animate-in fade-in-0 zoom-in-95 duration-150"
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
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
                    setIsMenuOpen(false);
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
                    setIsMenuOpen(false);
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
                    setIsMenuOpen(false);
                    onShare(studySet);
                  }}
                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Share2 className="size-3.5 text-slate-400" />
                  Share Link
                </button>
                {folders.length > 0 && onAssignFolder && (
                  <div className="my-1 border-t border-slate-100 dark:border-slate-800 pt-1">
                    {folders.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          onAssignFolder(
                            studySet.id,
                            studySet.folderId === f.id ? undefined : f.id,
                          );
                          setIsMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: f.color }}
                          />
                          <span className="truncate">{f.name}</span>
                        </span>
                        {studySet.folderId === f.id && <Check className="size-3 text-blue-600" />}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleArchiveStudySet(studySet.id);
                    setIsMenuOpen(false);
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
                    setIsMenuOpen(false);
                    onDelete(studySet.id);
                  }}
                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                >
                  <Trash2 className="size-3.5" />
                  Delete Set
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SelectOverlay({
  checked,
  onToggle,
  title,
}: {
  checked: boolean;
  onToggle: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={checked}
      aria-label={`Select ${title}`}
      className={cn(
        "absolute inset-0 z-10 rounded-2xl border-2 transition",
        checked ? "border-blue-500 bg-blue-500/10" : "border-transparent hover:bg-blue-500/5",
      )}
    >
      <span
        className={cn(
          "absolute left-3 top-3 flex size-6 items-center justify-center rounded-md border-2 bg-white text-white shadow",
          checked ? "border-blue-600 bg-blue-600" : "border-slate-300",
        )}
      >
        {checked && <Check className="size-4" />}
      </span>
    </button>
  );
}
