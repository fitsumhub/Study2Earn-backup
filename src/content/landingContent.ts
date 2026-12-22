/**
 * Copy for the sections under the sign-in hero on /login. Together they explain the whole site in
 * the order a visitor meets it: how it works, the Library, Mock Exams, AI Study, earning and
 * withdrawing, the leaderboard, phone and laptop, questions, and a closing call to action.
 *
 * Every visible string lives here, in English (`en`) and Amharic (`am`). An empty `am` shows English.
 * Names match the homepage (Library, AI Study, Mock Exams, Blog & Papers, Leaderboard, Rewards) and
 * figures match the homepage's own copy. `{xp}` and `{min}` are filled from the live rewards
 * settings (the same values the Rewards page uses) and `{books}` from the Library catalogue.
 * Illustrations carry a "Sample data" label: they are not real accounts, people or results.
 */

export type LocalText = { en: string; am: string };

/** English and Amharic copy. An empty Amharic value shows the English. */
export function txt(en: string, am = ""): LocalText {
  return { en, am };
}

export type FaqItem = {
  id: string;
  question: LocalText;
  answer: LocalText;
  /** "todo" items stay hidden on the live site. In development they show a TODO badge. */
  status: "live" | "todo";
  /** What to confirm before the item goes live (shown with the badge in development). */
  todoNote?: string;
};

export type FooterLink = { label: LocalText; href: string };
export type FooterColumn = { title: LocalText; links: FooterLink[] };

/**
 * Asked on /login in addition to the homepage's own questions (which are read from the same site
 * content store as the homepage, so both pages always give the same answers).
 */
const extraFaqItems: FaqItem[] = [
  {
    id: "who-can-join",
    question: txt("Which students can join?", "የትኞቹ ተማሪዎች መቀላቀል ይችላሉ?"),
    answer: txt(
      "Anyone can create a free account with any email address. A university email (.edu.et) is recognised but not required. The courses follow the first-year curriculum at Ethiopian universities, for both the Natural Science and Social Science streams.",
      "ማንኛውም ሰው በማንኛውም ኢሜል ነጻ መለያ መፍጠር ይችላል። የዩኒቨርሲቲ ኢሜል (.edu.et) ይታወቃል ነገር ግን ግዴታ አይደለም። ትምህርቶቹ ለተፈጥሮ ሳይንስ እና ማህበራዊ ሳይንስ ፍሬሽማን ስርዓተ-ትምህርት የተዘጋጁ ናቸው።",
    ),
    status: "live",
  },
  {
    id: "free-paid",
    question: txt("What's free and what's paid?", "ምኑ ነጻ ነው ምኑ የሚከፈልበት ነው?"),
    answer: txt(
      "Study2Earn is free. Creating an account, reading the Library, taking Mock Exams and using AI Study cost nothing. Premium features may come in a future season; nothing is sold on the site today.",
      "Study2Earn ነጻ ነው። መለያ መፍጠር፣ ቤተ-መጻሕፍትን ማንበብ፣ የልምምድ ፈተናዎችን መውሰድ እና AI ጥናትን መጠቀም ምንም ክፍያ አይጠይቁም።",
    ),
    status: "live",
  },
];

const footerColumns: FooterColumn[] = [
  {
    title: txt("Explore", "ያስሱ"),
    links: [
      { label: txt("Home", "መነሻ"), href: "/" },
      { label: txt("Library", "ቤተ-መጻሕፍት"), href: "/library" },
      { label: txt("Past Exams", "ያለፉ ፈተናዎች"), href: "/past-exams" },
      { label: txt("Blog & Papers", "ብሎግ እና ጥናቶች"), href: "/blog" },
      { label: txt("Search", "ፈልግ"), href: "/search" },
    ],
  },
  {
    title: txt("Study", "ጥናት"),
    links: [
      { label: txt("Dashboard", "ዳሽቦርድ"), href: "/dashboard" },
      { label: txt("Mock Exams", "የልምምድ ፈተናዎች"), href: "/exams" },
      { label: txt("AI Study", "AI ጥናት"), href: "/ai-study" },
      { label: txt("Mistake Notebook", "የስህተት ደብተር"), href: "/exams/mistakes" },
    ],
  },
  {
    title: txt("Earn", "ገቢ"),
    links: [
      { label: txt("Rewards", "ሽልማቶች"), href: "/rewards" },
      { label: txt("Certificates", "ሰርቲፊኬቶች"), href: "/certificates" },
      { label: txt("Leaderboard", "ደረጃ ሰንጠረዥ"), href: "/leaderboard" },
    ],
  },
  {
    title: txt("Help", "እገዛ"),
    links: [
      { label: txt("Help center", "የእገዛ ማዕከል"), href: "/help" },
      { label: txt("Terms", "ውሎች"), href: "/terms" },
      { label: txt("Privacy", "ግላዊነት"), href: "/privacy" },
    ],
  },
];

