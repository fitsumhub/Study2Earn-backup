/**
 * Mock Exams admin section (`?section=exams`).
 * Same layout as Exit Exams: a light hero with a live-progress ring, one attention banner,
 * course cards with covers, then a drill-in page with chapter cards for one course.
 *
 * URL params: `course` (open course), `status`, `q`, `sort`, `track`, `view`, `tab=models`.
 */
import { isBuiltInExam } from "@/lib/admin-exam-data";
import { csvCell } from "@/lib/csv";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CircleHelp,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileJson,
  FileSpreadsheet,
  FolderInput,
  FolderPlus,
  GraduationCap,
  Layers,
  LayoutGrid,
  LayoutList,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { AdminEmptyState } from "@/components/admin/admin-ui";
import {
  CmsErrorState,
  CmsTableSkeleton,
  useUrlParamState,
} from "@/components/admin/exams/cms-shell";
import {
  SafeShuffleDialog,
  SittingQualityDialog,
  type ExitSittingExportRow,
} from "@/components/admin/exams/exit-quality-dialogs";
import {
  MockCourseDialog,
  type MockCourseDialogMode,
  type MockCourseSubmitPayload,
} from "@/components/admin/exams/mock-course-dialog";
import { ModelExamsTab } from "@/components/admin/exams/model-exams-tab";
import { CourseCover } from "@/components/course-cover";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AdminDashboardState } from "@/hooks/use-admin-dashboard";
import {
  resolveEffectiveExamQuality,
  useAdminExamBankReports,
  type EffectiveExamQuality,
} from "@/hooks/use-admin-exam-banks";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useExamPassStats } from "@/hooks/use-exam-access";
import { usePlatformSession } from "@/hooks/use-platform-session";
import { useRewardsControl } from "@/hooks/use-rewards-control";
import type { AdminExam, AdminExamQuestion } from "@/lib/admin-types";
import { editedAgo } from "@/lib/admin-edited-ago";
import { errorMessage } from "@/lib/api/client";
import { ExamRewardsPanel } from "@/components/admin/exams/exam-rewards-panel";
import { examToForm } from "@/components/admin/forms/exam-form";
import { buildCustomCourses, isCustomCourseId, registerCustomCourses } from "@/lib/custom-courses";
import { getCourseById, type ExamCourse } from "@/lib/exam-data";
import { parseBlockedExams, summarizeBlockingReasons } from "@/lib/exam-quality";
import { getExamThumbnail } from "@/lib/exam-thumbnails";
import { type MergedMockCourse } from "@/lib/mock-courses";
import { useMockCoursesAdmin } from "@/lib/mock-courses-store";
import {
  canDiscard,
  discard,
  isExamPublishBlock,
  saveChanges,
  usePublishState,
} from "@/lib/publish-client";
import { type SliceId } from "@/lib/publish-keys";
import { calcExamPassXp } from "@/lib/rewards-control-store";
import { cn } from "@/lib/utils";

// ── Types & helpers ───────────────────────────────────────────────────────────

type ExamState = "live" | "ready" | "fix" | "archived";
type StatusFilter = "all" | "ready" | "fix" | "live" | "archived";
type CourseSort = "default" | "name" | "ready" | "live" | "recent";

type ExamRow = {
  exam: AdminExam;
  title: string;
  chapterNo: number | null;
  quality: EffectiveExamQuality;
  state: ExamState;
  /** Quality problem worth fixing; the XP cap note is handled by its own banner. */
  needsFix: boolean;
  fixReason: string;
};

type CourseGroup = {
  id: string;
  name: string;
  code: string;
  track: string;
  course?: MergedMockCourse;
  rows: ExamRow[];
  active: number;
  live: number;
  ready: number;
  fix: number;
  archivedCourse: boolean;
  /** Newest `updatedAt` (ms) of any chapter exam in the course; 0 when none has one. */
  lastEdited: number;
};

const MOCK_EXAM_SLICES: readonly SliceId[] = [
  "admin.exams",
  "mock-courses",
  "model-exams",
] as const;

type Confirm = {
  title: string;
  description: string;
  action: string;
  destructive?: boolean;
  run: () => void;
};

const TRACK_ORDER = ["Natural Science", "Social Science", "Common"];
const OTHER_COURSE_ID = "uncategorized";

const PRIMARY =
  "rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 font-semibold text-white hover:from-sky-700 hover:to-blue-700 cursor-pointer";
const NEUTRAL =
  "rounded-xl border-slate-200 bg-white font-semibold text-slate-700 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer";
const FIELD =
  "h-9 rounded-full border-slate-200 bg-white text-xs dark:border-slate-700 dark:bg-slate-900";
const ICON_BUTTON =
  "size-8 rounded-lg p-0 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer";
const READY_CHIP =
  "border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";
const FIX_CHIP =
  "border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
const LIVE_CHIP =
  "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300";
const MUTED_CHIP =
  "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function trackRank(track: string) {
  const i = TRACK_ORDER.indexOf(track);
  return i === -1 ? 99 : i;
}

function matchesStatus(row: ExamRow, filter: StatusFilter) {
  if (filter === "archived") return row.state === "archived";
  if (row.state === "archived") return false;
  if (filter === "all") return true;
  // A live exam can still need a fix, so it is listed under both.
  if (filter === "fix") return row.needsFix;
  return row.state === filter;
}

function toRow(
  exam: AdminExam,
  quality: EffectiveExamQuality,
  courseMap: ReadonlyMap<string, ExamCourse>,
): ExamRow {
  const { report } = quality;
  const contentWarnings = report.warnings.filter((w) => w.code !== "xp_above_server_max");
  const needsFix = !report.canPublish || contentWarnings.length > 0;
  const chapterIndex =
    courseMap.get(exam.courseId)?.chapters.findIndex((c) => c.id === exam.chapterId) ?? -1;
  return {
    exam,
    title: exam.chapterTitle || exam.title,
    chapterNo: chapterIndex >= 0 ? chapterIndex + 1 : null,
    quality,
    state: exam.archived ? "archived" : exam.published ? "live" : needsFix ? "fix" : "ready",
    needsFix,
    fixReason: !report.canPublish
      ? summarizeBlockingReasons(report).join("\n")
      : contentWarnings.map((w) => w.message).join("\n"),
  };
}

function toQualityExportRow(
  row: ExamRow,
  courseMap: ReadonlyMap<string, ExamCourse>,
): ExitSittingExportRow {
  const course =
    courseMap.get(row.exam.courseId) ??
    ({
      id: row.exam.courseId || OTHER_COURSE_ID,
      name: "Other exams",
      short: "OTHER",
      category: "Common",
      durationMinutes: row.exam.duration,
      questionsPerExam: row.exam.questions,
      chapters: [],
    } satisfies ExamCourse);
  const dist = row.quality.report.distribution;
  const hasAnswerSkew =
    Boolean(row.quality.report.cycle) ||
    row.quality.report.blocking.some(
      (i) => i.code === "answer_skew_block" || i.code === "answer_cycle_block",
    ) ||
    row.quality.report.warnings.some((w) => w.code === "answer_skew_warn") ||
    dist.topRatio >= 0.4;
  return {
    exam: row.exam,
    course,
    title: row.title,
    yearEc: null,
    report: row.quality.report,
    bankCount: row.quality.bankCount,
    bankSource: row.quality.source === "server" ? "server" : "custom",
    hasAnswerSkew,
  };
}

