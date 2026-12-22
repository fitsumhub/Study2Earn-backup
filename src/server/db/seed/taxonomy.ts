/**
 * Reference taxonomy for the past-exam archive. This is REFERENCE DATA (the institutions and
 * subject areas students filter by), not content: admins can edit, add and retire any of it from
 * the CMS. Course codes are only filled in where the common-course code is well established —
 * everything else is left null for an admin to complete, rather than guessed.
 */

export type SeedUniversity = {
  slug: string;
  name: string;
  am?: string;
  short?: string;
  city?: string;
};

export const UNIVERSITIES: SeedUniversity[] = [
  {
    slug: "addis-ababa-university",
    name: "Addis Ababa University",
    am: "አዲስ አበባ ዩኒቨርሲቲ",
    short: "AAU",
    city: "Addis Ababa",
  },
  {
    slug: "addis-ababa-science-and-technology-university",
    name: "Addis Ababa Science and Technology University",
    am: "አዲስ አበባ ሳይንስና ቴክኖሎጂ ዩኒቨርሲቲ",
    short: "AASTU",
    city: "Addis Ababa",
  },
  {
    slug: "adama-science-and-technology-university",
    name: "Adama Science and Technology University",
    am: "አዳማ ሳይንስና ቴክኖሎጂ ዩኒቨርሲቲ",
    short: "ASTU",
    city: "Adama",
  },
  { slug: "ambo-university", name: "Ambo University", am: "አምቦ ዩኒቨርሲቲ", city: "Ambo" },
  {
    slug: "arba-minch-university",
    name: "Arba Minch University",
    am: "አርባ ምንጭ ዩኒቨርሲቲ",
    short: "AMU",
    city: "Arba Minch",
  },
  { slug: "arsi-university", name: "Arsi University", am: "አርሲ ዩኒቨርሲቲ", city: "Asella" },
  { slug: "assosa-university", name: "Assosa University", am: "አሶሳ ዩኒቨርሲቲ", city: "Assosa" },
  { slug: "adigrat-university", name: "Adigrat University", am: "አዲግራት ዩኒቨርሲቲ", city: "Adigrat" },
  { slug: "axum-university", name: "Axum University", am: "አክሱም ዩኒቨርሲቲ", city: "Axum" },
  {
    slug: "bahir-dar-university",
    name: "Bahir Dar University",
    am: "ባሕር ዳር ዩኒቨርሲቲ",
    short: "BDU",
    city: "Bahir Dar",
  },
  { slug: "bonga-university", name: "Bonga University", am: "ቦንጋ ዩኒቨርሲቲ", city: "Bonga" },
  { slug: "borana-university", name: "Borana University", am: "ቦረና ዩኒቨርሲቲ", city: "Yabelo" },
  {
    slug: "bule-hora-university",
    name: "Bule Hora University",
    am: "ቡሌ ሆራ ዩኒቨርሲቲ",
    city: "Bule Hora",
  },
  {
    slug: "dambi-dollo-university",
    name: "Dambi Dollo University",
    am: "ዳምቢ ዶሎ ዩኒቨርሲቲ",
    city: "Dambi Dollo",
  },
  { slug: "debark-university", name: "Debark University", am: "ደባርቅ ዩኒቨርሲቲ", city: "Debark" },
  {
    slug: "debre-berhan-university",
    name: "Debre Berhan University",
    am: "ደብረ ብርሃን ዩኒቨርሲቲ",
    short: "DBU",
    city: "Debre Berhan",
  },
  {
    slug: "debre-markos-university",
    name: "Debre Markos University",
    am: "ደብረ ማርቆስ ዩኒቨርሲቲ",
    short: "DMU",
    city: "Debre Markos",
  },
  {
    slug: "debre-tabor-university",
    name: "Debre Tabor University",
    am: "ደብረ ታቦር ዩኒቨርሲቲ",
    city: "Debre Tabor",
  },
  { slug: "dilla-university", name: "Dilla University", am: "ዲላ ዩኒቨርሲቲ", city: "Dilla" },
  {
    slug: "dire-dawa-university",
    name: "Dire Dawa University",
    am: "ድሬዳዋ ዩኒቨርሲቲ",
    short: "DDU",
    city: "Dire Dawa",
  },
  {
    slug: "ethiopian-civil-service-university",
    name: "Ethiopian Civil Service University",
    am: "የኢትዮጵያ ሲቪል ሰርቪስ ዩኒቨርሲቲ",
    short: "ECSU",
    city: "Addis Ababa",
  },
  { slug: "gambella-university", name: "Gambella University", am: "ጋምቤላ ዩኒቨርሲቲ", city: "Gambella" },
  {
    slug: "haramaya-university",
    name: "Haramaya University",
    am: "ሃሮማያ ዩኒቨርሲቲ",
    short: "HU",
    city: "Haramaya",
  },
  {
    slug: "hawassa-university",
    name: "Hawassa University",
    am: "ሀዋሳ ዩኒቨርሲቲ",
    short: "HwU",
    city: "Hawassa",
  },
  {
    slug: "injibara-university",
    name: "Injibara University",
    am: "እንጅባራ ዩኒቨርሲቲ",
    city: "Injibara",
  },
  {
    slug: "jigjiga-university",
    name: "Jigjiga University",
    am: "ጅግጅጋ ዩኒቨርሲቲ",
    short: "JJU",
    city: "Jigjiga",
  },
  {
    slug: "jimma-university",
    name: "Jimma University",
    am: "ጅማ ዩኒቨርሲቲ",
    short: "JU",
    city: "Jimma",
  },
  {
    slug: "kebri-dehar-university",
    name: "Kebri Dehar University",
    am: "ከብሪ ደሃር ዩኒቨርሲቲ",
    city: "Kebri Dehar",
  },
  {
    slug: "kotebe-university-of-education",
    name: "Kotebe University of Education",
    am: "ኮተቤ ትምህርት ዩኒቨርሲቲ",
    city: "Addis Ababa",
  },
  {
    slug: "madda-walabu-university",
    name: "Madda Walabu University",
    am: "መዳ ወላቡ ዩኒቨርሲቲ",
    city: "Bale Robe",
  },
  {
    slug: "mekdela-amba-university",
    name: "Mekdela Amba University",
    am: "መቅደላ አምባ ዩኒቨርሲቲ",
    city: "Tulu Awuliya",
  },
  {
    slug: "mekelle-university",
    name: "Mekelle University",
    am: "መቐለ ዩኒቨርሲቲ",
    short: "MU",
    city: "Mekelle",
  },
  { slug: "metu-university", name: "Metu University", am: "መቱ ዩኒቨርሲቲ", city: "Metu" },
  {
    slug: "mizan-tepi-university",
    name: "Mizan-Tepi University",
    am: "ሚዛን-ጤፒ ዩኒቨርሲቲ",
    short: "MTU",
    city: "Mizan Aman",
  },
  {
    slug: "oda-bultum-university",
    name: "Oda Bultum University",
    am: "ኦዳ ቡልቱም ዩኒቨርሲቲ",
    city: "Chiro",
  },
  { slug: "raya-university", name: "Raya University", am: "ራያ ዩኒቨርሲቲ", city: "Maychew" },
  { slug: "salale-university", name: "Salale University", am: "ሳላሌ ዩኒቨርሲቲ", city: "Fiche" },
  { slug: "semera-university", name: "Semera University", am: "ሰመራ ዩኒቨርሲቲ", city: "Semera" },
  {
    slug: "university-of-gondar",
    name: "University of Gondar",
    am: "ጎንደር ዩኒቨርሲቲ",
    short: "UoG",
    city: "Gondar",
  },
  { slug: "wachemo-university", name: "Wachemo University", am: "ዋቸሞ ዩኒቨርሲቲ", city: "Hosaena" },
  { slug: "woldia-university", name: "Woldia University", am: "ወልዲያ ዩኒቨርሲቲ", city: "Woldia" },
  {
    slug: "wolaita-sodo-university",
    name: "Wolaita Sodo University",
    am: "ወላይታ ሶዶ ዩኒቨርሲቲ",
    short: "WSU",
    city: "Wolaita Sodo",
  },
  { slug: "wolkite-university", name: "Wolkite University", am: "ወልቂጤ ዩኒቨርሲቲ", city: "Wolkite" },
  { slug: "wollega-university", name: "Wollega University", am: "ወለጋ ዩኒቨርሲቲ", city: "Nekemte" },
  { slug: "wollo-university", name: "Wollo University", am: "ወሎ ዩኒቨርሲቲ", city: "Dessie" },
];