export const landingContent = {
  sampleLabel: txt("Sample data", "ናሙና መረጃ"),

  nav: {
    ariaLabel: txt("Page sections", "የገጽ ክፍሎች"),
    links: [
      { id: "library", label: txt("Library", "ቤተ-መጻሕፍት") },
      { id: "mock-exams", label: txt("Mock Exams", "የልምምድ ፈተናዎች") },
      { id: "ai-study", label: txt("AI Study", "AI ጥናት") },
      { id: "earn", label: txt("Rewards", "ሽልማቶች") },
      { id: "leaderboard", label: txt("Leaderboard", "ደረጃ ሰንጠረዥ") },
      { id: "faq", label: txt("FAQ", "ጥያቄዎች") },
    ],
    signIn: txt("Sign in", "ግባ"),
    getStarted: txt("Get started", "ጀምር"),
    toLight: txt("Switch to light mode", "ወደ ብሩህ ገጽታ ቀይር"),
    toDark: txt("Switch to dark mode", "ወደ ጨለማ ገጽታ ቀይር"),
    switchLang: txt("Switch language", "ቋንቋ ቀይር"),
  },

  universities: {
    id: "universities",
    eyebrow: txt(
      "Aligned with freshman exams across Ethiopian universities",
      "በኢትዮጵያ ዩኒቨርሲቲዎች የፍሬሽማን ፈተናዎች የተቃኘ",
    ),
    ariaLabel: txt("Ethiopian universities covered", "የተካተቱ የኢትዮጵያ ዩኒቨርሲቲዎች"),
  },

  howItWorks: {
    id: "how-it-works",
    eyebrow: txt("How it works", "እንዴት ይሰራል"),
    title: txt("How Study2Earn works", "Study2Earn እንዴት ይሰራል"),
    subtitle: txt(
      "Three steps, from your first book to your first withdrawal.",
      "ከመጀመሪያው መጽሐፍዎ እስከ መጀመሪያው ክፍያዎ በሶስት ቀላል እርምጃዎች።",
    ),
    steps: [
      {
        id: "read",
        icon: "library",
        title: txt("Read MoE books", "የትምህርት ሚኒስቴር መጻሕፍትን ያንብቡ"),
        body: txt(
          "Read freshman course books in the Library. Reading time earns XP.",
          "በቤተ-መጻሕፍት ውስጥ የፍሬሽማን መጻሕፍትን ያንብቡ። የንባብ ጊዜዎ XP ያስገኛል።",
        ),
        reward: txt("50 XP / 30 min", "50 XP / 30 ደቂቃ"),
        link: { label: txt("Browse Library", "ቤተ-መጻሕፍትን ይክፈቱ"), href: "/library" },
      },
      {
        id: "exams",
        icon: "exam",
        title: txt("Take chapter mock exams", "የምዕራፍ ልምምድ ፈተናዎችን ይውሰዱ"),
        body: txt(
          "Timed chapter exams with instant explanations and a Mistake Notebook.",
          "በሰዓት የተገደቡ የምዕራፍ ፈተናዎች ከፈጣን ማብራሪያ እና ከስህተት ማስታወሻ ደብተር ጋር።",
        ),
        reward: txt("Up to 200 XP", "እስከ 200 XP"),
        link: { label: txt("See Mock Exams", "ፈተናዎችን ይመልከቱ"), href: "/exams" },
      },
      {
        id: "withdraw",
        icon: "withdraw",
        title: txt("Withdraw as Birr", "በብር ወጪ ያድርጉ"),
        body: txt(
          "Turn XP into Ethiopian Birr. Withdraw to a bank, Telebirr or Binance USDT.",
          "XP ን ወደ ብር ይቀይሩ። በባንክ፣ በቴሌብር ወይም በBinance USDT ወጪ ያድርጉ።",
        ),
        reward: txt("{xp} XP = 1 ETB", "{xp} XP = 1 ብር"),
        link: { label: txt("Open Rewards", "ሽልማቶችን ይክፈቱ"), href: "/rewards" },
      },
    ],
  },

  library: {
    id: "library",
    eyebrow: txt("Library", "ቤተ-መጻሕፍት"),
    title: txt("Freshman Curriculum Library", "የፍሬሽማን ስርዓተ-ትምህርት ቤተ-መጻሕፍት"),
    subtitle: txt(
      "Course books based on the MoE freshman curriculum, grouped by stream. Reading time earns XP.",
      "በትምህርት ሚኒስቴር የፍሬሽማን ስርዓተ-ትምህርት መሰረት የተዘጋጁ መጻሕፍት። የንባብ ጊዜዎ XP ያስገኛል።",
    ),
    groupsLabel: txt("Course groups", "የትምህርት ዘርፎች"),
    groups: [
      {
        id: "natural",
        label: txt("Natural Science & Engineering", "የተፈጥሮ ሳይንስ እና ምህንድስና"),
        courses: txt("Phys, Chem, Math, Bio"),
      },
      {
        id: "social",
        label: txt("Social Science", "ማህበራዊ ሳይንስ"),
        courses: txt("Geo, Psych, Anthro"),
      },
      {
        id: "common",
        label: txt("Common Freshman Courses", "የጋራ የፍሬሽማን ትምህርቶች"),
        courses: txt("Logic, English I & II, Civics, Fitness"),
      },
    ],
    courses: [
      { bookId: "bk-physics", short: "Physics", code: "PHYS 1011", title: txt("General Physics") },
      { bookId: "bk-maths", short: "Maths", code: "MATH 1011", title: txt("Freshman Mathematics") },
      {
        bookId: "bk-chemistry",
        short: "Chemistry",
        code: "CHEM 1012",
        title: txt("General Chemistry"),
      },
      { bookId: "bk-biology", short: "Biology", code: "BIOL 1012", title: txt("General Biology") },
      {
        bookId: "bk-logic",
        short: "Logic",
        code: "PHIL 1011",
        title: txt("Logic & Critical Thinking"),
      },
      {
        bookId: "bk-english",
        short: "English",
        code: "FLEN 1011",
        title: txt("Communicative English I"),
      },
    ],
    pages: txt("{pages} pages", "{pages} ገጾች"),
    browse: txt("Browse Library", "ቤተ-መጻሕፍትን ይክፈቱ"),
    count: txt("{books} books in the Library", "በቤተ-መጻሕፍት {books} መጻሕፍት"),
    allStreams: txt("All streams", "ሁሉም ዘርፎች"),
    streamCount: txt("Showing {shown} of {total} books", "ከ{total} መጻሕፍት {shown} ታይቷል"),
    previewOpen: txt("Open reader", "ክፈት"),
    quickPeek: txt("Quick peek", "በአጭሩ እይ"),
    closePreview: txt("Close", "ዝጋ"),
  },

  mockExams: {
    id: "mock-exams",
    eyebrow: txt("Mock Exams", "የልምምድ ፈተናዎች"),
    title: txt("Practise under exam conditions", "በፈተና ሁኔታ ይለማመዱ"),
    subtitle: txt(
      "Timed chapter mock exams with instant explanations.",
      "በሰዓት የተገደቡ የምዕራፍ ፈተናዎች ከፈጣን ማብራሪያ ጋር።",
    ),
    features: [
      { icon: "exam", label: txt("Countdown timer on every exam", "በእያንዳንዱ ፈተና ላይ ሰዓት ቆጣሪ") },
      {
        icon: "flag",
        label: txt("Flag questions and come back to them", "ጥያቄዎችን ምልክት አድርገው ይመለሱ"),
      },
      { icon: "review", label: txt("Review screen after you submit", "ካስገቡ በኋላ የውጤት ግምገማ") },
      {
        icon: "mistakes",
        label: txt("Mistake Notebook to practise again", "እንደገና ለመለማመድ የስህተት ደብተር"),
      },
    ],
    plan: {
      title: txt("Plan back from your exam date", "ከፈተና ቀንዎ ወደኋላ እቅድ ያውጡ"),
      body: txt(
        "In AI Study, add your exam date. The study coach sets a daily goal, queues the flashcards due today and tracks your streak.",
        "በAI ጥናት ውስጥ የፈተና ቀንዎን ያስገቡ። የጥናት አማካሪው የእለት ግብ ያዘጋጃል፣ የዛሬን ፍላሽ ካርዶች ያቀርባል እንዲሁም ተከታታይነትዎን ይከታተላል።",
      ),
    },
    start: txt("Start a mock exam", "የልምምድ ፈተና ጀምር"),
    notebook: txt("Mistake Notebook", "የስህተት ደብተር"),
    mock: {
      title: txt("General Physics · chapter mock exam"),
      counter: txt("Question {current} of 20"),
      timerLabel: txt("Time left"),
      pauseTimer: txt("Pause timer"),
      resumeTimer: txt("Resume timer"),
      startSeconds: 24 * 60 + 10,
      xpBonus: txt("+10 XP sample"),
      questions: [
        {
          number: 4,
          topic: txt("Work & Energy"),
          question: txt(
            "A 2 kg box is lifted 3 m at constant speed. How much work does gravity do on it? (g = 9.8 m/s²)",
          ),
          options: [txt("+58.8 J"), txt("−58.8 J"), txt("0 J"), txt("−6 J")],
          correctIndex: 1,
          explanation: txt(
            "Gravity points down while the box moves up: W = −mgh = −2 × 9.8 × 3 = −58.8 J.",
          ),
        },
        {
          number: 7,
          topic: txt("Kinematics"),
          question: txt(
            "A ball is dropped from rest with no air resistance. What is its speed after 2 s? (g = 9.8 m/s²)",
          ),
          options: [txt("9.8 m/s"), txt("14.7 m/s"), txt("19.6 m/s"), txt("39.2 m/s")],
          correctIndex: 2,
          explanation: txt("Using v = v₀ + gt with v₀ = 0: v = 9.8 × 2 = 19.6 m/s."),
        },
        {
          number: 12,
          topic: txt("Newton's Laws"),
          question: txt(
            "A net force of 12 N pushes a 4 kg cart on a frictionless track. What is its acceleration?",
          ),
          options: [txt("2 m/s²"), txt("3 m/s²"), txt("8 m/s²"), txt("48 m/s²")],
          correctIndex: 1,
          explanation: txt("By Newton's second law, a = F / m = 12 / 4 = 3 m/s²."),
        },
      ],
      question: txt(
        "A 2 kg box is lifted 3 m at constant speed. How much work does gravity do on it? (g = 9.8 m/s²)",
      ),
      options: [txt("+58.8 J"), txt("−58.8 J"), txt("0 J"), txt("−6 J")],
      selectedIndex: 1,
      flag: txt("Flag for review"),
      flagged: txt("Flagged"),
      submit: txt("Submit exam"),
      navigator: txt("Question navigator"),
      sampleHint: txt("Try Q4, Q7 & Q12"),
      review: {
        title: txt("Sample review"),
        score: "16/20",
        scoreLabel: txt("Sample score"),
        answeredLabel: txt("{correct}/{total} interactive questions correct"),
        skippedText: txt("Not answered yet. Tap to jump back and try it."),
        correctTag: txt("Correct"),
        wrongTag: txt("Review"),
        flaggedTag: txt("Flagged"),
        rows: [
          {
            q: "Q4",
            tone: "correct",
            text: txt("Correct. Gravity points down as the box moves up: W = −mgh = −58.8 J."),
          },
          { q: "Q7", tone: "wrong", text: txt("Wrong. Saved to your Mistake Notebook.") },
          { q: "Q12", tone: "flagged", text: txt("Flagged, then answered correctly.") },
        ],
        back: txt("Back to the exam"),
        retry: txt("Try again"),
      },
      planChip: {
        days: "34",
        daysLabel: txt("days to your exam"),
        goal: txt("Today's goal 3/5"),
      },
    },
  },

  aiStudy: {
    id: "ai-study",
    eyebrow: txt("AI Study", "AI ጥናት"),
    title: txt("Upload your notes. Study them nine ways.", "ማስታወሻዎን ይጫኑ። በዘጠኝ መንገዶች ያጥኑ።"),
    subtitle: txt(
      "Upload PDFs (including scanned OCR), slides, Word or TXT files — your study set unlocks all 9 tools automatically.",
      "PDF (OCR ጨምሮ)፣ ስላይድ፣ Word ወይም TXT ይጫኑ — የጥናት ስብስብዎ ሁሉንም 9 መሳሪያዎች በራስ-ሰር ይከፍታል።",
    ),
    autoNote: txt("Auto-cycling until you select a tool.", "አንዱን እስኪመርጡ ድረስ በራሱ ይቀያየራል።"),
    open: txt("Open AI Study", "AI ጥናትን ይክፈቱ"),
    prevTool: txt("Previous tool", "ያለፈው"),
    nextTool: txt("Next tool", "ቀጣዩ"),
    tabs: [
      {
        id: "upload",
        icon: "upload",
        label: txt("Upload", "ጫን"),
        description: txt(
          "Multi-file PDF, PowerPoint, Word or TXT up to 100 MB, with scanned PDF OCR and pasted notes.",
          "PDF፣ PowerPoint፣ Word ወይም TXT እስከ 100 MB፣ ከOCR እና ከተለጠፈ ማስታወሻ ጋር።",
        ),
      },
      {
        id: "notes",
        icon: "notes",
        label: txt("AI Summary", "AI ማጠቃለያ"),
        description: txt(
          "Structured academic notes for each chapter, with key concepts, terms and formulas.",
          "ለእያንዳንዱ ምዕራፍ ቁልፍ ሃሳቦች፣ ቃላትና ቀመሮችን ያካተተ የተደራጀ ማጠቃለያ።",
        ),
      },
      {
        id: "flashcards",
        icon: "flashcards",
        label: txt("Flashcards", "ፍላሽ ካርዶች"),
        description: txt(
          "Active recall & 3D Leitner spaced-repetition decks that bring back cards you miss.",
          "በ3D የሚገለበጡ እና የሳቱትን መልሰው የሚያቀርቡ የLeitner ፍላሽ ካርዶች።",
        ),
      },
      {
        id: "quiz",
        icon: "quiz",
        label: txt("Practice Quiz", "የልምምድ ጥያቄ"),
        description: txt(
          "Curriculum multiple-choice quizzes with instant explanations after every answer.",
          "ከእያንዳንዱ መልስ በኋላ ፈጣን ማብራሪያ ያላቸው ምርጫ ጥያቄዎች።",
        ),
      },
      {
        id: "cheatsheet",
        icon: "cheatsheet",
        label: txt("Cheat Sheet", "ፈጣን ማጣቀሻ"),
        description: txt(
          "High-yield formulas, axioms and common examiner traps distilled onto one sheet.",
          "ዋና ዋና ቀመሮች፣ መርሆዎች እና የፈተና ወጥመዶች በአንድ ገጽ ተጠቃልለው።",
        ),
      },
      {
        id: "written",
        icon: "written",
        label: txt("Written Test", "የጽሁፍ ፈተና"),
        description: txt(
          "Write descriptive answers from memory and get rubric-style feedback on what to add.",
          "ከማስታወስ መልስ ይጻፉና ምን እንደሚጨምሩ ፈጣን ግብረ-መልስ ያግኙ።",
        ),
      },
      {
        id: "fillblanks",
        icon: "fillblanks",
        label: txt("Fill in the Blanks", "ባዶ ቦታ ሙላ"),
        description: txt(
          "Terminology drills and active recall cloze exercises built from your uploaded notes.",
          "ከማስታወሻዎ የተዘጋጁ የቃላትና የማስታወስ ልምምዶች።",
        ),
      },
      {
        id: "tutor",
        icon: "tutor",
        label: txt("AI Tutor", "AI አስጠኚ"),
        description: txt(
          "24/7 contextual reasoning chat grounded directly in your uploaded chapter.",
          "በጫኑት ምዕራፍ ላይ የተመሰረተ 24/7 የውይይት AI አስጠኚ።",
        ),
      },
      {
        id: "podcast",
        icon: "podcast",
        label: txt("Audio Overview", "የድምጽ ማጠቃለያ"),
        description: txt(
          "Dual-host AI lecture discussion with synced transcript and playback speed control.",
          "ሁለት AI አቅራቢዎች ስለ ትምህርትዎ ከጽሁፍ ግልባጭ እና የፍጥነት መቆጣጠሪያ ጋር የሚያቀርቡት።",
        ),
      },
      {
        id: "sources",
        icon: "sources",
        label: txt("Source Notes", "ምንጭ ማስታወሻዎች"),
        description: txt(
          "Verified raw lecture extracts, OCR text and syllabus references beside every study tool.",
          "የተረጋገጡ ዋና የትምህርት ጽሁፎች፣ የOCR ውጤት እና የሲላበስ ማጣቀሻዎች።",
        ),
      },
    ],
    mocks: {
      upload: {
        fileName: txt("General Physics (Phys 1011).pdf"),
        fileMeta: txt("201 pages · sample file"),
        fileTypes: ["PDF", "PPTX", "DOCX", "TXT"],
        steps: [
          txt("Reading the file"),
          txt("Building your study set"),
          txt("Notes, cards and quizzes ready"),
        ],
        pasteLabel: txt("Paste notes instead"),
        simulateBtn: txt("Replay upload"),
        uploading: txt("Processing…"),
        status: txt("Ready to study"),
      },
      notes: {
        chapter: txt("Work, energy and power"),
        points: [
          txt("Work is done only when a force moves an object."),
          txt("Kinetic energy grows with mass and with the square of speed."),
          txt("Power is how fast work is done."),
        ],
        formulasTitle: txt("Key formulas"),
        formulas: ["W = F·d·cos θ", "KE = ½mv²", "P = W / t"],
        copied: txt("Copied"),
        termTitle: txt("Key term"),
        term: txt("Joule (J)"),
        termBody: txt("The SI unit of work and energy. 1 J = 1 N·m."),
        showExample: txt("Show example"),
        hideExample: txt("Hide example"),
        example: txt("Lifting a 100 g apple by 1 m takes about 1 J of work."),
      },
      flashcards: {
        deck: txt("Phys 1011 · sample deck"),
        front: txt("Work–energy theorem"),
        back: txt(
          "The net work done on an object equals its change in kinetic energy: W_net = ΔKE.",
        ),
        cards: [
          {
            front: txt("Work–energy theorem"),
            back: txt(
              "The net work done on an object equals its change in kinetic energy: W_net = ΔKE.",
            ),
          },
          {
            front: txt("Conservative force"),
            back: txt(
              "A force whose work depends only on start and end positions, like gravity or a spring.",
            ),
          },
          {
            front: txt("Mechanical power"),
            back: txt(
              "The rate at which work is done: P = W / t, measured in Watts (1 W = 1 J/s).",
            ),
          },
        ],
        flip: txt("Flip card"),
        again: txt("Again"),
        gotIt: txt("Got it"),
        reset: txt("Reset deck"),
        allDone: txt("Session complete"),
        boxesTitle: txt("Leitner boxes"),
        boxes: [
          { label: txt("Box 1"), count: "6" },
          { label: txt("Box 2"), count: "8" },
          { label: txt("Box 3"), count: "4" },
        ],
        due: txt("cards due today"),
        dueCount: "18",
      },
      quiz: {
        counter: txt("Question {current} of {total}"),
        question: txt("A 2 kg ball moves at 3 m/s. What is its kinetic energy?"),
        options: [txt("3 J"), txt("6 J"), txt("9 J"), txt("18 J")],
        correctIndex: 2,
        correct: txt("Correct."),
        wrong: txt("Not quite."),
        explanation: txt("KE = ½mv² = ½ × 2 kg × (3 m/s)² = 9 J."),
        nextQuestion: txt("Next question"),
        retry: txt("Try again"),
        questions: [
          {
            question: txt("A 2 kg ball moves at 3 m/s. What is its kinetic energy?"),
            options: [txt("3 J"), txt("6 J"), txt("9 J"), txt("18 J")],
            correctIndex: 2,
            explanation: txt("KE = ½mv² = ½ × 2 kg × (3 m/s)² = 9 J."),
          },
          {
            question: txt("How much power does a machine use if it does 60 J of work in 3 s?"),
            options: [txt("10 W"), txt("20 W"), txt("63 W"), txt("180 W")],
            correctIndex: 1,
            explanation: txt("P = W / t = 60 J / 3 s = 20 W."),
          },
        ],
      },
      written: {
        prompt: txt("Explain when mechanical energy is conserved."),
        answer: txt(
          "When only gravity does work, the ball's kinetic plus potential energy stays the same as it rises and falls.",
        ),
        placeholder: txt("Write your recall answer here…"),
        good: txt("Good: you link it to gravity being the only force doing work."),
        add: txt("Add: friction or air resistance turns some energy into heat."),
        goodMentioned: txt("Matched: you noted conservative forces (gravity) doing the work."),
        addMentioned: txt(
          "Bonus: you also mentioned friction or air resistance turning energy to heat.",
        ),
        needMore: txt("Tip: try mentioning gravity (or conservative forces) and friction/heat."),
        submit: txt("Check answer"),
        reset: txt("Reset"),
      },
      tutor: {
        question: txt("Why doesn't a heavier ball fall faster?"),
        reply: txt(
          "Without air resistance, gravity gives every object the same acceleration, about 9.8 m/s². A heavier ball is pulled harder, but it also has more mass to speed up, so the two cancel.",
        ),
        placeholder: txt("Ask about this chapter…"),
        send: txt("Send"),
        quickPrompts: [
          {
            label: txt("Give an example"),
            reply: txt(
              "Drop a bowling ball and a marble from the same height in a vacuum: both hit the floor at the exact same instant because a = F/m = mg/m = g.",
            ),
          },
          {
            label: txt("Formula check"),
            reply: txt(
              "Start with F = m·a and F_gravity = m·g. Setting them equal gives m·a = m·g, so mass cancels and a = g ≈ 9.8 m/s².",
            ),
          },
          {
            label: txt("Exam tip"),
            reply: txt(
              "Watch for phrases like 'neglect air resistance'. Whenever drag is zero, free-fall time depends only on height and g, never on mass.",
            ),
          },
        ],
        fallbackReply: txt(
          "Good question. Break it into the forces acting on the object, write F_net = m·a, and check which quantities cancel out.",
        ),
      },
      podcast: {
        title: txt("Phys 1011 · Work and energy"),
        hosts: txt("Alex & Jordan"),
        lines: [
          {
            speaker: "Alex",
            text: txt("Let's start with work. When is work actually done on an object?"),
          },
          {
            speaker: "Jordan",
            text: txt("Only when a force moves it. Push a wall all day and you do no work on it."),
          },
        ],
        play: txt("Play"),
        pause: txt("Pause"),
        speedLabel: txt("Speed"),
        speeds: ["1×", "1.25×", "1.5×"],
        transcript: txt("Transcript"),
      },
      cheatsheet: {
        badge: txt("Unit 4 · High-yield"),
        formulas: [
          { label: txt("Work"), eq: "W = F·d·cos θ" },
          { label: txt("Kinetic Energy"), eq: "KE = ½mv²" },
          { label: txt("Potential Energy"), eq: "PE = mgh" },
          { label: txt("Power"), eq: "P = W / t = F·v" },
        ],
        copied: txt("Copied"),
        trapTitle: txt("Examiner trap"),
        trapBody: txt("Pushing perpendicular to motion (θ = 90°) does ZERO work — cos 90° = 0."),
        showTrap: txt("Show trap"),
        hideTrap: txt("Hide trap"),
      },
      fillblanks: {
        promptLabel: txt("Complete the statement"),
        before: txt("The net work done on a particle equals its change in"),
        after: txt("energy, measured in"),
        answers: ["kinetic", "joules"],
        hints: ["kinetic", "potential", "joules", "watts"],
        check: txt("Check answers"),
        reset: txt("Reset"),
        correctMsg: txt("Exact match — both terminology blanks are correct."),
        tryAgainMsg: txt("Try again: think of motion energy and the SI unit of work."),
      },
      sources: {
        tabs: [
          {
            id: "slides",
            label: txt("Lecture Slides"),
            meta: txt("Ch4_WorkEnergy.pptx · 28 slides"),
            excerpt: txt(
              "Slide 12: Work W = F·d·cos θ is a scalar quantity. Positive work adds energy; negative work (e.g. friction) removes mechanical energy.",
            ),
          },
          {
            id: "handout",
            label: txt("PDF Handout"),
            meta: txt("Phys1011_Module.pdf · OCR · p. 94"),
            excerpt: txt(
              "Section 4.3: When only conservative forces act, E_i = E_f (K_i + U_i = K_f + U_f). Non-conservative work equals ΔE_mech.",
            ),
          },
          {
            id: "syllabus",
            label: txt("MoE Syllabus"),
            meta: txt("Unit 4 Learning Outcomes"),
            excerpt: txt(
              "Students should apply the work–energy theorem, distinguish conservative vs. non-conservative forces, and compute instantaneous power.",
            ),
          },
        ],
        verified: txt("Source cited"),
      },
    },
  },

  earn: {
    id: "earn",
    eyebrow: txt("Rewards & Treasury", "ሽልማቶች እና ግምጃ ቤት"),
    title: txt("Earn XP. Withdraw it as Birr.", "XP ያግኙ። በብር ወጪ ያድርጉ።"),
    subtitle: txt(
      "Convert study XP into ETB or Binance USDT — plus unlock certificates, frames, avatar glows and ad-free perks.",
      "የጥናት XP ን ወደ ብር ወይም Binance USDT ይቀይሩ — እንዲሁም ሰርቲፊኬት፣ ፍሬም፣ ብርሃን እና ከማስታወቂያ ነጻ ጊዜ ይክፈቱ።",
    ),
    pegPill: txt("Peg: {xp} XP = 1.00 ETB", "ተመን: {xp} XP = 1.00 ብር"),
    minPill: txt("Min Cashout: {min} ETB ({minXp} XP)", "ዝቅተኛ ወጪ: {min} ብር ({minXp} XP)"),
    usdtPill: txt("Binance USDT: Min {minUsdt} USDT", "Binance USDT: ዝቅተኛ {minUsdt} USDT"),
    sourcesTitle: txt("XP sources", "የXP ምንጮች"),
    sources: [
      {
        key: "library",
        icon: "library",
        label: txt("Reading", "ንባብ"),
        value: txt("50 XP / 30 min", "50 XP / 30 ደቂቃ"),
      },
      {
        key: "exam",
        icon: "exam",
        label: txt("Exams", "ፈተናዎች"),
        value: txt("Up to 200 XP", "እስከ 200 XP"),
      },
      {
        key: "referral",
        icon: "signup",
        label: txt("Referrals", "ግብዣዎች"),
        value: txt("+{refXp} XP / friend", "+{refXp} XP / ጓደኛ"),
      },
      {
        key: "base",
        icon: "signup",
        label: txt("Bonuses", "ቦነሶች"),
        value: txt("+50 XP signup", "+50 XP ምዝገባ"),
      },
    ],
    tierTitle: txt("Rank tier at this XP", "ደረጃ በዚህ XP"),
    tierNext: txt("{xp} XP to {next}", "ወደ {next} {xp} XP ይቀራል"),
    tierMax: txt("Highest tier reached", "ከፍተኛው ደረጃ"),
    methodsTitle: txt("Withdraw to", "ወጪ ማድረጊያ"),
    moreBanks: txt("+{count} more Ethiopian banks", "+{count} ተጨማሪ የኢትዮጵያ ባንኮች"),
    perksTitle: txt("Also unlock on /rewards", "በሽልማቶች ገጽ የሚከፈቱ"),
    perks: [
      { tab: "certificates", label: txt("Certificates", "ሰርቲፊኬቶች") },
      { tab: "frames", label: txt("Frames", "ፍሬሞች") },
      { tab: "catalog", label: txt("Avatar Glows", "ብርሃኖች") },
      { tab: "catalog", label: txt("Ad-Free", "ከማስታወቂያ ነጻ") },
      { tab: "badges", label: txt("Badges", "ባጆች") },
    ],
    methods: [
      { id: "cbe", icon: "bank", label: txt("CBE", "ንግድ ባንክ") },
      { id: "telebirr", icon: "phone", label: txt("Telebirr", "ቴሌብር") },
      { id: "banks", icon: "bank", label: txt("Other Ethiopian banks", "ሌሎች የኢትዮጵያ ባንኮች") },
      { id: "usdt", icon: "withdraw", label: txt("Binance USDT") },
    ],
    flowTitle: txt("Settlement flow", "የክፍያ ሂደት"),
    flow: [txt("Request", "ጥያቄ"), txt("Pending review", "በግምገማ ላይ"), txt("Paid", "ተከፍሏል")],
    flowNote: txt(
      "Requests stay Pending review until approved, then settle to your chosen rail.",
      "ጥያቄዎች እስኪጸድቁ 'በግምገማ ላይ' ይላሉ፣ ከዚያ ወደ መረጡት ባንክ/ዋሌት ይከፈላሉ።",
    ),
    calculator: {
      title: txt("XP to Birr", "XP ወደ ብር"),
      etbTab: txt("ETB", "ብር"),
      usdtTab: txt("USDT"),
      xpLabel: txt("Sample XP balance", "ናሙና የXP ቀሪ"),
      result: txt("Estimated payout", "ግምታዊ ክፍያ"),
      readyLabel: txt("Ready to withdraw", "ወጪ ለማድረግ ዝግጁ"),
      belowMin: txt("Below {min} ETB minimum", "ከዝቅተኛው {min} ብር በታች"),
      belowMinUsdt: txt("Below {min} USDT minimum", "ከዝቅተኛው {min} USDT በታች"),
      presetLabel: txt("{etb} ETB", "{etb} ብር"),
      presetUsdtLabel: txt("{usdt} USDT"),
      readingEquiv: txt("~{hrs} hrs reading", "~{hrs} ሰዓት ንባብ"),
      examEquiv: txt("~{exams} mock exams", "~{exams} ፈተናዎች"),
      note: txt(
        "Sample calculator · Live balance & rate on Rewards Hub.",
        "ናሙና ማስያ · ትክክለኛው ቀሪና ተመን በሽልማቶች ገጽ ላይ።",
      ),
    },
    cta: txt("Open Rewards Hub", "ሽልማቶችን ይክፈቱ"),
  },

  leaderboard: {
    id: "leaderboard",
    eyebrow: txt("Leaderboard", "ደረጃ ሰንጠረዥ"),
    title: txt("Climb the leaderboard. Collect insignias.", "ደረጃዎን ከፍ ያድርጉ። ባጆችን ይሰብስቡ።"),
    subtitle: txt(
      "Compare your XP with students across Ethiopia and at your university. XP also unlocks collectible profile insignias.",
      "XP ዎን በመላው ኢትዮጵያ እና በዩኒቨርሲቲዎ ካሉ ተማሪዎች ጋር ያወዳድሩ። XP ልዩ የፕሮፋይል ባጆችንም ይከፍታል።",
    ),
    views: [
      { id: "national", label: txt("National", "ሀገራዊ") },
      { id: "university", label: txt("By university", "በዩኒቨርሲቲ") },
    ],
    rows: {
      national: [
        { rank: 1, name: txt("Student A"), xp: "4,820" },
        { rank: 2, name: txt("Student B"), xp: "4,150" },
        { rank: 3, name: txt("Student C"), xp: "3,990" },
      ],
      university: [
        { rank: 1, name: txt("University A"), xp: "892,400" },
        { rank: 2, name: txt("University B"), xp: "741,200" },
        { rank: 3, name: txt("University C"), xp: "698,500" },
      ],
    },
    you: { rank: 24, name: txt("You"), xp: "1,240" },
    insigniaTitle: txt("Collectible insignias", "የሚሰበሰቡ ባጆች"),
    insigniaHint: txt("Click any insignia to inspect how it unlocks.", "እንዴት እንደሚከፈት ለማየት ባጅ ይጫኑ።"),
    insigniaXpCost: txt("{xp} XP unlock", "በ {xp} XP ይከፈታል"),
    insignias: ["new-learner", "quiz-champion", "book-master", "xp-legend"],
    view: txt("View Leaderboard", "ደረጃ ሰንጠረዥን ይመልከቱ"),
    insigniaLink: txt("See all insignias", "ሁሉንም ባጆች ይመልከቱ"),
  },

  moreTools: {
    id: "more-tools",
    eyebrow: txt("More on Study2Earn", "ተጨማሪ በStudy2Earn"),
    title: txt("Everything else you need for exam season", "ለፈተና ወቅት የሚያስፈልግዎ ሁሉም ነገር"),
    subtitle: txt(
      "Beyond textbooks and mocks, browse real university papers, earn verified certificates and share study guides.",
      "ከመጻሕፍትና ከልምምድ ፈተናዎች ባሻገር ያለፉ የዩኒቨርሲቲ ፈተናዎችን ያስሱ፣ ሰርቲፊኬት ያግኙ እና የጥናት መመሪያዎችን ያጋሩ።",
    ),
    stats: [
      { id: "books", label: txt("Library books", "የቤተ-መጻሕፍት መጻሕፍት") },
      { id: "unis", label: txt("Ethiopian universities", "የኢትዮጵያ ዩኒቨርሲቲዎች") },
      { id: "aiTools", label: txt("AI Study Set tools", "የAI ጥናት መሳሪያዎች") },
      { id: "rails", label: txt("Payout rails (ETB + USDT)", "የክፍያ አማራጮች") },
    ],
    cards: [
      {
        id: "past-exams",
        title: txt("Past Exams Archive", "ያለፉ ፈተናዎች ማህደር"),
        body: txt(
          "Download freshman midterm and final papers sorted by university, department and course — or submit a paper.",
          "በዩኒቨርሲቲ፣ በትምህርት ክፍል እና በኮርስ የተደራጁ ያለፉ የፍሬሽማን ፈተናዎችን ያውርዱ ወይም ያጋሩ።",
        ),
        primary: { label: txt("Browse past exams", "ፈተናዎችን ያስሱ"), href: "/blog?tab=papers" },
        secondary: { label: txt("Submit paper", "ፈተና ያጋሩ"), href: "/past-exams/submit" },
      },
      {
        id: "certificates",
        title: txt("Verified Certificates", "የተረጋገጡ ሰርቲፊኬቶች"),
        body: txt(
          "Hit reading and exam milestones to claim certificates with bonus XP and shareable verification links.",
          "የንባብ እና የፈተና ግቦችን ሲያሳኩ ሰርቲፊኬቶችን፣ ተጨማሪ XP እና የሚጋራ የማረጋገጫ ሊንክ ይቀበሉ።",
        ),
        primary: { label: txt("View certificates", "ሰርቲፊኬቶችን ይመልከቱ"), href: "/certificates" },
        secondary: { label: txt("Student rewards", "ሽልማቶች"), href: "/rewards" },
      },
      {
        id: "blog",
        title: txt("Blog & Study Guides", "ብሎግ እና የጥናት መመሪያዎች"),
        body: txt(
          "Read study strategies, syllabus breakdowns and student articles in English and Amharic — or publish your own.",
          "የጥናት ስልቶችን፣ የሲላበስ ማብራሪያዎችን እና የተማሪ ጽሁፎችን በእንግሊዝኛና በአማርኛ ያንብቡ ወይም ይጻፉ።",
        ),
        primary: { label: txt("Read blog", "ብሎግ ያንብቡ"), href: "/blog" },
        secondary: { label: txt("Write article", "ጽሁፍ ይጻፉ"), href: "/blog/write" },
      },
    ],
    previews: {
      pastExams: {
        filters: [
          { id: "all", label: txt("All", "ሁሉም") },
          { id: "final", label: txt("Final", "ፋይናል") },
          { id: "midterm", label: txt("Midterm", "ሚድተርም") },
        ],
        items: [
          {
            id: "phys",
            type: "final",
            uni: "AAU",
            course: "Phys 1011",
            meta: txt("Final · Answer key", "ፋይናል · መልስ ያለው"),
            tag: "PDF",
          },
          {
            id: "math",
            type: "midterm",
            uni: "ASTU",
            course: "Math 1011",
            meta: txt("Midterm · Verified", "ሚድተርም · የተረጋገጠ"),
            tag: "PDF",
          },
          {
            id: "chem",
            type: "final",
            uni: "JU",
            course: "Chem 1012",
            meta: txt("Final · Solutions", "ፋይናል · ማብራሪያ ያለው"),
            tag: "PDF",
          },
        ],
      },
      certificates: {
        holder: txt("Sample Student · AAU", "ናሙና ተማሪ · AAU"),
        verified: txt("Shareable link", "የሚጋራ ሊንክ"),
        tiers: [
          {
            id: "gold",
            label: txt("Gold Honor", "ወርቅ ክብር"),
            title: txt(
              "Grand Scholar of Academic Diligence",
              "Grand Scholar of Academic Diligence",
            ),
            req: txt("5+ hrs reading", "5+ ሰዓት ንባብ"),
            xp: "+150 XP",
            code: "S2E-ETH-2025-4A8C",
          },
          {
            id: "emerald",
            label: txt("Emerald Master", "ኤመራልድ ማስተር"),
            title: txt("Grand Master of Problem Solving", "Grand Master of Problem Solving"),
            req: txt("50+ questions solved", "50+ ጥያቄዎች"),
            xp: "+200 XP",
            code: "S2E-ETH-2025-9K2M",
          },
        ],
      },
      blog: {
        filters: [
          { id: "all", label: txt("All", "ሁሉም") },
          { id: "en", label: txt("EN", "EN") },
          { id: "am", label: txt("አማ", "አማ") },
        ],
        posts: [
          {
            id: "phys-guide",
            lang: "en",
            category: txt("Study Strategy", "የጥናት ስልት"),
            title: txt(
              "How to pace freshman Physics (Phys 1011) before finals",
              "How to pace freshman Physics (Phys 1011) before finals",
            ),
            readTime: txt("5 min read", "5 ደቂቃ"),
            badge: "EN",
          },
          {
            id: "math-am",
            lang: "am",
            category: txt("Syllabus Guide", "የሲላበስ መመሪያ"),
            title: txt("የፍሬሽማን ሒሳብ (Math 1011) ጥናት መመሪያ", "የፍሬሽማን ሒሳብ (Math 1011) ጥናት መመሪያ"),
            readTime: txt("4 min read", "4 ደቂቃ"),
            badge: "አማ",
          },
        ],
      },
    },
  },

  devices: {
    id: "devices",
    eyebrow: txt("Phone and laptop", "ስልክ እና ላፕቶፕ"),
    title: txt("Study on your phone, your laptop or both", "በስልክዎ፣ በላፕቶፕዎ ወይም በሁለቱም ያጥኑ"),
    subtitle: txt(
      "Test it live: turn a page, flip a card, toggle offline mode or switch payout rails — watch your laptop and phone stay in sync.",
      "በቀጥታ ይሞክሩት፡ ገጽ ይቀይሩ፣ ፍላሽ ካርድ ያገላብጡ፣ ከመስመር ውጭ ሁነታን ይሞክሩ ወይም የክፍያ አማራጭ ይቀይሩ።",
    ),
    syncLabel: txt("Synced", "የተመሳሰለ"),
    syncNowLabel: txt("Syncing…", "በማመሳሰል ላይ…"),
    offlineLabel: txt("Offline", "ከመስመር ውጭ"),
    pendingLabel: txt("{n} pending", "{n} በመጠባበቅ ላይ"),
    goOffline: txt("Go offline", "ከመስመር ውጭ"),
    reconnectSync: txt("Sync now ({n})", "አሁን አመሳስል ({n})"),
    backOnline: txt("Back online", "መስመር ላይ"),
    laptopToPhone: txt("Laptop → Phone", "ላፕቶፕ → ስልክ"),
    phoneToLaptop: txt("Phone → Laptop", "ስልክ → ላፕቶፕ"),
    noEvents: txt("Edit either device to watch sync happen live.", "ማመሳሰልን በቀጥታ ለማየት አንዱን ይቀይሩ።"),
    queuedEvent: txt("Queued offline on {src}", "ከመስመር ውጭ በ{src} ተይዟል"),
    laptopName: txt("Laptop", "ላፕቶፕ"),
    phoneName: txt("Phone", "ስልክ"),
    focusLabels: {
      both: txt("Both", "ሁለቱም"),
      laptop: txt("Laptop", "ላፕቶፕ"),
      phone: txt("Phone", "ስልክ"),
    },
    scenesLabel: txt("Interactive workspace mode", "የስራ ገጽ ሁነታ"),
    installCta: txt("Download as App", "እንደ መተግበሪያ ይጫኑ"),
    installedLabel: txt("Installed on this device", "በዚህ መሳሪያ ተጭኗል"),
    iosHint: txt("iOS: Share → Add to Home Screen", "iOS: Share → Add to Home Screen"),
    reader: {
      label: txt("Reader", "ንባብ"),
      cta: txt("Read {code} in Library", "{code} በቤተ-መጻሕፍት አንብብ"),
      route: "study2earn.et/library",
      pageOf: txt("p. {page} / {total}", "ገጽ {page} / {total}"),
      bookmark: txt("Save", "አስቀምጥ"),
      bookmarked: txt("Saved", "ተቀምጧል"),
      prevPage: txt("Previous page", "ቀዳሚ ገጽ"),
      nextPage: txt("Next (+10 XP)", "ቀጣይ (+10 XP)"),
      sliderLabel: txt("Reading progress", "የንባብ ሂደት"),
      books: [
        {
          id: "bk-physics",
          code: "Phys 1011",
          title: txt("General Physics", "አጠቃላይ ፊዚክስ"),
          total: 201,
          excerpt: txt(
            "Work W = F·d·cos θ is positive when force acts along motion.",
            "ኃይል በእንቅስቃሴው አቅጣጫ ሲተገበር ስራ W = F·d·cos θ አዎንታዊ ነው።",
          ),
        },
        {
          id: "bk-maths",
          code: "Math 1011",
          title: txt("Mathematics (NS)", "ሒሳብ (ተፈጥሮ ሳይንስ)"),
          total: 172,
          excerpt: txt(
            "Propositional logic: P → Q is equivalent to ¬P ∨ Q.",
            "ሎጂክ፡ P → Q ከ ¬P ∨ Q ጋር እኩል ነው።",
          ),
        },
        {
          id: "bk-chemistry",
          code: "Chem 1012",
          title: txt("General Chemistry", "አጠቃላይ ኬሚስትሪ"),
          total: 367,
          excerpt: txt(
            "At equilibrium, forward and reverse reaction rates are equal.",
            "በሚዛን ጊዜ ወደፊትና ወደኋላ የምላሽ ፍጥነቶች እኩል ናቸው።",
          ),
        },
      ],
      evPage: txt("Turned to {code} p. {page}", "ወደ {code} ገጽ {page}"),
      evBook: txt("Opened {code}", "{code} ተከፍቷል"),
      evSave: txt("Bookmarked p. {page}", "ገጽ {page} ተቀምጧል"),
      evUnsave: txt("Removed bookmark p. {page}", "የገጽ {page} ምልክት ተነስቷል"),
    },
    flashcards: {
      label: txt("Flashcards", "ፍላሽ ካርዶች"),
      cta: txt("Open AI Study", "AI ጥናት ክፈት"),
      route: "study2earn.et/ai-study",
      tapFlip: txt("Tap to flip", "ለማገላበጥ ይጫኑ"),
      frontLabel: txt("Term", "ጥያቄ"),
      backLabel: txt("Answer", "መልስ"),
      again: txt("Again", "እንደገና"),
      gotIt: txt("Got it", "አውቄዋለሁ"),
      boxLabel: txt("Box {n}", "ሳጥን {n}"),
      progress: txt("{done} / {total} mastered", "{done} / {total} ተጠናቋል"),
      complete: txt("Deck complete!", "ሁሉም ተጠናቋል!"),
      reset: txt("Reset deck", "እንደገና ጀምር"),
      cards: [
        {
          course: "Phys 1011",
          front: txt("Work–energy theorem", "የስራ–ጉልበት ቲዎረም"),
          back: txt(
            "Net work done equals change in kinetic energy: W_net = ΔKE.",
            "ጠቅላላ ስራ ከኪኔቲክ ጉልበት ለውጥ ጋር እኩል ነው፡ W_net = ΔKE።",
          ),
        },
        {
          course: "Math 1011",
          front: txt("Contrapositive of P → Q", "የ P → Q ተቃራኒ አመክንዮ"),
          back: txt(
            "Logically equivalent statement: ¬Q → ¬P (same truth table).",
            "በአመክንዮ እኩል የሆነ ዓረፍተ ነገር፡ ¬Q → ¬P።",
          ),
        },
        {
          course: "Chem 1012",
          front: txt("Conservation of mass", "የማስ ጥበቃ ህግ"),
          back: txt(
            "Mass of reactants equals mass of products in a closed system.",
            "በዝግ ስርዓት ውስጥ የተካፋዮች ማስ ከውጤቶች ማስ ጋር እኩል ነው።",
          ),
        },
      ],
      evFlip: txt("Flipped card {n}", "ካርድ {n} ተገልብጧል"),
      evGotIt: txt("Moved to Box 2 (+5 XP)", "ወደ ሳጥን 2 ተዛውሯል (+5 XP)"),
      evAgain: txt("Kept card {n} in Box 1", "ካርድ {n} ሳጥን 1 ቀርቷል"),
      evReset: txt("Reset flashcard deck", "ካርዶች ተጀምረዋል"),
    },
    wallet: {
      label: txt("XP Wallet", "የXP ቦርሳ"),
      cta: txt("Open Rewards Hub", "ሽልማቶችን ክፈት"),
      route: "study2earn.et/rewards",
      estLabel: txt("Estimated payout", "ግምታዊ ክፍያ"),
      ready: txt("Ready", "ዝግጁ"),
      belowMin: txt("Min {min}", "ዝቅተኛ {min}"),
      railLabel: txt("Payout rail", "የክፍያ አማራጭ"),
      rateNote: txt("{xp} XP = 1 ETB", "{xp} XP = 1 ብር"),
      tierNext: txt("{xp} XP to {next}", "ወደ {next} {xp} XP"),
      tierMax: txt("Top tier", "ከፍተኛ ደረጃ"),
      evCurrency: txt("Switched payout to {c}", "ክፍያ ወደ {c} ተቀይሯል"),
      evRail: txt("Selected {r}", "{r} ተመርጧል"),
      evEarn: txt("Added +{amt} sample XP", "+{amt} ናሙና XP ታክሏል"),
    },
    platforms: ["Android", "iOS", "Desktop", "PWA"],
    points: [
      {
        icon: "phone",
        label: txt("Install as an app", "እንደ መተግበሪያ ይጫኑ"),
        detail: txt(
          "Use Download as App on supported browsers or Add to Home Screen on iOS.",
          "በሚደግፉ አሳሾች እንደ መተግበሪያ ወይም በiOS ወደ መነሻ ገጽ ያክሉት።",
        ),
      },
      {
        icon: "sync",
        label: txt("Offline-ready sync", "ከመስመር ውጭ የሚሰራ ማመሳሰል"),
        detail: txt(
          "Reading pages, flashcard flips, bookmarks and XP sync smoothly once reconnected.",
          "ገጾች፣ ፍላሽ ካርዶች፣ ምልክቶች እና XP መስመር ሲመለስ ወዲያውኑ ይመሳሰላሉ።",
        ),
      },
      {
        icon: "screens",
        label: txt("Built for every screen", "ለሁሉም ስክሪን የተሰራ"),
        detail: txt(
          "Comfortable tap targets from narrow phones to wide laptops with zero side-scrolling.",
          "ከትንሽ ስልክ እስከ ሰፊ ላፕቶፕ ያለ ምንም መቁረጥ በጥራት ይታያል።",
        ),
      },
    ],
  },

  faq: {
    id: "faq",
    eyebrow: txt("FAQ", "ተደጋጋሚ ጥያቄዎች"),
    title: txt("Frequently asked questions", "ተደጋጋሚ ጥያቄዎች"),
    helpPrompt: txt("Can't find your answer?", "መልስዎን አላገኙም?"),
    contactLabel: txt("Visit the help center", "የእገዛ ማዕከልን ይጎብኙ"),
    searchPlaceholder: txt("Search questions…", "ጥያቄዎችን ይፈልጉ…"),
    noMatches: txt("No questions match that search.", "ከፍለጋዎ ጋር የሚዛመድ ጥያቄ የለም።"),
    clearSearch: txt("Clear search", "ፍለጋ አጽዳ"),
    todoBadge: txt("TODO: confirm"),
    extraItems: extraFaqItems,
  },

  finalCta: {
    id: "get-started",
    title: txt("Start preparing for your exit exam today", "ለመውጫ ፈተናዎ ዛሬውኑ መዘጋጀት ይጀምሩ"),
    subtitle: txt("Learn, excel and earn.", "ተምረህ ሽልማት አግኝ!"),
    primary: txt("Create free account (+50 XP)", "ነጻ መለያ ይፍጠሩ (+50 XP)"),
    secondary: txt("Try the demo workspace"),
    demoNote: txt("The demo workspace uses sample data. No account needed."),
  },

  footer: {
    tagline: txt(
      "Exit exam prep for Ethiopian university freshmen: read, practise and withdraw the XP you earn.",
      "ለኢትዮጵያ ዩኒቨርሲቲ ፍሬሽማን ተማሪዎች የመውጫ ፈተና ዝግጅት፡ ያንብቡ፣ ይለማመዱ እና ያገኙትን XP ወጪ ያድርጉ።",
    ),
    columns: footerColumns,
    social: [] as FooterLink[], // TODO: social profile links. Hidden while empty.
    copyright: txt("All rights reserved.", "መብቱ በህግ የተጠበቀ ነው።"),
    navLabel: txt("Site links", "የድረ-ገጽ አገናኞች"),
  },
};

export type AiStudyMocks = typeof landingContent.aiStudy.mocks;
export type AiStudyTab = (typeof landingContent.aiStudy.tabs)[number];
export type ExamMockContent = typeof landingContent.mockExams.mock;
