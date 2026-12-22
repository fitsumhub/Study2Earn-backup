/**
 * Communicative English Language Skills II — advanced reading, academic writing, presentations,
 * critical analysis and exam strategies. Every classification item fits exactly one label, and
 * examples were chosen so that no wrong option also describes them (a simile that is not also
 * hyperbole, a fallacy example that commits only one fallacy).
 */

import { cap, fixed, listJoin, num } from "../format";
import { definer, fracItem, gen, groupGen, labelGen, numItem, pairGen, textItem } from "../helpers";
import type { Rng } from "../rng";
import type { CourseSpec, FactRow, Generator, GenItem } from "../types";

const n = (x: number) => num(x);

/* ───────────────────────── ch-1 Advanced Reading Comprehension ───────────────────────── */

const readingFacts: FactRow[] = [
  ["explicit information", "information that a text states directly", undefined, "information"],
  [
    "implicit information",
    "meaning that a text suggests without stating it directly",
    undefined,
    "information",
  ],
  [
    "an inference",
    "a conclusion the reader reaches from clues in the text together with their own knowledge",
    undefined,
    "information",
  ],
  [
    "a prediction",
    "a reasoned guess, based on the clues so far, about what a text will say or what will happen next",
    undefined,
    "information",
  ],
  ["a claim", "the main point that a writer argues is true", undefined, "argument"],
  [
    "evidence",
    "facts, data, examples or expert opinion offered to support a claim",
    undefined,
    "argument",
  ],
  [
    "a counterargument",
    "an opposing view that a writer raises in order to answer it",
    undefined,
    "argument",
  ],
  [
    "a rebuttal",
    "the writer's reply showing why an opposing view is weak or mistaken",
    undefined,
    "argument",
  ],
  [
    "an assumption",
    "an idea a writer takes for granted without stating or proving it",
    undefined,
    "argument",
  ],
  ["the audience", "the readers that a text is written for", undefined, "reader"],
  [
    "point of view",
    "the position or perspective from which a writer presents a subject",
    undefined,
    "reader",
  ],
  [
    "tone",
    "the writer's attitude towards the subject, shown through word choice",
    undefined,
    "reader",
  ],
  ["mood", "the feeling or atmosphere that a text creates in the reader", undefined, "reader"],
  [
    "reference words",
    "words such as 'it', 'this' and 'they' that point back to something mentioned earlier",
    undefined,
    "reference",
  ],
  ["an antecedent", "the earlier word or phrase that a pronoun refers to", undefined, "reference"],
  [
    "a simile",
    "a comparison of two unlike things using 'like' or 'as'",
    "He swims like a fish.",
    "figure",
  ],
  [
    "a metaphor",
    "a comparison that says one thing is another, without 'like' or 'as'",
    "Time is money.",
    "figure",
  ],
  [
    "personification",
    "giving human qualities or actions to animals, objects or ideas",
    undefined,
    "figure",
  ],
  [
    "hyperbole",
    "deliberate exaggeration for emphasis or effect",
    "I have told you a million times.",
    "figure",
  ],
  [
    "irony",
    "a contrast between what is expected or said and what actually happens or is meant",
    "A fire station burns down.",
    "figure",
  ],
  [
    "alliteration",
    "the repetition of the same first sound in words that are close together",
    "Seven slippery snakes slid south.",
    "figure",
  ],
  [
    "onomatopoeia",
    "the use of a word that imitates the sound it names",
    "The door creaked open.",
    "figure",
  ],
  ["symbolism", "using an object, colour or event to stand for a larger idea", undefined, "figure"],
  [
    "an allusion",
    "a brief reference to a well-known person, place, event or text",
    undefined,
    "figure",
  ],
  [
    "chronological order",
    "a text structure that presents events or steps in the order in which they happen",
    undefined,
    "structure",
  ],
  [
    "cause and effect",
    "a text structure that explains why something happens and what results from it",
    undefined,
    "structure",
  ],
  [
    "compare and contrast",
    "a text structure that shows how two or more things are alike and how they differ",
    undefined,
    "structure",
  ],
  [
    "problem and solution",
    "a text structure that describes a problem and one or more ways of solving it",
    undefined,
    "structure",
  ],
  [
    "descriptive listing",
    "a text structure that lists the features or characteristics of a topic",
    undefined,
    "structure",
  ],
];

/** One device per sentence: no simile that is also hyperbole, no alliteration hidden in a metaphor. */
const FIGURE_EXAMPLES: Record<string, readonly string[]> = {
  "a simile": [
    "He swims like a fish.",
    "The old car moved like a tired donkey.",
    "Her answer was as clear as glass.",
  ],
  "a metaphor": ["Time is money.", "The world is a stage.", "Knowledge is a lamp in the dark."],
  hyperbole: [
    "I have told you a million times.",
    "This bag weighs a ton.",
    "The queue was a mile long.",
  ],
  alliteration: [
    "Seven slippery snakes slid south.",
    "Big brown bears bring berries.",
    "Tiny Tigist tied twelve tight knots.",
  ],
  onomatopoeia: [
    "The door creaked open.",
    "The dry wood crackled in the fire.",
    "We heard a loud bang outside.",
  ],
  irony: ["A fire station burns down.", "A lifeguard had to be rescued from the pool."],
};

const STRUCTURE_PASSAGES: Record<string, readonly string[]> = {
  "chronological order": [
    "First, the seeds are soaked overnight. Next, they are planted in rows. Finally, the field is watered every morning.",
    "The bus left the city at six. At noon it stopped for lunch, and by evening it had reached the lake.",
  ],
  "cause and effect": [
    "Because the rains failed for two seasons, crops dried up and food prices rose sharply.",
    "Heavy deforestation has led to soil erosion; as a result, many rivers now carry more silt.",
  ],
  "compare and contrast": [
    "Both towns are busy trading centres, but one sits on a cool plateau while the other lies in a hot lowland.",
    "Unlike printed books, e-books can be searched instantly; printed books, however, need no electricity.",
  ],
  "problem and solution": [
    "The main problem is that many students cannot afford textbooks. One solution is a free lending library on campus.",
    "Water shortage is a serious problem in the town. The proposed solution is to collect rainwater from rooftops.",
  ],
  "descriptive listing": [
    "The market is crowded and colourful, full of the smell of spices and the sound of bargaining.",
    "The walia ibex is a wild goat with long, curved horns that lives only in the Simien Mountains.",
  ],
};

