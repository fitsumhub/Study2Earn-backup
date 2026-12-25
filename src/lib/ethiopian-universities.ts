/**
 * Authoritative list of Ethiopian universities (46 public + 6 major private) for pickers and
 * profile badges across Study2Earn. Keep in sync with seed/taxonomy.ts.
 */
export type EthiopianUniversity = {
  slug: string;
  name: string;
  short: string;
  city: string;
  am: string;
  type: "public" | "private";
  /** Optional static crest/logo under public/universities/. */
  logo?: string;
  /** Alternative spellings or abbreviations matched by search and legacy lookup. */
  aliases?: string[];
};

export const ETHIOPIAN_UNIVERSITIES: EthiopianUniversity[] = [
  // ── Public Universities (46) ──────────────────────────────────────────────
  {
    slug: "addis-ababa-university",
    name: "Addis Ababa University",
    short: "AAU",
    city: "Addis Ababa",
    am: "አዲስ አበባ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/aau.png",
  },
  {
    slug: "addis-ababa-science-and-technology-university",
    name: "Addis Ababa Science and Technology University",
    short: "AASTU",
    city: "Addis Ababa",
    am: "አዲስ አበባ ሳይንስና ቴክኖሎጂ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/aastu.png",
  },
  {
    slug: "adama-science-and-technology-university",
    name: "Adama Science and Technology University",
    short: "ASTU",
    city: "Adama",
    am: "አዳማ ሳይንስና ቴክኖሎጂ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/astu.png",
  },
  {
    slug: "adigrat-university",
    name: "Adigrat University",
    short: "ADU",
    city: "Adigrat",
    am: "አዲግራት ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/adu.png",
  },
  {
    slug: "ambo-university",
    name: "Ambo University",
    short: "AU",
    city: "Ambo",
    am: "አምቦ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/au.png",
  },
  {
    slug: "arba-minch-university",
    name: "Arba Minch University",
    short: "AMU",
    city: "Arba Minch",
    am: "አርባ ምንጭ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/amu.png",
  },
  {
    slug: "arsi-university",
    name: "Arsi University",
    short: "ARU",
    city: "Asella",
    am: "አርሲ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/aru.png",
  },
  {
    slug: "assosa-university",
    name: "Assosa University",
    short: "ASU",
    city: "Assosa",
    am: "አሶሳ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/asu.png",
  },
  {
    slug: "axum-university",
    name: "Axum University",
    short: "AKSU",
    city: "Axum",
    am: "አክሱም ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/aksu.png",
    aliases: ["Aksum University", "Aksum"],
  },
  {
    slug: "bahir-dar-university",
    name: "Bahir Dar University",
    short: "BDU",
    city: "Bahir Dar",
    am: "ባሕር ዳር ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/bdu.png",
  },
  {
    slug: "bonga-university",
    name: "Bonga University",
    short: "BU",
    city: "Bonga",
    am: "ቦንጋ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/bu.png",
  },
  {
    slug: "borana-university",
    name: "Borana University",
    short: "BoU",
    city: "Yabelo",
    am: "ቦረና ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/bou.png",
    aliases: ["Boorana University", "BRU"],
  },
  {
    slug: "bule-hora-university",
    name: "Bule Hora University",
    short: "BHU",
    city: "Bule Hora",
    am: "ቡሌ ሆራ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/bhu.png",
  },
  {
    slug: "dambi-dollo-university",
    name: "Dambi Dollo University",
    short: "DaDU",
    city: "Dambi Dollo",
    am: "ዳምቢ ዶሎ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/dadu.png",
    aliases: ["Dembi Dolo"],
  },
  {
    slug: "debark-university",
    name: "Debark University",
    short: "DKU",
    city: "Debark",
    am: "ደባርቅ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/dku.png",
  },
  {
    slug: "debre-berhan-university",
    name: "Debre Berhan University",
    short: "DBU",
    city: "Debre Berhan",
    am: "ደብረ ብርሃን ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/dbu.png",
    aliases: ["Debre Birhan", "Debre Birhan University"],
  },
  {
    slug: "debre-markos-university",
    name: "Debre Markos University",
    short: "DMU",
    city: "Debre Markos",
    am: "ደብረ ማርቆስ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/dmu.png",
  },
  {
    slug: "debre-tabor-university",
    name: "Debre Tabor University",
    short: "DTU",
    city: "Debre Tabor",
    am: "ደብረ ታቦር ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/dtu.png",
  },
  {
    slug: "dilla-university",
    name: "Dilla University",
    short: "DU",
    city: "Dilla",
    am: "ዲላ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/du.png",
  },
  {
    slug: "dire-dawa-university",
    name: "Dire Dawa University",
    short: "DDU",
    city: "Dire Dawa",
    am: "ድሬዳዋ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/ddu.png",
  },
  {
    slug: "ethiopian-civil-service-university",
    name: "Ethiopian Civil Service University",
    short: "ECSU",
    city: "Addis Ababa",
    am: "የኢትዮጵያ ሲቪል ሰርቪስ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/ecsu.png",
  },
  {
    slug: "gambella-university",
    name: "Gambella University",
    short: "GMU",
    city: "Gambella",
    am: "ጋምቤላ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/gmu.png",
    aliases: ["Gambela"],
  },
  {
    slug: "haramaya-university",
    name: "Haramaya University",
    short: "HU",
    city: "Haramaya",
    am: "ሃሮማያ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/hru.png",
    aliases: ["HRU"],
  },
  {
    slug: "hawassa-university",
    name: "Hawassa University",
    short: "HwU",
    city: "Hawassa",
    am: "ሀዋሳ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/hu.png",
    aliases: ["Awassa University", "HU Hawassa"],
  },
  {
    slug: "injibara-university",
    name: "Injibara University",
    short: "INU",
    city: "Injibara",
    am: "እንጅባራ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/inu.png",
  },
  {
    slug: "jigjiga-university",
    name: "Jigjiga University",
    short: "JJU",
    city: "Jigjiga",
    am: "ጅግጅጋ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/jju.png",
    aliases: ["Jijiga"],
  },
  {
    slug: "jimma-university",
    name: "Jimma University",
    short: "JU",
    city: "Jimma",
    am: "ጅማ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/ju.png",
  },
  {
    slug: "kebri-dehar-university",
    name: "Kebri Dehar University",
    short: "KDU",
    city: "Kebri Dehar",
    am: "ከብሪ ደሃር ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/kdu.png",
    aliases: ["University of Kabridahar", "Kabridahar University", "UoK"],
  },
  {
    slug: "kotebe-university-of-education",
    name: "Kotebe University of Education",
    short: "KUE",
    city: "Addis Ababa",
    am: "ኮተቤ ትምህርት ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/kue.png",
    aliases: ["Kotebe Metropolitan University", "KMU"],
  },
  {
    slug: "madda-walabu-university",
    name: "Madda Walabu University",
    short: "MWU",
    city: "Bale Robe",
    am: "መዳ ወላቡ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/mwu.png",
    aliases: ["Meda Welabu"],
  },
  {
    slug: "mekdela-amba-university",
    name: "Mekdela Amba University",
    short: "MAU",
    city: "Tulu Awuliya",
    am: "መቅደላ አምባ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/mau.png",
  },
  {
    slug: "mekelle-university",
    name: "Mekelle University",
    short: "MU",
    city: "Mekelle",
    am: "መቐለ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/mu.png",
    aliases: ["Mekele"],
  },
  {
    slug: "metu-university",
    name: "Metu University",
    short: "MeU",
    city: "Metu",
    am: "መቱ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/meu.png",
    aliases: ["Mettu University", "Mettu"],
  },
  {
    slug: "mizan-tepi-university",
    name: "Mizan-Tepi University",
    short: "MTU",
    city: "Mizan Aman",
    am: "ሚዛን-ጤፒ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/mtu.png",
  },
  {
    slug: "oda-bultum-university",
    name: "Oda Bultum University",
    short: "OBU",
    city: "Chiro",
    am: "ኦዳ ቡልቱም ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/obu.png",
  },
  {
    slug: "raya-university",
    name: "Raya University",
    short: "RU",
    city: "Maychew",
    am: "ራያ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/ru.png",
  },
  {
    slug: "salale-university",
    name: "Salale University",
    short: "SlU",
    city: "Fiche",
    am: "ሳላሌ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/slu.png",
    aliases: ["Selale"],
  },
  {
    slug: "semera-university",
    name: "Semera University",
    short: "SU",
    city: "Semera",
    am: "ሰመራ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/su.png",
    aliases: ["Samara"],
  },
  {
    slug: "university-of-gondar",
    name: "University of Gondar",
    short: "UoG",
    city: "Gondar",
    am: "ጎንደር ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/uog.png",
    aliases: ["Gondar University", "Gonder"],
  },
  {
    slug: "wachemo-university",
    name: "Wachemo University",
    short: "WCU",
    city: "Hosaena",
    am: "ዋቸሞ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/wcu.png",
  },
  {
    slug: "werabe-university",
    name: "Werabe University",
    short: "WRU",
    city: "Werabe",
    am: "ወራቤ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/wru.png",
    aliases: ["Worabe"],
  },
  {
    slug: "wolaita-sodo-university",
    name: "Wolaita Sodo University",
    short: "WSU",
    city: "Wolaita Sodo",
    am: "ወላይታ ሶዶ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/wsu.png",
  },
  {
    slug: "woldia-university",
    name: "Woldia University",
    short: "WDU",
    city: "Woldia",
    am: "ወልዲያ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/wdu.png",
  },
  {
    slug: "wolkite-university",
    name: "Wolkite University",
    short: "WKU",
    city: "Wolkite",
    am: "ወልቂጤ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/wku.png",
  },
  {
    slug: "wollega-university",
    name: "Wollega University",
    short: "WU",
    city: "Nekemte",
    am: "ወለጋ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/wu.png",
  },
  {
    slug: "wollo-university",
    name: "Wollo University",
    short: "WoU",
    city: "Dessie",
    am: "ወሎ ዩኒቨርሲቲ",
    type: "public",
    logo: "/universities/wou.png",
  },

  // ── Private Universities (6) ──────────────────────────────────────────────
  {
    slug: "st-marys-university",
    name: "St. Mary's University",
    short: "SMU",
    city: "Addis Ababa",
    am: "ቅድስት ማርያም ዩኒቨርሲቲ",
    type: "private",
    logo: "/universities/smu.png",
    aliases: ["Saint Mary", "St. Mary", "St Mary", "Saint Mary's University"],
  },
  {
    slug: "unity-university",
    name: "Unity University",
    short: "UU",
    city: "Addis Ababa",
    am: "ዩኒቲ ዩኒቨርሲቲ",
    type: "private",
    logo: "/universities/uu.png",
  },
  {
    slug: "admas-university",
    name: "Admas University",
    short: "AdU",
    city: "Addis Ababa",
    am: "አድማስ ዩኒቨርሲቲ",
    type: "private",
    logo: "/universities/admas.png",
  },
  {
    slug: "rift-valley-university",
    name: "Rift Valley University",
    short: "RVU",
    city: "Adama / Addis Ababa",
    am: "ሪፍት ቫሊ ዩኒቨርሲቲ",
    type: "private",
    logo: "/universities/rvu.png",
  },
  {
    slug: "hilcoe-school-of-computer-science-and-technology",
    name: "HiLCoE School of Computer Science & Technology",
    short: "HiLCoE",
    city: "Addis Ababa",
    am: "ሂልኮ የኮምፒውተር ሳይንስና ቴክኖሎጂ ኮሌጅ",
    type: "private",
    logo: "/universities/hilcoe.png",
  },
  {
    slug: "hope-enterprise-university-college",
    name: "Hope Enterprise University College",
    short: "HEUC",
    city: "Addis Ababa",
    am: "ሆፕ ኢንተርፕራይዝ ዩኒቨርሲቲ ኮሌጅ",
    type: "private",
    logo: "/universities/heuc.png",
  },
];

