/** Wire types shared by server functions and UI (types only — safe in the browser bundle). */
import type {
  AccessTier,
  ArticleKind,
  ArticleStatus,
  CommentStatus,
  ExamLanguage,
  ExamStatus,
  ExamType,
  PromoKind,
  PromoPlacement,
  ReactionKind,
  ReportReason,
  ReportStatus,
  Role,
  Semester,
} from "./constants";

export type TocItem = { id: string; text: string; level: 2 | 3 };

export type CoverDto = {
  url: string;
  alt: string | null;
  width: number | null;
  height: number | null;
};

export type CategoryDto = {
  id: string;
  slug: string;
  name: string;
  nameAm: string | null;
  description: string | null;
  descriptionAm: string | null;
  color: string;
  count: number;
};

export type TagDto = { slug: string; name: string; nameAm: string | null; count?: number };

export type AuthorDto = {
  id: string;
  slug: string;
  name: string;
  nameAm: string | null;
  title: string | null;
  bio: string | null;
  bioAm: string | null;
  avatarUrl: string | null;
  website: string | null;
  telegram: string | null;
  twitter: string | null;
  articleCount: number;
};

export type ArticleCardDto = {
  id: string;
  slug: string;
  kind: ArticleKind;
  title: string;
  titleAm: string | null;
  excerpt: string;
  excerptAm: string | null;
  cover: CoverDto | null;
  category: { slug: string; name: string; nameAm: string | null; color: string } | null;
  author: {
    slug: string;
    name: string;
    nameAm: string | null;
    avatarUrl: string | null;
    title: string | null;
  } | null;
  publishedAt: string | null;
  updatedAt: string;
  readingMinutes: number;
  viewCount: number;
  commentCount: number;
  reactionCount: number;
  bookmarkCount: number;
  featured: boolean;
  sponsorName: string | null;
  scholarshipDeadline: string | null;
  hasAmharic: boolean;
};

export type ArticleDetailDto = ArticleCardDto & {
  status: ArticleStatus;
  contentHtml: string;
  contentHtmlAm: string | null;
  toc: TocItem[];
  tocAm: TocItem[];
  tags: TagDto[];
  authorFull: AuthorDto | null;
  sponsor: { name: string; url: string | null; disclosure: string | null } | null;
  scholarship: { deadline: string | null; url: string | null } | null;
  seo: {
    title: string;
    description: string;
    canonical: string | null;
    noindex: boolean;
    ogImage: string | null;
  };
  revision: number;
  related: ArticleCardDto[];
  neighbors: { prev: ArticleMini | null; next: ArticleMini | null };
  viewer: { bookmarked: boolean; reaction: ReactionKind | null; progress: number } | null;
  commentsEnabled: boolean;
};

export type ArticleMini = { slug: string; title: string; titleAm: string | null };

export type Paged<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type BlogHomeDto = {
  hero: ArticleCardDto | null;
  featured: ArticleCardDto[];
  trending: ArticleCardDto[];
  latest: ArticleCardDto[];
  categories: CategoryDto[];
  tags: TagDto[];
  scholarships: ArticleCardDto[];
  stats: { articles: number; categories: number; authors: number };
};

// ── Authoring ───────────────────────────────────────────────────────────────

export type ArticleAction = "save" | "submit" | "publish" | "schedule" | "unpublish" | "archive";

export type ArticleInputDto = {
  id?: string | null;
  action: ArticleAction;
  title: string;
  titleAm?: string | null;
  slug?: string | null;
  excerpt?: string | null;
  excerptAm?: string | null;
  contentHtml: string;
  contentHtmlAm?: string | null;
  coverFileId?: string | null;
  coverAlt?: string | null;
  categoryId?: string | null;
  tags?: string[];
  authorId?: string | null;
  kind?: ArticleKind;
  sponsorName?: string | null;
  sponsorUrl?: string | null;
  sponsorDisclosure?: string | null;
  scholarshipDeadline?: string | null;
  scholarshipUrl?: string | null;
  featured?: boolean;
  seoTitle?: string | null;
  seoDescription?: string | null;
  canonicalUrl?: string | null;
  noindex?: boolean;
  publishAt?: string | null;
  note?: string | null;
};