export type SeedFaculty = { slug: string; name: string; am: string };

export const FACULTIES: SeedFaculty[] = [
  { slug: "engineering-and-technology", name: "Engineering and Technology", am: "ኢንጂነሪንግና ቴክኖሎጂ" },
  { slug: "computing-and-informatics", name: "Computing and Informatics", am: "ኮምፒውቲንግና ኢንፎርማቲክስ" },
  {
    slug: "natural-and-computational-sciences",
    name: "Natural and Computational Sciences",
    am: "የተፈጥሮና ስሌት ሳይንስ",
  },
  {
    slug: "social-sciences-and-humanities",
    name: "Social Sciences and Humanities",
    am: "ማኅበራዊ ሳይንስና ሰብአዊነት",
  },
  { slug: "business-and-economics", name: "Business and Economics", am: "ቢዝነስና ኢኮኖሚክስ" },
  { slug: "health-sciences", name: "Health Sciences", am: "ጤና ሳይንስ" },
  { slug: "law", name: "Law", am: "ሕግ" },
  {
    slug: "education-and-behavioral-sciences",
    name: "Education and Behavioral Sciences",
    am: "ትምህርትና ባሕርይ ሳይንስ",
  },
  {
    slug: "agriculture-and-environmental-sciences",
    name: "Agriculture and Environmental Sciences",
    am: "ግብርናና አካባቢ ሳይንስ",
  },
  { slug: "veterinary-medicine", name: "Veterinary Medicine", am: "የእንስሳት ሕክምና" },
];