export const PUBLIC_UNIVERSITIES = ETHIOPIAN_UNIVERSITIES.filter((u) => u.type === "public");
export const PRIVATE_UNIVERSITIES = ETHIOPIAN_UNIVERSITIES.filter((u) => u.type === "private");

/** Quick-tap chips shown inside the picker/edit form for the largest cohorts. */
export const POPULAR_UNIVERSITY_SHORTS = [
  "AAU",
  "ASTU",
  "AASTU",
  "DBU",
  "BDU",
  "JU",
  "HU",
  "UoG",
  "MU",
] as const;

export const POPULAR_UNIVERSITIES: EthiopianUniversity[] = POPULAR_UNIVERSITY_SHORTS.map((code) =>
  ETHIOPIAN_UNIVERSITIES.find((u) => u.short === code),
).filter((u): u is EthiopianUniversity => Boolean(u));

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Match a stored university string (full name, short code, slug, or spelling variant). */
export function findUniversity(raw: string | null | undefined): EthiopianUniversity | null {
  if (!raw?.trim()) return null;
  const trimmed = raw.trim();
  const q = norm(trimmed);
  const exact = ETHIOPIAN_UNIVERSITIES.find(
    (u) =>
      u.slug === trimmed.toLowerCase() ||
      norm(u.name) === q ||
      u.short.toLowerCase() === q ||
      u.aliases?.some((a) => norm(a) === q),
  );
  if (exact) return exact;
  // Handle short stored names such as "Debre Birhan" or "Addis Ababa University (AAU)".
  const paren = /\(([^)]+)\)/.exec(trimmed)?.[1]?.trim().toLowerCase();
  if (paren) {
    const byParen = ETHIOPIAN_UNIVERSITIES.find((u) => u.short.toLowerCase() === paren);
    if (byParen) return byParen;
  }
  return (
    ETHIOPIAN_UNIVERSITIES.find(
      (u) =>
        norm(u.name) === `${q} university` ||
        norm(u.city) === q ||
        u.aliases?.some((a) => q.length >= 4 && norm(a).includes(q)),
    ) ?? null
  );
}

/** Searchable text used by cmdk to match name, abbreviation, city, Amharic name, and aliases. */
export function universitySearchValue(u: EthiopianUniversity): string {
  return [u.name, u.short, u.city, u.am, u.type, ...(u.aliases ?? [])].join(" ");
}