/** [sentence, reference word, what it refers to, wrong choices, why only that reading works]. */
const REFERENCES: ReadonlyArray<readonly [string, string, string, readonly string[], string]> = [
  [
    "The committee rejected the proposal because it was too expensive.",
    "it",
    "the proposal",
    ["the committee", "the rejection", "the cost"],
    "only the proposal can be too expensive",
  ],
  [
    "When the students met the minister, they asked him about the new policy.",
    "they",
    "the students",
    ["the minister", "the new policy", "the students and the minister"],
    "the plural pronoun points to the students, who ask the minister ('him')",
  ],
  [
    "When the students met the minister, they asked him about the new policy.",
    "him",
    "the minister",
    ["the students", "the new policy", "one of the students"],
    "the students ('they') ask the minister, so 'him' is the minister",
  ],
  [
    "The new library has 50,000 books, and most of them are in English.",
    "them",
    "the books",
    ["the library", "the readers", "the shelves"],
    "it is the books that are in English",
  ],
  [
    "The farmers sold their honey at the market, where it fetched a good price.",
    "it",
    "the honey",
    ["the market", "the farmers", "the price"],
    "it is the honey that was sold for a good price",
  ],
  [
    "Teachers and parents met to discuss the exam results, which had fallen for the second year.",
    "which",
    "the exam results",
    ["the teachers and parents", "the meeting", "the second year"],
    "it is the results that had fallen",
  ],
  [
    "Dawit's sister, who studies medicine in Gondar, visits him every holiday.",
    "who",
    "Dawit's sister",
    ["Dawit", "Gondar", "medicine"],
    "the clause 'who studies medicine' describes the sister",
  ],
  [
    "Dawit's sister, who studies medicine in Gondar, visits him every holiday.",
    "him",
    "Dawit",
    ["Dawit's sister", "a doctor in Gondar", "the holiday"],
    "the sister visits her brother, Dawit",
  ],
  [
    "The engineers tested the new bridge before they opened it to traffic.",
    "it",
    "the new bridge",
    ["the engineers", "the traffic", "the test"],
    "it is the bridge that was opened to traffic",
  ],
  [
    "The engineers tested the new bridge before they opened it to traffic.",
    "they",
    "the engineers",
    ["the new bridge", "the drivers", "the tests"],
    "the engineers are the ones who opened the bridge",
  ],
];

function referenceQuestion(r: Rng): GenItem {
  const [sentence, word, ref, wrong, reason] = r.pick(REFERENCES);
  return textItem(
    `In the sentence "${sentence}", what does "${word}" refer to?`,
    ref,
    r.shuffle(wrong),
    `"${word}" refers to ${ref}: ${reason}.`,
  );
}

const TABLE_TOPICS: ReadonlyArray<readonly [string, string]> = [
  ["Students enrolled at a college", "students"],
  ["Visitors to a national park", "visitors"],
  ["Books borrowed from a town library", "books"],
  ["Trees planted by a school club", "trees"],
];

/** Information transfer: read a small table and answer from it. */
function tableQuestion(r: Rng): GenItem | null {
  const [title, unit] = r.pick(TABLE_TOPICS);
  const first = r.int(2015, 2020);
  const years = [first, first + 1, first + 2, first + 3];
  const values: number[] = [];
  let v = r.int(8, 40) * 50;
  for (let i = 0; i < 4; i++) {
    if (v <= 0) return null;
    values.push(v);
    v += r.int(-4, 8) * 50;
  }
  if (new Set(values).size < 4) return null;
  const stem = `${title} — ${years.map((y, i) => `${y}: ${n(values[i])}`).join("; ")}.`;
  const sum = values.reduce((a, b) => a + b, 0);
  const type = r.int(0, 4);
  if (type === 0) {
    const highest = r.next() < 0.5;
    const target = highest ? Math.max(...values) : Math.min(...values);
    const year = years[values.indexOf(target)];
    return textItem(
      `${stem} In which year was the figure ${highest ? "highest" : "lowest"}?`,
      String(year),
      years.filter((y) => y !== year).map(String),
      `The ${highest ? "largest" : "smallest"} figure is ${n(target)}, in ${year}.`,
    );
  }
  if (type === 1) {
    return numItem({
      q: `${stem} What was the total over the four years?`,
      ans: sum,
      unit,
      wrong: [sum - values[0], sum - values[3], values[3] - values[0], Math.max(...values) * 4],
      why: `${values.map(n).join(" + ")} = ${n(sum)}.`,
    });
  }
  if (type === 2) {
    return numItem({
      q: `${stem} What was the mean (average) per year?`,
      ans: sum / 4,
      unit,
      format: (x) => fixed(x, 1),
      wrong: [
        sum / 3,
        (values[0] + values[3]) / 2,
        sum,
        (Math.max(...values) - Math.min(...values)) / 2,
      ],
      why: `Mean = total ÷ 4 = ${n(sum)} ÷ 4 = ${fixed(sum / 4, 1)}.`,
    });
  }
  if (type === 3) {
    const change = values[3] - values[0];
    const rose = change > 0;
    return numItem({
      q: `${stem} By how many ${unit} did the figure ${rose ? "rise" : "fall"} from ${years[0]} to ${years[3]}?`,
      ans: Math.abs(change),
      unit,
      wrong: [
        Math.abs(values[3] - values[2]),
        Math.abs(values[1] - values[0]),
        values[3],
        sum - values[0],
      ],
      why: `${n(values[3])} − ${n(values[0])} = ${n(change)}, a ${rose ? "rise" : "fall"} of ${n(Math.abs(change))}.`,
    });
  }
  const i = r.int(0, 2);
  const [a, b] = [values[i], values[i + 1]];
  const pct = (Math.abs(b - a) / a) * 100;
  const rose = b > a;
  return numItem({
    q: `${stem} By what percentage did the figure ${rose ? "rise" : "fall"} from ${years[i]} to ${years[i + 1]}?`,
    ans: pct,
    format: (x) => `${fixed(x, 1)}%`,
    wrong: [(Math.abs(b - a) / b) * 100, Math.abs(b - a), (b / a) * 100, pct * 2],
    why: `Change = ${n(Math.abs(b - a))}; ${n(Math.abs(b - a))} ÷ ${n(a)} (the earlier figure) × 100 = ${fixed(pct, 1)}%.`,
  });
}

const readingDef = definer(readingFacts);

const readingGens: Generator[] = [
  labelGen("figures", FIGURE_EXAMPLES, {
    ask: (sentence) => `Which literary device does this sentence use? "${sentence}"`,
    explain: (sentence, label) => `"${sentence}" uses ${label}${readingDef(label)}`,
    capitalize: true,
  }),
  groupGen("figure-spotting", FIGURE_EXAMPLES, {
    ask: (label) => `Which sentence uses ${label}?`,
    explain: (sentence, label) => `"${sentence}" uses ${label}`,
  }),
  labelGen("text-structure", STRUCTURE_PASSAGES, {
    ask: (passage) => `Which text structure does this passage use? "${passage}"`,
    explain: (_passage, label) => `The passage is organised by ${label}${readingDef(label)}`,
    capitalize: true,
  }),
  gen("reference-words", referenceQuestion),
  gen("table-reading", tableQuestion),
];

/* ───────────────────────── ch-2 Academic Writing ───────────────────────── */