export type ArticleEditorDto = {
  id: string;
  slug: string;
  status: ArticleStatus;
  kind: ArticleKind;
  title: string;
  titleAm: string | null;
  excerpt: string;
  excerptAm: string | null;
  contentHtml: string;
  contentHtmlAm: string | null;
  coverFileId: string | null;
  coverUrl: string | null;
  coverAlt: string | null;
  categoryId: string | null;
  tags: string[];
  authorId: string | null;
  sponsorName: string | null;
  sponsorUrl: string | null;
  sponsorDisclosure: string | null;
  scholarshipDeadline: string | null;
  scholarshipUrl: string | null;
  featured: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  canonicalUrl: string | null;
  noindex: boolean;
  publishAt: string | null;
  publishedAt: string | null;
  rejectReason: string | null;
  revision: number;
  createdBy: string | null;
  updatedAt: string;
  /** A writer's change to this live article that is waiting, or was rejected. */
  edit: ArticleEditDto | null;
};

export type ArticleEditPayload = {
  title: string;
  titleAm: string | null;
  excerpt: string;
  excerptAm: string | null;
  contentHtml: string;
  contentHtmlAm: string | null;
  coverFileId: string | null;
  coverAlt: string | null;
  categoryId: string;
  tags: string[];
};

export type ArticleEditDto = ArticleEditPayload & {
  coverUrl: string | null;
  status: "pending" | "rejected";
  reason: string | null;
};

export type AdminArticleRow = {
  id: string;
  slug: string;
  title: string;
  status: ArticleStatus;
  kind: ArticleKind;
  category: string | null;
  author: string | null;
  createdByName: string | null;
  featured: boolean;
  viewCount: number;
  commentCount: number;
  publishAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  /** Why an editor sent it back (shown to its writer). */
  rejectReason: string | null;
  /** Set when a change to this live article is waiting or was rejected. */
  editStatus: "pending" | "rejected" | null;
  coverUrl: string | null;
};

export type RevisionDto = {
  id: string;
  revision: number;
  title: string;
  savedBy: string | null;
  note: string | null;
  createdAt: string;
};

// ── Engagement ──────────────────────────────────────────────────────────────

export type CommentDto = {
  id: string;
  parentId: string | null;
  body: string;
  status: CommentStatus;
  likeCount: number;
  createdAt: string;
  editedAt: string | null;
  author: { id: string; name: string; avatarUrl: string | null; role: Role };
  likedByViewer: boolean;
  mine: boolean;
};

export type NotificationDto = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
};

export type ReportDto = {
  id: string;
  entityType: "article" | "comment" | "exam";
  entityId: string;
  entityTitle: string | null;
  entityLink: string | null;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  reporter: string | null;
  createdAt: string;
  resolutionNote: string | null;
};

export type BookmarkItemDto =
  | { type: "article"; savedAt: string; article: ArticleCardDto }
  | { type: "exam"; savedAt: string; exam: ExamCardDto };

// ── Past exams ──────────────────────────────────────────────────────────────

export type ExamCardDto = {
  id: string;
  slug: string;
  title: string;
  courseName: string;
  courseCode: string | null;
  courseSlug: string | null;
  university: {
    slug: string;
    name: string;
    nameAm: string | null;
    shortName: string | null;
  } | null;
  faculty: { slug: string; name: string; nameAm: string | null } | null;
  department: { slug: string; name: string; nameAm: string | null } | null;
  yearStart: number;
  semester: Semester;
  examType: ExamType;
  language: ExamLanguage;
  pageCount: number | null;
  hasAnswers: boolean;
  access: AccessTier;
  status: ExamStatus;
  viewCount: number;
  downloadCount: number;
  bookmarkCount: number;
  publishedAt: string | null;
  uploaderName: string | null;
  fileSize: number | null;
  mediaKind: "pdf" | "photos" | "text";
  coverPhotoUrl: string | null;
  textPreview?: string | null;
};

