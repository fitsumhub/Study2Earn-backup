/**
 * Reference guide & complete Ethiopian Ministry of Education (MoE) National Exit Exam
 * undergraduate program catalog organized by official academic category.
 *
 * Important:
 * - Only the 6 programs linked via `liveCourseId` currently ship playable practice banks.
 * - All remaining programs are accurately cataloged as `planned` so admins can track coverage
 *   and create new practice exams without inventing fake official papers or broken links.
 */

export type BlueprintTheme = {
  name: string;
  approxWeightPct?: number;
  courses: string[];
};

export type ExitProgramBlueprint = {
  courseId: string;
  program: string;
  stream: string;
  officialQuestionCount: number;
  officialDurationLabel: string;
  officialPassPct: number;
  themes: BlueprintTheme[];
};

export const EXIT_EXAM_CATEGORIES = [
  "Computing",
  "Engineering",
  "Health",
  "Business",
  "Natural Sciences",
  "Social Sciences",
  "Law",
  "Agriculture",
  "Education",
] as const;

export type ExitExamCategory = (typeof EXIT_EXAM_CATEGORIES)[number];

export type ExitProgramCatalogEntry = {
  code: string;
  name: string;
  degree: string;
  category: ExitExamCategory;
  track: "Natural Science" | "Social Science" | "Common";
  coreAreas: string[];
  /** Present only when Study2Earn already has a playable course in `examCourses`. */
  liveCourseId?: string;
};

export const MOE_EXIT_EXAM_STANDARD = {
  introducedYearEc: 2015,
  introducedAcademicYear: "2022/23",
  standardQuestions: 100,
  standardDurationRange: "120–180 min (2–3 hrs)",
  officialPassPercent: 50,
  bloomLevels: ["Remembering", "Understanding", "Applying", "Analyzing"] as const,
  disclaimer:
    "Practice sets only — aligned to MoE competency blueprints, not official or leaked MoE papers.",
} as const;