/** Exam settings only: questions and answer keys are never exported. */
function exportExams(
  rows: ExamRow[],
  format: "csv" | "json",
  courseMap: ReadonlyMap<string, ExamCourse>,
  filename = "mock-exams",
) {
  const records = rows.map(({ exam, title, state, quality }) => ({
    id: exam.id,
    course: courseMap.get(exam.courseId)?.name ?? exam.courseId,
    chapter: title,
    status: state,
    questionsDrawn: exam.questions,
    bankSize: quality.bankCount,
    minutes: exam.duration,
    passPercent: exam.passScore,
    xp: exam.xpReward,
  }));
  const cell = csvCell;
  const body =
    format === "json"
      ? JSON.stringify(records, null, 2)
      : [
          Object.keys(records[0] ?? {}).join(","),
          ...records.map((r) => Object.values(r).map(cell).join(",")),
        ].join("\n");
  const url = URL.createObjectURL(
    new Blob([format === "csv" ? `\uFEFF${body}` : body], {
      type: format === "csv" ? "text/csv;charset=utf-8" : "application/json",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── Small pieces ──────────────────────────────────────────────────────────────

function ProgressRing({ value }: { value: number }) {
  const radius = 25.5;
  const length = 2 * Math.PI * radius;
  return (
    <div className="relative size-14 shrink-0">
      <svg viewBox="0 0 56 56" className="size-14 -rotate-90" aria-hidden="true">
        <circle
          cx="28"
          cy="28"
          r={radius}
          strokeWidth="5"
          fill="none"
          stroke="currentColor"
          className="text-slate-200/90 dark:text-slate-700/80"
        />
        {value > 0 && (
          <circle
            cx="28"
            cy="28"
            r={radius}
            strokeWidth="5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeDasharray={length}
            strokeDashoffset={length * (1 - value / 100)}
            className="text-sky-600 transition-all duration-500 dark:text-sky-400"
          />
        )}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-bold tabular-nums text-slate-900 dark:text-white">
        {value}%
      </span>
    </div>
  );
}

function FilterPill({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer",
        active
          ? "border-sky-600 bg-sky-600 text-white shadow-2xs"
          : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white",
      )}
    >
      <span>{label}</span>
      <span className="font-mono text-xs tabular-nums opacity-85">{count}</span>
    </button>
  );
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el?.closest("input, textarea, select, [contenteditable='true']");
      const dialogOpen = document.querySelector("[role='dialog'], [role='alertdialog']");
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || typing || dialogOpen) return;
      e.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative w-full sm:w-56">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
      <Input
        ref={ref}
        aria-label={placeholder}
        placeholder={`${placeholder} (/)`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.preventDefault();
            onChange("");
          }
        }}
        className={cn(FIELD, "pl-9 pr-8")}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

function NoticeBanner({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-amber-200/90 bg-amber-50/75 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-amber-800/70 dark:bg-amber-950/30">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-100/90 text-amber-700 dark:border-amber-800/80 dark:bg-amber-900/50 dark:text-amber-300">
          {icon}
        </span>
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-bold leading-snug text-slate-900 dark:text-white">{title}</p>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-amber-200/80">
            {description}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-center">
        {children}
      </div>
    </div>
  );
}

function CoverArt({ group, tall }: { group: CourseGroup; tall?: boolean }) {
  return (
    <CourseCover
      courseId={group.id}
      name={group.name}
      coverUrl={group.course?.coverUrl}
      code={group.code}
      showCourseCode={false}
      className={cn("h-36 w-full rounded-none border-0", tall ? "sm:h-44" : "sm:h-40")}
    />
  );
}

function CountChips({ group, className }: { group: CourseGroup; className?: string }) {
  const chip = cn("rounded-full border px-2.5 py-0.5 text-xs font-semibold", className);
  if (group.active === 0) return <span className={cn(chip, MUTED_CHIP)}>No exams yet</span>;
  return (
    <>
      {group.live > 0 && <span className={cn(chip, LIVE_CHIP)}>{group.live} live</span>}
      {group.ready > 0 && <span className={cn(chip, READY_CHIP)}>{group.ready} ready</span>}
      {group.fix > 0 && <span className={cn(chip, FIX_CHIP)}>{group.fix} to fix</span>}
    </>
  );
}

function LiveBar({ group }: { group: CourseGroup }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-500 dark:text-slate-400">Live to students</span>
        <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
          {group.live}/{group.active}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-700/80">
        <div
          className="h-full rounded-full bg-sky-600 transition-all duration-300"
          style={{ width: `${percent(group.live, group.active)}%` }}
        />
      </div>
    </div>
  );
}

function ShortcutTile({
  icon,
  tone,
  title,
  description,
  onClick,
}: {
  icon: ReactNode;
  tone: string;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-all hover:border-sky-300 hover:shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700 cursor-pointer"
    >
      <span className="flex min-w-0 items-center gap-3">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl border",
            tone,
          )}
        >
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-bold text-slate-900 dark:text-white">{title}</span>
          <span className="block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {description}
          </span>
        </span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-600 dark:text-slate-600" />
    </button>
  );
}

// ── Section ───────────────────────────────────────────────────────────────────