const writingFacts: FactRow[] = [
  [
    "formal register",
    "careful, impersonal language suited to academic and official writing",
    undefined,
    "style",
  ],
  [
    "hedging",
    "using cautious words such as 'may', 'suggests' or 'appears' so that claims are not overstated",
    undefined,
    "style",
  ],
  [
    "objectivity",
    "presenting evidence fairly without letting personal feelings decide the conclusion",
    undefined,
    "style",
  ],
  ["concision", "expressing ideas in as few words as clarity allows", undefined, "style"],
  [
    "nominalisation",
    "turning verbs or adjectives into nouns, such as 'decide' into 'decision', as academic writing often does",
    undefined,
    "style",
  ],
  [
    "a quotation",
    "another writer's exact words, placed in quotation marks and cited",
    undefined,
    "source use",
  ],
  [
    "a paraphrase",
    "a restatement of a passage in your own words and sentence structure, with a citation",
    undefined,
    "source use",
  ],
  [
    "a summary",
    "a much shorter restatement of only the main points of a source, with a citation",
    undefined,
    "source use",
  ],
  ["plagiarism", "presenting someone else's words or ideas as your own", undefined, "source use"],
  [
    "an in-text citation",
    "a brief reference in the body of a text, such as the author and year, that points to the full source",
    undefined,
    "source use",
  ],
  [
    "a reference list",
    "the list at the end of a paper giving the full details of every source cited",
    undefined,
    "source use",
  ],
  [
    "an abstract",
    "a short summary of a whole research paper, placed at its beginning",
    undefined,
    "paper part",
  ],
  [
    "the introduction",
    "the section of a paper that presents the topic, the gap in knowledge and the aim of the study",
    undefined,
    "paper part",
  ],
  [
    "the literature review",
    "the section that surveys and evaluates earlier research on the topic",
    undefined,
    "paper part",
  ],
  [
    "the methodology",
    "the section explaining how the data were collected and analysed",
    undefined,
    "paper part",
  ],
  [
    "the results",
    "the section reporting what was found, without interpreting it",
    undefined,
    "paper part",
  ],
  [
    "the discussion",
    "the section interpreting the findings and relating them to earlier research",
    undefined,
    "paper part",
  ],
  [
    "a research question",
    "the specific question that a study sets out to answer",
    undefined,
    "research",
  ],
  [
    "a hypothesis",
    "a testable prediction about the relationship between variables",
    undefined,
    "research",
  ],
  [
    "primary data",
    "data that researchers collect themselves for their own study",
    undefined,
    "research",
  ],
  [
    "secondary data",
    "data collected earlier by someone else for another purpose, such as census figures",
    undefined,
    "research",
  ],
];

/** [everyday phrase, formal equivalent]: each formal word matches only its own phrase. */
const FORMAL_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["look into", "investigate"],
  ["get rid of", "eliminate"],
  ["go up", "increase"],
  ["go down", "decrease"],
  ["set up", "establish"],
  ["put off", "postpone"],
  ["talk about", "discuss"],
  ["think about", "consider"],
  ["need", "require"],
  ["try", "attempt"],
  ["help", "assist"],
  ["put up with", "tolerate"],
  ["come up with", "devise"],
];

type ParaphraseSet = {
  original: string;
  good: string;
  copy: string;
  patch: string;
  changed: string;
  changeNote: string;
};

const PARAPHRASES: readonly ParaphraseSet[] = [
  {
    original: "Regular physical activity lowers the risk of heart disease and improves mood.",
    good: "People who exercise often are less likely to develop heart problems, and they tend to feel better emotionally.",
    copy: "Regular physical activity lowers the risk of heart disease and improves mood.",
    patch: "Regular physical exercise reduces the risk of heart disease and improves mood.",
    changed: "Physical activity completely prevents heart disease.",
    changeNote: "the original says the risk is lowered, not removed",
  },
  {
    original:
      "Mobile phones have made it easier for small farmers to find out market prices before they sell.",
    good: "Because of mobile phones, small-scale farmers can now check what buyers are paying before deciding to sell.",
    copy: "Mobile phones have made it easier for small farmers to find out market prices before they sell.",
    patch:
      "Mobile phones have made it simpler for small farmers to learn market prices before they sell.",
    changed: "Mobile phones have made small farmers rich.",
    changeNote: "the original is about knowing prices, not about wealth",
  },
  {
    original: "Many students underestimate how much time a research essay requires.",
    good: "A large number of students expect a research essay to take less time than it really does.",
    copy: "Many students underestimate how much time a research essay requires.",
    patch: "Many learners underestimate how much time a research essay needs.",
    changed: "Most students do not have enough time to write research essays.",
    changeNote: "the original is about misjudging the time needed, not about lacking time",
  },
  {
    original: "Planting trees on steep slopes helps to hold the soil in place during heavy rain.",
    good: "When heavy rain falls, trees growing on steep hillsides help stop the soil from washing away.",
    copy: "Planting trees on steep slopes helps to hold the soil in place during heavy rain.",
    patch: "Planting trees on steep slopes helps to keep the soil in place during heavy rain.",
    changed: "Planting trees on slopes causes heavy rain.",
    changeNote: "the original says trees protect the soil, not that they cause rain",
  },
];

function paraphraseQuestion(r: Rng): GenItem {
  const p = r.pick(PARAPHRASES);
  const stem = `Original: "${p.original}"`;
  if (r.next() < 0.6) {
    return textItem(
      `${stem} Which is the best paraphrase?`,
      p.good,
      r.shuffle([p.copy, p.patch, p.changed]),
      `"${p.good}" keeps the meaning but uses new words and a new sentence structure (it still needs a citation). Of the others, one copies the original word for word, one only swaps a few words (patchwriting), and one changes the meaning: ${p.changeNote}.`,
    );
  }
  return textItem(
    `${stem} Which version is patchwriting, keeping the original structure and swapping only a few words?`,
    p.patch,
    r.shuffle([p.copy, p.good, p.changed]),
    `"${p.patch}" keeps the original sentence and changes only a word or two, which is still too close to the source. A real paraphrase, such as "${p.good}", rewrites the idea in new words and a new structure.`,
  );
}

const SURNAMES = [
  "Adams",
  "Banda",
  "Chen",
  "Diallo",
  "Evans",
  "García",
  "Ibrahim",
  "Kamau",
  "Mensah",
  "Nakamura",
  "Okafor",
  "Patel",
  "Rossi",
  "Tanaka",
  "Usman",
  "Wang",
];

