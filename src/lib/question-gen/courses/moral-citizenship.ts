/**
 * Moral and Citizenship Education — the state, the FDRE Constitution, human rights, ethics,
 * democratic institutions and civic participation.
 *
 * Constitution facts are taken from the text of the 1995 FDRE Constitution (article numbers,
 * the 48-hour rule, terms of office, Articles 54, 61, 70, 93 and 105). Figures that have changed
 * since 1995, such as the number of regional states or the federal working languages in
 * practice, are deliberately left out.
 */

import { cap, fixed, listJoin, num } from "../format";
import { definer, gen, groupGen, labelGen, numItem, pairGen, textItem } from "../helpers";
import type { Rng } from "../rng";
import type { CourseSpec, FactRow, Generator, GenItem } from "../types";

const n = (x: number) => num(x);
const pct1 = (x: number) => `${fixed(x, 1)}%`;
const LETTERS = ["A", "B", "C", "D"];
const plural = (x: number, one: string, many: string) => `${n(x)} ${x === 1 ? one : many}`;

/** [question, answer, three wrong answers, explanation] */
type FixedItem = readonly [q: string, a: string, w: readonly string[], why: string];

/** One question per listed item; used for fixed facts that need hand-picked near-miss options. */
function listGen(id: string, items: readonly FixedItem[]): Generator {
  return gen(id, (r) => {
    const i = r.int(0, items.length - 1);
    const [q, a, w, why] = items[i];
    return textItem(q, a, w, why, [`${id}:${i}`]);
  });
}

/* ───────────────────────── ch-1 Citizenship & the State ───────────────────────── */

const stateFacts: FactRow[] = [
  ["population", "the people who live permanently within a state's borders", undefined, "element"],
  [
    "territory",
    "the defined area of land, water and airspace over which a state has authority",
    undefined,
    "element",
  ],
  [
    "sovereignty",
    "supreme authority within a territory, free from outside control",
    undefined,
    "element",
  ],
  [
    "government",
    "the organisation through which a state makes, carries out and enforces its decisions",
    undefined,
    "element",
  ],
  [
    "a state",
    "a political community with a permanent population, a defined territory, a government and sovereignty",
    undefined,
    "element",
  ],
  [
    "a nation",
    "a large group of people who share a common identity, such as language, history or culture",
    undefined,
    "state form",
  ],
  [
    "a nation-state",
    "a state whose people largely share one national identity",
    undefined,
    "state form",
  ],
  [
    "a multinational state",
    "a state whose people belong to several nations or nationalities",
    undefined,
    "state form",
  ],
  [
    "a unitary state",
    "a state in which the central government holds supreme power and local units have only the powers it delegates",
    undefined,
    "state form",
  ],
  [
    "a federal state",
    "a state in which a constitution divides power between a central government and regional governments",
    undefined,
    "state form",
  ],
  [
    "a confederation",
    "a union of sovereign states that give a weak central body only limited powers",
    undefined,
    "state form",
  ],
  [
    "citizenship",
    "legal membership of a state, which brings rights and duties",
    undefined,
    "citizenship",
  ],
  [
    "naturalisation",
    "the legal process by which a foreigner becomes a citizen",
    undefined,
    "citizenship",
  ],
  [
    "jus sanguinis",
    "the principle that a child's citizenship follows the citizenship of the parents",
    undefined,
    "citizenship",
  ],
  [
    "jus soli",
    "the principle that a person gains citizenship by being born on a state's territory",
    undefined,
    "citizenship",
  ],
  [
    "a stateless person",
    "a person whom no state recognises as its citizen",
    undefined,
    "citizenship",
  ],
  [
    "an alien",
    "a person living in a state who is not one of its citizens",
    undefined,
    "citizenship",
  ],
  ["dual citizenship", "being a citizen of two states at the same time", undefined, "citizenship"],
  [
    "the divine right theory",
    "the view that rulers receive their authority directly from God",
    undefined,
    "theory",
  ],
  [
    "the social contract theory",
    "the view that the state arises from an agreement in which people give up some freedom in return for order and protection",
    undefined,
    "theory",
  ],
  [
    "the force theory",
    "the view that the state began when one group conquered others and imposed its rule",
    undefined,
    "theory",
  ],
  [
    "the evolutionary theory",
    "the view that the state grew gradually out of the family, the clan and the tribe",
    undefined,
    "theory",
  ],
  [
    "Thomas Hobbes",
    "the English philosopher who argued in Leviathan (1651) that people accept a strong sovereign to escape a 'war of all against all'",
    undefined,
    "person",
  ],
  [
    "John Locke",
    "the English philosopher who argued that government exists to protect the natural rights to life, liberty and property",
    undefined,
    "person",
  ],
  [
    "Jean-Jacques Rousseau",
    "the Geneva-born philosopher whose The Social Contract (1762) placed sovereignty in the general will of the people",
    undefined,
    "person",
  ],
  [
    "Montesquieu",
    "the French thinker who argued in The Spirit of the Laws (1748) for separating legislative, executive and judicial power",
    undefined,
    "person",
  ],
  [
    "Aristotle",
    "the Greek philosopher who called the human being a political animal and classified constitutions by who rules",
    undefined,
    "person",
  ],
  [
    "absolute monarchy",
    "rule by a hereditary king or queen whose power is not limited by a constitution",
    undefined,
    "government form",
  ],
  [
    "constitutional monarchy",
    "a system in which a monarch is head of state but an elected parliament governs under a constitution",
    undefined,
    "government form",
  ],
  [
    "direct democracy",
    "a system in which citizens themselves vote on laws and policies",
    undefined,
    "government form",
  ],
  [
    "representative democracy",
    "a system in which citizens elect representatives to make laws for them",
    undefined,
    "government form",
  ],
  [
    "oligarchy",
    "rule by a small group, such as a few wealthy families, for its own benefit",
    undefined,
    "government form",
  ],
  [
    "theocracy",
    "rule by religious leaders according to religious law",
    undefined,
    "government form",
  ],
  [
    "dictatorship",
    "rule by one leader, usually after seizing power by force, without free elections or legal limits",
    undefined,
    "government form",
  ],
];

const stateDef = definer(stateFacts);

