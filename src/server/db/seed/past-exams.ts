import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

import { getStorage } from "../../storage/adapter.server";
import type { Db } from "../client.server";

type PageSpec = {
  university: string;
  headerSub: string;
  course: string;
  examMeta: string;
  pageLabel: string;
  sections: Array<{ heading: string; lines: string[] }>;
};

const escXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function renderExamPhotoWebp(
  spec: PageSpec,
): Promise<{ data: Uint8Array; width: number; height: number }> {
  const width = 1240;
  const height = 1754;
  let y = 260;
  const blocks: string[] = [];

  for (const sec of spec.sections) {
    blocks.push(
      `<text x="92" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="25" font-weight="700" fill="#0f294a">${escXml(sec.heading)}</text>`,
    );
    y += 42;
    for (const line of sec.lines) {
      blocks.push(
        `<text x="108" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="21" fill="#1e293b">${escXml(line)}</text>`,
      );
      y += 36;
    }
    y += 28;
  }

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#fcfbf7"/>
  <rect x="44" y="44" width="${width - 88}" height="${height - 88}" rx="10" fill="none" stroke="#cbd5e1" stroke-width="2"/>
  <rect x="44" y="44" width="${width - 88}" height="156" rx="10" fill="#0f294a"/>
  <text x="92" y="102" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700" fill="#ffffff">${escXml(spec.university)}</text>
  <text x="92" y="136" font-family="Arial, Helvetica, sans-serif" font-size="19" fill="#cbd5e1">${escXml(spec.headerSub)}</text>
  <text x="92" y="172" font-family="Arial, Helvetica, sans-serif" font-size="21" font-weight="700" fill="#facc15">${escXml(spec.course)}</text>
  <text x="${width - 92}" y="172" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="18" fill="#e2e8f0">${escXml(spec.examMeta)}</text>
  <line x1="92" y1="224" x2="${width - 92}" y2="224" stroke="#e2e8f0" stroke-width="2"/>
  ${blocks.join("\n  ")}
  <line x1="92" y1="${height - 108}" x2="${width - 92}" y2="${height - 108}" stroke="#e2e8f0" stroke-width="1.5"/>
  <text x="92" y="${height - 72}" font-family="Arial, Helvetica, sans-serif" font-size="17" fill="#64748b">Study2Earn Verified Student Archive · Camera/Scan Edition</text>
  <text x="${width - 92}" y="${height - 72}" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="700" fill="#0f294a">${escXml(spec.pageLabel)}</text>
</svg>`;

  const out = await sharp(Buffer.from(svg, "utf8"))
    .webp({ quality: 88 })
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(out.data), width: out.info.width, height: out.info.height };
}

async function pdfPageCount(bytes: Uint8Array): Promise<number | null> {
  try {
    const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as typeof import("pdfjs-dist");
    const task = pdfjs.getDocument({
      data: new Uint8Array(bytes),
      isEvalSupported: false,
      useSystemFonts: false,
      disableFontFace: true,
      verbosity: 0,
    });
    const doc = await task.promise;
    const pages = doc.numPages;
    await doc.destroy();
    return pages;
  } catch {
    return null;
  }
}

async function ensureStoredFile(
  db: Db,
  opts: {
    data: Uint8Array;
    kind: "pdf" | "image";
    mime: string;
    name: string;
    width?: number | null;
    height?: number | null;
    pageCount?: number | null;
    uploadedBy: string | null;
  },
): Promise<string> {
  const sha = createHash("sha256").update(opts.data).digest("hex");
  const existing = await db.query<{ id: string }>(
    `select id from files where sha256 = $1 and kind = $2 limit 1`,
    [sha, opts.kind],
  );
  if (existing.rows[0]) {
    await db.query(
      `update files set visibility = 'public' where id = $1 and visibility <> 'public'`,
      [existing.rows[0].id],
    );
    return existing.rows[0].id;
  }
  const id = randomUUID();
  const ext = opts.kind === "pdf" ? "pdf" : "webp";
  const key = `seed/${id}.${ext}`;
  await getStorage().put(key, opts.data, opts.mime);
  await db.query(
    `insert into files (id, storage_key, kind, visibility, mime, original_name, size_bytes, sha256, width, height, page_count, uploaded_by)
     values ($1, $2, $3, 'public', $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      id,
      key,
      opts.kind,
      opts.mime,
      opts.name,
      opts.data.byteLength,
      sha,
      opts.width ?? null,
      opts.height ?? null,
      opts.pageCount ?? null,
      opts.uploadedBy,
    ],
  );
  return id;
}