/** APA 7th edition parenthetical citations: one, two, or three or more authors. */
function citationQuestion(r: Rng): GenItem {
  const count = r.pick([1, 2, 3, 4]);
  const names = r.sample(SURNAMES, count);
  const year = r.int(2005, 2024);
  const [a, b] = names;
  let correct: string;
  let wrong: string[];
  let rule: string;
  if (count === 1) {
    correct = `(${a}, ${year})`;
    wrong = [`(${a} ${year})`, `(${year}, ${a})`, `(${a} et al., ${year})`];
    rule = "one author: the surname, a comma and the year";
  } else if (count === 2) {
    correct = `(${a} & ${b}, ${year})`;
    wrong = [`(${a} and ${b}, ${year})`, `(${a} et al., ${year})`, `(${a}, ${b}, ${year})`];
    rule =
      'two authors: both surnames joined by "&" inside the parentheses, then a comma and the year';
  } else {
    correct = `(${a} et al., ${year})`;
    const last = names[names.length - 1];
    wrong = [
      `(${names.slice(0, -1).join(", ")}, & ${last}, ${year})`,
      `(${a} & ${b} et al., ${year})`,
      `(${a} et al. ${year})`,
    ];
    rule =
      'three or more authors: the first surname followed by "et al.", a comma and the year, from the first citation on';
  }
  const authors = count === 1 ? `one author, ${a}` : `${count} authors (${listJoin(names)})`;
  return textItem(
    `A source published in ${year} has ${authors}. Which parenthetical citation follows APA 7th edition style?`,
    correct,
    wrong,
    `In APA 7, a source with ${rule}: ${correct}.`,
  );
}

function wordBudgetQuestion(r: Rng): GenItem | null {
  const total = r.pick([1500, 2000, 2500, 3000, 4000]);
  const introPct = r.pick([10, 15]);
  const endPct = r.pick([10, 15]);
  const bodyPct = 100 - introPct - endPct;
  const intro = (total * introPct) / 100;
  const end = (total * endPct) / 100;
  const body = (total * bodyPct) / 100;
  const stem = `An essay of ${n(total)} words gives about ${introPct}% to the introduction, ${endPct}% to the conclusion and the rest to the body.`;
  const type = r.int(0, 2);
  if (type === 0) {
    return numItem({
      q: `${stem} About how many words should the introduction have?`,
      ans: intro,
      unit: "words",
      wrong: [(total * introPct) / 10, total / introPct, body, intro + end],
      why: `${introPct}% of ${n(total)} = ${n(intro)} words.`,
    });
  }
  if (type === 1) {
    return numItem({
      q: `${stem} About how many words are left for the body?`,
      ans: body,
      unit: "words",
      wrong: [total - intro, total - end, (total * (100 - introPct)) / 100 / 2, intro + end],
      why: `The body gets 100% − ${introPct}% − ${endPct}% = ${bodyPct}% of ${n(total)} = ${n(body)} words.`,
    });
  }
  const paragraphs = r.pick([3, 4, 5]);
  const each = body / paragraphs;
  if (!Number.isInteger(each)) return null;
  return numItem({
    q: `${stem} If the body is split equally into ${paragraphs} paragraphs, about how many words should each paragraph have?`,
    ans: each,
    unit: "words",
    wrong: [total / paragraphs, body / (paragraphs + 2), body, (total - intro) / paragraphs],
    why: `Body = ${bodyPct}% of ${n(total)} = ${n(body)} words; ${n(body)} ÷ ${paragraphs} = ${n(each)} words per paragraph.`,
  });
}