const stateGens: Generator[] = [
  labelGen(
    "government-types",
    {
      "absolute monarchy": [
        "A king holds unlimited power and is not bound by any constitution.",
        "The queen makes all the laws herself, and no parliament can overrule her.",
      ],
      "constitutional monarchy": [
        "A monarch is head of state, but an elected parliament makes the laws.",
        "The king's role is mostly ceremonial; elected ministers run the government.",
      ],
      "direct democracy": [
        "All citizens meet in an assembly and vote on each law themselves.",
        "Every new law is decided by a vote of the whole people rather than by representatives.",
      ],
      "representative democracy": [
        "Citizens elect members of parliament to make laws on their behalf.",
        "Citizens elect a parliament and a president, who make and carry out the laws for them.",
      ],
      theocracy: [
        "Religious leaders rule, and religious law is the law of the state.",
        "The head of the religion is also the head of the government.",
      ],
      oligarchy: [
        "A few wealthy families control the government for their own benefit.",
        "A small group of powerful business owners decides all major policies.",
      ],
      dictatorship: [
        "An army officer takes power in a coup and rules by decree, with no elections.",
        "A leader who seized power by force bans all opposition parties.",
      ],
    },
    {
      ask: (text) => `Which form of government does this describe? "${text}"`,
      explain: (_text, label) => `This describes ${label}${stateDef(label)}`,
      capitalize: true,
    },
  ),
  labelGen(
    "origin-theories",
    {
      "the divine right theory": [
        "Kings receive their authority directly from God and answer only to God.",
        "Rebelling against the ruler is a sin, because the ruler's power comes from heaven.",
      ],
      "the social contract theory": [
        "People agreed to give up some freedoms to a government in return for protection and order.",
        "Government is legitimate only because the people consented to it.",
      ],
      "the force theory": [
        "A strong group conquered its neighbours and forced them to obey its rule.",
        "The state began when warriors took control of land and people by violence.",
      ],
      "the evolutionary theory": [
        "Families grew into clans, clans into tribes, and tribes slowly became states.",
        "The state developed gradually, over a very long time, out of family authority.",
      ],
    },
    {
      ask: (text) =>
        `Which theory of the origin of the state does this statement reflect? "${text}"`,
      explain: (_text, label) => `The statement reflects ${label}${stateDef(label)}`,
      capitalize: true,
    },
  ),
  labelGen(
    "citizenship-routes",
    {
      "citizenship by descent (jus sanguinis)": [
        "A child born in Kenya to Ethiopian parents is an Ethiopian national.",
        "A baby takes her parents' nationality even though she was born abroad.",
      ],
      "citizenship by birthplace (jus soli)": [
        "Any child born on the country's territory becomes its citizen, whatever the parents' nationality.",
        "A baby born in the United States to two visiting Ethiopian tourists becomes a US citizen.",
      ],
      naturalisation: [
        "A foreigner who has lived in the country for many years applies and is granted citizenship.",
        "After passing a language test and taking an oath, a long-term resident becomes a citizen.",
      ],
      statelessness: [
        "No country recognises the person as its citizen.",
        "A person has lost their old nationality and has not gained a new one.",
      ],
    },
    {
      ask: (text) => `Which way of gaining or lacking citizenship does this describe? "${text}"`,
      explain: (_text, label) => `This describes ${label}`,
      define: (label) =>
        ({
          "citizenship by descent (jus sanguinis)":
            "nationality passes from parent to child, wherever the child is born",
          "citizenship by birthplace (jus soli)":
            "anyone born on the country's territory becomes a citizen, whatever the parents' nationality",
          naturalisation:
            "a foreign national gains citizenship by applying, after meeting conditions such as years of residence",
          statelessness:
            "having no nationality, because no country recognises the person as its citizen",
        })[label],
      capitalize: true,
    },
  ),
  groupGen(
    "state-structure",
    {
      "a unitary system": [
        "all real power is held by the central government, which can create or abolish local units",
        "a single national legislature makes the laws for the whole country",
      ],
      "a federal system": [
        "the constitution divides power between the central government and regional states",
        "regional states have their own constitutions and councils, as in Ethiopia",
      ],
      "a confederal system": [
        "independent states keep their sovereignty and give a weak central body only limited tasks",
        "the central body depends on the member states for money and can act only through them",
      ],
    },
    {
      ask: (label) => `Which of these describes ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "parliamentary-presidential",
    {
      "a parliamentary system": [
        "the head of government is chosen from the majority in the legislature",
        "the government can be removed by a vote of no confidence",
        "ministers are usually also members of parliament",
      ],
      "a presidential system": [
        "the president is elected separately from the legislature for a fixed term",
        "the head of the executive cannot be removed by a simple vote of the legislature",
        "one person is both head of state and head of government",
      ],
    },
    {
      ask: (label) => `Which of these is a feature of ${label}?`,
      explain: (item, label) => `${item}: a feature of ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-2 Constitutional Framework ───────────────────────── */

const constitutionFacts: FactRow[] = [
  [
    "a constitution",
    "the supreme law that sets out how a state is governed and the rights of its people",
    undefined,
    "concept",
  ],
  [
    "constitutionalism",
    "the idea that government power must be limited by a constitution and the law",
    undefined,
    "concept",
  ],
  [
    "the rule of law",
    "the principle that everyone, including leaders, is subject to the same laws",
    undefined,
    "concept",
  ],
  [
    "separation of powers",
    "dividing government into legislative, executive and judicial branches with separate functions",
    undefined,
    "concept",
  ],
  [
    "checks and balances",
    "arrangements that let each branch of government limit the powers of the others",
    undefined,
    "concept",
  ],
  [
    "federalism",
    "a system that divides power between a central government and regional governments",
    undefined,
    "concept",
  ],
  [
    "a written constitution",
    "a constitution set out in a single formal document",
    undefined,
    "constitution type",
  ],
  [
    "an unwritten constitution",
    "a constitution not collected in one document but made up of statutes, conventions and court decisions, as in the United Kingdom",
    undefined,
    "constitution type",
  ],
  [
    "a rigid constitution",
    "a constitution that can be amended only by a special, demanding procedure",
    undefined,
    "constitution type",
  ],
  [
    "a flexible constitution",
    "a constitution that can be amended in the same way as an ordinary law",
    undefined,
    "constitution type",
  ],
  [
    "the House of Peoples' Representatives",
    "the federal lawmaking house, whose members are elected by the people for five years",
    undefined,
    "institution",
  ],
  [
    "the House of the Federation",
    "the federal house made up of representatives of the Nations, Nationalities and Peoples, with the power to interpret the Constitution",
    undefined,
    "institution",
  ],
  [
    "the Council of Constitutional Inquiry",
    "the body that examines constitutional disputes and sends its recommendations to the House of the Federation",
    undefined,
    "institution",
  ],
  [
    "the Prime Minister",
    "the head of government and chief executive, elected from among the members of the House of Peoples' Representatives",
    undefined,
    "institution",
  ],
  [
    "the President of the FDRE",
    "the head of state, elected by a joint session of both federal houses for a six-year term",
    undefined,
    "institution",
  ],
  [
    "the Federal Supreme Court",
    "the court with the highest and final judicial power over federal matters",
    undefined,
    "institution",
  ],
  [
    "the Council of Ministers",
    "the highest executive body, made up of the Prime Minister, the Deputy Prime Minister, ministers and other members",
    undefined,
    "institution",
  ],
  [
    "amending the rights in Chapter Three",
    "a change that needs a majority vote in every regional State Council, two-thirds of the House of Peoples' Representatives and two-thirds of the House of the Federation",
    undefined,
    "procedure",
  ],
  [
    "amending the other provisions of the Constitution",
    "a change that needs a two-thirds vote in a joint session of the two federal houses and approval by two-thirds of the regional State Councils",
    undefined,
    "procedure",
  ],
  [
    "declaring a state of emergency",
    "a decision of the Council of Ministers that must be approved by a two-thirds vote of the House of Peoples' Representatives",
    undefined,
    "procedure",
  ],
  [
    "electing the President",
    "a two-thirds vote of a joint session of the two federal houses on a nominee put forward by the House of Peoples' Representatives",
    undefined,
    "procedure",
  ],
];

/** Articles of the 1995 FDRE Constitution and their subjects. */
const PRINCIPLE_ARTICLES: ReadonlyArray<readonly [string, string]> = [
  ["Article 3", "the Ethiopian flag"],
  ["Article 5", "the languages of Ethiopia and the working language of the Federal Government"],
  ["Article 6", "Ethiopian nationality"],
  ["Article 8", "the sovereignty of the people"],
  ["Article 9", "the supremacy of the Constitution"],
  ["Article 11", "the separation of state and religion"],
  ["Article 12", "the conduct and accountability of government"],
  ["Article 45", "the parliamentary form of government"],
  ["Article 49", "Addis Ababa as the capital city"],
  ["Article 78", "the independence of the judiciary"],
  ["Article 83", "the interpretation of the Constitution"],
  ["Article 93", "the declaration of a state of emergency"],
  ["Article 105", "the amendment of the Constitution"],
  ["Article 106", "the Amharic version having final legal authority"],
];

const CONSTITUTION_NUMBERS: readonly FixedItem[] = [
  [
    "Under Article 54 of the FDRE Constitution, what is the largest number of members the House of Peoples' Representatives may have?",
    "550",
    ["500", "600", "450"],
    "Article 54(3): the House shall not exceed 550 members, of whom at least 20 represent minority Nationalities and Peoples.",
  ],
  [
    "Under Article 54 of the FDRE Constitution, at least how many seats in the House of Peoples' Representatives go to minority Nationalities and Peoples?",
    "20",
    ["10", "30", "50"],
    "Article 54(3): the House shall not exceed 550 members, of whom at least 20 represent minority Nationalities and Peoples.",
  ],
  [
    "Under the FDRE Constitution, for how many years is the President elected?",
    "6 years",
    ["5 years", "4 years", "7 years"],
    "Article 70(4): the President's term of office is six years, and no one may be elected President for more than two terms.",
  ],
  [
    "Under the FDRE Constitution, how many terms may one person serve as President?",
    "At most two",
    ["Only one", "At most three", "As many as the House allows"],
    "Article 70(4): the President's term of office is six years, and no one may be elected President for more than two terms.",
  ],
  [
    "Under the FDRE Constitution, for how many years are members of the House of Peoples' Representatives elected?",
    "5 years",
    ["4 years", "6 years", "3 years"],
    "Article 54(1): members of the House are elected by the people for a term of five years.",
  ],
  [
    "Under Article 19 of the FDRE Constitution, within how many hours must an arrested person be brought before a court, not counting reasonable travel time?",
    "48 hours",
    ["24 hours", "72 hours", "12 hours"],
    "Article 19(3): persons arrested have the right to be brought before a court within 48 hours, not counting the time reasonably needed for the journey.",
  ],
  [
    "Under Article 38 of the FDRE Constitution, from what age may an Ethiopian citizen vote?",
    "18",
    ["16", "20", "21"],
    "Article 38(1)(b): every Ethiopian national has the right to vote on reaching 18 years of age.",
  ],
  [
    "How many articles does the 1995 FDRE Constitution have?",
    "106",
    ["105", "110", "96"],
    "The FDRE Constitution has 106 articles arranged in 11 chapters.",
  ],
  [
    "How many chapters does the 1995 FDRE Constitution have?",
    "11",
    ["10", "12", "9"],
    "The FDRE Constitution has 106 articles arranged in 11 chapters.",
  ],
  [
    "Under Article 93 of the FDRE Constitution, a state of emergency is declared while the House of Peoples' Representatives is in session. Within how long must the decree be submitted to the House?",
    "48 hours",
    ["15 days", "7 days", "24 hours"],
    "Article 93(2): within 48 hours if the House is in session, and within 15 days if it is not.",
  ],
  [
    "Under Article 93 of the FDRE Constitution, a state of emergency is declared while the House of Peoples' Representatives is not in session. Within how long must the decree be submitted to the House?",
    "15 days",
    ["48 hours", "30 days", "7 days"],
    "Article 93(2): within 48 hours if the House is in session, and within 15 days if it is not.",
  ],
  [
    "Under Article 93 of the FDRE Constitution, what vote does the House of Peoples' Representatives need to approve a state of emergency decree?",
    "Two-thirds of its members",
    ["A simple majority of those present", "Three-quarters of its members", "Every member"],
    "Article 93(2): a decree not approved by a two-thirds majority vote of the members of the House is repealed at once.",
  ],
  [
    "Under Article 93 of the FDRE Constitution, how long can a state of emergency approved by the House first remain in effect?",
    "Up to six months",
    ["Up to three months", "Up to one year", "Up to four months"],
    "Article 93(3): an approved state of emergency can remain in effect for up to six months, and the House may renew it for four months at a time by a two-thirds vote.",
  ],
  [
    "Under Article 70 of the FDRE Constitution, what majority does the joint session of the two federal houses need to elect the President?",
    "Two-thirds",
    ["A simple majority", "Three-quarters", "Unanimity"],
    "Article 70(2): the joint session of the House of Peoples' Representatives and the House of the Federation elects the nominee by a two-thirds majority vote.",
  ],
  [
    "Under Article 106 of the FDRE Constitution, which language version of the Constitution has final legal authority?",
    "Amharic",
    ["English", "Afaan Oromo", "Tigrinya"],
    "Article 106: the Amharic version of the Constitution has final legal authority.",
  ],
];

/** Whole numbers as they are; others to two decimals, marked as approximate. */
const exactly = (x: number) => (Number.isInteger(x) ? n(x) : `about ${fixed(x, 2)}`);

function majorityQuestion(r: Rng): GenItem {
  const seats = r.int(150, 550);
  const absolute = Math.floor(seats / 2) + 1;
  const twoThirds = Math.ceil((2 * seats) / 3);
  const type = r.int(0, 2);
  if (type === 0) {
    return numItem({
      q: `A legislature has ${seats} members. How many votes make an absolute majority, that is, more than half of all members?`,
      ans: absolute,
      unit: "votes",
      wrong: [Math.floor(seats / 2), twoThirds, absolute + 1, Math.floor(seats / 3) + 1],
      why: `Half of ${seats} is ${Number.isInteger(seats / 2) ? n(seats / 2) : fixed(seats / 2, 1)}; the smallest whole number above that is ${absolute}.`,
    });
  }
  if (type === 1) {
    return numItem({
      q: `A legislature has ${seats} members. How many votes are at least two-thirds of all members?`,
      ans: twoThirds,
      unit: "votes",
      wrong: [twoThirds - 1, absolute, Math.ceil((3 * seats) / 4), Math.round(seats * 0.6)],
      why: `Two-thirds of ${seats} is ${exactly((2 * seats) / 3)}, so at least ${twoThirds} votes are needed.`,
    });
  }
  const yes = r.int(absolute, twoThirds - 1);
  return numItem({
    q: `In a ${seats}-member house, a measure needs the votes of two-thirds of all members. ${yes} members vote for it. How many more votes would it need to pass?`,
    ans: twoThirds - yes,
    unit: "votes",
    wrong: [absolute - yes, seats - yes, twoThirds - yes + 1, twoThirds],
    why: `Two-thirds of ${seats} is ${exactly((2 * seats) / 3)}, so ${twoThirds} votes are needed; ${twoThirds} − ${yes} = ${twoThirds - yes} more.`,
  });
}

/** Article 61(2): at least one member, plus one more for each one million of the population. */
function federationSeatsQuestion(r: Rng): GenItem {
  const population = r.int(50, 40000) * 1000;
  const millions = Math.floor(population / 1e6);
  const seats = 1 + millions;
  return numItem({
    q: `Article 61 of the FDRE Constitution gives each Nation, Nationality and People at least one member in the House of the Federation, plus one more for each one million of its population. How many members would a nationality of ${n(population)} people have?`,
    ans: seats,
    format: (x) => plural(x, "member", "members"),
    wrong: [
      millions,
      Math.ceil(population / 1e6) + 1,
      seats + 1,
      Math.round(population / 5e5),
    ].filter((x) => x >= 1),
    why: `One member as a base, plus one for each full million: 1 + ${millions} = ${seats}.`,
  });
}

function termsQuestion(r: Rng): GenItem {
  const year = r.int(2000, 2030);
  if (r.next() < 0.5) {
    return numItem({
      q: `Under Article 70 of the FDRE Constitution, the President is elected for six years and may serve at most two terms. If a President is first elected in ${year} and re-elected once, in what year does the second term end?`,
      ans: year + 12,
      format: String,
      wrong: [year + 6, year + 10, year + 8, year + 5],
      why: `Two six-year terms: ${year} + 6 + 6 = ${year + 12}.`,
    });
  }
  return numItem({
    q: `Members of the House of Peoples' Representatives are elected for five years (Article 54). If a general election was held in ${year}, in what year is the next regular general election due?`,
    ans: year + 5,
    format: String,
    wrong: [year + 4, year + 6, year + 3, year + 10],
    why: `A five-year term: ${year} + 5 = ${year + 5}.`,
  });
}

/** Article 93(3): up to six months, then renewals of four months at a time. */
function emergencyQuestion(r: Rng): GenItem {
  const renewals = r.int(1, 4);
  const total = 6 + 4 * renewals;
  return numItem({
    q: `Under Article 93 of the FDRE Constitution, a state of emergency approved by the House of Peoples' Representatives may last up to six months, and the House may renew it for four months at a time. If it runs its full first period and is then renewed ${renewals === 1 ? "once" : `${renewals} times`}, for how many months is it in force in total?`,
    ans: total,
    format: (x) => plural(x, "month", "months"),
    wrong: [6 * (renewals + 1), 4 * (renewals + 1), 6 + renewals, 4 * renewals],
    why: `The first period is 6 months and each renewal adds 4: 6 + 4 × ${renewals} = ${total} months.`,
  });
}

const constitutionGens: Generator[] = [
  pairGen("principle-articles", PRINCIPLE_ARTICLES, {
    ask: (article) => `Which subject does ${article} of the FDRE Constitution deal with?`,
    askReverse: (subject) => `Which article of the FDRE Constitution deals with ${subject}?`,
    explain: (article, subject) => `${article} deals with ${subject}.`,
    capitalize: true,
  }),
  groupGen(
    "branches",
    {
      "the legislature": [
        "passing a new law",
        "approving the national budget",
        "questioning ministers about their work",
      ],
      "the executive": [
        "carrying out the laws passed by parliament",
        "running government ministries day to day",
        "preparing the draft budget",
      ],
      "the judiciary": [
        "deciding whether an accused person is guilty",
        "settling a land dispute between two neighbours",
        "hearing appeals against the decisions of lower courts",
      ],
    },
    {
      ask: (label) => `Under the separation of powers, which task belongs to ${label}?`,
      explain: (task, label) => `${task}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "amendment-routes",
    {
      "the stricter procedure (every State Council plus two-thirds of each federal house)": [
        "the right to equality",
        "freedom of expression",
        "the rights of Nations, Nationalities and Peoples",
        "the articles on how the Constitution itself is amended",
      ],
      "the general procedure (two-thirds of a joint session plus two-thirds of the State Councils)":
        [
          "the President's term of office",
          "the powers of the House of the Federation",
          "the structure of the federal courts",
          "the description of the national flag",
        ],
    },
    {
      ask: (label) => `Under Article 105, changing which of these would need ${label}?`,
      explain: (item, label) => `a change to ${item} needs ${label}`,
      capitalize: true,
    },
  ),
  listGen("constitution-numbers", CONSTITUTION_NUMBERS),
  gen("majorities", majorityQuestion),
  gen("federation-seats", federationSeatsQuestion),
  gen("terms", termsQuestion),
  gen("state-of-emergency", emergencyQuestion),
];

/* ───────────────────────── ch-3 Human Rights & Duties ───────────────────────── */

const rightsFacts: FactRow[] = [
  ["human rights", "rights that every person has simply by being human", undefined, "concept"],
  [
    "universality",
    "the principle that human rights belong to everyone, everywhere",
    undefined,
    "concept",
  ],
  [
    "inalienability",
    "the principle that human rights cannot be given away or sold, and may be limited only in situations set by law",
    undefined,
    "concept",
  ],
  [
    "indivisibility",
    "the principle that all human rights are equally important and depend on one another",
    undefined,
    "concept",
  ],
  ["a duty", "an obligation that a person owes to others or to society", undefined, "concept"],
  [
    "first-generation rights",
    "civil and political rights, such as freedom of expression and the right to vote",
    undefined,
    "concept",
  ],
  [
    "second-generation rights",
    "economic, social and cultural rights, such as the rights to education, health and work",
    undefined,
    "concept",
  ],
  [
    "third-generation rights",
    "collective or solidarity rights, such as the rights to development, peace and a healthy environment",
    undefined,
    "concept",
  ],
  [
    "the Universal Declaration of Human Rights",
    "the declaration adopted by the UN General Assembly on 10 December 1948 setting out basic rights for all people",
    undefined,
    "instrument",
  ],
  [
    "the International Covenant on Civil and Political Rights",
    "the 1966 UN treaty protecting rights such as freedom of expression, a fair trial and taking part in elections",
    undefined,
    "instrument",
  ],
  [
    "the International Covenant on Economic, Social and Cultural Rights",
    "the 1966 UN treaty protecting rights such as work, health, education and an adequate standard of living",
    undefined,
    "instrument",
  ],
  [
    "the African Charter on Human and Peoples' Rights",
    "the regional human rights treaty for Africa, adopted in 1981 and also called the Banjul Charter",
    undefined,
    "instrument",
  ],
  [
    "the Convention on the Rights of the Child",
    "the 1989 UN treaty setting out the rights of everyone under 18",
    undefined,
    "instrument",
  ],
  [
    "CEDAW",
    "the 1979 UN convention on eliminating all forms of discrimination against women",
    undefined,
    "instrument",
  ],
  [
    "the International Bill of Human Rights",
    "the Universal Declaration together with the two 1966 International Covenants",
    undefined,
    "instrument",
  ],
  [
    "the UN Human Rights Council",
    "the body of 47 UN member states that promotes and protects human rights worldwide",
    undefined,
    "body",
  ],
  [
    "the African Commission on Human and Peoples' Rights",
    "the body that monitors the African Charter, based in Banjul, The Gambia",
    undefined,
    "body",
  ],
  [
    "the Office of the UN High Commissioner for Human Rights",
    "the UN office, based in Geneva, that leads the organisation's human rights work",
    undefined,
    "body",
  ],
  [
    "the International Criminal Court",
    "the court in The Hague that tries individuals for genocide, crimes against humanity and war crimes",
    undefined,
    "body",
  ],
];

const RIGHTS_ARTICLES: ReadonlyArray<readonly [string, string]> = [
  ["Article 15", "the right to life"],
  ["Article 19", "the rights of persons arrested"],
  ["Article 23", "the prohibition of double jeopardy"],
  ["Article 25", "the right to equality"],
  ["Article 26", "the right to privacy"],
  ["Article 27", "freedom of religion, belief and opinion"],
  ["Article 29", "freedom of thought, opinion and expression"],
  ["Article 30", "the right of assembly, demonstration and petition"],
  ["Article 31", "freedom of association"],
  ["Article 32", "freedom of movement"],
  ["Article 35", "the rights of women"],
  ["Article 36", "the rights of children"],
  ["Article 38", "the right to vote and to be elected"],
  ["Article 39", "the rights of Nations, Nationalities and Peoples"],
  ["Article 40", "the right to property"],
  ["Article 43", "the right to development"],
  ["Article 44", "environmental rights"],
];

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Article 19(3): an arrested person must be brought before a court within 48 hours. */
function arrestQuestion(r: Rng): GenItem {
  const day = r.int(0, 6);
  const time = `${String(r.int(6, 21)).padStart(2, "0")}:${r.pick(["00", "30"])}`;
  const at = (offsetDays: number) => `${time} on ${DAYS[(day + offsetDays) % 7]}`;
  return textItem(
    `Under Article 19(3) of the FDRE Constitution, an arrested person must be brought before a court within 48 hours, not counting the time reasonably needed for the journey. A suspect is arrested at ${time} on ${DAYS[day]}. Leaving travel time aside, by when must the suspect appear before a court at the latest?`,
    at(2),
    [at(1), at(3), at(4)],
    `48 hours is two full days, so the latest time is ${at(2)}.`,
  );
}

const rightsGens: Generator[] = [
  groupGen(
    "rights-generations",
    {
      "a first-generation (civil and political) right": [
        "freedom of expression",
        "the right to vote",
        "the right to a fair trial",
        "freedom of religion",
      ],
      "a second-generation (economic, social and cultural) right": [
        "the right to education",
        "the right to health care",
        "the right to work",
        "the right to social security",
      ],
      "a third-generation (solidarity) right": [
        "the right to development",
        "the right to a healthy environment",
        "the right to peace",
        "the right to share in the common heritage of humankind",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      explain: (right, label) => `${right}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "fdre-rights-parts",
    {
      "a human right in Part One of Chapter Three (Articles 14–28)": [
        "the right to life",
        "the right to liberty",
        "the prohibition of inhuman treatment",
        "the rights of persons arrested",
        "the right to equality",
        "the right to privacy",
        "freedom of religion, belief and opinion",
      ],
      "a democratic right in Part Two of Chapter Three (Articles 29–44)": [
        "freedom of thought, opinion and expression",
        "the right of assembly, demonstration and petition",
        "freedom of association",
        "freedom of movement",
        "the rights of women",
        "the rights of children",
        "the right to vote and to be elected",
        "the right to property",
      ],
    },
    {
      ask: (label) => `In the FDRE Constitution, which of these is ${label}?`,
      explain: (right, label) => `${right}: ${label}`,
      capitalize: true,
    },
  ),
  pairGen("rights-articles", RIGHTS_ARTICLES, {
    ask: (article) => `What does ${article} of the FDRE Constitution deal with?`,
    askReverse: (right) => `Which article of the FDRE Constitution deals with ${right}?`,
    explain: (article, right) => `${article} deals with ${right}.`,
    capitalize: true,
  }),
  gen("arrest-48-hours", arrestQuestion),
  pairGen(
    "instrument-years",
    [
      ["the Charter of the United Nations", "1945"],
      ["the Universal Declaration of Human Rights", "1948"],
      ["the International Covenant on Civil and Political Rights", "1966"],
      ["CEDAW, the convention on discrimination against women", "1979"],
      ["the African Charter on Human and Peoples' Rights", "1981"],
      ["the Convention on the Rights of the Child", "1989"],
      ["the Rome Statute of the International Criminal Court", "1998"],
      ["the Convention on the Rights of Persons with Disabilities", "2006"],
    ],
    {
      ask: (document) => `In which year was ${document} adopted?`,
      askReverse: (year) => `Which of these was adopted in ${year}?`,
      explain: (document, year) => `${cap(document)} was adopted in ${year}.`,
      capitalize: true,
    },
  ),
  labelGen(
    "violations",
    {
      "the rights of persons arrested": [
        "Police hold a suspect for two weeks without bringing him before a court.",
        "An arrested woman is not told why she has been detained.",
      ],
      "freedom of expression": [
        "A newspaper is closed down for criticising a minister.",
        "A blogger is jailed for peacefully criticising a government policy online.",
      ],
      "the right to privacy": [
        "Officials read a citizen's private letters without a court order.",
        "Police search a family's home without a warrant or any legal reason.",
      ],
      "the right of assembly and demonstration": [
        "A peaceful, unarmed march is banned without any legal reason.",
        "Police break up a lawful, peaceful meeting of residents.",
      ],
      "the rights of children": [
        "A ten-year-old is made to work in a mine instead of going to school.",
        "A child is punished with beatings at a children's home.",
      ],
    },
    {
      ask: (scenario) => `Which right is violated here? "${scenario}"`,
      explain: (_scenario, label) => `This violates ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "rights-duties",
    {
      "a right": [
        "freedom of movement",
        "the right to a fair trial",
        "the right to own property",
        "freedom of religion",
      ],
      "a duty": [
        "paying taxes",
        "obeying the law",
        "respecting the rights of others",
        "defending the country when lawfully called upon",
      ],
    },
    {
      ask: (label) => `Which of these is ${label} of citizens?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-4 Ethics & Morality ───────────────────────── */

const ethicsFacts: FactRow[] = [
  [
    "metaethics",
    "the study of the nature and meaning of moral terms such as 'good' and 'right'",
    undefined,
    "branch",
  ],
  [
    "normative ethics",
    "the study of the standards that make actions right or wrong",
    undefined,
    "branch",
  ],
  [
    "applied ethics",
    "the use of moral theory on real issues in areas such as medicine, business and the environment",
    undefined,
    "branch",
  ],
  [
    "descriptive ethics",
    "the study of the moral beliefs that people actually hold",
    undefined,
    "branch",
  ],
  [
    "utilitarianism",
    "the theory that the right action is the one that produces the greatest happiness for the greatest number",
    undefined,
    "theory",
  ],
  [
    "deontology",
    "the theory that some actions are right or wrong in themselves because of duties, whatever their consequences",
    undefined,
    "theory",
  ],
  [
    "virtue ethics",
    "the theory that morality is about developing good character traits such as honesty and courage",
    undefined,
    "theory",
  ],
  [
    "ethical egoism",
    "the theory that people ought to act in their own long-term self-interest",
    undefined,
    "theory",
  ],
  [
    "ethical relativism",
    "the theory that right and wrong depend on the norms of each culture or society",
    undefined,
    "theory",
  ],
  [
    "divine command theory",
    "the theory that an action is right because God commands it and wrong because God forbids it",
    undefined,
    "theory",
  ],
  [
    "Immanuel Kant",
    "the German philosopher who held that we must act only on rules that we could will to become universal laws",
    undefined,
    "person",
  ],
  [
    "Jeremy Bentham",
    "the English philosopher who founded utilitarianism and judged actions by the pleasure and pain they cause",
    undefined,
    "person",
  ],
  [
    "John Stuart Mill",
    "the English philosopher who developed utilitarianism and distinguished higher from lower pleasures",
    undefined,
    "person",
  ],
  [
    "Aristotle",
    "the Greek philosopher who taught that each virtue is a mean between two extremes",
    undefined,
    "person",
  ],
  [
    "Lawrence Kohlberg",
    "the American psychologist who described three levels of moral development",
    undefined,
    "person",
  ],
  [
    "Zera Yacob",
    "the 17th-century Ethiopian thinker known for the Hatata, a treatise that relies on reason to judge questions of religion and morality",
    undefined,
    "person",
  ],
  [
    "morality",
    "the principles of right and wrong that guide a person's behaviour",
    undefined,
    "concept",
  ],
  ["ethics", "the systematic study of moral principles", undefined, "concept"],
  [
    "a moral dilemma",
    "a situation in which every available choice breaks some moral principle",
    undefined,
    "concept",
  ],
  ["a value", "a belief about what is important or worthwhile", undefined, "concept"],
  [
    "integrity",
    "acting consistently with one's moral principles, even when no one is watching",
    undefined,
    "concept",
  ],
  ["conscience", "an inner sense of right and wrong", undefined, "concept"],
];

const ethicsDef = definer(ethicsFacts);

/** A strict act utilitarian picks the option with the greatest total happiness. */
function utilityQuestion(r: Rng): GenItem | null {
  const unit = (k: number) => (k === 1 ? "unit" : "units");
  const options = LETTERS.map((letter) => {
    const gainers = r.int(2, 40);
    const gain = r.int(1, 10);
    const hasLoss = r.next() < 0.5;
    const losers = hasLoss ? r.int(2, 20) : 0;
    const loss = hasLoss ? r.int(1, 10) : 0;
    const total = gainers * gain - losers * loss;
    const text = `Option ${letter}: ${gainers} people gain ${gain} ${unit(gain)} of happiness each${
      hasLoss ? `, but ${losers} people lose ${loss} ${unit(loss)} each` : ""
    }.`;
    const working = hasLoss
      ? `${gainers} × ${gain} − ${losers} × ${loss} = ${n(total)}`
      : `${gainers} × ${gain} = ${n(total)}`;
    return { letter, text, total, working };
  });
  const best = Math.max(...options.map((o) => o.total));
  const winners = options.filter((o) => o.total === best);
  if (winners.length !== 1) return null;
  const winner = winners[0];
  return textItem(
    `A strict act utilitarian chooses the option with the greatest total happiness. ${options.map((o) => o.text).join(" ")} Which option should be chosen?`,
    `Option ${winner.letter}`,
    options.filter((o) => o !== winner).map((o) => `Option ${o.letter}`),
    `Totals: ${options.map((o) => `${o.letter}: ${o.working}`).join("; ")}. Option ${winner.letter} gives the greatest total.`,
  );
}

const ethicsGens: Generator[] = [
  labelGen(
    "ethical-theories",
    {
      utilitarianism: [
        "Choose the action that brings the greatest happiness to the greatest number of people.",
        "Telling a small lie is right here, because it prevents a great deal of suffering.",
      ],
      deontology: [
        "Lying is wrong even if it would produce better results, because we have a duty to tell the truth.",
        "Treat people always as ends in themselves, never merely as a means.",
      ],
      "virtue ethics": [
        "Ask what an honest, brave and fair person would do in this situation.",
        "Good actions come from developing a good character through practice.",
      ],
      "ethical egoism": [
        "The right action is whatever best serves my own long-term interests.",
        "Each person ought to act above all to benefit themselves.",
      ],
      "ethical relativism": [
        "Whether an action is right depends on the norms of the society in which it happens.",
        "No culture's morality is better than another's; each is right for its own people.",
      ],
      "divine command theory": [
        "An action is right simply because God commands it.",
        "Stealing is wrong because God forbids it.",
      ],
    },
    {
      ask: (statement) => `Which ethical theory does this statement express? "${statement}"`,
      explain: (_statement, label) => `This expresses ${label}${ethicsDef(label)}`,
      capitalize: true,
    },
  ),
  groupGen(
    "kohlberg",
    {
      "the preconventional level": [
        "I won't cheat because I might get caught and punished.",
        "I'll help you if you help me later.",
      ],
      "the conventional level": [
        "I obey the law because that is what a good citizen does.",
        "I won't cheat because my parents and teachers would think badly of me.",
      ],
      "the postconventional level": [
        "Laws should be changed when they violate basic human rights.",
        "I must follow universal principles of justice, even when they conflict with the law.",
      ],
    },
    {
      ask: (label) =>
        `Which statement reflects reasoning at ${label} of Kohlberg's theory of moral development?`,
      explain: (statement, label) => `"${statement}" reflects ${label}`,
    },
  ),
  gen("utility", utilityQuestion),
  pairGen(
    "golden-mean",
    [
      ["courage", "cowardice and recklessness"],
      ["temperance", "insensibility and self-indulgence"],
      ["generosity", "stinginess and wastefulness"],
      ["truthfulness", "false modesty and boastfulness"],
      ["good temper", "spiritlessness and irritability"],
      ["wittiness", "boorishness and buffoonery"],
      ["friendliness", "quarrelsomeness and flattery"],
      ["modesty", "shyness and shamelessness"],
    ],
    {
      ask: (virtue) => `According to Aristotle, ${virtue} is the mean between which two extremes?`,
      askReverse: (extremes) =>
        `Which virtue does Aristotle place as the mean between ${extremes}?`,
      explain: (virtue, extremes) => `Aristotle saw ${virtue} as the mean between ${extremes}.`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-5 Democratic Institutions ───────────────────────── */

const democracyFacts: FactRow[] = [
  [
    "popular sovereignty",
    "the principle that government's authority comes from the people",
    undefined,
    "principle",
  ],
  [
    "majority rule with minority rights",
    "the principle that decisions follow the majority while the basic rights of minorities stay protected",
    undefined,
    "principle",
  ],
  [
    "free and fair elections",
    "regular elections in which voters choose freely among real alternatives under equal rules",
    undefined,
    "principle",
  ],
  [
    "accountability",
    "the duty of officials to explain and answer for their decisions",
    undefined,
    "principle",
  ],
  [
    "transparency",
    "openness that lets the public see how decisions are made and how public money is spent",
    undefined,
    "principle",
  ],
  [
    "the National Election Board of Ethiopia",
    "the independent body that organises and supervises elections in Ethiopia",
    undefined,
    "institution",
  ],
  [
    "the Ethiopian Human Rights Commission",
    "the national body set up to promote and protect human rights in Ethiopia",
    undefined,
    "institution",
  ],
  [
    "the Institution of the Ombudsman",
    "the body that receives complaints about maladministration by government offices",
    undefined,
    "institution",
  ],
  [
    "the Office of the Federal Auditor General",
    "the body that audits the federal government's accounts and reports to parliament",
    undefined,
    "institution",
  ],
  [
    "political parties",
    "organised groups that compete in elections to win power and carry out their programmes",
    undefined,
    "institution",
  ],
  [
    "civil society organisations",
    "non-governmental, non-profit groups through which citizens pursue shared interests",
    undefined,
    "institution",
  ],
  [
    "the mass media",
    "newspapers, radio, television and websites that inform the public and scrutinise those in power",
    undefined,
    "institution",
  ],
  [
    "first-past-the-post",
    "an electoral system in which the candidate with the most votes in a constituency wins, even without a majority, as in elections to Ethiopia's House of Peoples' Representatives",
    undefined,
    "electoral system",
  ],
  [
    "proportional representation",
    "an electoral system in which parties win seats in proportion to their share of the vote",
    undefined,
    "electoral system",
  ],
  [
    "a two-round system",
    "an electoral system in which, if no candidate wins a majority, the leading candidates face each other in a second vote",
    undefined,
    "electoral system",
  ],
  [
    "a mixed electoral system",
    "a system that elects some members by constituency and others from party lists",
    undefined,
    "electoral system",
  ],
  [
    "a constituency",
    "a geographic area that elects its own representative",
    undefined,
    "election term",
  ],
  ["voter turnout", "the share of registered voters who actually vote", undefined, "election term"],
  [
    "a referendum",
    "a direct vote by the people on a specific question or law",
    undefined,
    "election term",
  ],
  [
    "a by-election",
    "an election held to fill a seat that becomes vacant between general elections",
    undefined,
    "election term",
  ],
];

const democracyDef = definer(democracyFacts);

function turnoutQuestion(r: Rng): GenItem {
  const registered = r.int(20, 400) * 1000;
  const voted = Math.round((registered * r.int(450, 950)) / 1000);
  const turnout = (voted / registered) * 100;
  return numItem({
    q: `A constituency has ${n(registered)} registered voters, and ${n(voted)} of them voted. What was the turnout?`,
    ans: turnout,
    format: pct1,
    wrong: [100 - turnout, turnout / 10, turnout + 5, turnout - 5],
    why: `Turnout = votes cast ÷ registered voters × 100 = ${n(voted)} ÷ ${n(registered)} × 100 = ${pct1(turnout)}.`,
  });
}

function firstPastThePostQuestion(r: Rng): GenItem | null {
  const votes = LETTERS.map(() => r.int(1000, 30000));
  if (new Set(votes).size < 4) return null;
  const sorted = [...votes].sort((a, b) => b - a);
  const winner = votes.indexOf(sorted[0]);
  const total = votes.reduce((a, b) => a + b, 0);
  const share = (sorted[0] / total) * 100;
  const tally = listJoin(votes.map((v, i) => `Candidate ${LETTERS[i]} ${n(v)}`));
  const stem = `In a constituency the valid votes were: ${tally}.`;
  const majority =
    share > 50
      ? "an absolute majority (more than half)"
      : "only a plurality (the most votes, but not more than half)";
  const type = r.int(0, 2);
  if (type === 0) {
    return textItem(
      `${stem} Who wins under first-past-the-post?`,
      `Candidate ${LETTERS[winner]}`,
      LETTERS.filter((_, i) => i !== winner).map((l) => `Candidate ${l}`),
      `Candidate ${LETTERS[winner]} has the most votes (${n(sorted[0])}), which is all first-past-the-post requires; here that is ${majority}.`,
    );
  }
  if (type === 1) {
    return numItem({
      q: `${stem} What share of the valid votes did the winner receive?`,
      ans: share,
      format: pct1,
      wrong: [
        (sorted[1] / total) * 100,
        (sorted[0] / (total - sorted[0])) * 100,
        100 - share,
        share / 2,
      ],
      why: `${n(sorted[0])} ÷ ${n(total)} × 100 = ${pct1(share)}, which is ${majority}.`,
    });
  }
  return numItem({
    q: `${stem} By how many votes did the winner beat the runner-up?`,
    ans: sorted[0] - sorted[1],
    unit: "votes",
    wrong: [sorted[0] - sorted[3], sorted[1] - sorted[2], sorted[0] - sorted[2], total - sorted[0]],
    why: `Winner ${n(sorted[0])} − runner-up ${n(sorted[1])} = ${n(sorted[0] - sorted[1])} votes.`,
  });
}

/** D'Hondt: each seat goes to the party with the highest votes ÷ (seats won + 1). Ties are rejected. */
function dHondt(votes: readonly number[], seats: number): number[] | null {
  const won = votes.map(() => 0);
  for (let s = 0; s < seats; s++) {
    const quotients = votes.map((v, i) => v / (won[i] + 1));
    const top = Math.max(...quotients);
    if (quotients.filter((q) => q === top).length > 1) return null;
    won[quotients.indexOf(top)] += 1;
  }
  return won;
}

function dHondtQuestion(r: Rng): GenItem | null {
  const parties = r.pick([3, 4]);
  const seats = r.int(4, 8);
  const votes = Array.from({ length: parties }, () => r.int(2000, 60000));
  const won = dHondt(votes, seats);
  if (!won) return null;
  const i = r.int(0, parties - 1);
  const total = votes.reduce((a, b) => a + b, 0);
  const proportional = Math.round((votes[i] / total) * seats);
  const tally = listJoin(votes.map((v, j) => `Party ${LETTERS[j]} ${n(v)}`));
  return numItem({
    q: `A district elects ${seats} members by proportional representation using the D'Hondt method. The votes were: ${tally}. How many seats does Party ${LETTERS[i]} win?`,
    ans: won[i],
    format: (x) => plural(x, "seat", "seats"),
    wrong: [won[i] + 1, won[i] - 1, proportional + 1, seats - won[i], won[i] + 2].filter(
      (x) => x >= 0,
    ),
    why: `Divide each party's votes by 1, 2, 3 … and give the ${seats} seats to the largest results. This gives ${listJoin(
      won.map((w, j) => `Party ${LETTERS[j]} ${w}`),
    )}.`,
  });
}

const democracyGens: Generator[] = [
  labelGen(
    "institutions",
    {
      "the Institution of the Ombudsman": [
        "A citizen complains that a federal office has ignored her application for months.",
        "Residents report that a government agency keeps demanding papers that no law requires.",
      ],
      "the Office of the Federal Auditor General": [
        "Checking whether a ministry spent its budget as parliament approved.",
        "Reporting to parliament that a federal agency's accounts are missing receipts.",
      ],
      "the National Election Board of Ethiopia": [
        "Registering political parties and setting up polling stations.",
        "Announcing the official results of a general election.",
      ],
      "the Ethiopian Human Rights Commission": [
        "Investigating a report that detainees were mistreated in a police station.",
        "Monitoring how the rights of internally displaced people are respected.",
      ],
    },
    {
      ask: (task) => `Which body would mainly deal with this? "${task}"`,
      explain: (_task, label) => `This is a task for ${label}${democracyDef(label)}`,
      capitalize: true,
    },
  ),
  groupGen(
    "democracy-signs",
    {
      "a sign of a healthy democracy": [
        "courts that can rule against the government",
        "regular elections with several competing parties",
        "a free press that can criticise officials",
        "a peaceful handover of power after an election",
      ],
      "a warning sign for democracy": [
        "jailing journalists for criticising officials",
        "postponing elections indefinitely without legal grounds",
        "banning all opposition parties",
        "a ruling party controlling the election board",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  gen("turnout", turnoutQuestion),
  gen("first-past-the-post", firstPastThePostQuestion),
  gen("d-hondt", dHondtQuestion),
];

/* ───────────────────────── ch-6 Civic Participation ───────────────────────── */

const participationFacts: FactRow[] = [
  [
    "voting",
    "choosing representatives or deciding issues by casting a ballot",
    undefined,
    "participation",
  ],
  [
    "petitioning",
    "formally asking the authorities to act, through a written request signed by many people",
    undefined,
    "participation",
  ],
  [
    "peaceful demonstration",
    "a public gathering or march to express views without violence",
    undefined,
    "participation",
  ],
  [
    "volunteering",
    "giving time and effort to the community without pay",
    undefined,
    "participation",
  ],
  [
    "advocacy",
    "public support for a cause, aimed at influencing decisions or policies",
    undefined,
    "participation",
  ],
  [
    "a public hearing",
    "a meeting where officials listen to citizens' views before deciding on a policy or project",
    undefined,
    "participation",
  ],
  [
    "tolerance",
    "respecting the rights and views of others even when you disagree with them",
    undefined,
    "virtue",
  ],
  ["patriotism", "love of and loyalty to one's country", undefined, "virtue"],
  [
    "public spirit",
    "willingness to put the common good ahead of private interest",
    undefined,
    "virtue",
  ],
  [
    "civility",
    "polite, respectful behaviour in public life, even in disagreement",
    undefined,
    "virtue",
  ],
  ["law-abidingness", "obeying the law and respecting legal processes", undefined, "virtue"],
  [
    "bribery",
    "offering, giving or taking something of value to influence an official's decision",
    undefined,
    "corruption",
  ],
  [
    "embezzlement",
    "secretly taking money or property that one has been trusted to manage",
    undefined,
    "corruption",
  ],
  [
    "nepotism",
    "favouring relatives in jobs or contracts regardless of merit",
    undefined,
    "corruption",
  ],
  [
    "extortion",
    "obtaining money or favours through threats or abuse of power",
    undefined,
    "corruption",
  ],
  [
    "fraud",
    "deceiving others, for example with false documents, for unlawful gain",
    undefined,
    "corruption",
  ],
  [
    "civil society",
    "the space of voluntary groups, such as associations and NGOs, between the family and the state",
    undefined,
    "society",
  ],
  [
    "a public good",
    "a good or service, such as street lighting, that everyone can use and from which no one is easily excluded",
    undefined,
    "society",
  ],
  [
    "the common good",
    "the conditions that benefit all members of a community",
    undefined,
    "society",
  ],
  [
    "a free rider",
    "someone who enjoys a shared benefit without contributing to its cost",
    undefined,
    "society",
  ],
];

const participationDef = definer(participationFacts);

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const dateText = (d: Date) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;

/** Article 38: citizens may vote from the age of 18. Exactly one listed date is on or after the 18th birthday. */
function votingAgeQuestion(r: Rng): GenItem {
  const year = r.int(2000, 2012);
  const month = r.int(0, 11);
  const day = r.int(1, 28);
  const DAY_MS = 86_400_000;
  const birthday18 = Date.UTC(year + 18, month, day);
  const correct = new Date(birthday18 + r.int(0, 200) * DAY_MS);
  const before = r
    .sample(
      Array.from({ length: 360 }, (_, k) => k + 1),
      3,
    )
    .map((k) => new Date(birthday18 - k * DAY_MS));
  return textItem(
    `Under Article 38 of the FDRE Constitution, citizens may vote once they are 18. Selam was born on ${dateText(new Date(Date.UTC(year, month, day)))}. On which of these dates would Selam be old enough to vote in an election?`,
    dateText(correct),
    before.map(dateText),
    `Selam turns 18 on ${dateText(new Date(birthday18))}. Only ${dateText(correct)} is on or after that day; the other dates fall before it.`,
  );
}

function budgetQuestion(r: Rng): GenItem {
  const budget = r.int(4, 60) * 100000;
  const shares = r.pick([
    [45, 30, 25],
    [50, 30, 20],
    [40, 35, 25],
    [60, 25, 15],
    [35, 35, 30],
  ]);
  const projects = r
    .shuffle(["clean water", "road repair", "a school library", "street lighting", "a health post"])
    .slice(0, 3);
  const i = r.int(0, 2);
  const amount = (budget * shares[i]) / 100;
  const plan = listJoin(projects.map((p, j) => `${shares[j]}% to ${p}`));
  return numItem({
    q: `At a public meeting, residents of a kebele agree to spend a ${n(budget)}-birr community budget as follows: ${plan}. How much goes to ${projects[i]}?`,
    ans: amount,
    unit: "birr",
    wrong: [
      (budget * shares[i]) / 10,
      budget / 3,
      budget - amount,
      (budget * shares[(i + 1) % 3]) / 100,
    ],
    why: `${shares[i]}% of ${n(budget)} = ${n(budget)} × ${shares[i]} ÷ 100 = ${n(amount)} birr.`,
  });
}

function corruptionCostQuestion(r: Rng): GenItem {
  const budget = r.int(5, 200) * 1_000_000;
  const lost = r.pick([5, 8, 10, 12, 15, 20, 25]);
  const amount = (budget * lost) / 100;
  if (r.next() < 0.5) {
    return numItem({
      q: `An audit finds that ${lost}% of a ${n(budget)}-birr road project budget was lost to embezzlement. How much money was lost?`,
      ans: amount,
      unit: "birr",
      wrong: [(budget * lost) / 10, budget - amount, budget / lost, amount * 2],
      why: `${lost}% of ${n(budget)} = ${n(amount)} birr.`,
    });
  }
  const perKm = r.pick([2_000_000, 2_500_000, 4_000_000, 5_000_000]);
  const km = amount / perKm;
  return numItem({
    q: `An audit finds that ${lost}% of a ${n(budget)}-birr road budget was embezzled. If a kilometre of rural road costs ${n(perKm)} birr, how many kilometres of road could the stolen money have built?`,
    ans: km,
    unit: "km",
    wrong: [budget / perKm, km * 10, (budget - amount) / perKm, km / 2],
    why: `${lost}% of ${n(budget)} = ${n(amount)} birr; ${n(amount)} ÷ ${n(perKm)} ${Number.isInteger(km) ? "=" : "≈"} ${num(km)} km.`,
  });
}

const participationGens: Generator[] = [
  labelGen(
    "corruption-types",
    {
      bribery: [
        "A driver pays a traffic officer to avoid a fine.",
        "A company gives an expensive gift to an official to win a contract.",
      ],
      embezzlement: [
        "A cashier secretly moves office funds into a personal account.",
        "A project manager uses money meant for a school to build a private house.",
      ],
      nepotism: [
        "A manager hires an unqualified nephew over better candidates.",
        "An official gives all the jobs in a new office to relatives.",
      ],
      extortion: [
        "An official threatens to jail a trader on false charges unless she pays him.",
        "An inspector threatens to close a shop unless the owner pays him.",
      ],
      fraud: [
        "A contractor submits fake invoices for work that was never done.",
        "A job applicant uses a forged degree certificate.",
      ],
    },
    {
      ask: (scenario) => `Which form of corruption is this? "${scenario}"`,
      explain: (_scenario, label) => `This is ${label}${participationDef(label)}`,
      capitalize: true,
    },
  ),
  labelGen(
    "participation-forms",
    {
      voting: [
        "casting a ballot in a local council election",
        "choosing a representative at the polling station",
      ],
      petitioning: [
        "collecting residents' signatures on a letter asking the city to repair a road",
        "submitting a signed request to the school board for a new library",
      ],
      "peaceful demonstration": [
        "marching quietly through the town with banners calling for cleaner air",
        "gathering peacefully in a square to show support for a cause",
      ],
      volunteering: [
        "helping to plant trees on a community clean-up day without pay",
        "tutoring younger students free of charge after school",
      ],
      advocacy: [
        "running a campaign to persuade lawmakers to change a policy",
        "meeting officials to argue for better services for people with disabilities",
      ],
    },
    {
      ask: (activity) => `Which form of civic participation is this: ${activity}?`,
      explain: (activity, label) => `${activity} is ${label}${participationDef(label)}`,
      capitalize: true,
    },
  ),
  groupGen(
    "civic-conduct",
    {
      "responsible civic conduct": [
        "reporting a request for a bribe to the anti-corruption authorities",
        "attending a public hearing on a new road",
        "voting in local elections",
        "joining a neighbourhood clean-up",
      ],
      "harmful conduct": [
        "selling your vote to a candidate",
        "spreading rumours to stir up hatred between groups",
        "damaging public property during a protest",
        "paying an official to jump a queue",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      askNot: (label) => `Which of these is NOT ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      explainMembers: (_items, label) => `The other three are each examples of ${label}`,
      capitalize: true,
    },
  ),
  gen("voting-age", votingAgeQuestion),
  gen("community-budget", budgetQuestion),
  gen("cost-of-corruption", corruptionCostQuestion),
];

const spec: CourseSpec = {
  "ch-1": { facts: stateFacts, gens: stateGens, genShare: 0.4 },
  "ch-2": { facts: constitutionFacts, gens: constitutionGens, genShare: 0.5 },
  "ch-3": { facts: rightsFacts, gens: rightsGens, genShare: 0.55 },
  "ch-4": { facts: ethicsFacts, gens: ethicsGens, genShare: 0.45 },
  "ch-5": { facts: democracyFacts, gens: democracyGens, genShare: 0.55 },
  "ch-6": { facts: participationFacts, gens: participationGens, genShare: 0.55 },
};

export default spec;