export const ETHIOPIA_EXIT_EXAM_CATALOG: ExitProgramCatalogEntry[] = [
  // ── Computing & IT ──
  {
    code: "CS-EXIT",
    name: "Computer Science",
    degree: "BSc",
    category: "Computing",
    track: "Natural Science",
    coreAreas: ["Algorithms & DSA", "Database Systems", "Operating Systems", "Networking", "Software Engineering", "AI & Security"],
    liveCourseId: "exit-cs",
  },
  {
    code: "SE-EXIT",
    name: "Software Engineering",
    degree: "BSc",
    category: "Computing",
    track: "Natural Science",
    coreAreas: ["Programming & OOP", "Requirements & Architecture", "Web & Mobile Dev", "SQA & Testing", "Project Management", "Security"],
    liveCourseId: "exit-se",
  },
  {
    code: "IT-EXIT",
    name: "Information Technology",
    degree: "BSc",
    category: "Computing",
    track: "Natural Science",
    coreAreas: ["Network Admin", "System Admin", "Databases", "Web Tech", "Cybersecurity", "Cloud & HCI"],
  },
  {
    code: "IS-EXIT",
    name: "Information Systems",
    degree: "BSc",
    category: "Computing",
    track: "Natural Science",
    coreAreas: ["Systems Analysis", "Database Design", "Enterprise Systems", "IT Governance", "Networking", "BI & Analytics"],
  },
  {
    code: "ISC-EXIT",
    name: "Information Science",
    degree: "BSc",
    category: "Computing",
    track: "Natural Science",
    coreAreas: ["Information Retrieval", "Knowledge Organization", "Databases", "Digital Libraries", "Networking"],
  },
  {
    code: "DS-EXIT",
    name: "Data Science",
    degree: "BSc",
    category: "Computing",
    track: "Natural Science",
    coreAreas: ["Statistical Modeling", "Machine Learning", "Data Engineering", "Visualization", "Python & SQL"],
  },
  {
    code: "CYB-EXIT",
    name: "Cyber Security",
    degree: "BSc",
    category: "Computing",
    track: "Natural Science",
    coreAreas: ["Cryptography", "Network Security", "Ethical Hacking", "Digital Forensics", "Secure Coding"],
  },
  {
    code: "AI-EXIT",
    name: "Artificial Intelligence",
    degree: "BSc",
    category: "Computing",
    track: "Natural Science",
    coreAreas: ["Machine Learning", "Deep Learning", "NLP", "Search & Reasoning", "Linear Algebra & Probability"],
  },

  // ── Engineering & Technology ──
  {
    code: "CIV-EXIT",
    name: "Civil Engineering",
    degree: "BSc",
    category: "Engineering",
    track: "Natural Science",
    coreAreas: ["Structural Design", "Geotechnical Eng", "Hydraulics", "Highway & Transport", "Construction Materials"],
  },
  {
    code: "ECE-EXIT",
    name: "Electrical & Computer Engineering",
    degree: "BSc",
    category: "Engineering",
    track: "Natural Science",
    coreAreas: ["Circuits & Electronics", "Power Systems", "Control Systems", "Communications", "Digital Systems"],
  },
  {
    code: "MECH-EXIT",
    name: "Mechanical Engineering",
    degree: "BSc",
    category: "Engineering",
    track: "Natural Science",
    coreAreas: ["Thermodynamics", "Fluid Mechanics", "Machine Design", "Manufacturing", "Dynamics & Mechanics"],
  },
  {
    code: "CHEME-EXIT",
    name: "Chemical Engineering",
    degree: "BSc",
    category: "Engineering",
    track: "Natural Science",
    coreAreas: ["Unit Operations", "Reaction Engineering", "Process Design", "Thermodynamics", "Mass & Heat Transfer"],
  },
  {
    code: "ARCH-EXIT",
    name: "Architecture",
    degree: "BSc",
    category: "Engineering",
    track: "Natural Science",
    coreAreas: ["Architectural Design", "Urban Planning", "Building Construction", "History & Theory", "Structural Systems"],
  },
  {
    code: "COTM-EXIT",
    name: "Construction Technology & Management",
    degree: "BSc",
    category: "Engineering",
    track: "Natural Science",
    coreAreas: ["Contract Admin", "Quantity Surveying", "Project Scheduling", "Concrete & Materials", "Cost Control"],
  },
  {
    code: "BME-EXIT",
    name: "Biomedical Engineering",
    degree: "BSc",
    category: "Engineering",
    track: "Natural Science",
    coreAreas: ["Medical Instrumentation", "Biomechanics", "Imaging Systems", "Biosignals", "Clinical Safety"],
  },
  {
    code: "IND-EXIT",
    name: "Industrial Engineering",
    degree: "BSc",
    category: "Engineering",
    track: "Natural Science",
    coreAreas: ["Operations Research", "Quality Control", "Production Planning", "Ergonomics", "Supply Chain"],
  },
  {
    code: "AUTO-EXIT",
    name: "Automotive Engineering",
    degree: "BSc",
    category: "Engineering",
    track: "Natural Science",
    coreAreas: ["Powertrain Systems", "Vehicle Dynamics", "Automotive Electronics", "Diagnostics", "Thermodynamics"],
  },
  {
    code: "HYD-EXIT",
    name: "Hydraulic & Water Resources Engineering",
    degree: "BSc",
    category: "Engineering",
    track: "Natural Science",
    coreAreas: ["Hydrology", "Open Channel Flow", "Irrigation Design", "Dam Engineering", "Water Supply"],
  },

  // ── Health Sciences & Medicine ──
  {
    code: "NURS-EXIT",
    name: "Comprehensive Nursing",
    degree: "BSc",
    category: "Health",
    track: "Natural Science",
    coreAreas: ["Medical-Surgical", "Maternal & RH", "Pediatrics", "Mental Health", "Community Health", "Research"],
    liveCourseId: "exit-nursing",
  },
  {
    code: "MD-EXIT",
    name: "Medicine (General Medicine)",
    degree: "MD",
    category: "Health",
    track: "Natural Science",
    coreAreas: ["Internal Medicine", "Surgery", "Pediatrics", "OB/GYN", "Psychiatry", "Public Health"],
  },
  {
    code: "PHARM-EXIT",
    name: "Pharmacy",
    degree: "BPharm",
    category: "Health",
    track: "Natural Science",
    coreAreas: ["Pharmacology", "Pharmaceutics", "Clinical Pharmacy", "Pharmaceutical Chemistry", "Pharmacognosy"],
  },
  {
    code: "MID-EXIT",
    name: "Midwifery",
    degree: "BSc",
    category: "Health",
    track: "Natural Science",
    coreAreas: ["Antenatal Care", "Intrapartum & Delivery", "Postnatal Care", "Emergency Obstetrics", "Reproductive Health"],
  },
  {
    code: "PH-EXIT",
    name: "Public Health (Health Officer)",
    degree: "BSc",
    category: "Health",
    track: "Natural Science",
    coreAreas: ["Epidemiology", "Biostatistics", "Environmental Health", "Health Promotion", "Communicable Diseases"],
  },
  {
    code: "MLS-EXIT",
    name: "Medical Laboratory Science",
    degree: "BSc",
    category: "Health",
    track: "Natural Science",
    coreAreas: ["Clinical Chemistry", "Hematology", "Microbiology", "Parasitology", "Immunology & Blood Bank"],
  },
  {
    code: "ENVH-EXIT",
    name: "Environmental Health",
    degree: "BSc",
    category: "Health",
    track: "Natural Science",
    coreAreas: ["Water & Sanitation", "Food Safety", "Waste Management", "Occupational Health", "Vector Control"],
  },
  {
    code: "HI-EXIT",
    name: "Health Informatics",
    degree: "BSc",
    category: "Health",
    track: "Natural Science",
    coreAreas: ["HMIS & DHIS2", "EHR Systems", "Biostatistics", "Health Databases", "Interoperability"],
  },
  {
    code: "DENT-EXIT",
    name: "Dental Medicine",
    degree: "DDM",
    category: "Health",
    track: "Natural Science",
    coreAreas: ["Oral Surgery", "Restorative Dentistry", "Periodontology", "Orthodontics", "Oral Pathology"],
  },
  {
    code: "RAD-EXIT",
    name: "Medical Radiology Technology",
    degree: "BSc",
    category: "Health",
    track: "Natural Science",
    coreAreas: ["Radiographic Positioning", "Radiation Physics", "CT & MRI Basics", "Radiation Protection", "Anatomy"],
  },
  {
    code: "ANES-EXIT",
    name: "Anesthesia",
    degree: "BSc",
    category: "Health",
    track: "Natural Science",
    coreAreas: ["Airway Management", "Pharmacology", "Regional Anesthesia", "Critical Care", "Patient Monitoring"],
  },

  // ── Business & Economics ──
  {
    code: "ACCT-EXIT",
    name: "Accounting & Finance",
    degree: "BA",
    category: "Business",
    track: "Social Science",
    coreAreas: ["Financial Reporting (IFRS)", "Cost & Mgmt Acct", "Auditing", "Ethiopian Tax Law", "Corporate Finance", "AIS"],
    liveCourseId: "exit-accounting",
  },
  {
    code: "MGMT-EXIT",
    name: "Management",
    degree: "BA",
    category: "Business",
    track: "Social Science",
    coreAreas: ["Principles of Mgmt", "HRM", "Organizational Behavior", "Strategic Mgmt", "Project Mgmt", "Operations"],
    liveCourseId: "exit-management",
  },
  {
    code: "ECON-EXIT",
    name: "Economics",
    degree: "BA",
    category: "Business",
    track: "Social Science",
    coreAreas: ["Microeconomics", "Macroeconomics", "Econometrics", "Development Economics", "Public Finance", "Trade"],
  },
  {
    code: "MKTG-EXIT",
    name: "Marketing Management",
    degree: "BA",
    category: "Business",
    track: "Social Science",
    coreAreas: ["Consumer Behavior", "Marketing Research", "Brand Strategy", "Digital Marketing", "Sales & Pricing"],
  },
  {
    code: "LSCM-EXIT",
    name: "Logistics & Supply Chain Management",
    degree: "BA",
    category: "Business",
    track: "Social Science",
    coreAreas: ["Procurement", "Inventory Mgmt", "Transport & Warehousing", "Supply Chain Analytics", "Operations"],
  },
  {
    code: "PADM-EXIT",
    name: "Public Administration & Dev. Mgmt",
    degree: "BA",
    category: "Business",
    track: "Social Science",
    coreAreas: ["Public Policy", "Governance", "Public Finance", "Local Government", "Development Planning"],
  },
  {
    code: "COOP-EXIT",
    name: "Cooperative Business Management",
    degree: "BA",
    category: "Business",
    track: "Social Science",
    coreAreas: ["Cooperative Principles", "Agribusiness", "Accounting", "Microfinance", "Rural Enterprise"],
  },
  {
    code: "TOUR-EXIT",
    name: "Tourism & Hotel Management",
    degree: "BA",
    category: "Business",
    track: "Social Science",
    coreAreas: ["Hospitality Operations", "Destination Mgmt", "Tour Guiding", "Marketing", "Sustainable Tourism"],
  },

  // ── Natural & Computational Sciences ──
  {
    code: "BIOL-EXIT",
    name: "Biology",
    degree: "BSc",
    category: "Natural Sciences",
    track: "Natural Science",
    coreAreas: ["Cell Biology", "Genetics", "Microbiology", "Ecology", "Botany & Zoology", "Physiology"],
  },
  {
    code: "CHEM-EXIT",
    name: "Chemistry",
    degree: "BSc",
    category: "Natural Sciences",
    track: "Natural Science",
    coreAreas: ["Organic", "Inorganic", "Analytical", "Physical Chemistry", "Spectroscopy"],
  },
  {
    code: "ICHEM-EXIT",
    name: "Industrial Chemistry",
    degree: "BSc",
    category: "Natural Sciences",
    track: "Natural Science",
    coreAreas: ["Chemical Processing", "Polymer Science", "Quality Assurance", "Industrial Synthesis", "Unit Ops"],
  },
  {
    code: "PHYS-EXIT",
    name: "Physics",
    degree: "BSc",
    category: "Natural Sciences",
    track: "Natural Science",
    coreAreas: ["Classical Mechanics", "Electromagnetism", "Quantum Mechanics", "Thermodynamics", "Modern Physics"],
  },
  {
    code: "MATH-EXIT",
    name: "Mathematics",
    degree: "BSc",
    category: "Natural Sciences",
    track: "Natural Science",
    coreAreas: ["Real & Complex Analysis", "Abstract Algebra", "Differential Equations", "Linear Algebra", "Numerical Methods"],
  },
  {
    code: "STAT-EXIT",
    name: "Statistics",
    degree: "BSc",
    category: "Natural Sciences",
    track: "Natural Science",
    coreAreas: ["Probability Theory", "Mathematical Statistics", "Regression", "Sampling Surveys", "Statistical Computing"],
  },
  {
    code: "GEOL-EXIT",
    name: "Geology",
    degree: "BSc",
    category: "Natural Sciences",
    track: "Natural Science",
    coreAreas: ["Mineralogy & Petrology", "Structural Geology", "Hydrogeology", "Geophysics", "Stratigraphy"],
  },

  // ── Social Sciences & Humanities ──
  {
    code: "CIVC-EXIT",
    name: "Civics & Ethical Studies",
    degree: "BA",
    category: "Social Sciences",
    track: "Social Science",
    coreAreas: ["Ethics", "Constitutionalism", "Democracy & Human Rights", "Global Affairs", "Civic Virtue"],
  },
  {
    code: "GEOG-EXIT",
    name: "Geography & Environmental Studies",
    degree: "BA",
    category: "Social Sciences",
    track: "Social Science",
    coreAreas: ["GIS & Remote Sensing", "Climatology", "Population & Urban Geography", "Ethiopian Geography", "Environment"],
  },
  {
    code: "HIST-EXIT",
    name: "History & Heritage Management",
    degree: "BA",
    category: "Social Sciences",
    track: "Social Science",
    coreAreas: ["Ethiopian History", "African & World History", "Historiography", "Heritage Conservation"],
  },
  {
    code: "JOUR-EXIT",
    name: "Journalism & Communication",
    degree: "BA",
    category: "Social Sciences",
    track: "Social Science",
    coreAreas: ["News Writing", "Media Law & Ethics", "Broadcast", "Public Relations", "Communication Theory"],
  },
  {
    code: "SOCI-EXIT",
    name: "Sociology",
    degree: "BA",
    category: "Social Sciences",
    track: "Social Science",
    coreAreas: ["Sociological Theory", "Research Methods", "Social Stratification", "Development Sociology", "Criminology"],
  },
  {
    code: "SW-EXIT",
    name: "Social Work",
    degree: "BSW",
    category: "Social Sciences",
    track: "Social Science",
    coreAreas: ["Casework", "Community Development", "Social Policy", "Child & Family Welfare", "Social Work Ethics"],
  },
  {
    code: "PSIR-EXIT",
    name: "Political Science & International Relations",
    degree: "BA",
    category: "Social Sciences",
    track: "Social Science",
    coreAreas: ["Political Theory", "Comparative Politics", "Foreign Policy", "IR Theory", "Diplomacy"],
  },
  {
    code: "PSYC-EXIT",
    name: "Psychology",
    degree: "BA",
    category: "Social Sciences",
    track: "Social Science",
    coreAreas: ["General & Developmental", "Cognitive Psychology", "Abnormal Psychology", "Counseling", "Psychological Testing"],
  },
  {
    code: "SPSC-EXIT",
    name: "Sport Science",
    degree: "BSc",
    category: "Social Sciences",
    track: "Common",
    coreAreas: ["Exercise Physiology", "Biomechanics", "Coaching", "Sports Nutrition", "PE Pedagogy"],
  },
  {
    code: "ENGL-EXIT",
    name: "English Language & Literature",
    degree: "BA",
    category: "Social Sciences",
    track: "Common",
    coreAreas: ["Linguistics", "Literature", "Academic Writing", "ELT Methodology", "Grammar & Discourse"],
  },
  {
    code: "AMHA-EXIT",
    name: "Amharic Language & Literature",
    degree: "BA",
    category: "Social Sciences",
    track: "Common",
    coreAreas: ["Ethiopic Linguistics", "Amharic Literature", "Philology", "Translation", "Pedagogy"],
  },
  {
    code: "AFAO-EXIT",
    name: "Afaan Oromo & Literature",
    degree: "BA",
    category: "Social Sciences",
    track: "Common",
    coreAreas: ["Linguistics", "Oral & Written Literature", "Translation", "Grammar", "Teaching Methods"],
  },

  // ── Law ──
  {
    code: "LAW-EXIT",
    name: "Law",
    degree: "LL.B",
    category: "Law",
    track: "Social Science",
    coreAreas: ["Private Law", "Public Law", "Civil & Criminal Procedure", "Evidence", "Employment & Business Law"],
    liveCourseId: "exit-law",
  },

  // ── Agriculture & Veterinary Sciences ──
  {
    code: "AGEC-EXIT",
    name: "Agricultural Economics",
    degree: "BSc",
    category: "Agriculture",
    track: "Natural Science",
    coreAreas: ["Farm Management", "Agricultural Marketing", "Agribusiness", "Rural Finance", "Policy Analysis"],
  },
  {
    code: "ANRS-EXIT",
    name: "Animal & Range Sciences",
    degree: "BSc",
    category: "Agriculture",
    track: "Natural Science",
    coreAreas: ["Animal Nutrition", "Breeding & Genetics", "Dairy & Poultry", "Rangeland Ecology", "Health"],
  },
  {
    code: "PLSC-EXIT",
    name: "Plant Sciences",
    degree: "BSc",
    category: "Agriculture",
    track: "Natural Science",
    coreAreas: ["Agronomy", "Soil Science", "Crop Protection", "Plant Breeding", "Seed Science"],
  },
  {
    code: "NRM-EXIT",
    name: "Natural Resources Management",
    degree: "BSc",
    category: "Agriculture",
    track: "Natural Science",
    coreAreas: ["Watershed Mgmt", "Soil & Water Conservation", "Biodiversity", "GIS", "Climate Adaptation"],
  },
  {
    code: "FOR-EXIT",
    name: "Forestry",
    degree: "BSc",
    category: "Agriculture",
    track: "Natural Science",
    coreAreas: ["Silviculture", "Agroforestry", "Forest Mensuration", "Wildlife", "Sustainable Forestry"],
  },
  {
    code: "HORT-EXIT",
    name: "Horticulture",
    degree: "BSc",
    category: "Agriculture",
    track: "Natural Science",
    coreAreas: ["Fruit & Vegetable Production", "Floriculture", "Post-Harvest Tech", "Greenhouse Mgmt", "Pathology"],
  },
  {
    code: "RDAE-EXIT",
    name: "Rural Development & Agricultural Extension",
    degree: "BSc",
    category: "Agriculture",
    track: "Social Science",
    coreAreas: ["Extension Methods", "Rural Sociology", "Innovation Systems", "Gender & Livelihoods", "Communication"],
  },
  {
    code: "DVM-EXIT",
    name: "Veterinary Medicine",
    degree: "DVM",
    category: "Agriculture",
    track: "Natural Science",
    coreAreas: ["Veterinary Pathology", "Pharmacology", "Surgery & Clinics", "Zoonoses", "Epidemiology"],
  },

  // ── Education ──
  {
    code: "EDPM-EXIT",
    name: "Educational Planning & Management",
    degree: "BA",
    category: "Education",
    track: "Social Science",
    coreAreas: ["School Leadership", "Policy & Planning", "Human Resource Mgmt", "Supervision", "Finance"],
  },
  {
    code: "ADEC-EXIT",
    name: "Adult Education & Community Development",
    degree: "BA",
    category: "Education",
    track: "Social Science",
    coreAreas: ["Andragogy", "Literacy Programs", "Community Mobilization", "Program Evaluation", "Lifelong Learning"],
  },
  {
    code: "PED-EXIT",
    name: "Pedagogy & Curriculum Studies",
    degree: "BA",
    category: "Education",
    track: "Social Science",
    coreAreas: ["Curriculum Design", "Instructional Methods", "Assessment", "Educational Psychology", "Action Research"],
  },
  {
    code: "SNE-EXIT",
    name: "Special Needs & Inclusive Education",
    degree: "BA",
    category: "Education",
    track: "Social Science",
    coreAreas: ["Inclusive Pedagogy", "Assessment & IEP", "Sign Language / Braille", "Disability Policy", "Guidance"],
  },
];