const writingGens: Generator[] = [
  pairGen("formal-words", FORMAL_PAIRS, {
    ask: (phrase) => `Which word is the more formal, academic equivalent of "${phrase}"?`,
    askReverse: (word) => `Which everyday phrase means the same as the formal word "${word}"?`,
    explain: (phrase, word) => `"${word}" is the formal equivalent of "${phrase}".`,
  }),
  groupGen(
    "hedging",
    {
      "a cautious (hedged) claim": [
        "The results suggest that the new method may improve reading scores.",
        "It appears that rural students have less access to the internet.",
        "This could be one reason for the fall in yields.",
        "The evidence indicates a possible link between diet and test scores.",
      ],
      "an overstated claim": [
        "The results prove that the new method always improves reading scores.",
        "Every rural student has no access to the internet.",
        "This is certainly the only reason for the fall in yields.",
        "Diet clearly determines every student's test score.",
      ],
    },
    {
      ask: (label) => `Which sentence is ${label}?`,
      askNot: (label) => `Which sentence is NOT ${label}?`,
      explain: (sentence, label) => `"${sentence}" is ${label}`,
      explainMembers: (_items, label) => `The other three sentences are each ${label}`,
    },
  ),
  gen("paraphrase", paraphraseQuestion),
  gen("apa-citation", citationQuestion),
  gen("word-budget", wordBudgetQuestion),
  labelGen(
    "paper-sections",
    {
      "the introduction": [
        "The aim of this study is to find out whether mobile banking increases saving among rural households.",
        "This paper asks whether school meals improve attendance in primary schools.",
      ],
      "the literature review": [
        "Earlier studies found that access to banks raises household saving, but most of them were carried out in cities.",
        "Several researchers have examined school meals; their findings on attendance have been mixed.",
      ],
      "the methodology": [
        "We interviewed 400 households in three districts using a structured questionnaire.",
        "Attendance records from twelve schools were collected and compared using a t-test.",
      ],
      "the results": [
        "Sixty-two per cent of the households reported saving every month.",
        "Average attendance rose from 81% to 89% in the schools that served meals.",
      ],
      "the discussion": [
        "These findings suggest that mobile accounts may encourage saving, which agrees with earlier work.",
        "One possible explanation for the rise is that meals give children a reason to arrive on time.",
      ],
    },
    {
      ask: (sentence) =>
        `In which section of a research paper does this sentence most likely belong? "${sentence}"`,
      explain: (_sentence, label) =>
        `This sentence belongs in ${label}${definer(writingFacts)(label)}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-3 Presentation Skills ───────────────────────── */

const presentationFacts: FactRow[] = [
  [
    "an attention-getter",
    "an opening that captures the audience's interest, such as a question, a story or a striking fact",
    undefined,
    "structure",
  ],
  [
    "a preview",
    "a brief statement in the introduction of the main points a talk will cover",
    undefined,
    "structure",
  ],
  [
    "signposting",
    "words that tell the audience where a talk is going, such as 'Now let's turn to…'",
    undefined,
    "structure",
  ],
  [
    "a summary",
    "a brief restatement of the main points near the end of a talk",
    undefined,
    "structure",
  ],
  [
    "a call to action",
    "a closing request asking the audience to do something specific",
    undefined,
    "structure",
  ],
  [
    "the central idea",
    "a one-sentence statement of what a talk is about and what it aims to achieve",
    undefined,
    "structure",
  ],
  [
    "eye contact",
    "looking directly at members of the audience to connect with them",
    undefined,
    "delivery",
  ],
  ["posture", "the way a speaker stands and holds the body", undefined, "delivery"],
  ["gestures", "movements of the hands and arms that support what is said", undefined, "delivery"],
  ["vocal variety", "changing pitch, pace and volume to keep a talk lively", undefined, "delivery"],
  ["pace", "the speed at which a speaker talks", undefined, "delivery"],
  ["a pause", "a short silence used to stress a point or let it sink in", undefined, "delivery"],
  ["impromptu delivery", "speaking with little or no preparation", undefined, "method"],
  [
    "extemporaneous delivery",
    "speaking from brief notes after careful preparation and practice",
    undefined,
    "method",
  ],
  [
    "manuscript delivery",
    "reading a speech word for word from a written text",
    undefined,
    "method",
  ],
  ["memorised delivery", "reciting a speech word for word from memory", undefined, "method"],
  [
    "an informative speech",
    "a speech that aims to teach or explain something to the audience",
    undefined,
    "speech type",
  ],
  [
    "a persuasive speech",
    "a speech that aims to change the audience's beliefs or actions",
    undefined,
    "speech type",
  ],
  [
    "an entertaining speech",
    "a speech whose main aim is to amuse the audience",
    undefined,
    "speech type",
  ],
  [
    "a special-occasion speech",
    "a speech for a ceremony or event, such as a toast, a tribute or a welcome",
    undefined,
    "speech type",
  ],
  ["ethos", "persuading through the speaker's credibility and good character", undefined, "appeal"],
  ["pathos", "persuading by appealing to the audience's emotions", undefined, "appeal"],
  ["logos", "persuading through logic, facts and evidence", undefined, "appeal"],
  [
    "audience analysis",
    "learning about listeners' needs, knowledge and attitudes in order to adapt a talk to them",
    undefined,
    "preparation",
  ],
  ["rehearsal", "practising a speech aloud before giving it", undefined, "preparation"],
  [
    "a visual aid",
    "an object, chart, slide or image that helps the audience understand a point",
    undefined,
    "preparation",
  ],
  [
    "speech anxiety",
    "nervousness or fear before or during public speaking",
    undefined,
    "preparation",
  ],
];

const MONROE = ["attention", "need", "satisfaction", "visualisation", "action"];

function monroeQuestion(r: Rng): GenItem {
  const why = `Monroe's motivated sequence runs: ${MONROE.join(" → ")}.`;
  if (r.next() < 0.5) {
    const i = r.int(0, MONROE.length - 2);
    return textItem(
      `In Monroe's motivated sequence for persuasive speeches, which step comes straight after "${MONROE[i]}"?`,
      cap(MONROE[i + 1]),
      r.shuffle(MONROE.filter((_, j) => j !== i + 1).map(cap)),
      why,
    );
  }
  const k = r.int(0, MONROE.length - 1);
  const ordinal = ["first", "second", "third", "fourth", "fifth"][k];
  return textItem(
    `What is the ${ordinal} step of Monroe's motivated sequence?`,
    cap(MONROE[k]),
    r.shuffle(MONROE.filter((_, j) => j !== k).map(cap)),
    why,
  );
}

function speakingTimeQuestion(r: Rng): GenItem | null {
  const type = r.int(0, 2);
  if (type === 2) {
    const total = r.pick([10, 15, 20, 30, 40]);
    const perSlide = r.pick([1, 2, 2.5, 5]);
    const slides = total / perSlide;
    if (!Number.isInteger(slides)) return null;
    return numItem({
      q: `A ${total}-minute talk allows about ${n(perSlide)} minutes per slide. About how many slides should it have?`,
      ans: slides,
      unit: "slides",
      wrong: [total * perSlide, slides + 2, slides - 1, total],
      why: `${total} ÷ ${n(perSlide)} = ${slides} slides.`,
    });
  }
  const rate = r.pick([120, 125, 130, 140, 150, 160]);
  const minutes = r.int(3, 15);
  const words = rate * minutes;
  if (type === 0) {
    return numItem({
      q: `A speaker talks at about ${rate} words per minute. About how many words should the script have for a ${minutes}-minute speech?`,
      ans: words,
      unit: "words",
      wrong: [rate * (minutes + 1), rate + minutes, words * 2, Math.round(words / 60)],
      why: `${rate} words per minute × ${minutes} minutes = ${n(words)} words.`,
    });
  }
  return numItem({
    q: `A speech script has ${n(words)} words. At about ${rate} words per minute, how long will it take to deliver?`,
    ans: minutes,
    unit: "minutes",
    wrong: [minutes * 60, minutes + 2, minutes * 2, minutes - 1],
    why: `${n(words)} ÷ ${rate} = ${minutes} minutes.`,
  });
}

const presentationGens: Generator[] = [
  labelGen(
    "delivery-methods",
    {
      impromptu: [
        "being asked without warning to say a few words at a friend's wedding",
        "answering an unexpected question from the audience after a talk",
      ],
      extemporaneous: [
        "speaking from brief note cards after practising the talk many times",
        "giving a well-prepared class presentation from a short outline",
      ],
      manuscript: [
        "reading an official statement word for word from a written text",
        "a news presenter reading a prepared script aloud",
      ],
      memorised: [
        "reciting a short speech learned by heart, word for word",
        "delivering a poem from memory at a school event",
      ],
    },
    {
      ask: (situation) => `Which method of delivery is this: ${situation}?`,
      explain: (situation, label) =>
        `${situation} calls for ${label} delivery${definer(presentationFacts)(`${label} delivery`)}`,
      capitalize: true,
    },
  ),
  groupGen(
    "signposting",
    {
      "introducing the topic": ["Today I'm going to talk about…", "The subject of my talk is…"],
      "moving to a new point": ["Now let's turn to…", "Moving on to my second point…"],
      "giving an example": ["For instance…", "To give you an example…"],
      "referring to a visual aid": ["As you can see on this slide…", "If you look at this chart…"],
      "summing up": ["To sum up…", "So, to recap the main points…"],
      "inviting questions": ["Are there any questions?", "I'm happy to take your questions now."],
    },
    {
      ask: (label) => `Which phrase would a speaker use for ${label}?`,
      explain: (phrase, label) => `"${phrase}" is used for ${label}`,
    },
  ),
  groupGen(
    "appeals",
    {
      "ethos (the speaker's credibility)": [
        "As a doctor with twenty years of experience, I can tell you this treatment is safe.",
        "Our organisation has served this community honestly for thirty years.",
      ],
      "pathos (emotion)": [
        "Imagine a child walking ten kilometres to school every morning, hungry and tired.",
        "Think of the families who lost everything in last year's flood.",
      ],
      "logos (logic and evidence)": [
        "A survey of 1,200 farmers found that yields rose by 30% with the new seed.",
        "If each household saves 10 birr a day, it will save 3,650 birr in a year.",
      ],
    },
    {
      ask: (label) => `Which statement mainly appeals to ${label}?`,
      explain: (statement, label) => `"${statement}" appeals mainly to ${label}`,
    },
  ),
  gen("monroe", monroeQuestion),
  gen("speaking-time", speakingTimeQuestion),
  groupGen(
    "slide-practice",
    {
      "good practice": [
        "use a font large enough to read from the back of the room",
        "keep each slide to one main idea",
        "use colours that contrast strongly with the background",
        "label every chart clearly",
      ],
      "poor practice": [
        "fill each slide with full paragraphs of text",
        "read every word on the slide aloud",
        "use many different fonts and animations on every slide",
        "turn your back to the audience to read the screen",
      ],
    },
    {
      ask: (label) => `Which of these is ${label} for presentation slides?`,
      askNot: (label) => `Which of these is NOT ${label} for presentation slides?`,
      explain: (item, label) => `"${cap(item)}" is ${label}`,
      explainMembers: (_items, label) => `The other three are each ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-4 Critical Analysis ───────────────────────── */

const analysisFacts: FactRow[] = [
  [
    "ad hominem",
    "attacking the person who makes an argument instead of the argument itself",
    undefined,
    "fallacy",
  ],
  [
    "a straw man",
    "misrepresenting an opponent's position to make it easier to attack",
    undefined,
    "fallacy",
  ],
  ["a false dilemma", "presenting only two options when more are possible", undefined, "fallacy"],
  [
    "a slippery slope",
    "claiming that one small step will inevitably lead to a chain of extreme results",
    undefined,
    "fallacy",
  ],
  [
    "a hasty generalisation",
    "drawing a broad conclusion from too few examples",
    undefined,
    "fallacy",
  ],
  [
    "a bandwagon appeal",
    "arguing that something is true or good because many people believe or do it",
    undefined,
    "fallacy",
  ],
  [
    "circular reasoning",
    "using the conclusion as a premise, so that the argument assumes what it is trying to prove",
    undefined,
    "fallacy",
  ],
  [
    "a post hoc fallacy (false cause)",
    "assuming that because one event followed another, the first caused the second",
    undefined,
    "fallacy",
  ],
  [
    "a red herring",
    "bringing in an irrelevant topic to distract from the real issue",
    undefined,
    "fallacy",
  ],
  [
    "an appeal to false authority",
    "relying on someone who is famous but has no real expertise in the subject",
    undefined,
    "fallacy",
  ],
  [
    "deductive reasoning",
    "reasoning from general premises to a conclusion that must be true if the premises are true",
    undefined,
    "reasoning",
  ],
  [
    "inductive reasoning",
    "reasoning from particular observations to a general conclusion that is probable but not certain",
    undefined,
    "reasoning",
  ],
  [
    "a premise",
    "a statement offered as a reason for accepting a conclusion",
    undefined,
    "reasoning",
  ],
  [
    "the conclusion of an argument",
    "the statement that an argument's premises are meant to support",
    undefined,
    "reasoning",
  ],
  [
    "validity",
    "the property of an argument whose conclusion must be true whenever its premises are true",
    undefined,
    "evaluation",
  ],
  [
    "soundness",
    "the property of a valid argument whose premises are also actually true",
    undefined,
    "evaluation",
  ],
  [
    "credibility",
    "how far a source can be trusted, judged by its author, evidence and purpose",
    undefined,
    "evaluation",
  ],
  [
    "bias",
    "a one-sided view that favours one position without fair evidence",
    undefined,
    "evaluation",
  ],
  [
    "a primary source",
    "an original, first-hand record or piece of evidence created at the time being studied",
    undefined,
    "source",
  ],
  [
    "a secondary source",
    "a work that describes, analyses or interprets primary sources",
    undefined,
    "source",
  ],
];

/** Each argument commits exactly one of these fallacies. */
const FALLACY_EXAMPLES: Record<string, readonly string[]> = {
  "ad hominem": [
    "You can't trust Tolera's view on the budget; he failed maths at school.",
    "Why listen to her ideas on farming? She grew up in the city.",
  ],
  "a straw man": [
    "My opponent wants to cut military spending, so he clearly wants to leave the country defenceless.",
    "She says students need more breaks, so she obviously thinks they should never study.",
  ],
  "a false dilemma": [
    "Either we ban all cars from the city centre, or the air will become unbreathable.",
    "You are either completely with us or you are against us.",
  ],
  "a slippery slope": [
    "If we let students use calculators, soon they will not be able to add, and then they will fail at everything.",
    "If we accept one late assignment, soon nobody will meet any deadline and the course will collapse.",
  ],
  "a hasty generalisation": [
    "I met two rude people from that town, so everyone there must be rude.",
    "My first two lectures were boring, so the whole course must be boring.",
  ],
  "a bandwagon appeal": [
    "Everyone is buying this phone, so it must be the best one.",
    "Millions of people use this herbal remedy, so it must work.",
  ],
  "circular reasoning": [
    "This newspaper is reliable because it says it always tells the truth.",
    "He is the best leader because there is no better leader than him.",
  ],
  "a post hoc fallacy (false cause)": [
    "I wore my lucky shirt and we won, so the shirt caused the win.",
    "The new manager arrived in March and sales rose in April, so the manager must have caused the rise.",
  ],
  "a red herring": [
    "Why worry about pollution from the factory when so many young people need jobs?",
    "Yes, the bridge is two years late, but think of all the beautiful parks we have built.",
  ],
  "an appeal to false authority": [
    "A famous singer says this pill cures malaria, so it must work.",
    "A football star recommends this investment, so it must be safe.",
  ],
};

type Conditional = { rule: string; p: string; notP: string; q: string; notQ: string };

const CONDITIONALS: readonly Conditional[] = [
  {
    rule: "If it rains, the match is cancelled.",
    p: "it is raining",
    notP: "it is not raining",
    q: "the match is cancelled",
    notQ: "the match is not cancelled",
  },
  {
    rule: "If the battery is flat, the phone will not turn on.",
    p: "the battery is flat",
    notP: "the battery is not flat",
    q: "the phone will not turn on",
    notQ: "the phone turns on",
  },
  {
    rule: "If Hana scores above 90, she gets an A.",
    p: "Hana scores above 90",
    notP: "Hana does not score above 90",
    q: "Hana gets an A",
    notQ: "Hana does not get an A",
  },
  {
    rule: "If the shop is closed, we cannot buy bread there.",
    p: "the shop is closed",
    notP: "the shop is not closed",
    q: "we cannot buy bread there",
    notQ: "we can buy bread there",
  },
  {
    rule: "If a plant gets no light, it dies.",
    p: "this plant gets no light",
    notP: "this plant gets light",
    q: "this plant dies",
    notQ: "this plant does not die",
  },
  {
    rule: "If the alarm rings, the students leave the building.",
    p: "the alarm rings",
    notP: "the alarm does not ring",
    q: "the students leave the building",
    notQ: "the students do not leave the building",
  },
];

/** Valid forms (modus ponens, modus tollens) against invalid ones (affirming the consequent, denying the antecedent). */
function validityQuestion(r: Rng): GenItem {
  const c = r.pick(CONDITIONALS);
  const argument = (premise: string, conclusion: string) =>
    `${c.rule} ${cap(premise)}. So ${conclusion}.`;
  const ponens = argument(c.p, c.q);
  const tollens = argument(c.notQ, c.notP);
  const affirming = argument(c.q, c.p);
  const denying = argument(c.notP, c.notQ);
  const backwards = argument(c.notQ, c.p);
  const type = r.int(0, 2);
  if (type === 0) {
    const useTollens = r.next() < 0.5;
    return textItem(
      "Which of these arguments is logically valid?",
      useTollens ? tollens : ponens,
      r.shuffle([affirming, denying, backwards]),
      useTollens
        ? `Denying the consequent (modus tollens) is valid: if the rule holds and "${c.q}" is false, "${c.p}" cannot be true. Affirming the consequent and denying the antecedent are invalid, because the result could have another cause.`
        : `Affirming the antecedent (modus ponens) is valid: if the rule holds and "${c.p}" is true, "${c.q}" must follow. Affirming the consequent and denying the antecedent are invalid, because the result could have another cause.`,
    );
  }
  if (type === 1) {
    return textItem(
      "Which of these arguments commits the fallacy of affirming the consequent?",
      affirming,
      r.shuffle([ponens, tollens, denying]),
      `"${affirming}" reasons from the result back to the cause, but the result could have happened for another reason. Modus ponens and modus tollens are valid; the remaining one denies the antecedent.`,
    );
  }
  return textItem(
    "Which of these arguments commits the fallacy of denying the antecedent?",
    denying,
    r.shuffle([ponens, tollens, affirming]),
    `"${denying}" assumes that without the cause the result cannot happen, but the rule only says what follows when the cause is present. Modus ponens and modus tollens are valid; the remaining one affirms the consequent.`,
  );
}

const analysisGens: Generator[] = [
  labelGen("fallacies", FALLACY_EXAMPLES, {
    ask: (argument) => `Which fallacy does this argument commit? "${argument}"`,
    explain: (argument, label) => `"${argument}" commits ${label}${definer(analysisFacts)(label)}`,
    capitalize: true,
  }),
  groupGen("fallacy-spotting", FALLACY_EXAMPLES, {
    ask: (label) => `Which argument commits ${label}?`,
    explain: (argument, label) => `"${argument}" commits ${label}`,
  }),
  groupGen(
    "reasoning",
    {
      "deductive reasoning": [
        "All mammals breathe air. A whale is a mammal. So a whale breathes air.",
        "If it rains, the match is cancelled. It is raining. So the match is cancelled.",
        "Every student in the class passed. Hana is in the class. So Hana passed.",
      ],
      "inductive reasoning": [
        "Every swan I have seen is white, so probably all swans are white.",
        "The last five buses were late, so tomorrow's bus will probably be late too.",
        "In three surveys most customers preferred the new design, so most customers probably prefer it.",
      ],
    },
    {
      ask: (label) => `Which argument is an example of ${label}?`,
      explain: (argument, label) => `"${argument}" is ${label}`,
    },
  ),
  gen("validity", validityQuestion),
  pairGen(
    "craap",
    [
      ["currency", "Is the information recent enough for my topic?"],
      ["relevance", "Does the source actually relate to my question?"],
      ["authority", "Who wrote it, and what are their qualifications?"],
      ["accuracy", "Is the information supported by evidence and free of errors?"],
      ["purpose", "Why was it written: to inform, to sell or to persuade?"],
    ],
    {
      ask: (criterion) =>
        `In the CRAAP test for judging sources, which question checks ${criterion}?`,
      askReverse: (question) => `In the CRAAP test, which criterion asks "${question}"`,
      explain: (criterion, question) => `${cap(criterion)} asks: "${question}"`,
      capitalize: true,
    },
  ),
  groupGen(
    "sources",
    {
      primary: [
        "a diary written by a soldier during a war",
        "the raw data from a survey you carried out",
        "a recording of a speech",
        "a photograph taken at the event",
        "the original report of a laboratory experiment",
      ],
      secondary: [
        "a textbook chapter that summarises past research",
        "a review article comparing many studies",
        "a biography written long after the person died",
        "an encyclopedia entry",
        "a documentary that interprets historical events",
      ],
    },
    {
      ask: (label) => `Which of these is a ${label} source?`,
      explain: (item, label) => `${item}: a ${label} source`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-5 Exam Strategies ───────────────────────── */

const examFacts: FactRow[] = [
  [
    "active recall",
    "testing yourself by bringing information back from memory instead of rereading it",
    undefined,
    "technique",
  ],
  [
    "spaced repetition",
    "reviewing material several times with growing gaps between reviews",
    undefined,
    "technique",
  ],
  [
    "interleaving",
    "mixing different topics or types of problem within one study session",
    undefined,
    "technique",
  ],
  [
    "the Pomodoro technique",
    "working in focused blocks of about 25 minutes separated by short breaks",
    undefined,
    "technique",
  ],
  [
    "a mnemonic",
    "a memory aid, such as an acronym, rhyme or sentence, that helps you remember information",
    undefined,
    "technique",
  ],
  [
    "elaboration",
    "explaining and expanding on new ideas and linking them to what you already know",
    undefined,
    "technique",
  ],
  [
    "cramming",
    "trying to learn a large amount of material in a short time just before an exam",
    undefined,
    "technique",
  ],
  [
    "the process of elimination",
    "ruling out options that are clearly wrong before choosing an answer",
    undefined,
    "exam skill",
  ],
  [
    "previewing the paper",
    "looking over the whole exam at the start to plan how to use the time",
    undefined,
    "exam skill",
  ],
  [
    "time budgeting",
    "sharing the available exam time among questions according to their marks",
    undefined,
    "exam skill",
  ],
  [
    "key-word analysis",
    "underlining the command words and topic words to see exactly what a question asks",
    undefined,
    "exam skill",
  ],
  [
    "reviewing answers",
    "using the final minutes to check for mistakes and unanswered questions",
    undefined,
    "exam skill",
  ],
  [
    "test anxiety",
    "worry and stress before or during an exam that can hurt performance",
    undefined,
    "wellbeing",
  ],
  [
    "a growth mindset",
    "the belief that abilities can be developed through effort, good strategies and practice",
    undefined,
    "wellbeing",
  ],
  [
    "memory consolidation",
    "the process, helped by sleep, that makes newly learned information stable in long-term memory",
    undefined,
    "wellbeing",
  ],
  [
    "deep breathing",
    "slow, controlled breathing used to calm the body under stress",
    undefined,
    "wellbeing",
  ],
];

function timeBudgetQuestion(r: Rng): GenItem | null {
  const [total, reserve] = r.pick([
    [60, 10],
    [90, 10],
    [120, 20],
    [150, 10],
    [180, 20],
  ] as const);
  const usable = total - reserve;
  const marks = r.pick([
    [40, 30, 20, 10],
    [50, 30, 20],
    [30, 30, 40],
    [20, 30, 50],
    [25, 25, 25, 25],
    [60, 20, 20],
    [45, 35, 20],
  ]);
  const letters = ["A", "B", "C", "D"];
  const i = r.int(0, marks.length - 1);
  const minutes = (usable * marks[i]) / 100;
  if (!Number.isInteger(minutes)) return null;
  const sections = listJoin(marks.map((m, j) => `${letters[j]} ${m}`));
  return numItem({
    q: `An exam lasts ${total} minutes. You keep ${reserve} minutes for reading the paper and checking, and share the rest in proportion to the marks. The sections are worth (out of 100): ${sections}. How many minutes should you spend on section ${letters[i]}?`,
    ans: minutes,
    unit: "minutes",
    wrong: [(total * marks[i]) / 100, usable / marks.length, marks[i], minutes + reserve],
    why: `${total} − ${reserve} = ${usable} minutes to share. Section ${letters[i]} carries ${marks[i]}% of the marks, so ${marks[i]}% of ${usable} = ${n(minutes)} minutes.`,
  });
}

function guessingQuestion(r: Rng): GenItem {
  const options = r.pick([4, 5]);
  const type = r.int(0, 2);
  if (type === 0) {
    const questions = r.pick([20, 40, 60, 80, 100]);
    const expected = questions / options;
    return numItem({
      q: `If you guess at random on ${questions} multiple-choice questions with ${options} options each, how many would you expect to get right?`,
      ans: expected,
      unit: "questions",
      wrong: [questions / 2, options, questions - expected, questions / (options - 1)],
      why: `Each guess has a 1 in ${options} chance, so expect ${questions} ÷ ${options} = ${n(expected)} correct.`,
    });
  }
  if (type === 1) {
    const ruledOut = r.int(1, options - 2);
    const left = options - ruledOut;
    return fracItem({
      q: `A question has ${options} options. You can rule out ${ruledOut} of them as definitely wrong. What is your chance of guessing correctly from the rest?`,
      ans: [1, left],
      wrong: [
        [1, options],
        [ruledOut, options],
        [left, options],
      ],
      why: `${options} − ${ruledOut} = ${left} options remain, one of them right: a chance of 1/${left} (it was 1/${options} before).`,
    });
  }
  const penalty = r.pick([0.25, 0.5, 1]);
  const expected = 1 / options - ((options - 1) / options) * penalty;
  const verdict =
    Math.abs(expected) < 1e-9
      ? "so random guessing neither gains nor loses marks on average"
      : expected > 0
        ? "so random guessing gains a little on average"
        : "so random guessing loses marks on average";
  return numItem({
    q: `An exam gives +1 mark for a correct answer and −${n(penalty)} for a wrong one. Each question has ${options} options. What is the expected mark from one purely random guess?`,
    ans: expected,
    format: (x) => fixed(x, 4),
    wrong: [1 / options, -penalty, 1 / options - penalty, ((options - 1) / options) * penalty],
    why: `Expected mark = (1/${options}) × 1 − (${options - 1}/${options}) × ${n(penalty)} = ${fixed(expected, 4)}, ${verdict}.`,
  });
}

function pomodoroQuestion(r: Rng): GenItem {
  const total = r.pick([60, 90, 120, 150, 180, 240]);
  const blocks = total / 30;
  if (r.next() < 0.5) {
    return numItem({
      q: `With the Pomodoro technique (25 minutes of focused work, then a 5-minute break), how many full focus blocks fit into ${total} minutes?`,
      ans: blocks,
      unit: "blocks",
      wrong: [total / 25, blocks + 1, blocks * 2, total / 5],
      why: `Each block plus its break takes 25 + 5 = 30 minutes, and ${total} ÷ 30 = ${blocks}.`,
    });
  }
  return numItem({
    q: `With the Pomodoro technique (25 minutes of focused work, then a 5-minute break), how many minutes of focused work do you get in ${total} minutes?`,
    ans: blocks * 25,
    unit: "minutes",
    wrong: [total, blocks * 30, total - 5, blocks * 5],
    why: `${total} ÷ 30 = ${blocks} blocks, and ${blocks} × 25 = ${blocks * 25} minutes of focused work.`,
  });
}

const examGens: Generator[] = [
  pairGen(
    "command-words",
    [
      ["analyse", "break a topic into parts and examine how they relate"],
      ["compare", "show how two or more things are alike and how they differ"],
      ["define", "give the precise meaning of a term"],
      ["describe", "give a detailed account of what something is like"],
      ["discuss", "consider different sides of an issue and reach a reasoned view"],
      ["evaluate", "judge the value or quality of something, using evidence"],
      ["explain", "make clear how or why something happens"],
      ["illustrate", "use examples to make a point clear"],
      ["justify", "give reasons that support a decision or conclusion"],
      ["summarise", "give a brief account of only the main points"],
    ],
    {
      ask: (word) => `In an exam question, what does the command word "${word}" ask you to do?`,
      askReverse: (meaning) => `Which command word asks you to ${meaning}?`,
      explain: (word, meaning) => `"${cap(word)}" asks you to ${meaning}.`,
      capitalize: true,
    },
  ),
  gen("time-budget", timeBudgetQuestion),
  gen("guessing", guessingQuestion),
  gen("pomodoro", pomodoroQuestion),
  groupGen(
    "exam-habits",
    {
      "a good exam strategy": [
        "read all the instructions before you start",
        "answer the questions you are sure of first",
        "leave time at the end to check your answers",
        "underline the key words in each question",
        "plan a long answer briefly before writing it",
      ],
      "a poor exam strategy": [
        "spend most of your time on the first question",
        "leave questions blank when there is no penalty for wrong answers",
        "change answers at random in the last minute",
        "skip the instructions to save time",
        "stay up all night before the exam",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      askNot: (label) => `Which of these is NOT ${label}?`,
      explain: (item, label) => `"${cap(item)}" is ${label}`,
      explainMembers: (_items, label) => `The other three are each ${label}`,
      capitalize: true,
    },
  ),
  labelGen(
    "study-techniques",
    {
      "active recall": [
        "closing the book and writing down everything you remember about photosynthesis",
        "answering practice questions without looking at your notes",
      ],
      "spaced repetition": [
        "reviewing your lecture notes one day, three days and a week after the lecture",
        "going over the same flashcards again after longer and longer gaps",
      ],
      interleaving: [
        "mixing algebra, geometry and statistics problems in one practice session",
        "switching between different types of chemistry problem instead of doing one type at a time",
      ],
      "the Pomodoro technique": [
        "studying for 25 minutes, taking a 5-minute break, then starting again",
        "setting a timer for short, focused work periods separated by short rests",
      ],
      "a mnemonic": [
        "remembering the order of the planets with a sentence whose words start with the same letters",
        "using a short rhyme to remember a spelling rule",
      ],
      elaboration: [
        "explaining in your own words how a new idea connects to something you already know",
        "asking yourself why a process works and linking it to an everyday example",
      ],
      cramming: [
        "reading all the notes for the first time on the night before the exam",
        "trying to learn a whole course in one long session just before the test",
      ],
    },
    {
      ask: (habit) => `Which study technique is this: ${habit}?`,
      explain: (habit, label) => `${habit} is ${label}${definer(examFacts)(label)}`,
      capitalize: true,
    },
  ),
];

const spec: CourseSpec = {
  "ch-1": { facts: readingFacts, gens: readingGens, genShare: 0.45 },
  "ch-2": { facts: writingFacts, gens: writingGens, genShare: 0.5 },
  "ch-3": { facts: presentationFacts, gens: presentationGens, genShare: 0.45 },
  "ch-4": { facts: analysisFacts, gens: analysisGens, genShare: 0.55 },
  "ch-5": { facts: examFacts, gens: examGens, genShare: 0.5 },
};

export default spec;