export type SeedDepartment = { faculty: string; slug: string; name: string; am: string };

export const DEPARTMENTS: SeedDepartment[] = [
  {
    faculty: "engineering-and-technology",
    slug: "civil-engineering",
    name: "Civil Engineering",
    am: "ሲቪል ምህንድስና",
  },
  {
    faculty: "engineering-and-technology",
    slug: "mechanical-engineering",
    name: "Mechanical Engineering",
    am: "ሜካኒካል ምህንድስና",
  },
  {
    faculty: "engineering-and-technology",
    slug: "electrical-and-computer-engineering",
    name: "Electrical and Computer Engineering",
    am: "ኤሌክትሪካል እና ኮምፒውተር ምህንድስና",
  },
  {
    faculty: "engineering-and-technology",
    slug: "chemical-engineering",
    name: "Chemical Engineering",
    am: "ኬሚካል ምህንድስና",
  },
  {
    faculty: "engineering-and-technology",
    slug: "industrial-engineering",
    name: "Industrial Engineering",
    am: "ኢንዱስትሪያል ምህንድስና",
  },
  {
    faculty: "engineering-and-technology",
    slug: "architecture",
    name: "Architecture",
    am: "አርክቴክቸር",
  },
  {
    faculty: "computing-and-informatics",
    slug: "computer-science",
    name: "Computer Science",
    am: "ኮምፒውተር ሳይንስ",
  },
  {
    faculty: "computing-and-informatics",
    slug: "information-technology",
    name: "Information Technology",
    am: "ኢንፎርሜሽን ቴክኖሎጂ",
  },
  {
    faculty: "computing-and-informatics",
    slug: "information-systems",
    name: "Information Systems",
    am: "ኢንፎርሜሽን ሲስተምስ",
  },
  {
    faculty: "computing-and-informatics",
    slug: "software-engineering",
    name: "Software Engineering",
    am: "ሶፍትዌር ምህንድስና",
  },
  {
    faculty: "natural-and-computational-sciences",
    slug: "mathematics",
    name: "Mathematics",
    am: "ሒሳብ",
  },
  { faculty: "natural-and-computational-sciences", slug: "physics", name: "Physics", am: "ፊዚክስ" },
  {
    faculty: "natural-and-computational-sciences",
    slug: "chemistry",
    name: "Chemistry",
    am: "ኬሚስትሪ",
  },
  { faculty: "natural-and-computational-sciences", slug: "biology", name: "Biology", am: "ባዮሎጂ" },
  {
    faculty: "natural-and-computational-sciences",
    slug: "statistics",
    name: "Statistics",
    am: "ስታቲስቲክስ",
  },
  { faculty: "natural-and-computational-sciences", slug: "geology", name: "Geology", am: "ጂኦሎጂ" },
  {
    faculty: "social-sciences-and-humanities",
    slug: "geography-and-environmental-studies",
    name: "Geography and Environmental Studies",
    am: "ጂኦግራፊና አካባቢ ጥናት",
  },
  {
    faculty: "social-sciences-and-humanities",
    slug: "history-and-heritage-management",
    name: "History and Heritage Management",
    am: "ታሪክና ቅርስ አስተዳደር",
  },
  {
    faculty: "social-sciences-and-humanities",
    slug: "psychology",
    name: "Psychology",
    am: "ሳይኮሎጂ",
  },
  { faculty: "social-sciences-and-humanities", slug: "sociology", name: "Sociology", am: "ሶሺዮሎጂ" },
  {
    faculty: "social-sciences-and-humanities",
    slug: "political-science-and-international-relations",
    name: "Political Science and International Relations",
    am: "ፖለቲካል ሳይንስና ዓለም አቀፍ ግንኙነት",
  },
  {
    faculty: "social-sciences-and-humanities",
    slug: "journalism-and-communication",
    name: "Journalism and Communication",
    am: "ጋዜጠኝነትና ኮሙኒኬሽን",
  },
  {
    faculty: "social-sciences-and-humanities",
    slug: "philosophy",
    name: "Philosophy",
    am: "ፍልስፍና",
  },
  {
    faculty: "social-sciences-and-humanities",
    slug: "english-language-and-literature",
    name: "English Language and Literature",
    am: "እንግሊዝኛ ቋንቋና ሥነ ጽሑፍ",
  },
  {
    faculty: "social-sciences-and-humanities",
    slug: "amharic-language-and-literature",
    name: "Amharic Language and Literature",
    am: "አማርኛ ቋንቋና ሥነ ጽሑፍ",
  },
  {
    faculty: "business-and-economics",
    slug: "accounting-and-finance",
    name: "Accounting and Finance",
    am: "አካውንቲንግና ፋይናንስ",
  },
  { faculty: "business-and-economics", slug: "management", name: "Management", am: "ማኔጅመንት" },
  { faculty: "business-and-economics", slug: "economics", name: "Economics", am: "ኢኮኖሚክስ" },
  {
    faculty: "business-and-economics",
    slug: "marketing-management",
    name: "Marketing Management",
    am: "ማርኬቲንግ ማኔጅመንት",
  },
  {
    faculty: "business-and-economics",
    slug: "logistics-and-supply-chain-management",
    name: "Logistics and Supply Chain Management",
    am: "ሎጂስቲክስና አቅርቦት ሰንሰለት አስተዳደር",
  },
  { faculty: "health-sciences", slug: "medicine", name: "Medicine", am: "ሕክምና" },
  { faculty: "health-sciences", slug: "nursing", name: "Nursing", am: "ነርሲንግ" },
  { faculty: "health-sciences", slug: "pharmacy", name: "Pharmacy", am: "ፋርማሲ" },
  { faculty: "health-sciences", slug: "midwifery", name: "Midwifery", am: "አዋላጅነት" },
  { faculty: "health-sciences", slug: "public-health", name: "Public Health", am: "ሕብረተሰብ ጤና" },
  {
    faculty: "health-sciences",
    slug: "medical-laboratory-science",
    name: "Medical Laboratory Science",
    am: "ሜዲካል ላቦራቶሪ ሳይንስ",
  },
  { faculty: "law", slug: "law", name: "Law", am: "ሕግ" },
  {
    faculty: "education-and-behavioral-sciences",
    slug: "special-needs-and-inclusive-education",
    name: "Special Needs and Inclusive Education",
    am: "ልዩ ፍላጎትና አካታች ትምህርት",
  },
  {
    faculty: "education-and-behavioral-sciences",
    slug: "educational-planning-and-management",
    name: "Educational Planning and Management",
    am: "የትምህርት ዕቅድና አስተዳደር",
  },
  {
    faculty: "agriculture-and-environmental-sciences",
    slug: "plant-science",
    name: "Plant Science",
    am: "የዕፅዋት ሳይንስ",
  },
  {
    faculty: "agriculture-and-environmental-sciences",
    slug: "animal-science",
    name: "Animal Science",
    am: "የእንስሳት ሳይንስ",
  },
  {
    faculty: "agriculture-and-environmental-sciences",
    slug: "natural-resource-management",
    name: "Natural Resource Management",
    am: "የተፈጥሮ ሀብት አስተዳደር",
  },
  {
    faculty: "agriculture-and-environmental-sciences",
    slug: "agricultural-economics",
    name: "Agricultural Economics",
    am: "የግብርና ኢኮኖሚክስ",
  },
  {
    faculty: "agriculture-and-environmental-sciences",
    slug: "horticulture",
    name: "Horticulture",
    am: "የአትክልትና ፍራፍሬ ሳይንስ",
  },
  {
    faculty: "veterinary-medicine",
    slug: "veterinary-medicine",
    name: "Veterinary Medicine",
    am: "የእንስሳት ሕክምና",
  },
];