export type ExamDetailDto = ExamCardDto & {
  description: string | null;
  fileKind: "pdf" | "image" | "text";
  /** Inline-viewable file URL of the paper. Null while the paper is premium-locked for this visitor. */
  fileUrl: string | null;
  /** Ordered page-image URLs when the paper is uploaded as photos. */
  photoUrls: string[];
  /** Plain text when the exam was submitted by pasting text. */
  paperText: string | null;
  /** File URL of an answer key attached to this paper (null when none, or locked). */
  answerFileUrl: string | null;
  answerFileKind: "pdf" | "image" | null;
  answerFileSize: number | null;
  answerPhotoUrls: string[];
  answerPages: number | null;
  /** Plain-text answer key / explanations when provided as pasted text. */
  answerText: string | null;
  /** A separate verified "solution" / "answer sheet" entry that belongs to this paper. */
  answerExam: ExamCardDto | null;
  /** When this entry IS a solution: the paper it solves. */
  paperOf: ExamCardDto | null;
  locked: boolean;
  /** Other papers of the same course (other years / types). */
  sameCourse: ExamCardDto[];
  /** More from the same department or university (other courses). */
  related: ExamCardDto[];
  seo: { title: string; description: string; noindex: boolean };
  viewer: { bookmarked: boolean; reported: boolean; isOwner: boolean } | null;
  verifiedAt: string | null;
  /** Only ever filled in for the submitter and staff. */
  rejectReason: string | null;
};

export type ExamFacetsDto = {
  /** Exams matching the current selection. */
  total: number;
  withAnswers: number;
  universities: Array<{
    slug: string;
    name: string;
    nameAm: string | null;
    shortName: string | null;
    count: number;
  }>;
  faculties: Array<{ slug: string; name: string; nameAm: string | null; count: number }>;
  departments: Array<{
    slug: string;
    name: string;
    nameAm: string | null;
    facultySlug: string | null;
    count: number;
  }>;
  courses: Array<{
    slug: string;
    name: string;
    nameAm: string | null;
    code: string | null;
    departmentSlug: string | null;
    count: number;
  }>;
  years: Array<{ year: number; count: number }>;
  types: Array<{ type: ExamType; count: number }>;
  semesters: Array<{ semester: Semester; count: number }>;
  languages: Array<{ language: ExamLanguage; count: number }>;
};

/** Everything the submit / edit forms need (ids, not slugs). Includes entries with no exams yet. */
export type ExamTaxonomyDto = {
  universities: Array<{
    id: string;
    slug: string;
    name: string;
    nameAm: string | null;
    shortName: string | null;
    city: string | null;
  }>;
  faculties: Array<{ id: string; slug: string; name: string; nameAm: string | null }>;
  departments: Array<{
    id: string;
    slug: string;
    name: string;
    nameAm: string | null;
    facultyId: string | null;
  }>;
  courses: Array<{
    id: string;
    slug: string;
    name: string;
    nameAm: string | null;
    code: string | null;
    departmentId: string | null;
    level: string;
  }>;
  yearMin: number;
  yearMax: number;
};

export type ExamLandingDto = {
  kind: "university" | "department" | "course";
  slug: string;
  name: string;
  nameAm: string | null;
  shortName: string | null;
  code: string | null;
  /** Breadcrumb parents, outermost first (e.g. faculty → department for a course). */
  context: Array<{ kind: "university" | "faculty" | "department"; slug: string; name: string }>;
  facts: {
    exams: number;
    withAnswers: number;
    yearMin: number | null;
    yearMax: number | null;
    types: Array<{ type: ExamType; count: number }>;
  };
  /** Departments of a university / courses of a department that actually have papers. */
  children: Array<{
    kind: "department" | "course";
    slug: string;
    name: string;
    code: string | null;
    count: number;
  }>;
  exams: Paged<ExamCardDto>;
  seo: { title: string; description: string; noindex: boolean };
};