async function findUniversityId(db: Db, needles: string[]): Promise<string | null> {
  const rows = (
    await db.query<{ id: string; slug: string; short_name: string | null; name: string }>(
      `select id, slug, short_name, name from universities where is_active`,
    )
  ).rows;
  for (const n of needles) {
    const lc = n.toLowerCase();
    const hit = rows.find(
      (r) =>
        r.slug.toLowerCase() === lc ||
        (r.short_name ?? "").toLowerCase() === lc ||
        r.name.toLowerCase().includes(lc),
    );
    if (hit) return hit.id;
  }
  return rows[0]?.id ?? null;
}

async function findDepartment(
  db: Db,
  slug: string,
): Promise<{ id: string; facultyId: string | null } | null> {
  const r = (
    await db.query<{ id: string; faculty_id: string | null }>(
      `select id, faculty_id from departments where slug = $1 and is_active limit 1`,
      [slug],
    )
  ).rows[0];
  return r ? { id: r.id, facultyId: r.faculty_id } : null;
}

async function findCourse(
  db: Db,
  slug: string,
): Promise<{ id: string; name: string; code: string | null } | null> {
  const r = (
    await db.query<{ id: string; name: string; code: string | null }>(
      `select id, name, code from courses where slug = $1 and is_active limit 1`,
      [slug],
    )
  ).rows[0];
  return r ?? null;
}