export type SeedCourse = {
  slug: string;
  code: string | null;
  name: string;
  am: string;
  level?: "freshman" | "department" | "exit";
};

/** The common (freshman) courses every Ethiopian university student takes. */
export const COURSES: SeedCourse[] = [
  {
    slug: "communicative-english-language-skills-i",
    code: "FLEn 1011",
    name: "Communicative English Language Skills I",
    am: "የተግባቦት እንግሊዝኛ ቋንቋ ክህሎት I",
  },
  {
    slug: "communicative-english-language-skills-ii",
    code: "FLEn 1012",
    name: "Communicative English Language Skills II",
    am: "የተግባቦት እንግሊዝኛ ቋንቋ ክህሎት II",
  },
  {
    slug: "mathematics-for-natural-sciences",
    code: "Math 1011",
    name: "Mathematics for Natural Sciences",
    am: "ሒሳብ ለተፈጥሮ ሳይንስ",
  },
  {
    slug: "mathematics-for-social-sciences",
    code: null,
    name: "Mathematics for Social Sciences",
    am: "ሒሳብ ለማኅበራዊ ሳይንስ",
  },
  { slug: "general-physics", code: "Phys 1011", name: "General Physics", am: "አጠቃላይ ፊዚክስ" },
  { slug: "general-chemistry", code: "Chem 1012", name: "General Chemistry", am: "አጠቃላይ ኬሚስትሪ" },
  { slug: "general-biology", code: "Biol 1012", name: "General Biology", am: "አጠቃላይ ባዮሎጂ" },
  {
    slug: "logic-and-critical-thinking",
    code: "Phil 1012",
    name: "Logic and Critical Thinking",
    am: "ሎጂክና ሂሳዊ አስተሳሰብ",
  },
  {
    slug: "moral-and-civic-education",
    code: "Civc 1012",
    name: "Moral and Civic Education",
    am: "ሥነ ምግባርና ሲቪክ ትምህርት",
  },
  {
    slug: "geography-of-ethiopia-and-the-horn",
    code: "Geog 1012",
    name: "Geography of Ethiopia and the Horn",
    am: "የኢትዮጵያና የቀንዱ ጂኦግራፊ",
  },
  {
    slug: "history-of-ethiopia-and-the-horn",
    code: "Hist 1012",
    name: "History of Ethiopia and the Horn",
    am: "የኢትዮጵያና የቀንዱ ታሪክ",
  },
  {
    slug: "social-anthropology",
    code: "Anth 1012",
    name: "Social Anthropology",
    am: "ማኅበራዊ አንትሮፖሎጂ",
  },
  { slug: "physical-fitness", code: "SpSc 1011", name: "Physical Fitness", am: "አካላዊ ብቃት" },
  {
    slug: "introduction-to-emerging-technologies",
    code: "EmTe 1012",
    name: "Introduction to Emerging Technologies",
    am: "የአዳዲስ ቴክኖሎጂዎች መግቢያ",
  },
  { slug: "inclusiveness", code: "Incl 1012", name: "Inclusiveness", am: "አካታችነት" },
  { slug: "general-psychology", code: "Psyc 1011", name: "General Psychology", am: "አጠቃላይ ሳይኮሎጂ" },
  {
    slug: "introduction-to-economics",
    code: "Econ 1011",
    name: "Introduction to Economics",
    am: "የኢኮኖሚክስ መግቢያ",
  },
  { slug: "entrepreneurship", code: null, name: "Entrepreneurship", am: "ሥራ ፈጠራ" },
  { slug: "global-trends", code: null, name: "Global Trends", am: "ዓለም አቀፍ አዝማሚያዎች" },
  {
    slug: "national-exit-examination-prep",
    code: null,
    name: "National Exit Examination",
    am: "ብሔራዊ የመውጫ ፈተና",
    level: "exit",
  },
];

