/**
 * Blog store — posts written in the admin "Blog" section and published on the
 * public /blog pages. Client-side demo store (localStorage), same pattern as
 * ad-store.ts / site-content-store.ts. View counts are illustrative.
 */

export type BlogStatus = "draft" | "published" | "scheduled" | "pending" | "rejected";

export type BlogPost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  /** Markdown-lite body: #/##/### headings, lists, > quotes, **bold**, *italic*, [links](url), `code`, ![img](url). */
  content: string;
  coverImage?: string;
  category: string;
  tags: string[];
  author: string;
  authorRole: string;
  status: BlogStatus;
  featured: boolean;
  /** ISO date-time. For "scheduled" posts this is when they go live. */
  publishedAt: string;
  updatedAt: number;
  views: number;
  seoTitle?: string;
  seoDescription?: string;
  /** Set when a student wrote this post from the public site. */
  authorId?: string;
  userSubmitted?: boolean;
  /** Moderator feedback shown to the author when a submission is rejected. */
  rejectReason?: string;
  /** Timer mode: when this pending post publishes itself unless an admin acts first. */
  autoPublishAt?: number;
  /** True when the timer (not an admin) approved it. */
  autoApproved?: boolean;
};

export const BLOG_CATEGORIES = [
  "Exit Exam Tips",
  "Study Skills",
  "Scholarships & Careers",
  "Platform News",
  "Campus Life",
] as const;

