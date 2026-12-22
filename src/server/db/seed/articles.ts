/**
 * Editorial articles the site already published (carried over from the browser-only prototype)
 * plus new evergreen guides. Written in Markdown here; converted to sanitised HTML at seed time.
 * View counts deliberately start at 0 — analytics must only ever count real visits.
 */
export type SeedArticle = {
  slug: string;
  title: string;
  titleAm?: string;
  excerpt: string;
  excerptAm?: string;
  markdown: string;
  category: string;
  tags: string[];
  author: string;
  featured?: boolean;
  daysAgo: number;
  kind?: "article" | "guide" | "news" | "scholarship" | "sponsored";
  seoTitle?: string;
  seoDescription?: string;
};

export const SEED_AUTHORS = [
  {
    slug: "study2earn-team",
    name: "Study2Earn Team",
    title: "Editorial",
    bio: "The Study2Earn editorial team writes study guides, exit-exam preparation advice and student resources for Ethiopian university students.",
    bioAm:
      "የStudy2Earn አዘጋጅ ቡድን ለኢትዮጵያ ዩኒቨርሲቲ ተማሪዎች የጥናት መመሪያዎችን፣ የመውጫ ፈተና ዝግጅት ምክሮችንና ሌሎች ግብአቶችን ያዘጋጃል።",
  },
  {
    slug: "support-team",
    name: "Support Team",
    title: "Student Success",
    bio: "The student success team answers questions about accounts, rewards and withdrawals and writes how-to guides based on what students ask most.",
    bioAm:
      "የተማሪ ድጋፍ ቡድኑ ስለ አካውንት፣ ሽልማቶችና ገንዘብ ማውጣት ጥያቄዎችን ይመልሳል፤ ተማሪዎች በብዛት በሚጠይቁት ላይ ተመሥርቶ መመሪያዎችን ይጽፋል።",
  },
] as const;

export const SEED_ARTICLES: SeedArticle[] = [
  {
    slug: "how-to-prepare-for-the-exit-exam-in-8-weeks",
    title: "How to Prepare for the Exit Exam in 8 Weeks",
    titleAm: "ለመውጫ ፈተና በ8 ሳምንት እንዴት መዘጋጀት ይቻላል",
    excerpt:
      "A week-by-week plan that balances textbook reading, timed mock exams, and review — built for Ethiopian freshman students.",
    category: "exit-exam-tips",
    tags: ["study plan", "mock exams", "time management", "exit exam"],
    author: "study2earn-team",
    featured: true,
    daysAgo: 3,
    kind: "guide",
    seoTitle: "How to Prepare for the Ethiopian University Exit Exam in 8 Weeks",
    seoDescription:
      "A practical 8-week study plan for the Ethiopian university exit exam: map the syllabus, learn then test, timed practice with past papers, and a final consolidation week.",
    markdown: `The Exit Exam rewards steady preparation, not last-minute cramming. Here is a simple 8-week structure you can start today.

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

Switch to full-length timed sessions. Simulate the real exam: no phone, no notes, strict time limit. Past exam papers from your own university are the best material for this, because they show how your lecturers actually ask questions. After each session, review mistakes before doing anything else.

1. Do one timed session every second day
2. Review your mistake notebook daily for 15 minutes
3. Rotate the weakest course to the front of your week

## Week 8: Consolidate

Stop learning new material. Re-read your summaries, redo the questions you missed, and sleep properly the two nights before the exam. Confidence comes from having *practised under pressure* — not from one more chapter.

Good luck — you are more ready than you think.`,
  },
  {
    slug: "active-recall-and-spaced-repetition-explained",
    title: "Active Recall and Spaced Repetition: Study Less, Remember More",
    titleAm: "አክቲቭ ሪኮልና ስፔስድ ሪፒቲሽን፡ ባነሰ ጥናት ብዙ ማስታወስ",
    excerpt:
      "Two research-backed techniques that turn hours of re-reading into lasting memory — and how to use them with flashcards.",
    category: "study-skills",
    tags: ["flashcards", "memory", "techniques", "study skills"],
    author: "study2earn-team",
    daysAgo: 9,
    kind: "guide",
    markdown: `Most students re-read notes and highlight text. It feels good, but it is one of the least effective ways to learn. Two techniques work far better.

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
  },
  {
    slug: "how-to-withdraw-your-study2earn-rewards",
    title: "How to Withdraw Your Study2Earn Rewards: A Step-by-Step Guide",
    excerpt:
      "From earning XP to receiving Birr in your bank account — everything you need to know about cashing out safely.",
    category: "platform-news",
    tags: ["rewards", "withdrawals", "guide"],
    author: "support-team",
    daysAgo: 14,
    kind: "guide",
    markdown: `You earn XP by studying verified reading time and passing mock exams. Here is how that XP becomes cash.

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
  },
  {
    slug: "career-paths-after-the-freshman-exit-exam",
    title: "Career Paths After the Freshman Exit Exam",
    excerpt:
      "Passing is the first milestone. Here is how to turn your freshman results into internships, scholarships and a clear direction.",
    category: "scholarships-careers",
    tags: ["careers", "scholarships", "internships"],
    author: "study2earn-team",
    daysAgo: 21,
    markdown: `Your freshman results open more doors than most students realise.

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
  },
  {
    slug: "sleep-focus-and-exam-performance",
    title: "Sleep, Focus and Exam Performance: What Actually Helps",
    excerpt:
      "All-nighters feel heroic and perform badly. A practical look at sleep, breaks and focus for students on a budget.",
    category: "campus-life",
    tags: ["wellbeing", "focus", "habits"],
    author: "study2earn-team",
    daysAgo: 28,
    markdown: `Sleep is when your brain stores what you studied. Skipping it to study more usually means remembering less.

## A realistic routine

- Aim for 7–8 hours, especially the two nights before an exam
- Study in blocks of 40–50 minutes followed by a 10-minute break
- Put your phone in another room during blocks

## When you feel stuck

Switch topics, take a short walk, or explain the problem to someone. Often the answer appears when you stop forcing it.

Small habits, repeated daily, beat heroic efforts every time.`,
  },
];