export type SeedCategory = {
  slug: string;
  name: string;
  am: string;
  color: string;
  description: string;
  descriptionAm: string;
};

export const CATEGORIES: SeedCategory[] = [
  {
    slug: "exit-exam-tips",
    name: "Exit Exam Tips",
    am: "የመውጫ ፈተና ምክሮች",
    color: "sky",
    description: "Plans, strategies and practice advice for the university exit exam.",
    descriptionAm: "ለዩኒቨርሲቲ መውጫ ፈተና የሚሆኑ እቅዶች፣ ስልቶችና የልምምድ ምክሮች።",
  },
  {
    slug: "study-skills",
    name: "Study Skills",
    am: "የጥናት ክህሎት",
    color: "emerald",
    description: "Evidence-based techniques for remembering more in less time.",
    descriptionAm: "በአጭር ጊዜ ብዙ ለማስታወስ የሚረዱ ተግባራዊ ዘዴዎች።",
  },
  {
    slug: "scholarships-careers",
    name: "Scholarships & Careers",
    am: "ነጻ የትምህርት ዕድልና ሥራ",
    color: "amber",
    description: "Scholarships, internships and what to do after graduation.",
    descriptionAm: "ነጻ የትምህርት ዕድሎች፣ የሥራ ልምምድና ከተመረቁ በኋላ ሊደረጉ የሚገቡ ነገሮች።",
  },
  {
    slug: "university-guides",
    name: "University Guides",
    am: "የዩኒቨርሲቲ መመሪያዎች",
    color: "indigo",
    description: "Practical guides to campus life, registration, courses and exams.",
    descriptionAm: "ስለ ካምፓስ ሕይወት፣ ምዝገባ፣ ኮርሶችና ፈተናዎች ተግባራዊ መመሪያዎች።",
  },
  {
    slug: "course-notes",
    name: "Course Notes",
    am: "የኮርስ ማስታወሻዎች",
    color: "teal",
    description: "Summaries and worked explanations for common courses.",
    descriptionAm: "ለተለመዱ ኮርሶች ማጠቃለያዎችና የተብራሩ ምሳሌዎች።",
  },
  {
    slug: "campus-life",
    name: "Campus Life",
    am: "የካምፓስ ሕይወት",
    color: "pink",
    description: "Wellbeing, habits and balance for students.",
    descriptionAm: "ለተማሪዎች ጤናማ ልማዶችና ሚዛናዊ ሕይወት።",
  },
  {
    slug: "platform-news",
    name: "Platform News",
    am: "የመድረኩ ዜና",
    color: "violet",
    description: "Updates, how-tos and announcements from Study2Earn.",
    descriptionAm: "ከStudy2Earn የሚወጡ ዝመናዎች፣ መመሪያዎችና ማስታወቂያዎች።",
  },
];