export const CATEGORY_STYLE: Record<string, { gradient: string; chip: string }> = {
  "Exit Exam Tips": {
    gradient: "from-sky-600 via-blue-700 to-indigo-900",
    chip: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  },
  "Study Skills": {
    gradient: "from-emerald-500 via-teal-600 to-cyan-800",
    chip: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  "Scholarships & Careers": {
    gradient: "from-amber-500 via-orange-600 to-rose-700",
    chip: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  },
  "Platform News": {
    gradient: "from-violet-500 via-purple-700 to-slate-900",
    chip: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
  },
  "Campus Life": {
    gradient: "from-pink-500 via-rose-600 to-red-800",
    chip: "bg-pink-100 text-pink-800 dark:bg-pink-500/15 dark:text-pink-300",
  },
};

export function categoryStyle(category: string) {
  return CATEGORY_STYLE[category] ?? CATEGORY_STYLE["Platform News"];
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

export const DEFAULT_POSTS: BlogPost[] = [
  {
    id: "post-exit-exam-plan",
    slug: "how-to-prepare-for-the-exit-exam-in-8-weeks",
    title: "How to Prepare for the Exit Exam in 8 Weeks",
    excerpt:
      "A week-by-week plan that balances textbook reading, timed mock exams, and review — built for Ethiopian freshman students.",
    content: `The Exit Exam rewards steady preparation, not last-minute cramming. Here is a simple 8-week structure you can start today.

## Weeks 1–2: Map the syllabus

List every course you will be tested on and split each textbook into chapters. Mark the chapters you already feel confident about and the ones that scare you. **Be honest** — this list drives the rest of your plan.

- Read the chapter summaries first to see the big picture
- Write down the formulas and definitions you must memorise
- Book a fixed daily study slot, even if it is only 45 minutes

## Weeks 3–5: Learn, then test

For every chapter, read first and take the chapter mock exam *immediately* afterwards. The gap between what you remember and what the test asks is exactly where you should spend your time.

> Reading feels productive. Testing is productive.

Use the mistake notebook to collect every question you got wrong, together with the reason you got it wrong: knowledge gap, careless error, or time pressure.

## Weeks 6–7: Timed practice

Switch to full-length timed sessions. Simulate the real exam: no phone, no notes, strict time limit. After each session, review mistakes before doing anything else.

1. Do one timed session every second day
2. Review your mistake notebook daily for 15 minutes
3. Rotate the weakest course to the front of your week

## Week 8: Consolidate

Stop learning new material. Re-read your summaries, redo the questions you missed, and sleep properly the two nights before the exam. Confidence comes from having *practised under pressure* — not from one more chapter.

Good luck — you are more ready than you think.`,
    category: "Exit Exam Tips",
    tags: ["study plan", "mock exams", "time management"],
    author: "Study2Earn Team",
    authorRole: "Editorial",
    status: "published",
    featured: true,
    publishedAt: daysAgo(3),
    updatedAt: Date.now(),
    views: 1284,
  },
  {
    id: "post-active-recall",
    slug: "active-recall-and-spaced-repetition-explained",
    title: "Active Recall and Spaced Repetition: Study Less, Remember More",
    excerpt:
      "Two research-backed techniques that turn hours of re-reading into lasting memory — and how to use them with flashcards.",
    content: `Most students re-read notes and highlight text. It feels good, but it is one of the least effective ways to learn. Two techniques work far better.

## Active recall

Active recall means pulling information *out* of your memory instead of putting it back in. Close the book and ask yourself: what are the three key ideas of this chapter? Write the answer, then check.

- Turn headings into questions
- Explain a concept out loud as if teaching a friend
- Use flashcards and quizzes, not just notes

## Spaced repetition

Your memory fades on a predictable curve. Reviewing just before you forget flattens that curve. A simple schedule is to review a topic after **1 day, 3 days, 7 days and 21 days**.

## Putting it together

Create flashcards from each chapter, test yourself the next day, and move cards you miss into a "daily" pile. Cards you know move to a weekly pile. In two weeks you will spend most of your time on the material that actually needs it.

The AI Study tools on Study2Earn can generate flashcards and quizzes from your own handouts, so the setup takes minutes instead of hours.`,
    category: "Study Skills",
    tags: ["flashcards", "memory", "techniques"],
    author: "Study2Earn Team",
    authorRole: "Editorial",
    status: "published",
    featured: false,
    publishedAt: daysAgo(9),
    updatedAt: Date.now(),
    views: 861,
  },
  {
    id: "post-withdraw-guide",
    slug: "how-to-withdraw-your-study2earn-rewards",
    title: "How to Withdraw Your Study2Earn Rewards: A Step-by-Step Guide",
    excerpt:
      "From earning XP to receiving Birr in your bank account — everything you need to know about cashing out safely.",
    content: `You earn XP by studying verified reading time and passing mock exams. Here is how that XP becomes cash.

## 1. Check your balance

Open **Rewards** and look at your XP balance. XP converts to Birr at the published rate shown on the page, and there is a minimum withdrawal amount.

## 2. Choose a payout method

You can withdraw to supported Ethiopian banks and mobile money, or to USDT through Binance. Double-check the account number and the account holder name before you submit — payouts to a wrong account cannot always be recovered.

## 3. Submit and track

After you submit a request it appears in your withdrawal history as *pending*. Our team reviews each request, and the status changes to *approved* and then *paid*.

### Tips for faster payouts

- Keep your profile name identical to your bank account name
- Withdraw on weekdays when the review team is online
- Never share your password or verification codes with anyone

If something looks wrong, contact support from the Help page and include your withdrawal reference.`,
    category: "Platform News",
    tags: ["rewards", "withdrawals", "guide"],
    author: "Support Team",
    authorRole: "Student Success",
    status: "published",
    featured: false,
    publishedAt: daysAgo(14),
    updatedAt: Date.now(),
    views: 2140,
  },
  {
    id: "post-career-after-exit",
    slug: "career-paths-after-the-freshman-exit-exam",
    title: "Career Paths After the Freshman Exit Exam",
    excerpt:
      "Passing is the first milestone. Here is how to turn your freshman results into internships, scholarships and a clear direction.",
    content: `Your freshman results open more doors than most students realise.

## Build a record employers can see

Keep a simple portfolio: your certificates, your best exam scores, and any projects from your courses. A one-page summary is enough to start.

## Look for early opportunities

Many companies and NGOs in Ethiopia run internships and graduate programmes that start recruiting in your second year. Follow their pages and prepare a short CV early.

- Join a campus club related to the field you want
- Ask a senior student or lecturer to review your CV
- Apply for scholarships even if you think the competition is strong

## Choose your stream with data

Use your freshman performance to decide where you are strongest. Enjoy the subject *and* do well in it — that combination predicts a good career fit better than hype.

Start small, stay consistent, and keep learning.`,
    category: "Scholarships & Careers",
    tags: ["careers", "scholarships", "internships"],
    author: "Study2Earn Team",
    authorRole: "Editorial",
    status: "published",
    featured: false,
    publishedAt: daysAgo(21),
    updatedAt: Date.now(),
    views: 540,
  },
  {
    id: "post-sleep-and-focus",
    slug: "sleep-focus-and-exam-performance",
    title: "Sleep, Focus and Exam Performance: What Actually Helps",
    excerpt:
      "All-nighters feel heroic and perform badly. A practical look at sleep, breaks and focus for students on a budget.",
    content: `Sleep is when your brain stores what you studied. Skipping it to study more usually means remembering less.

## A realistic routine

- Aim for 7–8 hours, especially the two nights before an exam
- Study in blocks of 40–50 minutes followed by a 10-minute break
- Put your phone in another room during blocks

## When you feel stuck

Switch topics, take a short walk, or explain the problem to someone. Often the answer appears when you stop forcing it.

Small habits, repeated daily, beat heroic efforts every time.`,
    category: "Campus Life",
    tags: ["wellbeing", "focus", "habits"],
    author: "Study2Earn Team",
    authorRole: "Editorial",
    status: "published",
    featured: false,
    publishedAt: daysAgo(28),
    updatedAt: Date.now(),
    views: 372,
  },
];

const STORAGE_KEY = "study2earn-blog";
export const BLOG_CHANGE_EVENT = "blog-change";

function isPost(v: unknown): v is BlogPost {
  if (!v || typeof v !== "object") return false;
  const p = v as Partial<BlogPost>;
  return typeof p.id === "string" && typeof p.slug === "string" && typeof p.title === "string";
}

function normalize(p: BlogPost): BlogPost {
  return {
    ...p,
    excerpt: p.excerpt ?? "",
    content: p.content ?? "",
    category: p.category || BLOG_CATEGORIES[0],
    tags: Array.isArray(p.tags) ? p.tags : [],
    author: p.author || "Study2Earn Team",
    authorRole: p.authorRole ?? "",
    status: (["draft", "published", "scheduled", "pending", "rejected"] as const).includes(p.status)
      ? p.status
      : "draft",
    featured: !!p.featured,
    publishedAt: p.publishedAt || new Date().toISOString(),
    updatedAt: p.updatedAt || Date.now(),
    views: Number.isFinite(p.views) ? p.views : 0,
  };
}

export function readPosts(): BlogPost[] {
  if (typeof window === "undefined") return DEFAULT_POSTS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_POSTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPost).map(normalize) : DEFAULT_POSTS;
  } catch {
    return DEFAULT_POSTS;
  }
}