/** What a student (or staff member) sends to add / correct a paper. */
export type ExamInputDto = {
  fileId?: string | null;
  extraFileIds?: string[];
  answerFileId?: string | null;
  answerExtraFileIds?: string[];
  paperText?: string | null;
  answerText?: string | null;
  universityId?: string | null;
  facultyId?: string | null;
  departmentId?: string | null;
  courseId?: string | null;
  /** Required when no courseId is chosen. */
  courseName?: string | null;
  courseCode?: string | null;
  /** Free text when the university / department isn't in the list yet (reviewers map it). */
  proposedUniversity?: string | null;
  proposedDepartment?: string | null;
  yearStart: number;
  semester: Semester;
  examType: ExamType;
  language: ExamLanguage;
  description?: string | null;
  /** A private note to the reviewers. */
  note?: string | null;
  /** Attribution shown on the paper ("Shared by …"). Defaults to the member's first name. */
  uploaderName?: string | null;
  // ── Staff only — silently ignored for everyone else ──
  title?: string | null;
  /** Change the address of an already-published paper (the old one redirects). */
  slug?: string | null;
  access?: AccessTier;
  relatedExamId?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  /** Staff: publish straight away (default true) or leave it pending. */
  publish?: boolean;
};

export type ExamFileDto = {
  id: string;
  url: string;
  kind?: "pdf" | "image";
  name: string;
  size: number;
  pageCount: number | null;
};

export type ExamEditorDto = {
  id: string;
  slug: string;
  title: string;
  status: ExamStatus;
  rejectReason: string | null;
  deleted: boolean;
  access: AccessTier;
  relatedExamId: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  universityId: string | null;
  facultyId: string | null;
  departmentId: string | null;
  courseId: string | null;
  courseName: string;
  courseCode: string | null;
  yearStart: number;
  semester: Semester;
  examType: ExamType;
  language: ExamLanguage;
  description: string | null;
  uploaderName: string | null;
  file: ExamFileDto | null;
  extraFiles?: ExamFileDto[];
  answerFile: ExamFileDto | null;
  answerExtraFiles?: ExamFileDto[];
  paperText: string | null;
  answerText: string | null;
  submission: {
    proposedUniversity: string | null;
    proposedFaculty: string | null;
    proposedDepartment: string | null;
    proposedCourse: string | null;
    note: string | null;
    reviewNote: string | null;
    submittedAt: string;
  } | null;
  /** Staff only. */
  submitter: { id: string; name: string; email: string } | null;
  /** Staff only: other papers that look like the same document. */
  similar: ExamCardDto[];
  canEdit: boolean;
  canReview: boolean;
  createdAt: string;
  verifiedAt: string | null;
};

export type AdminExamRow = {
  id: string;
  slug: string;
  title: string;
  status: ExamStatus;
  examType: ExamType;
  yearStart: number;
  semester: Semester;
  courseName: string;
  courseCode: string | null;
  university: string | null;
  department: string | null;
  submitter: { id: string; name: string } | null;
  uploaderName: string | null;
  createdAt: string;
  verifiedAt: string | null;
  rejectReason: string | null;
  views: number;
  downloads: number;
  bookmarks: number;
  reports: number;
  pageCount: number | null;
  access: AccessTier;
  hasAnswerFile: boolean;
  deleted: boolean;
};

export type AdminExamList = Paged<AdminExamRow> & {
  counts: {
    pending: number;
    verified: number;
    rejected: number;
    archived: number;
    trashed: number;
  };
};