export function ExamsSection({
  admin,
  mode: _mode = "mock",
}: {
  admin: AdminDashboardState;
  mode?: "mock" | "exit";
}) {
  const {
    exams: allExams,
    storeReady,
    setSection,
    openExamManager,
    duplicateExam,
    toggleExamPublished,
    archiveExam,
    restoreExam,
    normalizeExamsXp,
    setExamsXp,
    updateExam,
    addExamsBatch,
    bulkPatchExams,
    deleteExam,
    bulkPublishExams,
    bulkUnpublishExams,
    bulkArchiveExams,
    bulkRestoreExams,
    bulkDeleteExams,
  } = admin;

  const bankReports = useAdminExamBankReports();
  const checkingBanks = bankReports.isLoading && !bankReports.data;
  const { config: rewardsControl } = useRewardsControl();
  const { stats: passStats } = useExamPassStats();
  const { can } = usePlatformSession();
  const publishState = usePublishState();
  const { courses: mockCourses, upsertCourse, removeCourseConfig } = useMockCoursesAdmin();
  const maxXp = calcExamPassXp(100, rewardsControl);
  const livePassPercent = rewardsControl.examPassPercent;

  const dirtyMockSlices = useMemo(
    () => publishState.changed.filter((id) => MOCK_EXAM_SLICES.includes(id)),
    [publishState.changed],
  );
  const canPublishMock = can("settings.manage") || can("academics.manage");
  const [publishingInline, setPublishingInline] = useState(false);

  const inlineCustomCourses = useMemo<MergedMockCourse[]>(() => {
    const raw = buildCustomCourses(allExams, { includeArchived: true });
    return raw.map((c) => ({
      ...c,
      isCustom: true,
      isOverridden: false,
      removedChapters: [],
    }));
  }, [allExams]);

  const combinedCourses = useMemo<MergedMockCourse[]>(() => {
    const seen = new Set<string>();
    const list: MergedMockCourse[] = [];
    for (const c of [...mockCourses, ...inlineCustomCourses]) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      list.push(c);
    }
    return list;
  }, [mockCourses, inlineCustomCourses]);

  useEffect(() => {
    registerCustomCourses(inlineCustomCourses);
  }, [inlineCustomCourses]);

  const courseMap = useMemo(() => {
    const m = new Map<string, MergedMockCourse>();
    for (const c of combinedCourses) m.set(c.id, c);
    return m;
  }, [combinedCourses]);

  const [courseDialogOpen, setCourseDialogOpen] = useState(false);
  const [courseDialogMode, setCourseDialogMode] = useState<MockCourseDialogMode>("create");
  const [courseDialogTarget, setCourseDialogTarget] = useState<MergedMockCourse | null>(null);
  const [inspectRow, setInspectRow] = useState<ExitSittingExportRow | null>(null);
  const [shuffleTargets, setShuffleTargets] = useState<ExitSittingExportRow[] | null>(null);
  const [moveTargets, setMoveTargets] = useState<ExamRow[] | null>(null);
  const [moveCourseId, setMoveCourseId] = useState("");

  const [tab, setTab] = useUrlParamState("tab", "exams");
  const [openCourseId, setOpenCourseId] = useUrlParamState("course", "all");
  const [statusRaw, setStatus] = useUrlParamState("status", "all");
  const [search, setSearch] = useUrlParamState("q", "");
  const [sortRaw, setSort] = useUrlParamState("sort", "default");
  const [trackFilter, setTrackFilter] = useUrlParamState("track", "all");
  const [viewRaw, setView] = useUrlParamState("view", "cards");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const { debounced: query } = useDebouncedValue(search, 200, { immediateEmpty: true });
  const topRef = useRef<HTMLDivElement>(null);

  const isModels = tab === "models" || tab === "modelsn";
  const view = viewRaw === "list" ? "list" : "cards";
  const sort: CourseSort =
    sortRaw === "name" || sortRaw === "ready" || sortRaw === "live" || sortRaw === "recent"
      ? sortRaw
      : "default";
  // Older bookmarks used published / draft / attention.
  const status: StatusFilter =
    statusRaw === "published" || statusRaw === "live"
      ? "live"
      : statusRaw === "attention" || statusRaw === "fix"
        ? "fix"
        : statusRaw === "draft" || statusRaw === "ready"
          ? "ready"
          : statusRaw === "archived"
            ? "archived"
            : "all";

  const rows = useMemo(
    () =>
      allExams
        .filter((e) => getCourseById(e.courseId)?.level !== "exit")
        .map((e) => toRow(e, resolveEffectiveExamQuality(e, bankReports.data), courseMap)),
    [allExams, bankReports.data, courseMap],
  );

  const groups = useMemo<CourseGroup[]>(() => {
    const byCourse = new Map<string, ExamRow[]>();
    for (const row of rows) {
      const id = courseMap.has(row.exam.courseId) ? row.exam.courseId : OTHER_COURSE_ID;
      byCourse.set(id, [...(byCourse.get(id) ?? []), row]);
    }
    const build = (
      id: string,
      name: string,
      code: string,
      track: string,
      course?: MergedMockCourse,
    ): CourseGroup => {
      const list = [...(byCourse.get(id) ?? [])].sort(
        (a, b) => (a.chapterNo ?? 999) - (b.chapterNo ?? 999) || a.title.localeCompare(b.title),
      );
      const active = list.filter((r) => r.state !== "archived");
      return {
        id,
        name,
        code,
        track,
        course,
        rows: list,
        archivedCourse: course?.archived === true,
        lastEdited: list.reduce(
          (max, r) => Math.max(max, Date.parse(r.exam.updatedAt ?? "") || 0),
          0,
        ),
        active: active.length,
        live: active.filter((r) => r.state === "live").length,
        ready: active.filter((r) => r.state === "ready").length,
        fix: active.filter((r) => r.needsFix).length,
      };
    };
    const list = combinedCourses
      .map((c) =>
        build(c.id, c.name, c.courseCode ?? getExamThumbnail(c.id).courseCode, c.category, c),
      )
      .sort((a, b) => trackRank(a.track) - trackRank(b.track) || a.name.localeCompare(b.name));
    if (byCourse.has(OTHER_COURSE_ID)) {
      list.push(build(OTHER_COURSE_ID, "Other exams", "OTHER", "No course"));
    }
    return list;
  }, [rows, combinedCourses, courseMap]);

  const stats = useMemo(() => {
    const active = rows.filter((r) => r.state !== "archived");
    return {
      total: active.length,
      live: active.filter((r) => r.state === "live").length,
      ready: active.filter((r) => r.state === "ready").length,
      fix: active.filter((r) => r.needsFix).length,
      archived: rows.length - active.length,
      questions: active.reduce((sum, r) => sum + r.quality.bankCount, 0),
      overXpIds: active.filter((r) => r.exam.xpReward > maxXp).map((r) => r.exam.id),
    };
  }, [rows, maxXp]);

  const exitDrafts = useMemo(
    () =>
      allExams.filter(
        (e) => !e.published && !e.archived && getCourseById(e.courseId)?.level === "exit",
      ).length,
    [allExams],
  );

  const tokens = useMemo(() => query.trim().toLowerCase().split(/\s+/).filter(Boolean), [query]);
  const openGroup = groups.find((g) => g.id === openCourseId);

  const visibleGroups = useMemo(() => {
    const list = groups.filter((g) => {
      if (status === "archived") {
        if (!g.archivedCourse && g.rows.length === g.active) return false;
      } else if (g.archivedCourse) {
        return false;
      }
      if (trackFilter !== "all" && g.track !== trackFilter) return false;
      if (
        status !== "all" &&
        status !== "archived" &&
        !g.rows.some((r) => matchesStatus(r, status))
      ) {
        return false;
      }
      // Chapter titles and exam IDs count too, so a search finds the course that holds them.
      const text = [g.name, g.code, g.track, ...g.rows.flatMap((r) => [r.title, r.exam.id])]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => text.includes(t));
    });
    if (sort === "name") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "ready") return [...list].sort((a, b) => b.ready - a.ready);
    if (sort === "live") return [...list].sort((a, b) => b.live - a.live);
    if (sort === "recent") {
      return [...list].sort((a, b) => b.lastEdited - a.lastEdited || a.name.localeCompare(b.name));
    }
    return list;
  }, [groups, trackFilter, status, tokens, sort]);

  const visibleRows = useMemo(
    () =>
      (openGroup?.rows ?? []).filter((r) => {
        const text = `${r.title} ${r.exam.title} ${r.exam.id}`.toLowerCase();
        return matchesStatus(r, status) && tokens.every((t) => text.includes(t));
      }),
    [openGroup, status, tokens],
  );
  // Bulk actions only ever touch exams that are on screen.
  const selectedRows = visibleRows.filter((r) => selected.has(r.exam.id));
  const selectedIds = selectedRows.map((r) => r.exam.id);
  const allSelected = visibleRows.length > 0 && selectedRows.length === visibleRows.length;

  const hasFilters = search.trim() !== "" || status !== "all" || trackFilter !== "all";
  const clearFilters = () => {
    setSearch("");
    setStatus("all");
    setTrackFilter("all");
  };

  const openCourse = (id: string, nextStatus: StatusFilter = "all") => {
    setSelected(new Set());
    setSearch("");
    setStatus(nextStatus);
    setOpenCourseId(id);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: "start" }));
  };

  const openCourseDialog = (mode: MockCourseDialogMode, course?: MergedMockCourse) => {
    setCourseDialogMode(mode);
    setCourseDialogTarget(course ?? null);
    setCourseDialogOpen(true);
  };

  const handleSaveCourse = ({
    config,
    createStubExams,
    resetOverride,
  }: MockCourseSubmitPayload) => {
    if (resetOverride) {
      removeCourseConfig(config.id);
      toast.success(`Restored built-in defaults for ${config.name}`);
      return;
    }
    const isEditing = courseDialogMode === "edit";
    upsertCourse(config);
    if (createStubExams && config.chapters.length > 0) {
      const drafts = config.chapters
        .filter((ch) => !ch.removed)
        .map((ch) => ({
          title: `${config.short} — ${ch.title}`,
          subject: config.category,
          difficulty:
            config.durationMinutes >= 30
              ? "Advanced"
              : config.durationMinutes >= 20
                ? "Intermediate"
                : "Easy",
          duration: config.durationMinutes,
          questions: config.questionsPerExam,
          published: false,
          courseId: config.id,
          chapterId: ch.id,
          chapterTitle: ch.title,
          description: config.description || `Chapter mock exam for ${ch.title} (${config.name}).`,
          passScore: livePassPercent,
          xpReward: maxXp,
          etbReward: config.durationMinutes >= 30 ? 50 : 25,
          questionBank: [],
          attempts: 0,
        }));
      addExamsBatch(drafts, `Course created: ${config.name}`);
      toast.success(`Created "${config.name}" with ${plural(drafts.length, "draft exam")}`, {
        description: "Add questions, then press Save & Publish.",
      });
    } else {
      toast.success(
        isEditing ? `Updated course "${config.name}"` : `Created course "${config.name}"`,
        { description: "Press Save & Publish to make it live for students." },
      );
    }
  };

  const toggleCourseArchived = (group: CourseGroup) => {
    const course = group.course;
    if (!course) return;
    const archiving = !group.archivedCourse;
    setConfirm({
      title: archiving ? `Archive "${course.name}"?` : `Restore "${course.name}"?`,
      description: archiving
        ? "This hides the course from students on /exams and blocks new attempts after publishing. Existing exam records are preserved."
        : "This restores the course to active status. Publish to show it to students again.",
      action: archiving ? "Archive course" : "Restore course",
      run: () => {
        upsertCourse({
          id: course.id,
          name: course.name,
          short: course.short,
          ...(course.courseCode ? { courseCode: course.courseCode } : {}),
          category: course.category,
          durationMinutes: course.durationMinutes,
          questionsPerExam: course.questionsPerExam,
          ...(course.description ? { description: course.description } : {}),
          ...(course.coverUrl ? { coverUrl: course.coverUrl } : {}),
          chapters: [
            ...course.chapters.map((ch) => ({ id: ch.id, title: ch.title })),
            ...course.removedChapters.map((ch) => ({
              id: ch.id,
              title: ch.title,
              removed: true,
            })),
          ],
          ...(archiving ? { archived: true } : {}),
          ...(!course.isCustom ? { isBuiltInOverride: true } : {}),
        });
        toast.success(archiving ? `Archived "${course.name}"` : `Restored "${course.name}"`);
      },
    });
  };

  const askDeleteCourse = (group: CourseGroup) => {
    const course = group.course;
    if (!course || !course.isCustom) return;
    setConfirm({
      title: `Delete custom course "${course.name}"?`,
      description:
        group.rows.length > 0
          ? `Removes this course and its ${plural(group.rows.length, "exam")}. Use Archive instead to hide it safely.`
          : "Removes this custom course from your draft catalog.",
      action: "Delete course",
      destructive: true,
      run: () => {
        if (group.rows.length > 0) bulkDeleteExams(group.rows.map((r) => r.exam.id));
        removeCourseConfig(course.id);
        if (openCourseId === course.id) openCourse("all");
        toast.success(`Deleted course "${course.name}"`);
      },
    });
  };

  const askApplyDefaults = (group: CourseGroup) => {
    const course = group.course;
    if (!course) return;
    const draftIds = group.rows
      .filter((r) => r.state !== "live" && r.state !== "archived")
      .map((r) => r.exam.id);
    if (draftIds.length === 0) {
      toast.info("No draft exams in this course to update.");
      return;
    }
    setConfirm({
      title: `Apply ${course.name} defaults to ${plural(draftIds.length, "draft")}?`,
      description: `Sets duration to ${course.durationMinutes} min and draw size to ${course.questionsPerExam} Qs on all draft exams in this course. Live exams are not changed.`,
      action: "Apply defaults",
      run: () => {
        const updated = bulkPatchExams(
          draftIds,
          {
            duration: course.durationMinutes,
            questions: course.questionsPerExam,
            subject: course.category,
          },
          "Applied course defaults",
        );
        toast.success(`Updated ${plural(updated, "draft exam")}`);
      },
    });
  };

  const handlePublishInline = async () => {
    if (dirtyMockSlices.length === 0 || publishingInline) return;
    setPublishingInline(true);
    try {
      await saveChanges(dirtyMockSlices);
      toast.success("Mock Exams & Courses published live.");
    } catch (e) {
      if (isExamPublishBlock(e)) {
        const list = parseBlockedExams(e);
        toast.error("Some exams could not be published", {
          description:
            list.length > 0
              ? `${list.length} exam${list.length !== 1 ? "s" : ""} need fixes before publishing.`
              : errorMessage(e),
        });
      } else {
        toast.error("Could not publish changes", { description: errorMessage(e) });
      }
    } finally {
      setPublishingInline(false);
    }
  };

  const askDiscardInline = () => {
    if (!canDiscard()) {
      toast.info("Nothing synced to discard yet.");
      return;
    }
    setConfirm({
      title: "Discard unsaved Mock Exams changes?",
      description: "Reverts local browser drafts back to the last published version on the server.",
      action: "Discard drafts",
      destructive: true,
      run: () => {
        discard();
        toast.info("Discarded unsaved changes.");
      },
    });
  };

  const openMoveDialog = (targets: ExamRow[]) => {
    if (targets.length === 0) return;
    const candidate = mockCourses.find((c) => !c.archived && c.id !== targets[0].exam.courseId);
    setMoveCourseId(candidate?.id ?? mockCourses.find((c) => !c.archived)?.id ?? "");
    setMoveTargets(targets);
  };

  const confirmMoveExams = () => {
    if (!moveTargets || !moveCourseId) return;
    const dest = courseMap.get(moveCourseId);
    if (!dest) return;
    const ids = moveTargets.map((r) => r.exam.id);
    bulkPatchExams(
      ids,
      { courseId: dest.id, subject: dest.category },
      `Moved exams to ${dest.name}`,
    );
    toast.success(`Moved ${plural(ids.length, "exam")} to ${dest.name}`);
    setMoveTargets(null);
    setSelected(new Set());
  };

  const newExam = (group?: CourseGroup) => {
    const course = group?.course;
    if (!course) return openExamManager();
    const isInlineCustom = isCustomCourseId(course.id);
    openExamManager(undefined, {
      courseId: course.id,
      subject: course.category,
      duration: String(course.durationMinutes),
      questions: String(course.questionsPerExam),
      xpReward: String(maxXp),
      ...(isInlineCustom
        ? {
            customCourse: {
              name: course.name,
              ...(course.courseCode ? { code: course.courseCode } : {}),
              category: course.category,
            },
          }
        : {}),
    });
  };

  const askPublish = (group: CourseGroup) => {
    const ids = group.rows.filter((r) => r.state === "ready").map((r) => r.exam.id);
    setConfirm({
      title: `Publish ${plural(ids.length, "exam")} in ${group.name}?`,
      description: "Students will be able to take them. Exams that need a fix stay as drafts.",
      action: `Publish ${ids.length}`,
      run: () => bulkPublishExams(ids),
    });
  };
  const askUnpublish = (group: CourseGroup) => {
    const ids = group.rows.filter((r) => r.state === "live").map((r) => r.exam.id);
    setConfirm({
      title: `Move ${plural(ids.length, "live exam")} back to draft?`,
      description: `Students will no longer be able to start ${group.name} exams until you publish them again.`,
      action: "Move to draft",
      run: () => bulkUnpublishExams(ids),
    });
  };
  const askArchive = (group: CourseGroup) => {
    const ids = group.rows.filter((r) => r.state !== "archived").map((r) => r.exam.id);
    setConfirm({
      title: `Archive ${plural(ids.length, "exam")} in ${group.name}?`,
      description: "They are hidden from students but not deleted. You can restore them later.",
      action: "Archive",
      run: () => bulkArchiveExams(ids),
    });
  };
  const askDelete = (targets: ExamRow[]) => {
    const builtIn = targets.filter((r) => isBuiltInExam(r.exam, admin.exams)).length;
    setConfirm({
      title:
        targets.length === 1
          ? `Delete “${targets[0].title}”?`
          : `Delete ${plural(targets.length, "exam")}?`,
      description:
        builtIn === 0
          ? "This permanently removes the exam. Use Archive instead if you only want to hide it from students."
          : targets.length === 1
            ? "This is a built-in chapter exam, so it can't be removed for good. It will be archived: hidden from students, and you can restore it."
            : `${plural(builtIn, "exam")} of these are built in and will be archived (hidden from students) instead. The rest are removed permanently.`,
      action: "Delete",
      destructive: true,
      run: () =>
        targets.length === 1
          ? deleteExam(targets[0].exam.id)
          : bulkDeleteExams(targets.map((r) => r.exam.id)),
    });
  };
  const loading = !storeReady || checkingBanks;

  // ── Course menu, shared by the cards, the list and the course page ──
  const courseMenu = (group: CourseGroup, className: string) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          aria-label={`More actions for ${group.name}`}
          className={className}
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {group.course && (
          <DropdownMenuItem onClick={() => openCourseDialog("edit", group.course)}>
            <SlidersHorizontal className="mr-2 size-3.5" />
            Edit course &amp; chapters
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => newExam(group)}>
          <Plus className="mr-2 size-3.5" />
          Add exam
        </DropdownMenuItem>
        {group.course && (
          <DropdownMenuItem onClick={() => openCourseDialog("duplicate", group.course)}>
            <Copy className="mr-2 size-3.5" />
            Duplicate course
          </DropdownMenuItem>
        )}
        {group.course && !group.archivedCourse && (
          <DropdownMenuItem asChild>
            <a href={`/exams/${group.id}`} target="_blank" rel="noreferrer">
              <ExternalLink className="mr-2 size-3.5" />
              View as student
            </a>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {group.course && (
          <DropdownMenuItem
            disabled={
              group.rows.filter((r) => r.state !== "live" && r.state !== "archived").length === 0
            }
            onClick={() => askApplyDefaults(group)}
          >
            <SlidersHorizontal className="mr-2 size-3.5" />
            Apply defaults to drafts
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          disabled={group.active === 0}
          onClick={() =>
            setShuffleTargets(
              group.rows
                .filter((r) => r.state !== "archived")
                .map((r) => toQualityExportRow(r, courseMap)),
            )
          }
        >
          <Shuffle className="mr-2 size-3.5" />
          Safe shuffle answers
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={group.rows.length === 0}
          onClick={() => exportExams(group.rows, "csv", courseMap, `mock-exams-${group.id}`)}
        >
          <FileSpreadsheet className="mr-2 size-3.5 text-emerald-600" />
          Export course CSV
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={group.ready === 0} onClick={() => askPublish(group)}>
          <Send className="mr-2 size-3.5 text-emerald-600" />
          Publish ready ({group.ready})
        </DropdownMenuItem>
        <DropdownMenuItem disabled={group.live === 0} onClick={() => askUnpublish(group)}>
          <Undo2 className="mr-2 size-3.5" />
          Move live to draft ({group.live})
        </DropdownMenuItem>
        <DropdownMenuItem disabled={group.active === 0} onClick={() => askArchive(group)}>
          <Archive className="mr-2 size-3.5" />
          Archive all exams ({group.active})
        </DropdownMenuItem>
        {group.course && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => toggleCourseArchived(group)}>
              {group.archivedCourse ? (
                <>
                  <ArchiveRestore className="mr-2 size-3.5" />
                  Restore course
                </>
              ) : (
                <>
                  <Archive className="mr-2 size-3.5" />
                  Archive course
                </>
              )}
            </DropdownMenuItem>
            {!group.course.isCustom && group.course.isOverridden && (
              <DropdownMenuItem onClick={() => removeCourseConfig(group.course!.id)}>
                <RotateCcw className="mr-2 size-3.5" />
                Reset course defaults
              </DropdownMenuItem>
            )}
            {group.course.isCustom && (
              <DropdownMenuItem
                onClick={() => askDeleteCourse(group)}
                className="text-rose-600 focus:text-rose-600 dark:text-rose-400"
              >
                <Trash2 className="mr-2 size-3.5" />
                Delete course
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const statusPills = (counts: Record<StatusFilter, number>, allLabel: string, label: string) => (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {(
        [
          ["all", allLabel],
          ["ready", "Ready"],
          ["fix", "Needs a fix"],
          ["live", "Live"],
          ["archived", "Archived"],
        ] as const
      )
        .filter(([key]) => key !== "archived" || counts.archived > 0 || status === "archived")
        .map(([key, text]) => (
          <FilterPill
            key={key}
            label={text}
            count={counts[key]}
            active={status === key}
            onClick={() => setStatus(status === key ? "all" : key)}
          />
        ))}
    </div>
  );

  // ── Hero ──
  const hero = (
    <section className="rounded-3xl border border-sky-200/80 bg-gradient-to-br from-white via-sky-50/75 to-blue-100/55 p-4 shadow-xs sm:p-6 dark:border-slate-800 dark:from-[#0b1324] dark:via-[#0f1b33] dark:to-[#0c1c38]">
      <div className="flex flex-col gap-4 min-[1200px]:flex-row min-[1200px]:items-start min-[1200px]:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="font-serif text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Mock Exams
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Review each course&apos;s chapter exams, then publish them to students.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {dirtyMockSlices.length > 0 && canPublishMock && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={publishingInline}
                onClick={askDiscardInline}
                className={cn(NEUTRAL, "h-9 gap-1.5 px-3 text-xs")}
              >
                <Undo2 className="size-3.5" />
                Discard
              </Button>
              <Button
                size="sm"
                disabled={publishingInline}
                onClick={() => void handlePublishInline()}
                className="h-9 gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                {publishingInline ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Save className="size-3.5" />
                )}
                Save &amp; Publish ({dirtyMockSlices.length})
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => openCourseDialog("create")}
            className={cn(NEUTRAL, "h-9 gap-1.5 px-3.5 text-xs shadow-2xs")}
          >
            <FolderPlus className="size-3.5 text-sky-600 dark:text-sky-400" />
            Add course
          </Button>
          <Button
            size="sm"
            onClick={() => newExam(openGroup)}
            className={cn(PRIMARY, "h-9 gap-1.5 px-3.5 text-xs")}
          >
            <Plus className="size-3.5" />
            New exam
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setTab(isModels ? "exams" : "models")}
            className="h-9 gap-1.5 rounded-xl border-sky-200/90 bg-white px-3.5 text-xs font-semibold text-sky-700 shadow-2xs hover:bg-sky-50 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            {isModels ? <ClipboardList className="size-3.5" /> : <Layers className="size-3.5" />}
            {isModels ? "Chapter exams" : "Model exams"}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                aria-label="More Mock Exams actions"
                className={cn(NEUTRAL, "h-9 gap-1.5 px-3 text-xs shadow-2xs")}
              >
                <MoreHorizontal className="size-4" />
                More
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem asChild>
                <a href="/exams" target="_blank" rel="noreferrer">
                  <ExternalLink className="mr-2 size-3.5" />
                  View as student
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={loading || rows.length === 0}
                onClick={() => exportExams(rows, "csv", courseMap)}
              >
                <FileSpreadsheet className="mr-2 size-3.5 text-emerald-600" />
                Export CSV ({rows.length})
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={loading || rows.length === 0}
                onClick={() => exportExams(rows, "json", courseMap)}
              >
                <FileJson className="mr-2 size-3.5 text-sky-600" />
                Export JSON ({rows.length})
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white/95 px-4 py-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex min-w-0 items-center gap-3.5">
          <ProgressRing value={percent(stats.live, stats.total)} />
          <div className="min-w-0">
            <p className="text-sm font-bold tabular-nums text-slate-900 sm:text-base dark:text-white">
              {stats.live} of {plural(stats.total, "exam")} live
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {loading ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="size-3 animate-spin" />
                  Checking question banks…
                </span>
              ) : (
                <>
                  {stats.ready} ready to publish
                  {stats.fix > 0 && `, ${stats.fix} need a fix`}
                </>
              )}
            </p>
          </div>
        </div>
        <p className="shrink-0 text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
          {groups.filter((g) => g.active > 0).length} courses
          {!loading && ` · ${stats.questions.toLocaleString()} questions`}
        </p>
      </div>
    </section>
  );

  // Drafts that cannot publish yet, newest edits first, so the fix work is one click away.
  const fixQueueRows = rows
    .filter((r) => r.state === "fix")
    .sort(
      (a, b) =>
        (Date.parse(b.exam.updatedAt ?? "") || 0) - (Date.parse(a.exam.updatedAt ?? "") || 0) ||
        a.title.localeCompare(b.title),
    );
  const fixQueue = !openGroup && fixQueueRows.length > 0 && (
    <section
      aria-label="Drafts to fix"
      className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900 dark:bg-amber-950/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900 dark:text-white">Drafts to fix</p>
          <p className="text-xs text-muted-foreground">
            {plural(fixQueueRows.length, "draft")} can&apos;t publish until the problems below are
            fixed. Newest edits first.
          </p>
        </div>
        {fixQueueRows.length > 6 && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setStatus("fix")}
            className={cn(NEUTRAL, "h-8 px-3 text-xs")}
          >
            Show all {fixQueueRows.length}
          </Button>
        )}
      </div>
      <ul className="mt-3 divide-y divide-amber-200/70 dark:divide-amber-900/60">
        {fixQueueRows.slice(0, 6).map((row) => {
          const edited = editedAgo(row.exam.updatedAt);
          return (
            <li key={row.exam.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {row.title}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {courseMap.get(row.exam.courseId)?.name ?? "Other exams"}
                  {" · "}
                  {row.fixReason.split("\n")[0] || "Needs a check"}
                  {edited ? ` · ${edited}` : ""}
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => openExamManager(row.exam, undefined, "questions")}
                className={cn(PRIMARY, "h-8 shrink-0 px-3 text-xs")}
              >
                Fix
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );

  const notices = !loading && (
    <>
      {!openGroup && (
        <ExamRewardsPanel
          noun="mock exams"
          exams={allExams.filter((e) => getCourseById(e.courseId)?.level !== "exit")}
          maxXp={maxXp}
          onSetXp={setExamsXp}
          onCapXp={(ids) => void normalizeExamsXp(ids)}
        />
      )}
      {fixQueue}
      {bankReports.isError && (
        <CmsErrorState
          title="Could not load the question bank checks"
          message="Counts and statuses may be out of date until the checks load."
          onRetry={() => void bankReports.refetch()}
        />
      )}
      {!openGroup && stats.fix > 0 && status !== "fix" && (
        <NoticeBanner
          icon={<AlertTriangle className="size-4" />}
          title={`${plural(stats.fix, "exam")} need${stats.fix === 1 ? "s" : ""} a fix`}
          description="Their question banks have problems. Check them before students take them."
        >
          <Button
            size="sm"
            onClick={() => setStatus("fix")}
            className="h-9 rounded-full bg-amber-600 px-4 text-xs font-semibold text-white shadow-2xs hover:bg-amber-700 cursor-pointer"
          >
            Show courses
          </Button>
        </NoticeBanner>
      )}
    </>
  );

  const emptyState = (
    <AdminEmptyState
      icon={ClipboardList}
      title="Nothing matches"
      description="Try another search or filter."
      action={
        <Button size="sm" variant="outline" onClick={clearFilters}>
          Clear filters
        </Button>
      }
    />
  );

  // ── All courses ──
  const coursesView = (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        {statusPills(
          {
            all: groups.filter((g) => !g.archivedCourse).length,
            ready: groups.filter((g) => !g.archivedCourse && g.ready > 0).length,
            fix: groups.filter((g) => !g.archivedCourse && g.fix > 0).length,
            live: groups.filter((g) => !g.archivedCourse && g.live > 0).length,
            archived: groups.filter((g) => g.archivedCourse || g.rows.length > g.active).length,
          },
          "All courses",
          "Filter courses by exam status",
        )}
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Search courses" />
          <Select value={trackFilter} onValueChange={setTrackFilter}>
            <SelectTrigger aria-label="Filter by stream" className={cn(FIELD, "w-[136px]")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All streams</SelectItem>
              {TRACK_ORDER.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger aria-label="Sort courses" className={cn(FIELD, "w-[132px]")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Default order</SelectItem>
              <SelectItem value="name">Name A–Z</SelectItem>
              <SelectItem value="ready">Most ready</SelectItem>
              <SelectItem value="live">Most live</SelectItem>
              <SelectItem value="recent">Recently edited</SelectItem>
            </SelectContent>
          </Select>
          <div className="inline-flex h-9 shrink-0 items-center rounded-full border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            {(
              [
                ["cards", "Card grid view", LayoutGrid],
                ["list", "Compact list view", LayoutList],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                aria-label={label}
                aria-pressed={view === key}
                onClick={() => setView(key)}
                className={cn(
                  "grid size-8 place-items-center rounded-full transition cursor-pointer",
                  view === key
                    ? "bg-sky-600 text-white"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
                )}
              >
                <Icon className="size-3.5" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {visibleGroups.length === 0 ? (
        emptyState
      ) : view === "cards" ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleGroups.map((group) => (
            <article
              key={group.id}
              className="group flex min-w-0 flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xs transition-all duration-300 hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-lg dark:border-slate-800/90 dark:bg-slate-900/90 dark:hover:border-slate-700"
            >
              <div
                aria-hidden="true"
                onClick={() => openCourse(group.id, status)}
                className="relative w-full overflow-hidden cursor-pointer"
              >
                <CoverArt group={group} />
                <span className="absolute right-3 top-3 z-10 rounded-lg border border-white/20 bg-black/65 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-white backdrop-blur-md">
                  {group.code}
                </span>
                <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-2 p-3.5">
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-900 shadow-xs">
                    {group.track}
                  </span>
                  <span className="rounded-full bg-black/70 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-white backdrop-blur-md">
                    {plural(group.active, "exam")}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <h3 className="font-serif text-lg font-bold leading-snug text-slate-900 dark:text-white">
                  <button
                    type="button"
                    onClick={() => openCourse(group.id, status)}
                    className="text-left transition-colors group-hover:text-sky-600 dark:group-hover:text-sky-400 cursor-pointer"
                  >
                    {group.name}
                  </button>
                </h3>
                <div className="mt-2.5 flex min-h-[1.5rem] flex-wrap items-center gap-1.5">
                  {group.course?.isCustom && (
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                      Custom
                    </span>
                  )}
                  {group.course?.isOverridden && !group.archivedCourse && (
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      Edited
                    </span>
                  )}
                  {group.archivedCourse && (
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                        MUTED_CHIP,
                      )}
                    >
                      Archived
                    </span>
                  )}
                  <CountChips group={group} />
                  {passStats?.courses[group.id]?.passRate !== null &&
                    passStats?.courses[group.id]?.passRate !== undefined && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <BarChart3 className="size-3" />
                        {passStats.courses[group.id].passRate}% pass (
                        {passStats.courses[group.id].students})
                      </span>
                    )}
                </div>
                <div className="mt-auto pt-4">
                  <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                    <LiveBar group={group} />
                  </div>
                  <div className="mt-4 flex items-center gap-2">
                    <Button
                      onClick={() =>
                        group.rows.length > 0 ? openCourse(group.id, status) : newExam(group)
                      }
                      className={cn(PRIMARY, "h-10 flex-1 text-xs font-bold shadow-xs")}
                    >
                      {group.rows.length > 0 ? "Review exams" : "Add first exam"}
                    </Button>
                    {courseMenu(group, cn(NEUTRAL, "size-10 shrink-0 p-0"))}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/90">
          {visibleGroups.map((group) => (
            <div
              key={group.id}
              className="flex flex-col gap-3 px-4 py-3 transition hover:bg-sky-50/50 sm:flex-row sm:items-center sm:px-5 dark:hover:bg-slate-800/40"
            >
              <button
                type="button"
                onClick={() => openCourse(group.id, status)}
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <span className="block text-sm font-bold text-slate-900 hover:text-sky-600 dark:text-white dark:hover:text-sky-400">
                  {group.name}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono">{group.code}</span> · {group.track} ·{" "}
                  {plural(group.active, "exam")}
                </span>
              </button>
              <div className="flex flex-wrap items-center gap-1.5">
                <CountChips group={group} />
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 sm:w-40 sm:flex-none">
                  <LiveBar group={group} />
                </div>
                {courseMenu(group, cn(NEUTRAL, "size-9 shrink-0 p-0"))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 pt-1 sm:grid-cols-2">
        <ShortcutTile
          icon={<Layers className="size-4.5" />}
          tone={LIVE_CHIP}
          title="Model exams"
          description="Full-length practice papers built from these question banks"
          onClick={() => setTab("models")}
        />
        <ShortcutTile
          icon={<GraduationCap className="size-4.5" />}
          tone="border-indigo-200/80 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
          title="Exit exams"
          description={`${plural(exitDrafts, "draft sitting")} waiting for review`}
          onClick={() => setSection("exitExams")}
        />
      </div>
    </div>
  );

  // ── One chapter exam ──
  const examCard = (row: ExamRow) => {
    const { exam, state, needsFix, quality } = row;
    const isSelected = selected.has(exam.id);
    const blocked = !quality.report.canPublish;
    return (
      <article
        key={exam.id}
        className={cn(
          "flex min-w-0 flex-col justify-between gap-4 rounded-2xl border bg-white p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-5 dark:bg-slate-900/90",
          needsFix && state !== "archived"
            ? "border-amber-300/90 dark:border-amber-700/70"
            : "border-slate-200/90 dark:border-slate-800",
          isSelected && "border-sky-500 ring-1 ring-sky-500 dark:border-sky-400",
        )}
      >
        <div className="flex min-w-0 items-start gap-3">
          <Checkbox
            checked={isSelected}
            onCheckedChange={() =>
              setSelected((prev) => {
                const next = new Set(prev);
                if (!next.delete(exam.id)) next.add(exam.id);
                return next;
              })
            }
            aria-label={`Select ${row.title}`}
            className="mt-1"
          />
          <div
            className={cn(
              "flex h-12 w-14 shrink-0 flex-col items-center justify-center rounded-xl border font-bold leading-none",
              state === "live"
                ? LIVE_CHIP
                : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200",
            )}
          >
            <span className="text-xs opacity-75">Ch.</span>
            <span className="mt-0.5 font-mono text-sm font-black">{row.chapterNo ?? "–"}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {editedAgo(exam.updatedAt) && (
                <span className="text-xs text-muted-foreground">{editedAgo(exam.updatedAt)}</span>
              )}
              {state === "live" && (
                <span
                  className={cn("rounded-full border px-2 py-0.5 text-xs font-bold", LIVE_CHIP)}
                >
                  Live
                </span>
              )}
              {state === "ready" && (
                <span
                  className={cn("rounded-full border px-2 py-0.5 text-xs font-bold", READY_CHIP)}
                >
                  Ready to publish
                </span>
              )}
              {state === "archived" && (
                <span
                  className={cn("rounded-full border px-2 py-0.5 text-xs font-bold", MUTED_CHIP)}
                >
                  Archived
                </span>
              )}
              {needsFix && state !== "archived" && (
                <button
                  type="button"
                  title={row.fixReason}
                  onClick={() => openExamManager(exam, undefined, "questions")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/60 cursor-pointer",
                    FIX_CHIP,
                  )}
                >
                  <AlertTriangle className="size-2.5" />
                  {blocked ? "Can’t publish yet" : "Needs a fix"}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => openExamManager(exam)}
              className="mt-1 block max-w-full text-left font-serif text-base font-bold leading-snug text-slate-900 transition-colors hover:text-blue-600 dark:text-white dark:hover:text-sky-400 cursor-pointer"
            >
              {row.title}
            </button>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
              <span>
                {exam.questions} Qs · {exam.duration}m
              </span>
              <span className="font-semibold text-sky-700 dark:text-sky-300">
                {quality.bankCount} in bank
              </span>
              <span>Pass {livePassPercent}%</span>
              <span>up to {maxXp} XP</span>
              {passStats?.chapters[`${exam.courseId}:${exam.chapterId}`]?.passRate !== null &&
                passStats?.chapters[`${exam.courseId}:${exam.chapterId}`]?.passRate !==
                  undefined && (
                  <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                    <BarChart3 className="size-3" />
                    {passStats.chapters[`${exam.courseId}:${exam.chapterId}`].passRate}% pass (
                    {passStats.chapters[`${exam.courseId}:${exam.chapterId}`].students})
                  </span>
                )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex items-center gap-1">
            <span className="mr-1 font-mono text-xs font-medium text-slate-400">{exam.id}</span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Preview ${row.title}`}
              onClick={() => openExamManager(exam, undefined, "preview")}
              className={ICON_BUTTON}
            >
              <Eye className="size-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Edit ${row.title}`}
              onClick={() => openExamManager(exam)}
              className={ICON_BUTTON}
            >
              <Pencil className="size-3.5" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`More actions for ${row.title}`}
                  className={ICON_BUTTON}
                >
                  <MoreHorizontal className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48">
                <DropdownMenuItem onClick={() => setInspectRow(toQualityExportRow(row, courseMap))}>
                  <ShieldCheck className="mr-2 size-3.5" />
                  Quality check
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setShuffleTargets([toQualityExportRow(row, courseMap)])}
                >
                  <Shuffle className="mr-2 size-3.5" />
                  Safe shuffle answers
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openMoveDialog([row])}>
                  <FolderInput className="mr-2 size-3.5" />
                  Move to course…
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => duplicateExam(exam.id)}>
                  <Copy className="mr-2 size-3.5" />
                  Duplicate
                </DropdownMenuItem>
                {state !== "archived" && (
                  <DropdownMenuItem onClick={() => archiveExam(exam.id)}>
                    <Archive className="mr-2 size-3.5" />
                    Archive
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => askDelete([row])}
                  className="text-rose-600 focus:text-rose-600 dark:text-rose-400"
                >
                  <Trash2 className="mr-2 size-3.5" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {needsFix && state !== "archived" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => openExamManager(exam, undefined, "questions")}
                className="h-8 rounded-xl border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
              >
                Fix questions
              </Button>
            )}
            {state === "archived" ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => restoreExam(exam.id)}
                className={cn(NEUTRAL, "h-8 gap-1.5 px-3 text-xs")}
              >
                <ArchiveRestore className="size-3" />
                Restore
              </Button>
            ) : state === "live" ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => toggleExamPublished(exam.id)}
                className={cn(NEUTRAL, "h-8 px-3 text-xs")}
              >
                Move to draft
              </Button>
            ) : (
              <Button
                size="sm"
                disabled={blocked || needsFix}
                title={
                  blocked || needsFix
                    ? row.fixReason.split("\n")[0] || "Fix quality issues before publishing"
                    : undefined
                }
                onClick={() => toggleExamPublished(exam.id)}
                className={cn(
                  "h-8 gap-1.5 px-4 text-xs font-bold shadow-2xs",
                  blocked || needsFix
                    ? "rounded-xl bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400 cursor-not-allowed"
                    : PRIMARY,
                )}
              >
                <Send className="size-3" />
                Publish
              </Button>
            )}
          </div>
        </div>
      </article>
    );
  };

  const runBulk = (action: (ids: string[]) => unknown) => {
    action(selectedIds);
    setSelected(new Set());
  };

  // ── One course ──
  const courseView = (group: CourseGroup) => (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => openCourse("all")}
            className={cn(NEUTRAL, "h-9 shrink-0 gap-1.5 px-3 text-xs")}
          >
            <ArrowLeft className="size-3.5" />
            All courses
          </Button>
          <Select value={group.id} onValueChange={(id) => openCourse(id)}>
            <SelectTrigger
              aria-label="Switch course"
              className={cn(FIELD, "min-w-0 flex-1 sm:w-64 sm:flex-none")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {groups.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {group.course && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => openCourseDialog("edit", group.course)}
              className={cn(NEUTRAL, "h-9 gap-1.5 px-3 text-xs")}
            >
              <SlidersHorizontal className="size-3.5 opacity-70" />
              Edit course
            </Button>
          )}
          {group.course && !group.archivedCourse && (
            <Button
              asChild
              size="sm"
              variant="outline"
              className={cn(NEUTRAL, "h-9 gap-1.5 px-3 text-xs")}
            >
              <a href={`/exams/${group.id}`} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5 opacity-70" />
                Student page
              </a>
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => newExam(group)}
            className={cn(PRIMARY, "h-9 gap-1.5 px-3.5 text-xs")}
          >
            <Plus className="size-3.5" />
            Add exam
          </Button>
          {courseMenu(group, cn(NEUTRAL, "size-9 p-0"))}
        </div>
      </div>

      <header className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="relative w-full overflow-hidden">
          <CoverArt group={group} tall />
          <span className="absolute right-3 top-3 z-10 rounded-lg border border-white/20 bg-black/65 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-white backdrop-blur-md">
            {group.code}
          </span>
          <div className="absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center gap-2 p-4 sm:p-5">
            <span className="rounded-full bg-white px-3 py-0.5 text-xs font-bold text-slate-900 shadow-xs">
              {group.track}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/65 px-3 py-0.5 text-xs font-semibold text-white backdrop-blur-md">
              <ClipboardList className="size-3" />
              {plural(group.active, "exam")}
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0 space-y-3">
            <h2 className="font-serif text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {group.name}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {group.course && (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/70 bg-sky-50/80 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Clock className="size-3.5 text-sky-600 dark:text-sky-400" />
                    {group.course.durationMinutes} min / exam
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/70 bg-sky-50/80 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <CircleHelp className="size-3.5 text-blue-600 dark:text-blue-400" />
                    {group.course.questionsPerExam} Qs drawn
                  </span>
                </>
              )}
              <CountChips group={group} className="rounded-xl py-1 font-bold" />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <ProgressRing value={percent(group.live, group.active)} />
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Live to students
              </p>
              <p className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                {group.live} / {group.active}
              </p>
              {group.ready > 0 && (
                <button
                  type="button"
                  onClick={() => askPublish(group)}
                  className="mt-0.5 text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
                >
                  Publish {group.ready} ready
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {statusPills(
          {
            all: group.active,
            ready: group.ready,
            fix: group.fix,
            live: group.live,
            archived: group.rows.length - group.active,
          },
          "All",
          "Filter exams by status",
        )}
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={search} onChange={setSearch} placeholder="Search exams" />
          <label className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer">
            <Checkbox
              checked={allSelected || (selectedRows.length > 0 && "indeterminate")}
              disabled={visibleRows.length === 0}
              onCheckedChange={() =>
                setSelected(allSelected ? new Set() : new Set(visibleRows.map((r) => r.exam.id)))
              }
            />
            <span>Select all</span>
          </label>
        </div>
      </div>

      {group.rows.length === 0 ? (
        <AdminEmptyState
          icon={ClipboardList}
          title="No exams yet"
          description={`Add the first chapter exam for ${group.name}.`}
          action={
            <Button size="sm" onClick={() => newExam(group)}>
              Add exam
            </Button>
          }
        />
      ) : visibleRows.length === 0 ? (
        emptyState
      ) : (
        <div className="grid gap-4 md:grid-cols-2">{visibleRows.map(examCard)}</div>
      )}

      {selectedRows.length > 0 && (
        <>
          <div aria-hidden="true" className="h-24" />
          <div
            role="region"
            aria-label="Bulk actions"
            className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-sky-300 bg-white/95 px-4 py-2.5 shadow-2xl backdrop-blur-md dark:border-sky-800 dark:bg-slate-900/95"
          >
            <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
              {selectedRows.length} selected
            </span>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {selectedRows.some((r) => r.state === "ready" || r.state === "fix") && (
                <Button
                  size="sm"
                  onClick={() => runBulk(bulkPublishExams)}
                  className={cn(PRIMARY, "h-8 gap-1.5 px-3 text-xs")}
                >
                  <Send className="size-3" />
                  Publish
                </Button>
              )}
              {selectedRows.some((r) => r.state === "live") && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => runBulk(bulkUnpublishExams)}
                  className={cn(NEUTRAL, "h-8 px-3 text-xs")}
                >
                  Move to draft
                </Button>
              )}
              {selectedRows.some((r) => r.state === "archived") ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => runBulk(bulkRestoreExams)}
                  className={cn(NEUTRAL, "h-8 px-3 text-xs")}
                >
                  Restore
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => runBulk(bulkArchiveExams)}
                  className={cn(NEUTRAL, "h-8 px-3 text-xs")}
                >
                  Archive
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setShuffleTargets(selectedRows.map((r) => toQualityExportRow(r, courseMap)))
                }
                className={cn(NEUTRAL, "h-8 gap-1.5 px-3 text-xs")}
              >
                <Shuffle className="size-3" />
                Shuffle
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => openMoveDialog(selectedRows)}
                className={cn(NEUTRAL, "h-8 gap-1.5 px-3 text-xs")}
              >
                <FolderInput className="size-3" />
                Move
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => exportExams(selectedRows, "csv", courseMap, `mock-exams-selected`)}
                className={cn(NEUTRAL, "h-8 gap-1.5 px-3 text-xs")}
              >
                <FileSpreadsheet className="size-3" />
                Export
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => askDelete(selectedRows)}
                className="h-8 rounded-xl px-3 text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 cursor-pointer"
              >
                Delete
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Clear selection"
                onClick={() => setSelected(new Set())}
                className={ICON_BUTTON}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="min-w-0 max-w-full space-y-6">
      {hero}
      <div ref={topRef} className="scroll-mt-20 space-y-5">
        {isModels ? (
          <ModelExamsTab level="freshman" />
        ) : loading ? (
          <CmsTableSkeleton rows={6} />
        ) : (
          <>
            {notices}
            {openGroup ? courseView(openGroup) : coursesView}
            {!openGroup && hasFilters && visibleGroups.length > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  Clear filters
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={
                confirm?.destructive ? "bg-destructive text-white hover:bg-destructive/90" : ""
              }
              onClick={() => {
                confirm?.run();
                if (confirm?.destructive) setSelected(new Set());
                setConfirm(null);
              }}
            >
              {confirm?.action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <MockCourseDialog
        open={courseDialogOpen}
        mode={courseDialogMode}
        course={courseDialogTarget}
        existingCourses={mockCourses}
        onClose={() => setCourseDialogOpen(false)}
        onSave={handleSaveCourse}
      />

      <SittingQualityDialog
        row={inspectRow}
        serverMaxXp={maxXp}
        onClose={() => setInspectRow(null)}
        onOpenQuestions={(exam) => {
          setInspectRow(null);
          openExamManager(exam, undefined, "questions");
        }}
        onPreview={(exam) => {
          setInspectRow(null);
          openExamManager(exam, undefined, "preview");
        }}
        onRequestPublish={(exam) => {
          setInspectRow(null);
          toggleExamPublished(exam.id);
        }}
        onOpenShuffle={(targets) => {
          setInspectRow(null);
          setShuffleTargets(targets);
        }}
      />

      <SafeShuffleDialog
        targets={shuffleTargets}
        onClose={() => setShuffleTargets(null)}
        onApplyBank={(exam: AdminExam, shuffledBank: AdminExamQuestion[]) => {
          updateExam(exam.id, {
            ...examToForm(exam),
            questionBank: shuffledBank,
          });
        }}
      />

      <Dialog open={!!moveTargets} onOpenChange={(open) => !open && setMoveTargets(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              Move {moveTargets ? plural(moveTargets.length, "exam") : "exams"}
            </DialogTitle>
            <DialogDescription>
              Choose the destination mock exam course. Draft/live status stays unchanged until you
              publish.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="move-dest-course" className="text-xs font-semibold">
              Destination course
            </Label>
            <Select value={moveCourseId} onValueChange={setMoveCourseId}>
              <SelectTrigger id="move-dest-course" className="h-10">
                <SelectValue placeholder="Select course" />
              </SelectTrigger>
              <SelectContent>
                {mockCourses
                  .filter((c) => !c.archived)
                  .map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.category})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setMoveTargets(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={!moveCourseId} onClick={confirmMoveExams}>
              Move exams
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