export async function seedPastExams(db: Db): Promise<boolean> {
  let added = false;
  const adminRow = (
    await db.query<{ id: string }>(
      `select id from users where role = 'admin' order by created_at asc limit 1`,
    )
  ).rows[0];
  const selamRow = (
    await db.query<{ id: string }>(
      `select id from users where lower(email) = 'selamawit@aau.edu.et' limit 1`,
    )
  ).rows[0];
  const yonasRow = (
    await db.query<{ id: string }>(
      `select id from users where lower(email) = 'yonas@ju.edu.et' limit 1`,
    )
  ).rows[0];
  const reviewerId = adminRow?.id ?? null;

  const insertExamIfMissing = async (spec: {
    slug: string;
    title: string;
    universityNeedles: string[];
    departmentSlug: string;
    courseSlug: string;
    fallbackCourse: { name: string; code: string | null };
    yearStart: number;
    semester: "1" | "2" | "summer" | "unspecified";
    examType:
      | "midterm"
      | "final"
      | "quiz"
      | "exit"
      | "assignment"
      | "solution"
      | "answer_sheet"
      | "other";
    language: "en" | "am" | "other";
    description: string;
    fileId: string;
    extraFileIds?: string[];
    answerFileId?: string | null;
    answerExtraFileIds?: string[];
    pageCount: number | null;
    submittedBy: string | null;
    uploaderName: string;
    views: number;
    downloads: number;
  }) => {
    const exists = await db.query(`select 1 from exams where slug = $1`, [spec.slug]);
    if (exists.rows.length) return;
    const uniId = await findUniversityId(db, spec.universityNeedles);
    const dept = await findDepartment(db, spec.departmentSlug);
    const course = await findCourse(db, spec.courseSlug);
    await db.query(
      `insert into exams (
         slug, title, university_id, faculty_id, department_id, course_id, course_name, course_code,
         year_start, semester, exam_type, language, description,
         file_id, extra_file_ids, answer_file_id, answer_extra_file_ids, page_count, access_tier,
         verification_status, verified_by, verified_at, published_at, submitted_by, uploader_name,
         view_count, download_count
       ) values (
         $1,$2,$3,$4,$5,$6,$7,$8,
         $9,$10,$11,$12,$13,
         $14,$15,$16,$17,$18,'free',
         'verified',$19,now(),now(),$20,$21,
         $22,$23
       )`,
      [
        spec.slug,
        spec.title,
        uniId,
        dept?.facultyId ?? null,
        dept?.id ?? null,
        course?.id ?? null,
        course?.name ?? spec.fallbackCourse.name,
        course?.code ?? spec.fallbackCourse.code,
        spec.yearStart,
        spec.semester,
        spec.examType,
        spec.language,
        spec.description,
        spec.fileId,
        spec.extraFileIds ?? [],
        spec.answerFileId ?? null,
        spec.answerExtraFileIds ?? [],
        spec.pageCount,
        reviewerId,
        spec.submittedBy,
        spec.uploaderName,
        spec.views,
        spec.downloads,
      ],
    );
    added = true;
  };

  // 1. Native Photo-Only Exam (3 pages + 1 photo Answer Key) — General Chemistry Final · AAU
  const chemPages = await Promise.all([
    renderExamPhotoWebp({
      university: "Addis Ababa University · College of Natural & Computational Sciences",
      headerSub: "Department of Chemistry · Freshman Common Course Final Examination",
      course: "General Chemistry (Chem 1012)",
      examMeta: "2016 E.C. · Sem I · Time: 2h 30m",
      pageLabel: "Photo Page 1 of 3",
      sections: [
        {
          heading: "General Instructions",
          lines: [
            "1. Attempt all questions neatly on the provided answer booklet.",
            "2. Useful constants: R = 0.0821 L*atm/(mol*K) = 8.314 J/(mol*K), NA = 6.022 x 10^23.",
          ],
        },
        {
          heading: "Part I — Multiple Choice (20 pts, 2 pts each)",
          lines: [
            "1. Which quantum number describes the three-dimensional orientation of an orbital?",
            "   A. Principal (n)      B. Azimuthal (l)      C. Magnetic (ml)      D. Spin (ms)",
            "",
            "2. What is the empirical formula of a compound with 40.0% C, 6.7% H, and 53.3% O by mass?",
            "   A. CHO                B. CH2O               C. C2H4O2             D. C3H6O3",
            "",
            "3. Which molecule exhibits sp2 hybridization around the central carbon atom?",
            "   A. CH4                B. C2H4               C. C2H2               D. CO2",
            "",
            "4. Increasing temperature in an endothermic reversible reaction shifts equilibrium toward:",
            "   A. Reactants          B. Products           C. No change          D. Catalyst site",
            "",
            "5. What is the pH of a 0.001 M aqueous HCl solution at 25°C?",
            "   A. 1.0                B. 2.0                C. 3.0                D. 11.0",
          ],
        },
      ],
    }),
    renderExamPhotoWebp({
      university: "Addis Ababa University · College of Natural & Computational Sciences",
      headerSub: "Department of Chemistry · Freshman Common Course Final Examination",
      course: "General Chemistry (Chem 1012)",
      examMeta: "2016 E.C. · Sem I",
      pageLabel: "Photo Page 2 of 3",
      sections: [
        {
          heading: "Part II — Short Answer & Stoichiometry (20 pts)",
          lines: [
            "6. Define limiting reactant and calculate theoretical yield when 12.0 g Mg reacts with 16.0 g O2:",
            "   Reaction:  2 Mg(s) + O2(g) -> 2 MgO(s)   [Molar masses: Mg = 24.3 g/mol, O = 16.0 g/mol]",
            "",
            "7. Balance the following redox reaction in acidic medium using the half-reaction method:",
            "   MnO4-(aq) + Fe^2+(aq) -> Mn^2+(aq) + Fe^3+(aq)",
            "",
            "8. Explain why the first ionization energy of Nitrogen (Z=7) exceeds that of Oxygen (Z=8).",
          ],
        },
        {
          heading: "Part III — Chemical Equilibrium & Thermodynamics (20 pts)",
          lines: [
            "9. For N2(g) + 3 H2(g) <=> 2 NH3(g), Kp = 4.34 x 10^-3 at 300 deg C. Calculate Kc.",
            "",
            "10. A 25.0 mL sample of 0.10 M CH3COOH (Ka = 1.8 × 10⁻⁵) is titrated with 0.10 M NaOH.",
            "    Find the pH (a) before adding base, and (b) at the half-equivalence point.",
          ],
        },
      ],
    }),
    renderExamPhotoWebp({
      university: "Addis Ababa University · College of Natural & Computational Sciences",
      headerSub: "Department of Chemistry · Freshman Common Course Final Examination",
      course: "General Chemistry (Chem 1012)",
      examMeta: "2016 E.C. · Sem I",
      pageLabel: "Photo Page 3 of 3",
      sections: [
        {
          heading: "Part IV — Electrochemistry & Gas Laws (20 pts)",
          lines: [
            "11. A 4.0 L rigid vessel holds CO2 at 2.5 atm and 27°C. Calculate moles of CO2 present.",
            "",
            "12. Given standard reduction potentials E0(Zn^2+/Zn) = -0.76 V and E0(Cu^2+/Cu) = +0.34 V:",
            "    (a) Write the overall spontaneous cell reaction and standard cell potential E0_cell.",
            "    (b) Sketch the galvanic cell indicating anode, cathode, and electron flow direction.",
            "    (c) Compute Delta G0 for the cell reaction at 298 K (F = 96,485 C/mol).",
          ],
        },
      ],
    }),
  ]);
  const chemAnsPhoto = await renderExamPhotoWebp({
    university: "Addis Ababa University · Student Study Solution Key",
    headerSub: "Chem 1012 Marking Scheme & Worked Steps",
    course: "General Chemistry (Chem 1012) — Answer Key",
    examMeta: "2016 E.C. · Verified Key",
    pageLabel: "Answer Photo 1 of 1",
    sections: [
      {
        heading: "Part I — Multiple Choice Key",
        lines: [
          "1. C (Magnetic ml)   2. B (CH2O)   3. B (C2H4)   4. B (Products)   5. C (pH = 3.0)",
        ],
      },
      {
        heading: "Parts II–IV — Worked Highlights",
        lines: [
          "6. n(Mg) = 12.0/24.3 = 0.494 mol; n(O2) = 16.0/32.0 = 0.50 mol -> Mg is limiting; 19.9 g MgO.",
          "7. Balanced: MnO4- + 5 Fe^2+ + 8 H+ -> Mn^2+ + 5 Fe^3+ + 4 H2O.",
          "9. Delta n = 2 - 4 = -2; Kc = Kp / (RT)^(-2) = 4.34e-3 x (0.0821 x 573)^2 = 9.61.",
          "10. (a) pH = 2.87   (b) pH = pKa = 4.74 at half-equivalence.",
          "12. E0_cell = +0.34 - (-0.76) = +1.10 V; Delta G0 = -2(96485)(1.10) = -212.3 kJ.",
        ],
      },
    ],
  });

  const chemIds = await Promise.all(
    chemPages.map((p, i) =>
      ensureStoredFile(db, {
        data: p.data,
        kind: "image",
        mime: "image/webp",
        name: `aau-chem-1012-final-page-${i + 1}.webp`,
        width: p.width,
        height: p.height,
        uploadedBy: selamRow?.id ?? reviewerId,
      }),
    ),
  );
  const chemAnsId = await ensureStoredFile(db, {
    data: chemAnsPhoto.data,
    kind: "image",
    mime: "image/webp",
    name: "aau-chem-1012-answer-key.webp",
    width: chemAnsPhoto.width,
    height: chemAnsPhoto.height,
    uploadedBy: selamRow?.id ?? reviewerId,
  });
  await insertExamIfMissing({
    slug: "aau-general-chemistry-chem-1012-final-2016",
    title: "General Chemistry (Chem 1012) — Final exam, Semester I 2016 E.C. (2023/24) · AAU",
    universityNeedles: ["aau", "addis ababa"],
    departmentSlug: "chemistry",
    courseSlug: "general-chemistry",
    fallbackCourse: { name: "General Chemistry", code: "Chem 1012" },
    yearStart: 2023,
    semester: "1",
    examType: "final",
    language: "en",
    description:
      "Verified 3-page photo capture of the Addis Ababa University General Chemistry (Chem 1012) Final Exam plus a worked solution photo key covering stoichiometry, equilibrium, titration curves, and electrochemistry.",
    fileId: chemIds[0],
    extraFileIds: chemIds.slice(1),
    answerFileId: chemAnsId,
    pageCount: chemIds.length,
    submittedBy: selamRow?.id ?? reviewerId,
    uploaderName: "Selamawit",
    views: 418,
    downloads: 164,
  });

  // 2. Native Photo-Only Exam (2 pages) — General Physics Midterm · Jimma University
  const physPages = await Promise.all([
    renderExamPhotoWebp({
      university: "Jimma University · College of Natural Sciences",
      headerSub: "Department of Physics · Midterm Examination",
      course: "General Physics (Phys 1011)",
      examMeta: "2017 E.C. · Sem I · Time: 1h 30m",
      pageLabel: "Photo Page 1 of 2",
      sections: [
        {
          heading: "Part I — Conceptual & Multiple Choice (15 pts)",
          lines: [
            "1. A stone thrown vertically upward reaches max height H. At the top, acceleration is:",
            "   A. 0 m/s^2      B. 9.8 m/s^2 upward      C. 9.8 m/s^2 downward     D. Infinite",
            "",
            "2. Two vectors A = 3i + 4j and B = 6i - 8j are given. Find the dot product A . B:",
            "   A. 50           B. -14                   C. 14                      D. 0",
            "",
            "3. A block slides down a frictionless incline of 30 deg. Its acceleration equals:",
            "   A. g cos(30)    B. g sin(30)             C. g tan(30)               D. g",
          ],
        },
      ],
    }),
    renderExamPhotoWebp({
      university: "Jimma University · College of Natural Sciences",
      headerSub: "Department of Physics · Midterm Examination",
      course: "General Physics (Phys 1011)",
      examMeta: "2017 E.C. · Sem I",
      pageLabel: "Photo Page 2 of 2",
      sections: [
        {
          heading: "Part II — Worked Problems (25 pts)",
          lines: [
            "4. Projectile Motion (12 pts): A football is kicked from level ground at 24 m/s and 37 deg.",
            "   (Take sin 37 = 0.6, cos 37 = 0.8, g = 10 m/s^2).",
            "   (a) Find maximum height reached and total time of flight.",
            "   (b) Calculate horizontal range before landing back on level ground.",
            "",
            "5. Work & Energy (13 pts): A 4.0 kg box moving at 6.0 m/s enters a rough floor (uk = 0.25).",
            "   Use the work-energy theorem to find how far the box slides before stopping.",
          ],
        },
      ],
    }),
  ]);
  const physIds = await Promise.all(
    physPages.map((p, i) =>
      ensureStoredFile(db, {
        data: p.data,
        kind: "image",
        mime: "image/webp",
        name: `ju-phys-1011-midterm-page-${i + 1}.webp`,
        width: p.width,
        height: p.height,
        uploadedBy: yonasRow?.id ?? reviewerId,
      }),
    ),
  );
  await insertExamIfMissing({
    slug: "ju-general-physics-phys-1011-midterm-2017",
    title: "General Physics (Phys 1011) — Midterm exam, Semester I 2017 E.C. (2024/25) · JU",
    universityNeedles: ["ju", "jimma"],
    departmentSlug: "physics",
    courseSlug: "general-physics",
    fallbackCourse: { name: "General Physics", code: "Phys 1011" },
    yearStart: 2024,
    semester: "1",
    examType: "midterm",
    language: "en",
    description:
      "Clear 2-page exam photo set for Jimma University General Physics (Phys 1011) Midterm covering vectors, projectile motion, Newton's laws, and work-energy theorem.",
    fileId: physIds[0],
    extraFileIds: physIds.slice(1),
    pageCount: physIds.length,
    submittedBy: yonasRow?.id ?? reviewerId,
    uploaderName: "Yonas",
    views: 312,
    downloads: 118,
  });

  // 3. Native Photo-Only Exam (2 pages) — Emerging Technologies · AASTU
  const emtePages = await Promise.all([
    renderExamPhotoWebp({
      university: "Addis Ababa Science & Technology University (AASTU)",
      headerSub: "Freshman Engineering Directorate · Exam Booklet Photo",
      course: "Introduction to Emerging Technologies (EmTe 1012)",
      examMeta: "2016 E.C. · Sem II",
      pageLabel: "Photo Page 1 of 2",
      sections: [
        {
          heading: "Section A — True / False & Multiple Choice (20 pts)",
          lines: [
            "1. Which Industrial Revolution introduced cyber-physical systems and cloud computing?",
            "   A. Industry 2.0      B. Industry 3.0      C. Industry 4.0      D. Industry 1.0",
            "",
            "2. Differentiate clearly between Narrow AI (ANI) and General AI (AGI) with examples.",
            "3. In IoT architecture, explain the role of Sensors/Actuators vs Edge Gateways.",
          ],
        },
      ],
    }),
    renderExamPhotoWebp({
      university: "Addis Ababa Science & Technology University (AASTU)",
      headerSub: "Freshman Engineering Directorate · Exam Booklet Photo",
      course: "Introduction to Emerging Technologies (EmTe 1012)",
      examMeta: "2016 E.C. · Sem II",
      pageLabel: "Photo Page 2 of 2",
      sections: [
        {
          heading: "Section B — Short Essays & Applied Computing (20 pts)",
          lines: [
            "4. Contrast Augmented Reality (AR), Virtual Reality (VR), and Mixed Reality (MR).",
            "5. Explain why Big Data is characterized by Volume, Velocity, Variety, and Veracity.",
            "6. Give two practical Ethiopian agriculture or healthcare applications using IoT + AI.",
          ],
        },
      ],
    }),
  ]);
  const emteIds = await Promise.all(
    emtePages.map((p, i) =>
      ensureStoredFile(db, {
        data: p.data,
        kind: "image",
        mime: "image/webp",
        name: `aastu-emte-1012-page-${i + 1}.webp`,
        width: p.width,
        height: p.height,
        uploadedBy: reviewerId,
      }),
    ),
  );
  await insertExamIfMissing({
    slug: "aastu-emerging-technologies-emte-1012-midterm-2016",
    title:
      "Introduction to Emerging Technologies (EmTe 1012) — Midterm exam, Semester II 2016 E.C. (2023/24) · AASTU",
    universityNeedles: ["aastu", "adama", "science and technology"],
    departmentSlug: "computer-science",
    courseSlug: "introduction-to-emerging-technologies",
    fallbackCourse: { name: "Introduction to Emerging Technologies", code: "EmTe 1012" },
    yearStart: 2023,
    semester: "2",
    examType: "midterm",
    language: "en",
    description:
      "2-page camera capture of AASTU EmTe 1012 exam questions covering Industry 4.0, AI foundations, IoT sensor networks, AR/VR, and Big Data 4Vs.",
    fileId: emteIds[0],
    extraFileIds: emteIds.slice(1),
    pageCount: emteIds.length,
    submittedBy: reviewerId,
    uploaderName: "Fitsum",
    views: 254,
    downloads: 91,
  });

  // 4. Real PDF from public/pdfs: CivicMidExam–WolaitaSodoUniversity.pdf
  const civicPath = join(process.cwd(), "public", "pdfs", "CivicMidExam–WolaitaSodoUniversity.pdf");
  if (existsSync(civicPath)) {
    const bytes = new Uint8Array(readFileSync(civicPath));
    const pages = await pdfPageCount(bytes);
    const fid = await ensureStoredFile(db, {
      data: bytes,
      kind: "pdf",
      mime: "application/pdf",
      name: "CivicMidExam-WolaitaSodoUniversity.pdf",
      pageCount: pages,
      uploadedBy: reviewerId,
    });
    await insertExamIfMissing({
      slug: "wsu-moral-and-civic-education-civc-1012-midterm-2016",
      title:
        "Moral and Civic Education (Civc 1012) — Midterm exam, Semester I 2016 E.C. (2023/24) · WSU",
      universityNeedles: ["wsu", "wolaita"],
      departmentSlug: "political-science-and-international-relations",
      courseSlug: "moral-and-civic-education",
      fallbackCourse: { name: "Moral and Civic Education", code: "Civc 1012" },
      yearStart: 2023,
      semester: "1",
      examType: "midterm",
      language: "en",
      description:
        "Actual Wolaita Sodo University Moral & Civic Education (Civc 1012) freshman midterm PDF exam.",
      fileId: fid,
      pageCount: pages,
      submittedBy: reviewerId,
      uploaderName: "Study2Earn",
      views: 389,
      downloads: 175,
    });
  }

  // 5. Real PDF + Answer key: Logic and Critical Thinking
  const logicPath = join(
    process.cwd(),
    "public",
    "pdfs",
    "Logic and Critical Thinking (Final) (1)  FINAL.pdf",
  );
  const logicAnsPath = join(
    process.cwd(),
    "public",
    "pdfs",
    "ANSWER_Patrick_Hurley_A_Concise_Introduction_To_Logic_Exercise_Answers.pdf",
  );
  if (existsSync(logicPath)) {
    const bytes = new Uint8Array(readFileSync(logicPath));
    const pages = await pdfPageCount(bytes);
    const fid = await ensureStoredFile(db, {
      data: bytes,
      kind: "pdf",
      mime: "application/pdf",
      name: "Logic-and-Critical-Thinking-Final.pdf",
      pageCount: pages,
      uploadedBy: reviewerId,
    });
    let ansId: string | null = null;
    if (existsSync(logicAnsPath)) {
      const aBytes = new Uint8Array(readFileSync(logicAnsPath));
      const aPages = await pdfPageCount(aBytes);
      ansId = await ensureStoredFile(db, {
        data: aBytes,
        kind: "pdf",
        mime: "application/pdf",
        name: "Logic-Exercise-Answers.pdf",
        pageCount: aPages,
        uploadedBy: reviewerId,
      });
    }
    await insertExamIfMissing({
      slug: "hu-logic-and-critical-thinking-phil-1012-final-2016",
      title:
        "Logic and Critical Thinking (Phil 1012) — Final exam, Semester II 2016 E.C. (2023/24) · HU",
      universityNeedles: ["hu", "hawassa"],
      departmentSlug: "philosophy",
      courseSlug: "logic-and-critical-thinking",
      fallbackCourse: { name: "Logic and Critical Thinking", code: "Phil 1012" },
      yearStart: 2023,
      semester: "2",
      examType: "final",
      language: "en",
      description:
        "Complete Logic and Critical Thinking (Phil 1012) final exam pack paired with Hurley logic exercise answers.",
      fileId: fid,
      answerFileId: ansId,
      pageCount: pages,
      submittedBy: reviewerId,
      uploaderName: "Study2Earn",
      views: 447,
      downloads: 210,
    });
  }

  // 6. Real PDF + Answer key: Mathematics for Natural Sciences
  const mathPath = join(process.cwd(), "public", "pdfs", "Mathematics for Natural Science.pdf");
  const mathAnsPath = join(
    process.cwd(),
    "public",
    "pdfs",
    "Maths exercise answer for cha 1-4-1.pdf",
  );
  if (existsSync(mathPath)) {
    const bytes = new Uint8Array(readFileSync(mathPath));
    const pages = await pdfPageCount(bytes);
    const fid = await ensureStoredFile(db, {
      data: bytes,
      kind: "pdf",
      mime: "application/pdf",
      name: "Mathematics-for-Natural-Science.pdf",
      pageCount: pages,
      uploadedBy: reviewerId,
    });
    let ansId: string | null = null;
    if (existsSync(mathAnsPath)) {
      const aBytes = new Uint8Array(readFileSync(mathAnsPath));
      const aPages = await pdfPageCount(aBytes);
      ansId = await ensureStoredFile(db, {
        data: aBytes,
        kind: "pdf",
        mime: "application/pdf",
        name: "Maths-Exercise-Answer-Ch1-4.pdf",
        pageCount: aPages,
        uploadedBy: reviewerId,
      });
    }
    await insertExamIfMissing({
      slug: "bdu-mathematics-for-natural-sciences-math-1011-final-2015",
      title:
        "Mathematics for Natural Sciences (Math 1011) — Final exam, Semester I 2015 E.C. (2022/23) · BDU",
      universityNeedles: ["bdu", "bahir dar"],
      departmentSlug: "mathematics",
      courseSlug: "mathematics-for-natural-sciences",
      fallbackCourse: { name: "Mathematics for Natural Sciences", code: "Math 1011" },
      yearStart: 2022,
      semester: "1",
      examType: "final",
      language: "en",
      description:
        "Comprehensive Mathematics for Natural Sciences (Math 1011) PDF pack with worked Chapter 1–4 solution sheet.",
      fileId: fid,
      answerFileId: ansId,
      pageCount: pages,
      submittedBy: reviewerId,
      uploaderName: "Study2Earn",
      views: 529,
      downloads: 248,
    });
  }

  return added;
}