export type MyExamRow = {
  id: string;
  slug: string;
  title: string;
  status: ExamStatus;
  rejectReason: string | null;
  createdAt: string;
  verifiedAt: string | null;
  views: number;
  downloads: number;
};

export type ExamHistoryRow = { exam: ExamCardDto; at: string; kind?: "paper" | "answer" };

export type PromotionDto = {
  id: string;
  kind: PromoKind;
  placement: PromoPlacement;
  title: string | null;
  body: string | null;
  imageUrl: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  sponsorName: string | null;
  adsenseSlot: string | null;
};

// ── Unified search ──────────────────────────────────────────────────────────

export type SearchEntity =
  | "article"
  | "exam"
  | "course"
  | "book"
  | "mock_exam"
  | "university"
  | "department"
  | "category"
  | "tag";

export type SearchHitDto = {
  type: SearchEntity;
  id: string;
  title: string;
  subtitle: string | null;
  url: string;
  /** A short passage around the first match (articles / exams with extracted text). */
  snippet: string | null;
  meta: Record<string, string | number | boolean | string[] | null>;
};

export type SearchResultDto = {
  query: string;
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  items: SearchHitDto[];
  /** Matches per type for the query (ignores the type filter) — drives the tab badges. */
  counts: Partial<Record<SearchEntity, number>>;
  /** True when no result matched ALL the words and these match some of them / look similar. */
  relaxed: boolean;
  /** Typo help: the closest real thing we have ("Calculus I"). */
  suggestion: string | null;
};

export type SuggestionDto = {
  type: SearchEntity;
  title: string;
  subtitle: string | null;
  url: string;
};

export type SuggestDto = {
  /** Live matches for what's being typed. */
  items: SuggestionDto[];
  /** The member's own recent searches (signed in; shown when the box is empty or matching). */
  recent: string[];
  /** Real entry points when nothing is typed yet (universities / courses with the most papers). */
  popular: SuggestionDto[];
};

// ── Student hub ─────────────────────────────────────────────────────────────

export type HistoryItemDto =
  | { type: "article"; at: string; progress: number; article: ArticleCardDto }
  | { type: "exam"; at: string; progress: number; exam: ExamCardDto };

export type HubSummaryDto = {
  saved: { articles: number; exams: number };
  recent: number;
  downloads: number;
  contributions: { articles: number; exams: number; pending: number };
  unreadNotifications: number;
};

// ── Studio (CMS) ────────────────────────────────────────────────────────────

/** Waiting-for-someone counts shown next to the studio's menu entries. */
export type CmsBadgesDto = {
  pendingExams: number;
  pendingArticles: number;
  scheduledArticles: number;
  pendingComments: number;
  openReports: number;
  newInquiries?: number;
  pendingRoleRequests?: number;
};

export type AuditEntryDto = {
  id: number;
  actor: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  summary: string | null;
  at: string;
};

export type DashboardDto = {
  days: number;
  badges: CmsBadgesDto;
  /** The signed-in writer's own articles by status (authors / contributors / editors). */
  mine?: { draft: number; pending: number; scheduled: number; published: number; rejected: number };
  totals?: {
    articles: number;
    exams: number;
    students: number;
    comments: number;
    downloads: number;
    contentViews: number;
  };
  traffic?: {
    series: Array<{ day: string; views: number; visitors: number }>;
    views: number;
    visitors: number;
    prevViews: number;
    prevVisitors: number;
  };
  topArticles?: Array<{ id: string; slug: string; title: string; views: number }>;
  topExams?: Array<{ id: string; slug: string; title: string; views: number; downloads: number }>;
  sources?: Array<{ host: string; views: number }>;
  devices?: Array<{ device: string; views: number }>;
  languages?: Array<{ lang: string; views: number }>;
  searches?: {
    top: Array<{ query: string; searches: number }>;
    zero: Array<{ query: string; searches: number; lastAt: string }>;
  };
  recent?: AuditEntryDto[];
};