export const EXIT_PROGRAM_BLUEPRINTS: Record<string, ExitProgramBlueprint> = {
  "exit-cs": {
    courseId: "exit-cs",
    program: "BSc Computer Science",
    stream: "Natural & Computational Sciences",
    officialQuestionCount: 100,
    officialDurationLabel: "120–180 min",
    officialPassPct: 50,
    themes: [
      {
        name: "System Development",
        approxWeightPct: 27,
        courses: [
          "Software Engineering",
          "Web Programming",
          "Fundamentals & Advanced Database Systems",
        ],
      },
      {
        name: "Programming & Algorithms",
        approxWeightPct: 25,
        courses: [
          "Computer Programming",
          "Object-Oriented Programming",
          "Data Structures & Algorithms",
          "Design & Analysis of Algorithms",
        ],
      },
      {
        name: "Networking & Security",
        courses: [
          "Data Communication & Computer Networking",
          "Computer Security",
          "Network & System Administration",
        ],
      },
      {
        name: "Architecture & Operating Systems",
        courses: ["Operating Systems", "Computer Organization & Architecture"],
      },
      {
        name: "Intelligent Systems & Complexity",
        courses: [
          "Introduction to Artificial Intelligence",
          "Automata & Complexity Theory",
          "Compiler Design",
        ],
      },
    ],
  },
  "exit-se": {
    courseId: "exit-se",
    program: "BSc Software Engineering",
    stream: "Engineering & Technology",
    officialQuestionCount: 100,
    officialDurationLabel: "120–180 min",
    officialPassPct: 50,
    themes: [
      {
        name: "Problem Analysis & Programming",
        approxWeightPct: 41,
        courses: [
          "Computer Programming",
          "Object-Oriented Programming",
          "Data Structures & Algorithms",
        ],
      },
      {
        name: "Software Design & Construction",
        courses: [
          "Fundamentals of Software Engineering",
          "Requirements Engineering",
          "Software Architecture & Design",
        ],
      },
      {
        name: "Networking & Software Security",
        courses: ["Computer Networking", "Software Security"],
      },
      {
        name: "Project Management & Quality Assurance",
        courses: ["Software Project Management", "Software Quality Assurance"],
      },
      {
        name: "OS & Specialized Applications",
        courses: [
          "Operating Systems & System Programming",
          "Web Design & Programming",
          "Mobile Application Development",
        ],
      },
    ],
  },
  "exit-accounting": {
    courseId: "exit-accounting",
    program: "BA Accounting & Finance",
    stream: "Business & Economics",
    officialQuestionCount: 100,
    officialDurationLabel: "120–180 min",
    officialPassPct: 50,
    themes: [
      {
        name: "Financial Accounting & Reporting (IFRS/IPSAS)",
        approxWeightPct: 44,
        courses: [
          "Fundamentals of Accounting I & II",
          "Intermediate Financial Accounting I & II",
          "Advanced Financial Accounting I & II",
        ],
      },
      {
        name: "Cost & Management Accounting",
        courses: ["Cost Accounting I & II", "Management Accounting"],
      },
      {
        name: "Auditing & Ethiopian Tax Law",
        courses: ["Auditing I & II", "Ethiopian Tax Law (Income Tax, VAT, TOT)"],
      },
      {
        name: "Corporate Finance & Investment",
        courses: ["Principles of Corporate Finance", "Investment Analysis & Portfolio Mgmt"],
      },
      {
        name: "Accounting Information Systems",
        courses: ["Accounting Information Systems (AIS)", "ERP Frameworks"],
      },
    ],
  },
  "exit-management": {
    courseId: "exit-management",
    program: "BA Management",
    stream: "Business & Economics",
    officialQuestionCount: 100,
    officialDurationLabel: "120–180 min",
    officialPassPct: 50,
    themes: [
      {
        name: "Management Foundations & Leadership",
        courses: ["Principles of Management", "Organizational Behavior"],
      },
      {
        name: "Human Resources & Strategy",
        courses: ["Human Resource Management", "Strategic Management"],
      },
      {
        name: "Operations, Projects & Quality",
        courses: ["Project Management", "Operations & Quality Management"],
      },
    ],
  },
  "exit-law": {
    courseId: "exit-law",
    program: "LL.B Law",
    stream: "Social Sciences & Humanities",
    officialQuestionCount: 100,
    officialDurationLabel: "120–180 min",
    officialPassPct: 50,
    themes: [
      {
        name: "Private Law",
        approxWeightPct: 34,
        courses: [
          "Law of Contracts",
          "Extra-Contractual Liabilities (Torts)",
          "Property, Family & Successions Law",
          "Law of Traders & Business Organizations",
        ],
      },
      {
        name: "Public Law",
        approxWeightPct: 34,
        courses: [
          "FDRE Constitutional Law & Federalism",
          "Criminal Law I & II",
          "Tax Law",
          "Public International, Human Rights & Environmental Law",
        ],
      },
      {
        name: "Procedure & Legal Skills",
        courses: ["Civil Procedure", "Criminal Procedure", "Law of Evidence", "Legal Ethics"],
      },
      {
        name: "Miscellaneous & Specialized Laws",
        courses: [
          "Employment Law",
          "Investment Law",
          "Banking & Insurance Law",
          "Conflicts of Laws",
        ],
      },
    ],
  },
  "exit-nursing": {
    courseId: "exit-nursing",
    program: "BSc Comprehensive Nursing",
    stream: "Health Sciences",
    officialQuestionCount: 100,
    officialDurationLabel: "120–180 min",
    officialPassPct: 50,
    themes: [
      {
        name: "Patient Care (Clinical Core)",
        approxWeightPct: 77,
        courses: [
          "Foundations of Nursing I & II",
          "Medical-Surgical Nursing I & II",
          "Pediatric & Child Health Nursing",
          "Maternity & Reproductive Health Nursing",
          "Mental Health Nursing",
        ],
      },
      {
        name: "Research & Epidemiology",
        approxWeightPct: 10,
        courses: ["Nursing Research Methods", "Epidemiology & Biostatistics"],
      },
      {
        name: "Leadership & Community Health",
        courses: ["Nursing Leadership & Management", "Community Health Nursing"],
      },
    ],
  },
};

export function getExitBlueprint(courseId: string): ExitProgramBlueprint | undefined {
  return EXIT_PROGRAM_BLUEPRINTS[courseId];
}