export function writePosts(posts: BlogPost[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
  window.dispatchEvent(new Event(BLOG_CHANGE_EVENT));
}

export function subscribePosts(cb: () => void) {
  window.addEventListener(BLOG_CHANGE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(BLOG_CHANGE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Visible to students: published, or scheduled and its time has arrived. */
export function isLive(post: BlogPost, now = Date.now()): boolean {
  if (post.status !== "published" && post.status !== "scheduled") return false;
  return new Date(post.publishedAt).getTime() <= now;
}

export function livePosts(posts: BlogPost[] = readPosts(), now = Date.now()): BlogPost[] {
  return posts
    .filter((p) => isLive(p, now))
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
}

export function readMinutes(content: string): number {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

export function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || `post-${Math.random().toString(36).slice(2, 7)}`
  );
}

/** Ensures a slug is unique among posts (ignoring `selfId`). */
export function uniqueSlug(base: string, posts: BlogPost[], selfId?: string): string {
  const taken = new Set(posts.filter((p) => p.id !== selfId).map((p) => p.slug));
  let slug = base;
  let n = 2;
  while (taken.has(slug)) slug = `${base}-${n++}`;
  return slug;
}

export function formatPostDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/** Count one view per post per browser session. */
export function recordBlogView(id: string) {
  if (typeof window === "undefined") return;
  try {
    const key = `study2earn-blog-viewed:${id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
  writePosts(readPosts().map((p) => (p.id === id ? { ...p, views: p.views + 1 } : p)));
}

export function relatedPosts(post: BlogPost, all: BlogPost[], limit = 3): BlogPost[] {
  return all
    .filter((p) => p.id !== post.id)
    .map((p) => ({
      p,
      score:
        (p.category === post.category ? 3 : 0) + p.tags.filter((t) => post.tags.includes(t)).length,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p);
}

// ── Student submissions: admin-controlled ───────────────────────────────
export type ApprovalMode = "manual" | "auto" | "timer";

export type BlogControl = {
  /** Master switch: can students write posts at all? */
  submissionsEnabled: boolean;
  /**
   * manual — an admin approves every post.
   * auto   — posts publish instantly.
   * timer  — posts publish by themselves after `timerMinutes` unless an admin rejects them first.
   */
  approvalMode: ApprovalMode;
  /** Timer mode delay, in minutes. */
  timerMinutes: number;
  minWords: number;
  /** Max posts a student may have waiting for review at once. */
  maxPendingPerUser: number;
  blockedUserIds: string[];
};

export const DEFAULT_BLOG_CONTROL: BlogControl = {
  submissionsEnabled: true,
  approvalMode: "manual",
  timerMinutes: 60,
  minWords: 150,
  maxPendingPerUser: 3,
  blockedUserIds: [],
};

const CONTROL_KEY = "study2earn-blog-control";

export function readBlogControl(): BlogControl {
  if (typeof window === "undefined") return DEFAULT_BLOG_CONTROL;
  try {
    const raw = localStorage.getItem(CONTROL_KEY);
    const v = (raw ? JSON.parse(raw) : {}) as Partial<BlogControl> & { requireApproval?: boolean };
    // Older saves only had a requireApproval flag.
    if (!v.approvalMode && v.requireApproval === false) v.approvalMode = "auto";
    return {
      ...DEFAULT_BLOG_CONTROL,
      ...v,
      blockedUserIds: Array.isArray(v.blockedUserIds) ? v.blockedUserIds : [],
    };
  } catch {
    return DEFAULT_BLOG_CONTROL;
  }
}

export function patchBlogControl(patch: Partial<BlogControl>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(CONTROL_KEY, JSON.stringify({ ...readBlogControl(), ...patch }));
  window.dispatchEvent(new Event(BLOG_CHANGE_EVENT));
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export type SubmitResult =
  | { ok: true; post: BlogPost; status: BlogStatus }
  | { ok: false; error: string };

export type UserPostInput = {
  title: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string[];
  coverImage?: string;
};

/** Create (or resubmit) a student's post, enforcing the admin's rules. */
export function submitUserPost(
  user: { id: string; name: string },
  input: UserPostInput,
  editId?: string,
): SubmitResult {
  const control = readBlogControl();
  if (!control.submissionsEnabled)
    return { ok: false, error: "Student posts are switched off right now." };
  if (control.blockedUserIds.includes(user.id))
    return { ok: false, error: "You can't submit posts. Contact support if this is a mistake." };
  if (!input.title.trim()) return { ok: false, error: "Add a title." };
  const words = wordCount(input.content);
  if (words < control.minWords)
    return {
      ok: false,
      error: `Posts need at least ${control.minWords} words (you have ${words}).`,
    };

  const all = readPosts();
  const mine = all.filter((p) => p.authorId === user.id);
  if (control.approvalMode !== "auto") {
    const pending = mine.filter((p) => p.status === "pending" && p.id !== editId).length;
    if (pending >= control.maxPendingPerUser)
      return {
        ok: false,
        error: `You already have ${pending} posts waiting for review. Wait for a decision first.`,
      };
  }

  const status: BlogStatus = control.approvalMode === "auto" ? "published" : "pending";
  const now = Date.now();
  const base = {
    title: input.title.trim(),
    excerpt:
      input.excerpt.trim() ||
      input.content
        .replace(/[#>*`\[\]()!-]/g, "")
        .slice(0, 160)
        .trim(),
    content: input.content,
    category: input.category,
    tags: input.tags,
    coverImage: input.coverImage?.trim() || undefined,
    status,
    updatedAt: now,
    rejectReason: undefined,
    autoApproved: undefined,
    autoPublishAt:
      control.approvalMode === "timer" ? now + control.timerMinutes * 60_000 : undefined,
  };

  if (editId) {
    const existing = mine.find((p) => p.id === editId);
    if (!existing) return { ok: false, error: "Post not found." };
    if (existing.status === "published" || existing.status === "scheduled")
      return { ok: false, error: "Published posts can only be changed by an admin." };
    const post: BlogPost = {
      ...existing,
      ...base,
      publishedAt: status === "published" ? new Date(now).toISOString() : existing.publishedAt,
    };
    writePosts(all.map((p) => (p.id === editId ? post : p)));
    return { ok: true, post, status };
  }

  const post: BlogPost = {
    ...base,
    id: `post-${now}-${Math.random().toString(36).slice(2, 5)}`,
    slug: uniqueSlug(slugifyTitle(input.title), all),
    author: user.name,
    authorRole: "Student contributor",
    authorId: user.id,
    userSubmitted: true,
    featured: false,
    publishedAt: new Date(now).toISOString(),
    views: 0,
  };
  writePosts([post, ...all]);
  return { ok: true, post, status };
}

export function deleteOwnPost(userId: string, id: string) {
  writePosts(readPosts().filter((p) => !(p.id === id && p.authorId === userId)));
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return "any moment now";
  const mins = Math.ceil(ms / 60_000);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h < 24) return m ? `${h}h ${m}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d}d ${h % 24}h` : `${d}d`;
}

/** When a pending student post will publish itself (timer mode only). */
export function autoPublishTime(post: BlogPost, control: BlogControl): number | null {
  if (control.approvalMode !== "timer" || post.status !== "pending" || !post.userSubmitted)
    return null;
  return post.autoPublishAt ?? post.updatedAt + control.timerMinutes * 60_000;
}

/**
 * Timer approval: publishes pending student posts whose countdown has run out.
 * Safe to call from anywhere, any number of times. Returns how many it published.
 */
export function processDueApprovals(now = Date.now()): number {
  if (typeof window === "undefined") return 0;
  const control = readBlogControl();
  if (control.approvalMode !== "timer") return 0;
  const posts = readPosts();
  let n = 0;
  const next = posts.map((p) => {
    const due = autoPublishTime(p, control);
    if (due === null || due > now) return p;
    n++;
    return {
      ...p,
      status: "published" as const,
      publishedAt: new Date(now).toISOString(),
      autoApproved: true,
      autoPublishAt: undefined,
      rejectReason: undefined,
      updatedAt: now,
    };
  });
  if (n > 0) writePosts(next);
  return n;
}
