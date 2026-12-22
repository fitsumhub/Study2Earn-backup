/**
 * Communicative English Language Skills I — reading, writing, grammar, listening and vocabulary.
 * Grammar items use only forms with a single accepted answer (no "learnt/learned" pairs).
 */

import { cap, listJoin, num } from "../format";
import { gen, groupGen, numItem, pairGen, textItem } from "../helpers";
import type { Rng } from "../rng";
import type { CourseSpec, FactRow, Generator, GenItem } from "../types";

const n = (x: number) => num(x);

/** Fill-in-the-blank items: [sentence with ___, answer, wrong options, reason]. */
type BlankItem = readonly [string, string, readonly string[], string];

function blankGen(
  id: string,
  items: readonly BlankItem[],
  stem = "Choose the word that completes the sentence",
): Generator {
  return gen(id, (r) => {
    const [sentence, answer, wrong, reason] = r.pick(items);
    return textItem(
      `${stem}: "${sentence}"`,
      answer,
      r.shuffle(wrong),
      `"${sentence.replace("___", answer)}" ${reason}`,
    );
  });
}

/* ───────────────────────── ch-1 Academic Reading Strategies ───────────────────────── */

const readingFacts: FactRow[] = [
  [
    "skimming",
    "reading quickly to get the general idea, or gist, of a text",
    "Reading a whole newspaper article quickly, in about a minute, just to get its general idea.",
    "strategy",
  ],
  [
    "scanning",
    "searching a text quickly for one specific piece of information",
    "Running your eyes down a timetable to find when the bus to Adama leaves.",
    "strategy",
  ],
  [
    "intensive reading",
    "reading a short text slowly and carefully for full understanding",
    undefined,
    "strategy",
  ],
  [
    "extensive reading",
    "reading long texts or many texts, often for pleasure, to build fluency",
    undefined,
    "strategy",
  ],
  [
    "predicting",
    "using the title, pictures and what you already know to guess what a text will say",
    undefined,
    "strategy",
  ],
  [
    "annotating",
    "writing notes, questions and highlights in the margins of a text while reading",
    undefined,
    "strategy",
  ],
  [
    "SQ3R",
    "a reading method with five steps: survey, question, read, recite and review",
    undefined,
    "method",
  ],
  [
    "a KWL chart",
    "a chart listing what you know, what you want to know and what you have learned about a topic",
    undefined,
    "method",
  ],
  [
    "the topic",
    "what a text or paragraph is about, usually given in a word or short phrase",
    undefined,
    "element",
  ],
  [
    "the main idea",
    "the most important point the writer makes about the topic",
    undefined,
    "element",
  ],
  [
    "supporting details",
    "facts, examples and reasons that explain or prove the main idea",
    undefined,
    "element",
  ],
  [
    "the author's purpose",
    "the reason a writer writes: usually to inform, to persuade or to entertain",
    undefined,
    "element",
  ],
  [
    "tone",
    "the writer's attitude towards the subject, shown through word choice",
    undefined,
    "element",
  ],
  [
    "bias",
    "a one-sided view that favours one position without fair evidence",
    undefined,
    "element",
  ],
  [
    "an inference",
    "a logical conclusion drawn from clues in a text when the writer does not state something directly",
    undefined,
    "skill",
  ],
  [
    "a context clue",
    "a hint in the surrounding words that helps you work out the meaning of an unfamiliar word",
    undefined,
    "skill",
  ],
  [
    "critical reading",
    "questioning and evaluating a text's claims, evidence and logic while you read",
    undefined,
    "skill",
  ],
  [
    "a fact",
    "a statement that can be checked and shown to be true or false",
    undefined,
    "statement",
  ],
  [
    "an opinion",
    "a statement of what someone believes or feels, which cannot be proved",
    undefined,
    "statement",
  ],
  [
    "summarising",
    "restating only the main points of a text, briefly and in your own words",
    undefined,
    "writing",
  ],
  [
    "paraphrasing",
    "restating a particular passage in your own words, at about the same length",
    undefined,
    "writing",
  ],
];

const readingGens: Generator[] = [
  pairGen(
    "reading-tasks",
    [
      ["finding a phone number in a directory", "scanning"],
      ["getting the general idea of a newspaper article in one minute", "skimming"],
      ["studying a short, difficult passage closely for an exam", "intensive reading"],
      ["reading many novels for pleasure to build fluency", "extensive reading"],
      ["guessing what a chapter will cover from its title and headings", "predicting"],
    ],
    {
      ask: (task) => `Which reading strategy suits this task best: ${task}?`,
      askReverse: (strategy) => `Which task is ${strategy} best suited to?`,
      explain: (task, strategy) => `${cap(strategy)} suits ${task}.`,
      capitalize: true,
    },
  ),
  groupGen(
    "fact-opinion",
    {
      "a fact": [
        "Addis Ababa is the capital of Ethiopia.",
        "Water boils at 100 °C at sea level.",
        "The Blue Nile flows out of Lake Tana.",
        "There are seven days in a week.",
        "Teff is a cereal grain.",
      ],
      "an opinion": [
        "Injera tastes better than bread.",
        "Mathematics is the most interesting subject.",
        "Football is the best sport to watch.",
        "Everyone should learn to play a musical instrument.",
        "Rainy days are boring.",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      askNot: (label) => `Which of the following is NOT ${label}?`,
      explain: (item, label) => `"${item}" is ${label}`,
      explainMembers: (_items, label) => `The other three statements are each ${label}`,
    },
  ),
  groupGen(
    "author-purpose",
    {
      "to inform": [
        "a textbook chapter on the water cycle",
        "a news report on a new railway line",
        "instructions for using a fire extinguisher",
      ],
      "to persuade": [
        "an advertisement for a new phone",
        "a letter urging the city council to build a library",
        "a campaign poster asking people to vote",
      ],
      "to entertain": [
        "a short story about a clever hare",
        "a comic strip",
        "a funny poem about a lazy cat",
      ],
    },
    {
      ask: (label) => `Which text is mainly written ${label}?`,
      explain: (item, label) => `${item}: written ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "context-clues",
    {
      "a definition clue": [
        "The patient had insomnia, which is the inability to sleep.",
        "A herbivore is an animal that eats only plants, so the goat ignored the meat.",
      ],
      "a synonym or restatement clue": [
        "The climb was arduous; in other words, it was extremely hard.",
        "Her answer was concise, or brief and to the point.",
      ],
      "an antonym or contrast clue": [
        "Unlike her timid brother, Hana was bold and confident.",
        "The first exam was simple, but the second was intricate.",
      ],
      "an example clue": [
        "Citrus fruits, such as oranges, lemons and limes, are rich in vitamin C.",
        "Many rodents, for example rats, mice and squirrels, have strong front teeth.",
      ],
    },
    {
      ask: (label) => `Which sentence gives ${label} for an unfamiliar word?`,
      explain: (item, label) => `"${item}" gives ${label}`,
    },
  ),
  pairGen(
    "using-sources",
    [
      ["quoting", "copying the author's exact words inside quotation marks"],
      ["paraphrasing", "restating a passage in your own words at about the same length"],
      ["summarising", "restating only the main points in a much shorter form"],
      ["plagiarising", "using someone's words or ideas without giving them credit"],
    ],
    {
      ask: (practice) => `Which description fits ${practice}?`,
      askReverse: (description) => `What is the name for ${description}?`,
      explain: (practice, description) => `${cap(practice)} means ${description}.`,
      capitalize: true,
    },
  ),
  gen("reading-speed", (r) => {
    const wpm = r.pick([150, 180, 200, 225, 240, 250, 300, 320, 400]);
    const minutes = r.int(2, 12);
    const words = wpm * minutes;
    if (r.next() < 0.5) {
      return numItem({
        q: `A student reads a ${n(words)}-word article in ${minutes} minutes. What is their reading speed?`,
        ans: wpm,
        unit: "words per minute",
        wrong: [words / (minutes * 60), Math.round(words / (minutes + 1)), wpm * 2, wpm / 2],
        why: `Speed = words ÷ minutes = ${n(words)} ÷ ${minutes} = ${wpm} words per minute.`,
      });
    }
    return numItem({
      q: `A student reads at ${wpm} words per minute. How long will a ${n(words)}-word chapter take?`,
      ans: minutes,
      unit: "minutes",
      wrong: [minutes * 60, minutes * 2, minutes + 2, minutes - 1],
      why: `Time = words ÷ speed = ${n(words)} ÷ ${wpm} = ${minutes} minutes.`,
    });
  }),
];

/* ───────────────────────── ch-2 Paragraph & Essay Structure ───────────────────────── */

const writingFacts: FactRow[] = [
  ["a paragraph", "a group of related sentences that develops one main idea", undefined, "unit"],
  [
    "a topic sentence",
    "the sentence that states the main idea of a paragraph, often the first one",
    undefined,
    "paragraph part",
  ],
  [
    "a controlling idea",
    "the part of a topic sentence that limits the topic to the point the writer will make about it",
    undefined,
    "paragraph part",
  ],
  [
    "supporting sentences",
    "sentences that develop the main idea with explanations, examples and evidence",
    undefined,
    "paragraph part",
  ],
  [
    "a concluding sentence",
    "the sentence that ends a paragraph by restating the main idea or summing up",
    undefined,
    "paragraph part",
  ],
  [
    "unity",
    "the quality of a paragraph in which every sentence relates to the main idea",
    undefined,
    "quality",
  ],
  [
    "coherence",
    "the quality of writing whose ideas are logically ordered and smoothly connected",
    undefined,
    "quality",
  ],
  [
    "cohesion",
    "the links between sentences made with devices such as pronouns, repeated key words and transitions",
    undefined,
    "quality",
  ],
  [
    "transitions",
    "words and phrases such as 'however' and 'therefore' that show how ideas connect",
    undefined,
    "quality",
  ],
  [
    "a thesis statement",
    "the sentence, usually at the end of the introduction, that states the main argument of an essay",
    undefined,
    "essay part",
  ],
  [
    "an introduction",
    "the opening paragraph of an essay, which catches interest, gives background and states the thesis",
    undefined,
    "essay part",
  ],
  [
    "a hook",
    "an opening line that grabs the reader's attention, such as a question or a surprising fact",
    undefined,
    "essay part",
  ],
  [
    "body paragraphs",
    "the paragraphs that develop the thesis, each with its own main point",
    undefined,
    "essay part",
  ],
  [
    "a conclusion",
    "the final paragraph of an essay, which restates the thesis and sums up the main points",
    undefined,
    "essay part",
  ],
  [
    "an outline",
    "a plan that lists an essay's main points and supporting details in order before writing",
    undefined,
    "process",
  ],
  [
    "brainstorming",
    "quickly listing ideas about a topic without judging them",
    undefined,
    "process",
  ],
  ["drafting", "writing a first version of a text", undefined, "process"],
  ["revising", "improving the content and organisation of a draft", undefined, "process"],
  [
    "proofreading",
    "checking a near-final draft for errors in grammar, spelling and punctuation",
    undefined,
    "process",
  ],
  [
    "a narrative essay",
    "an essay that tells a story, usually in time order",
    undefined,
    "essay type",
  ],
  [
    "a descriptive essay",
    "an essay that uses sensory details to paint a picture of a person, place or thing",
    undefined,
    "essay type",
  ],
  [
    "an expository essay",
    "an essay that explains or informs about a topic using facts",
    undefined,
    "essay type",
  ],
  [
    "an argumentative essay",
    "an essay that takes a position on an issue and supports it with evidence while answering opposing views",
    undefined,
    "essay type",
  ],
  [
    "a compare-and-contrast essay",
    "an essay that shows the similarities and differences between two subjects",
    undefined,
    "essay type",
  ],
  [
    "a cause-and-effect essay",
    "an essay that explains why something happens and what results from it",
    undefined,
    "essay type",
  ],
  [
    "a process essay",
    "an essay that explains step by step how to do something or how something happens",
    undefined,
    "essay type",
  ],
  [
    "chronological order",
    "arranging events or steps in the order in which they happen",
    undefined,
    "order",
  ],
  [
    "spatial order",
    "arranging details by their position in space, such as from top to bottom",
    undefined,
    "order",
  ],
  [
    "order of importance",
    "arranging points from least to most important, or the reverse",
    undefined,
    "order",
  ],
];

const writingGens: Generator[] = [
  groupGen(
    "transitions",
    {
      addition: ["furthermore", "moreover", "in addition", "also"],
      contrast: ["however", "nevertheless", "on the other hand", "in contrast"],
      "a result": ["therefore", "consequently", "as a result", "thus"],
      "an example": ["for example", "for instance", "to illustrate"],
      "a sequence of steps": ["first", "next", "then", "after that"],
      "a summary at the end": ["in conclusion", "to sum up", "in summary"],
    },
    {
      ask: (label) => `Which transition signals ${label}?`,
      explain: (item, label) => `"${item}" signals ${label}`,
    },
  ),
  groupGen(
    "essay-prompts",
    {
      "a narrative essay": [
        "Tell the story of your first day at university.",
        "Write about a time when you overcame a fear and what happened next.",
      ],
      "a descriptive essay": [
        "Describe the sights, sounds and smells of a busy market.",
        "Describe your grandmother's kitchen in vivid detail.",
      ],
      "an argumentative essay": [
        "Should mobile phones be banned in secondary schools? Take a position and defend it.",
        "Argue for or against free university tuition.",
      ],
      "a compare-and-contrast essay": [
        "Compare life in a big city with life in a rural village.",
        "Explain the similarities and differences between two languages you speak.",
      ],
      "a cause-and-effect essay": [
        "Explain the causes and effects of soil erosion in the highlands.",
        "Why do some students drop out of school, and what are the results?",
      ],
      "a process essay": [
        "Explain, step by step, how to prepare a traditional coffee ceremony.",
        "Explain how to plant and care for a tree seedling.",
      ],
    },
    {
      ask: (label) => `Which prompt calls for ${label}?`,
      explain: (item, label) => `"${item}": ${label}`,
    },
  ),
  groupGen(
    "thesis-quality",
    {
      "a strong thesis statement": [
        "Ethiopia should invest more in solar power because it is cheaper over time, cleaner and creates jobs.",
        "Regular reading improves students' vocabulary, writing and critical thinking.",
        "Mobile banking has made saving easier for rural families by cutting travel, cost and paperwork.",
      ],
      "a weak thesis statement": [
        "This essay is about energy.",
        "Reading is good.",
        "There are many problems in the world.",
        "In this essay I will talk about education.",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      explain: (item, label) => `"${item}" is ${label}`,
    },
  ),
  pairGen(
    "writing-stages",
    [
      ["brainstorming", "listing ideas freely before deciding what to write"],
      ["outlining", "arranging the main points and details into a plan"],
      ["drafting", "writing a first full version"],
      ["revising", "improving the ideas, order and clarity of the draft"],
      ["proofreading", "correcting spelling, grammar and punctuation errors at the end"],
    ],
    {
      ask: (stage) => `What happens at the ${stage} stage of writing?`,
      askReverse: (activity) => `Which stage of the writing process is ${activity}?`,
      explain: (stage, activity) => `${cap(stage)}: ${activity}.`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-3 Grammar Essentials ───────────────────────── */

const grammarFacts: FactRow[] = [
  ["a noun", "a word that names a person, place, thing or idea", undefined, "part of speech"],
  [
    "a pronoun",
    "a word used in place of a noun, such as 'she', 'it' or 'they'",
    undefined,
    "part of speech",
  ],
  ["a verb", "a word that shows an action or a state of being", undefined, "part of speech"],
  ["an adjective", "a word that describes a noun or pronoun", undefined, "part of speech"],
  [
    "an adverb",
    "a word that describes a verb, an adjective or another adverb, often telling how, when or where",
    undefined,
    "part of speech",
  ],
  [
    "a preposition",
    "a word that shows the relationship of a noun to another word, such as 'in', 'on' or 'under'",
    undefined,
    "part of speech",
  ],
  [
    "a conjunction",
    "a word that joins words, phrases or clauses, such as 'and', 'but' or 'because'",
    undefined,
    "part of speech",
  ],
  [
    "an interjection",
    "a word that expresses sudden feeling, such as 'Wow!' or 'Ouch!'",
    undefined,
    "part of speech",
  ],
  [
    "the subject",
    "the part of a sentence that tells who or what the sentence is about",
    undefined,
    "sentence part",
  ],
  [
    "the predicate",
    "the part of a sentence that tells what the subject does or is",
    undefined,
    "sentence part",
  ],
  [
    "a direct object",
    "the noun or pronoun that receives the action of a verb",
    "'Letters' in 'Selam writes letters.'",
    "sentence part",
  ],
  [
    "an indirect object",
    "the noun or pronoun that tells to whom or for whom an action is done",
    "'Her' in 'He gave her a book.'",
    "sentence part",
  ],
  [
    "an independent clause",
    "a group of words with a subject and a verb that can stand alone as a sentence",
    undefined,
    "sentence part",
  ],
  [
    "a dependent clause",
    "a group of words with a subject and a verb that cannot stand alone as a sentence",
    undefined,
    "sentence part",
  ],
  [
    "a phrase",
    "a group of related words without both a subject and a verb",
    undefined,
    "sentence part",
  ],
  ["a simple sentence", "a sentence with one independent clause", undefined, "sentence type"],
  [
    "a compound sentence",
    "a sentence with two or more independent clauses, joined by a conjunction or a semicolon",
    undefined,
    "sentence type",
  ],
  [
    "a complex sentence",
    "a sentence with one independent clause and at least one dependent clause",
    undefined,
    "sentence type",
  ],
  [
    "a compound-complex sentence",
    "a sentence with at least two independent clauses and at least one dependent clause",
    undefined,
    "sentence type",
  ],
  [
    "a sentence fragment",
    "an incomplete sentence that is missing a subject, a verb or a complete thought",
    undefined,
    "sentence type",
  ],
  [
    "a fused (run-on) sentence",
    "two independent clauses run together with no punctuation and no conjunction",
    undefined,
    "sentence type",
  ],
  ["a comma splice", "two independent clauses joined only by a comma", undefined, "sentence type"],
  [
    "the active voice",
    "a construction in which the subject performs the action of the verb",
    "The farmer planted the seeds.",
    "verb form",
  ],
  [
    "the passive voice",
    "a construction in which the subject receives the action of the verb",
    "The seeds were planted by the farmer.",
    "verb form",
  ],
  [
    "a modal verb",
    "a helping verb such as 'can', 'must' or 'should' that shows ability, necessity or possibility",
    undefined,
    "verb form",
  ],
  [
    "a gerund",
    "the -ing form of a verb used as a noun",
    "'Swimming' in 'Swimming is good exercise.'",
    "verb form",
  ],
  [
    "an infinitive",
    "the base form of a verb, usually with 'to'",
    "'To study' in 'She wants to study medicine.'",
    "verb form",
  ],
];

/**
 * [base, past simple, past participle]: only verbs whose past forms have a single standard
 * spelling and whose "regular" form is not a word in its own right (so no drink/drank/drunk
 * "drank" participle, no ring/"ringed", tear/"teared", pay/"payed").
 */
const IRREGULAR_VERBS: ReadonlyArray<readonly [string, string, string]> = [
  ["begin", "began", "begun"],
  ["break", "broke", "broken"],
  ["bring", "brought", "brought"],
  ["build", "built", "built"],
  ["buy", "bought", "bought"],
  ["catch", "caught", "caught"],
  ["choose", "chose", "chosen"],
  ["come", "came", "come"],
  ["do", "did", "done"],
  ["draw", "drew", "drawn"],
  ["drive", "drove", "driven"],
  ["eat", "ate", "eaten"],
  ["fall", "fell", "fallen"],
  ["feel", "felt", "felt"],
  ["find", "found", "found"],
  ["fly", "flew", "flown"],
  ["freeze", "froze", "frozen"],
  ["give", "gave", "given"],
  ["go", "went", "gone"],
  ["grow", "grew", "grown"],
  ["know", "knew", "known"],
  ["leave", "left", "left"],
  ["lose", "lost", "lost"],
  ["make", "made", "made"],
  ["meet", "met", "met"],
  ["ride", "rode", "ridden"],
  ["rise", "rose", "risen"],
  ["run", "ran", "run"],
  ["say", "said", "said"],
  ["see", "saw", "seen"],
  ["sell", "sold", "sold"],
  ["send", "sent", "sent"],
  ["shake", "shook", "shaken"],
  ["sit", "sat", "sat"],
  ["speak", "spoke", "spoken"],
  ["spend", "spent", "spent"],
  ["stand", "stood", "stood"],
  ["steal", "stole", "stolen"],
  ["swim", "swam", "swum"],
  ["take", "took", "taken"],
  ["teach", "taught", "taught"],
  ["tell", "told", "told"],
  ["think", "thought", "thought"],
  ["throw", "threw", "thrown"],
  ["understand", "understood", "understood"],
  ["wear", "wore", "worn"],
  ["win", "won", "won"],
  ["write", "wrote", "written"],
];

/** Verbs that double their last consonant before -ed / -ing. */
const DOUBLE_FINAL = new Set(["begin", "run", "sit", "swim", "win"]);

/** The "-ed" form a learner wrongly gives an irregular verb (spelled by the regular rules). */
function regularPast(base: string): string {
  if (DOUBLE_FINAL.has(base)) return `${base}${base.slice(-1)}ed`;
  if (base.endsWith("e")) return `${base}d`;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ied`;
  return `${base}ed`;
}

function thirdPerson(base: string): string {
  if (/(ch|sh|s|x|o)$/.test(base)) return `${base}es`;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ies`;
  return `${base}s`;
}

function ingForm(base: string): string {
  if (DOUBLE_FINAL.has(base)) return `${base}${base.slice(-1)}ing`;
  if (base.endsWith("e") && !base.endsWith("ee")) return `${base.slice(0, -1)}ing`;
  return `${base}ing`;
}

function verbQuestion(r: Rng): GenItem {
  const [base, past, participle] = r.pick(IRREGULAR_VERBS);
  const forms = `The forms of "${base}" are "${past}" (past simple) and "${participle}" (past participle)`;
  const wrongForms = r.shuffle([regularPast(base), thirdPerson(base), ingForm(base), base]);
  const type = r.int(0, 2);
  if (type === 0) {
    return textItem(
      `What is the past simple form of "${base}"?`,
      past,
      [...(participle !== past ? [participle] : []), ...wrongForms],
      `${forms}.`,
    );
  }
  if (type === 1) {
    return textItem(
      `What is the past participle of "${base}"?`,
      participle,
      [...(participle !== past ? [past] : []), ...wrongForms],
      `${forms}, as in "have ${participle}".`,
    );
  }
  const row = (p: string, pp: string) => `${base} – ${p} – ${pp}`;
  const regular = regularPast(base);
  return textItem(
    `Which shows the correct forms of "${base}" (base – past simple – past participle)?`,
    row(past, participle),
    [row(participle, past), row(regular, regular), row(past, regular), row(regular, participle)],
    `${forms}.`,
  );
}

const AGREEMENT: readonly BlankItem[] = [
  [
    "Each of the students ___ a textbook.",
    "has",
    ["have", "having", "to have"],
    "uses a singular verb: 'each' is singular.",
  ],
  [
    "Neither the teacher nor the students ___ ready.",
    "are",
    ["is", "be", "being"],
    "uses a plural verb: with 'neither … nor', the verb agrees with the nearer subject, 'students'.",
  ],
  [
    "Either the students or the teacher ___ the keys.",
    "has",
    ["have", "having", "to have"],
    "uses a singular verb: with 'either … or', the verb agrees with the nearer subject, 'teacher'.",
  ],
  [
    "The number of applicants ___ growing every year.",
    "is",
    ["are", "be", "being"],
    "uses a singular verb: 'the number of' is singular.",
  ],
  [
    "A number of students ___ absent today.",
    "are",
    ["is", "be", "being"],
    "uses a plural verb: 'a number of' means 'several'.",
  ],
  [
    "Mathematics ___ my favourite subject.",
    "is",
    ["are", "be", "being"],
    "uses a singular verb: 'mathematics' is singular.",
  ],
  [
    "The news ___ surprising.",
    "was",
    ["were", "be", "being"],
    "uses a singular verb: 'news' is uncountable.",
  ],
  [
    "Everyone in the class ___ the answer.",
    "knows",
    ["know", "knowing", "to know"],
    "uses a singular verb: 'everyone' is singular.",
  ],
  [
    "My brother and my sister ___ teachers.",
    "are",
    ["is", "be", "being"],
    "uses a plural verb: two subjects joined by 'and'.",
  ],
  [
    "One of my friends ___ in Hawassa.",
    "lives",
    ["live", "living", "to live"],
    "uses a singular verb: the subject is 'one', not 'friends'.",
  ],
  [
    "The students in the back row ___ not listening.",
    "are",
    ["is", "be", "being"],
    "uses a plural verb: the subject is 'students'.",
  ],
  [
    "There ___ many reasons for the delay.",
    "are",
    ["is", "be", "being"],
    "uses a plural verb to agree with 'reasons'.",
  ],
  [
    "There ___ a book on the table.",
    "is",
    ["are", "be", "being"],
    "uses a singular verb to agree with 'a book'.",
  ],
  [
    "The list of items ___ on the desk.",
    "is",
    ["are", "be", "being"],
    "uses a singular verb: the subject is 'list', not 'items'.",
  ],
  [
    "Somebody ___ left the door open.",
    "has",
    ["have", "having", "to have"],
    "uses a singular verb: 'somebody' is singular.",
  ],
  [
    "Both of the answers ___ correct.",
    "are",
    ["is", "be", "being"],
    "uses a plural verb: 'both' is plural.",
  ],
  [
    "The police ___ investigating the case.",
    "are",
    ["is", "be", "being"],
    "uses a plural verb: 'police' is always plural.",
  ],
  [
    "Physics ___ a difficult subject for many students.",
    "is",
    ["are", "be", "being"],
    "uses a singular verb: 'physics' is singular.",
  ],
  [
    "Ten students, including Abebe, ___ chosen for the team.",
    "were",
    ["was", "be", "being"],
    "uses a plural verb: the subject is 'ten students'.",
  ],
  [
    "The quality of the roads ___ improved.",
    "has",
    ["have", "having", "to have"],
    "uses a singular verb: the subject is 'quality', not 'roads'.",
  ],
];

const CONFUSED_WORDS: readonly BlankItem[] = [
  [
    "___ going to the library after class.",
    "They're",
    ["Their", "There", "Thier"],
    "uses 'they're', short for 'they are'.",
  ],
  [
    "The students left ___ bags in the hall.",
    "their",
    ["there", "they're", "thier"],
    "uses 'their', which shows possession.",
  ],
  [
    "Please put the books over ___.",
    "there",
    ["their", "they're", "thier"],
    "uses 'there', which refers to a place.",
  ],
  [
    "The dog wagged ___ tail.",
    "its",
    ["it's", "its'", "it is"],
    "uses 'its', the possessive form, with no apostrophe.",
  ],
  [
    "___ raining again this afternoon.",
    "It's",
    ["Its", "Its'", "It"],
    "uses 'it's', short for 'it is'.",
  ],
  [
    "Is this ___ notebook?",
    "your",
    ["you're", "yore", "you"],
    "uses 'your', which shows possession.",
  ],
  [
    "___ welcome to join us.",
    "You're",
    ["Your", "Yore", "You"],
    "uses 'you're', short for 'you are'.",
  ],
  [
    "The tea is ___ hot to drink.",
    "too",
    ["to", "two", "toe"],
    "uses 'too', meaning 'more than enough'.",
  ],
  ["We walked ___ the market.", "to", ["too", "two", "toe"], "uses 'to', which shows direction."],
  [
    "Do you know ___ bag this is?",
    "whose",
    ["who's", "whos", "who"],
    "uses 'whose', which asks about possession.",
  ],
  [
    "___ coming to the meeting tomorrow?",
    "Who's",
    ["Whose", "Whos", "Whom"],
    "uses 'who's', short for 'who is'.",
  ],
  [
    "Lack of sleep can ___ your concentration.",
    "affect",
    ["effect", "affects", "effecting"],
    "uses 'affect', the verb meaning 'to influence'.",
  ],
  [
    "The new law had a big ___ on prices.",
    "effect",
    ["affect", "affection", "effort"],
    "uses 'effect', the noun meaning 'a result'.",
  ],
  [
    "Everyone came ___ Dawit, who was ill.",
    "except",
    ["accept", "expect", "exempt"],
    "uses 'except', meaning 'apart from'.",
  ],
  [
    "Please ___ my apology.",
    "accept",
    ["except", "expect", "access"],
    "uses 'accept', meaning 'to receive willingly'.",
  ],
  [
    "Do not ___ your ticket.",
    "lose",
    ["loose", "loss", "lost"],
    "uses 'lose', meaning 'to be unable to find'.",
  ],
  [
    "These trousers are too ___ around the waist.",
    "loose",
    ["lose", "lost", "loss"],
    "uses 'loose', meaning 'not tight'.",
  ],
  [
    "The ___ was warm and sunny.",
    "weather",
    ["whether", "wether", "weathers"],
    "uses 'weather', meaning the state of the atmosphere.",
  ],
  [
    "I do not know ___ she will come.",
    "whether",
    ["weather", "wether", "whither"],
    "uses 'whether', which introduces a choice.",
  ],
  [
    "The school ___ spoke at the assembly.",
    "principal",
    ["principle", "principals", "principled"],
    "uses 'principal', the head of a school.",
  ],
  [
    "Honesty is an important ___.",
    "principle",
    ["principal", "principals", "principally"],
    "uses 'principle', meaning 'a basic rule or belief'.",
  ],
  [
    "The shop sells pens, paper and other ___.",
    "stationery",
    ["stationary", "stations", "stationed"],
    "uses 'stationery', meaning writing materials.",
  ],
  [
    "The bus remained ___ in the traffic jam.",
    "stationary",
    ["stationery", "stationed", "stations"],
    "uses 'stationary', meaning 'not moving'.",
  ],
  [
    "She paid me a kind ___ on my essay.",
    "compliment",
    ["complement", "complimentary", "complement's"],
    "uses 'compliment', meaning 'praise'.",
  ],
];

const PREPOSITIONS: readonly BlankItem[] = [
  ["She is interested ___ history.", "in", ["on", "at", "for"], "'Interested' takes 'in'."],
  [
    "Children are often afraid ___ the dark.",
    "of",
    ["from", "with", "about"],
    "'Afraid' takes 'of'.",
  ],
  ["Our plans depend ___ the weather.", "on", ["of", "from", "at"], "'Depend' takes 'on'."],
  ["Who is responsible ___ this project?", "for", ["of", "on", "to"], "'Responsible' takes 'for'."],
  ["Her parents are proud ___ her results.", "of", ["for", "on", "with"], "'Proud' takes 'of'."],
  ["Is he capable ___ running a business?", "of", ["for", "to", "at"], "'Capable' takes 'of'."],
  [
    "Are you familiar ___ this software?",
    "with",
    ["of", "on", "at"],
    "'Familiar' takes 'with' here.",
  ],
  ["The team consists ___ eleven players.", "of", ["from", "with", "by"], "'Consist' takes 'of'."],
  ["You can rely ___ me.", "on", ["in", "to", "of"], "'Rely' takes 'on'."],
  [
    "He apologised ___ being late.",
    "for",
    ["of", "about", "on"],
    "'Apologise' takes 'for' + reason.",
  ],
  ["She insisted ___ paying for the meal.", "on", ["in", "to", "for"], "'Insist' takes 'on'."],
  ["They succeeded ___ finishing on time.", "in", ["on", "at", "to"], "'Succeed' takes 'in'."],
  ["This bag belongs ___ my sister.", "to", ["at", "for", "with"], "'Belong' takes 'to'."],
  ["Please listen ___ the instructions.", "to", ["at", "for", "on"], "'Listen' takes 'to'."],
  [
    "Heavy rain resulted ___ flooding.",
    "in",
    ["to", "on", "at"],
    "'Result' takes 'in' when naming the effect.",
  ],
  ["Try to concentrate ___ your work.", "on", ["in", "to", "at"], "'Concentrate' takes 'on'."],
  [
    "Many students participated ___ the debate.",
    "in",
    ["on", "at", "to"],
    "'Participate' takes 'in'.",
  ],
  [
    "Everyone contributed ___ the success of the event.",
    "to",
    ["for", "in", "at"],
    "'Contribute' takes 'to'.",
  ],
  ["The patient is suffering ___ malaria.", "from", ["of", "at", "by"], "'Suffer' takes 'from'."],
  [
    "They congratulated her ___ her graduation.",
    "on",
    ["in", "about", "at"],
    "'Congratulate' takes 'on'.",
  ],
  ["He was accused ___ cheating.", "of", ["for", "with", "about"], "'Accuse' takes 'of'."],
  [
    "The fence prevents animals ___ entering the field.",
    "from",
    ["of", "to", "for"],
    "'Prevent' takes 'from'.",
  ],
];

/** [active sentence parts]: subject, verb [base, past, participle], object, object is plural. */
const PASSIVE_SOURCES: ReadonlyArray<
  readonly [string, readonly [string, string, string], string, boolean]
> = [
  ["The committee", ["approve", "approved", "approved"], "the new plan", false],
  ["The teacher", ["write", "wrote", "written"], "the questions", true],
  ["The engineers", ["build", "built", "built"], "a new bridge", false],
  ["The farmers", ["plant", "planted", "planted"], "the seedlings", true],
  ["The students", ["choose", "chose", "chosen"], "a class representative", false],
  ["A mechanic", ["repair", "repaired", "repaired"], "the cars", true],
  ["The school", ["send", "sent", "sent"], "the letters", true],
  ["A tourist", ["take", "took", "taken"], "the photographs", true],
  ["The manager", ["give", "gave", "given"], "the instructions", true],
  ["The shop", ["sell", "sold", "sold"], "the last loaf", false],
  ["Volunteers", ["paint", "painted", "painted"], "the classroom", false],
  ["The government", ["announce", "announced", "announced"], "the results", true],
  ["Thieves", ["steal", "stole", "stolen"], "the bicycle", false],
  ["The cook", ["prepare", "prepared", "prepared"], "the meals", true],
  ["The examiners", ["mark", "marked", "marked"], "the papers", true],
  ["An artist", ["draw", "drew", "drawn"], "the map", false],
];

function passiveQuestion(r: Rng): GenItem {
  const [subject, [, past, participle], object, plural] = r.pick(PASSIVE_SOURCES);
  // Every subject in the list is a common noun, so it is lower-cased after "by".
  const agent = subject.charAt(0).toLowerCase() + subject.slice(1);
  const subjectPlural = subject.endsWith("s");
  const be = plural ? "were" : "was";
  const wrongBe = plural ? "was" : "were";
  const active = `${subject} ${past} ${object}.`;
  const passive = `${cap(object)} ${be} ${participle} by ${agent}.`;
  const wrong = [
    `${cap(object)} ${wrongBe} ${participle} by ${agent}.`,
    `${cap(object)} ${plural ? "are" : "is"} ${participle} by ${agent}.`,
    `${subject} ${subjectPlural ? "were" : "was"} ${participle} by ${object}.`,
    past !== participle
      ? `${cap(object)} ${be} ${past} by ${agent}.`
      : `${cap(object)} ${be} being ${participle} by ${agent}.`,
  ];
  return textItem(
    `Which sentence correctly changes "${active}" into the passive voice?`,
    passive,
    wrong,
    `The object "${object}" becomes the subject, the verb becomes "${be} ${participle}" (past of "be" + past participle; "${be}" because "${object}" is ${plural ? "plural" : "singular"}), and the doer follows "by".`,
  );
}

/** [singular, plural, wrong plurals, rule]: nouns with one accepted plural only. */
const PLURALS: ReadonlyArray<readonly [string, string, readonly string[], string]> = [
  ["child", "children", ["childs", "childrens", "child's"], "irregular"],
  ["man", "men", ["mans", "mens", "man's"], "irregular"],
  ["woman", "women", ["womans", "womens", "woman's"], "irregular"],
  ["tooth", "teeth", ["tooths", "teeths", "tooth's"], "irregular"],
  ["foot", "feet", ["foots", "feets", "foot's"], "irregular"],
  ["goose", "geese", ["gooses", "geeses", "goose's"], "irregular"],
  ["ox", "oxen", ["oxes", "oxens", "ox's"], "irregular"],
  ["sheep", "sheep", ["sheeps", "sheepes", "sheep's"], "same"],
  ["aircraft", "aircraft", ["aircrafts", "aircraftes", "aircraft's"], "same"],
  ["analysis", "analyses", ["analysises", "analysis's", "analysis"], "is"],
  ["thesis", "theses", ["thesises", "thesis's", "thesis"], "is"],
  ["crisis", "crises", ["crisises", "crisis's", "crisis"], "is"],
  ["hypothesis", "hypotheses", ["hypothesises", "hypothesis's", "hypothesis"], "is"],
  ["diagnosis", "diagnoses", ["diagnosises", "diagnosis's", "diagnosis"], "is"],
  ["bacterium", "bacteria", ["bacteriums", "bacterias", "bacterium's"], "um"],
  ["stimulus", "stimuli", ["stimuluses", "stimulus's", "stimulus"], "us"],
  ["knife", "knives", ["knifes", "knife's", "knifs"], "ves"],
  ["wife", "wives", ["wifes", "wife's", "wifs"], "ves"],
  ["shelf", "shelves", ["shelfs", "shelf's", "shelfes"], "ves"],
  ["loaf", "loaves", ["loafs", "loaf's", "loafes"], "ves"],
  ["wolf", "wolves", ["wolfs", "wolf's", "wolfes"], "ves"],
  ["life", "lives", ["lifes", "life's", "lifs"], "ves"],
  ["thief", "thieves", ["thiefs", "thief's", "thiefes"], "ves"],
  ["chief", "chiefs", ["chieves", "chief's", "chiefes"], "fs"],
  ["belief", "beliefs", ["believes", "belief's", "beliefes"], "fs"],
  ["cliff", "cliffs", ["clives", "cliff's", "cliffes"], "fs"],
  ["potato", "potatoes", ["potatos", "potato's", "potatoe"], "oes"],
  ["tomato", "tomatoes", ["tomatos", "tomato's", "tomatoe"], "oes"],
  ["echo", "echoes", ["echos", "echo's", "echoe"], "oes"],
  ["photo", "photos", ["photoes", "photo's", "photoe"], "os"],
  ["piano", "pianos", ["pianoes", "piano's", "pianoe"], "os"],
  ["radio", "radios", ["radioes", "radio's", "radioe"], "os"],
  ["city", "cities", ["citys", "city's", "cityes"], "ies"],
  ["country", "countries", ["countrys", "country's", "countryes"], "ies"],
  ["baby", "babies", ["babys", "baby's", "babyes"], "ies"],
  ["key", "keys", ["keies", "key's", "kies"], "ys"],
  ["day", "days", ["daies", "day's", "dayes"], "ys"],
  ["box", "boxes", ["boxs", "box's", "boxies"], "es"],
  ["church", "churches", ["churchs", "church's", "churchies"], "es"],
  ["dish", "dishes", ["dishs", "dish's", "dishies"], "es"],
  ["watch", "watches", ["watchs", "watch's", "watchies"], "es"],
];

const PLURAL_RULES: Record<string, string> = {
  irregular: "has an irregular plural",
  same: "has the same form in the singular and the plural",
  is: "follows the rule for nouns ending in -is, which change to -es",
  um: "keeps its Latin plural, with -um changing to -a",
  us: "keeps its Latin plural, with -us changing to -i",
  ves: "changes f or fe to v and adds -es",
  fs: "simply adds -s; its f does not change to v",
  oes: "is one of the nouns ending in -o that add -es",
  os: "is one of the nouns ending in -o that add only -s",
  ies: "ends in a consonant + y, so the y changes to i and -es is added",
  ys: "ends in a vowel + y, so it simply adds -s",
  es: "ends in -ch, -sh or -x, so it adds -es",
};

function pluralQuestion(r: Rng): GenItem {
  const index = r.int(0, PLURALS.length - 1);
  const [singular, plural, wrong, rule] = PLURALS[index];
  const why = `"${singular}" ${PLURAL_RULES[rule]}: the plural is "${plural}".`;
  const others = r.sample(
    PLURALS.filter((_, i) => i !== index),
    3,
  );
  const form = r.int(0, 2);
  if (form === 0)
    return textItem(`What is the plural of "${singular}"?`, plural, r.shuffle(wrong), why);
  if (form === 1) {
    // Only misspellings here: no possessives, singulars or real verb forms such as "believes".
    const misspelled = (w: readonly string[]) =>
      w.filter(
        (x) => !x.includes("'") && !REAL_WORD_ERRORS.has(x) && !PLURALS.some(([s]) => s === x),
      );
    return textItem(
      "Which of these plurals is spelled correctly?",
      plural,
      others.map(([, , w]) => r.pick(misspelled(w))),
      `${why} The other three are misspelled.`,
    );
  }
  const bad = r.pick(wrong.filter((x) => !x.includes("'") && x !== singular));
  return textItem(
    "Which of these plurals is NOT correct?",
    bad,
    others.map(([, p]) => p),
    `"${bad}" is wrong. ${why} The other three are correct.`,
  );
}

/** Wrong plurals that are still real words (verb forms), so they are never called "misspelled". */
const REAL_WORD_ERRORS = new Set(["believes", "knifes", "loafs", "wolfs"]);

/** [adjective, comparative, superlative, pattern]: adjectives with one accepted form of each. */
const ADJECTIVES: ReadonlyArray<
  readonly [string, string, string, "short" | "y" | "long" | "irregular"]
> = [
  ["big", "bigger", "biggest", "short"],
  ["hot", "hotter", "hottest", "short"],
  ["thin", "thinner", "thinnest", "short"],
  ["wet", "wetter", "wettest", "short"],
  ["tall", "taller", "tallest", "short"],
  ["small", "smaller", "smallest", "short"],
  ["fast", "faster", "fastest", "short"],
  ["cheap", "cheaper", "cheapest", "short"],
  ["large", "larger", "largest", "short"],
  ["young", "younger", "youngest", "short"],
  ["long", "longer", "longest", "short"],
  ["strong", "stronger", "strongest", "short"],
  ["happy", "happier", "happiest", "y"],
  ["easy", "easier", "easiest", "y"],
  ["busy", "busier", "busiest", "y"],
  ["heavy", "heavier", "heaviest", "y"],
  ["early", "earlier", "earliest", "y"],
  ["lazy", "lazier", "laziest", "y"],
  ["beautiful", "more beautiful", "most beautiful", "long"],
  ["important", "more important", "most important", "long"],
  ["expensive", "more expensive", "most expensive", "long"],
  ["difficult", "more difficult", "most difficult", "long"],
  ["interesting", "more interesting", "most interesting", "long"],
  ["comfortable", "more comfortable", "most comfortable", "long"],
  ["dangerous", "more dangerous", "most dangerous", "long"],
  ["careful", "more careful", "most careful", "long"],
  ["good", "better", "best", "irregular"],
  ["bad", "worse", "worst", "irregular"],
  ["many", "more", "most", "irregular"],
];

const IRREGULAR_COMPARISON_ERRORS: Record<string, readonly [readonly string[], readonly string[]]> =
  {
    good: [
      ["gooder", "more better"],
      ["goodest", "most best"],
    ],
    bad: [
      ["badder", "more worse"],
      ["baddest", "most worst"],
    ],
    many: [
      ["manier", "more many"],
      ["maniest", "most many"],
    ],
  };

function comparisonQuestion(r: Rng): GenItem {
  const [base, comp, sup, pattern] = r.pick(ADJECTIVES);
  const superlative = r.next() < 0.5;
  const answer = superlative ? sup : comp;
  const other = superlative ? comp : sup;
  const more = superlative ? "most" : "more";
  const ending = superlative ? "est" : "er";
  let wrong: string[];
  if (pattern === "short") wrong = [other, `${more} ${base}`, `${more} ${answer}`];
  else if (pattern === "y") wrong = [other, `${more} ${answer}`, `${base}${ending}`];
  else if (pattern === "long") wrong = [other, `${base}${ending}`, `${more} ${base}${ending}`];
  else wrong = [other, ...IRREGULAR_COMPARISON_ERRORS[base][superlative ? 1 : 0]];
  const doubled = comp === `${base}${base.slice(-1)}er`;
  const rule =
    pattern === "short"
      ? `One-syllable adjectives add -er and -est${doubled ? ", doubling a final consonant that follows a single short vowel" : base.endsWith("e") ? " (just -r and -st after a final e)" : ""}`
      : pattern === "y"
        ? "Adjectives ending in a consonant + y change the y to i and add -er and -est"
        : pattern === "long"
          ? 'Longer adjectives use "more" and "most"'
          : `"${base}" is irregular`;
  return textItem(
    `What is the ${superlative ? "superlative" : "comparative"} form of "${base}"?`,
    answer,
    wrong,
    `${rule}: ${base} → ${comp} → ${sup}.`,
  );
}

/** [correct phrase, wrong phrase, reason]: a/an depends on the first sound, not the first letter. */
const ARTICLES: ReadonlyArray<readonly [string, string, string]> = [
  ["an hour", "a hour", "the h in 'hour' is silent, so it starts with a vowel sound"],
  ["an honest man", "a honest man", "the h in 'honest' is silent"],
  ["an heir", "a heir", "the h in 'heir' is silent"],
  ["a university", "an university", "'university' starts with a 'y' sound, like 'you'"],
  ["a uniform", "an uniform", "'uniform' starts with a 'y' sound, like 'you'"],
  ["a useful tool", "an useful tool", "'useful' starts with a 'y' sound, like 'you'"],
  ["a European country", "an European country", "'European' starts with a 'y' sound, like 'you'"],
  ["a one-way street", "an one-way street", "'one' starts with a 'w' sound"],
  ["an MBA", "a MBA", "the letter M is read 'em', which starts with a vowel sound"],
  ["an NGO", "a NGO", "the letter N is read 'en', which starts with a vowel sound"],
  ["an X-ray", "a X-ray", "the letter X is read 'ex', which starts with a vowel sound"],
  ["a UN agency", "an UN agency", "the letter U is read 'you', which starts with a 'y' sound"],
  ["an umbrella", "a umbrella", "'umbrella' starts with a vowel sound"],
  ["an orange", "a orange", "'orange' starts with a vowel sound"],
  ["an elephant", "a elephant", "'elephant' starts with a vowel sound"],
  ["an Ethiopian student", "a Ethiopian student", "'Ethiopian' starts with a vowel sound"],
  ["a horse", "an horse", "the h in 'horse' is pronounced, so it starts with a consonant sound"],
  ["a house", "an house", "the h in 'house' is pronounced"],
];

function articleQuestion(r: Rng): GenItem {
  const index = r.int(0, ARTICLES.length - 1);
  const [right, wrongPhrase, reason] = ARTICLES[index];
  const others = r.sample(
    ARTICLES.filter((_, i) => i !== index),
    3,
  );
  const rule = 'Use "an" before a vowel sound and "a" before a consonant sound';
  if (r.next() < 0.6) {
    return textItem(
      "Which phrase uses the correct article?",
      right,
      others.map(([, w]) => w),
      `${rule}. "${right}" is correct: ${reason}.`,
    );
  }
  return textItem(
    "Which phrase uses the WRONG article?",
    wrongPhrase,
    others.map(([c]) => c),
    `${rule}. It should be "${right}": ${reason}.`,
  );
}

const QUESTION_TAGS: readonly BlankItem[] = [
  [
    "She is a teacher, ___?",
    "isn't she",
    ["doesn't she", "isn't it", "wasn't she"],
    "uses a negative tag with the same verb, 'is', after a positive statement.",
  ],
  [
    "You can swim, ___?",
    "can't you",
    ["don't you", "won't you", "can't she"],
    "repeats the modal 'can' in a negative tag.",
  ],
  [
    "They didn't come, ___?",
    "did they",
    ["didn't they", "do they", "were they"],
    "uses a positive tag after a negative statement.",
  ],
  [
    "He has finished his work, ___?",
    "hasn't he",
    ["doesn't he", "didn't he", "isn't he"],
    "repeats the helping verb 'has' in a negative tag.",
  ],
  [
    "Let's go, ___?",
    "shall we",
    ["will we", "don't we", "do we"],
    "uses 'shall we', the tag that follows 'Let's'.",
  ],
  [
    "I am late, ___?",
    "aren't I",
    ["amn't I", "isn't I", "don't I"],
    "uses 'aren't I'; 'amn't I' is not standard English.",
  ],
  [
    "It was raining, ___?",
    "wasn't it",
    ["didn't it", "isn't it", "wasn't there"],
    "repeats the verb 'was' in a negative tag.",
  ],
  [
    "We should leave now, ___?",
    "shouldn't we",
    ["don't we", "won't we", "shouldn't us"],
    "repeats the modal 'should' in a negative tag.",
  ],
  [
    "There is a problem, ___?",
    "isn't there",
    ["isn't it", "doesn't there", "hasn't there"],
    "keeps 'there' as the subject of the tag.",
  ],
  [
    "She never eats meat, ___?",
    "does she",
    ["doesn't she", "isn't she", "did she"],
    "uses a positive tag because 'never' makes the statement negative.",
  ],
  [
    "Your brother lives in Dire Dawa, ___?",
    "doesn't he",
    ["isn't he", "don't he", "hasn't he"],
    "uses 'doesn't' because 'lives' is in the present simple.",
  ],
];

const QUANTIFIERS: readonly BlankItem[] = [
  [
    "How ___ students are in your class?",
    "many",
    ["much", "little", "a little"],
    "uses 'many' with a plural countable noun.",
  ],
  [
    "How ___ money do you need?",
    "much",
    ["many", "few", "a few"],
    "uses 'much' with the uncountable noun 'money'.",
  ],
  [
    "There isn't ___ information on this topic.",
    "much",
    ["many", "a few", "several"],
    "uses 'much' with the uncountable noun 'information'.",
  ],
  [
    "She gave me ___ useful advice.",
    "some",
    ["a", "an", "many"],
    "uses 'some': 'advice' is uncountable, so it takes neither 'a' nor 'many'.",
  ],
  [
    "I need ___ sugar in my tea, please.",
    "a little",
    ["a few", "many", "several"],
    "uses 'a little' with the uncountable noun 'sugar'.",
  ],
  [
    "There were ___ people at the meeting.",
    "many",
    ["much", "a little", "a lot"],
    "uses 'many' with the plural noun 'people'.",
  ],
  [
    "I have ___ homework to do tonight.",
    "a lot of",
    ["many", "a few", "several"],
    "uses 'a lot of', which works with uncountable nouns such as 'homework'.",
  ],
  [
    "There is too ___ traffic in the city centre.",
    "much",
    ["many", "few", "a few"],
    "uses 'much' with the uncountable noun 'traffic'.",
  ],
  [
    "There are too ___ cars in the city centre.",
    "many",
    ["much", "little", "a little"],
    "uses 'many' with the plural noun 'cars'.",
  ],
  [
    "We bought ___ new furniture for the office.",
    "some",
    ["a", "many", "several"],
    "uses 'some': 'furniture' is uncountable.",
  ],
];

const POSSESSIVES: readonly BlankItem[] = [
  [
    "The toys belong to the children. They are the ___ toys.",
    "children's",
    ["childrens'", "childrens", "children"],
    "adds 's to 'children', a plural that does not end in -s.",
  ],
  [
    "The bags belong to the students. They are the ___ bags.",
    "students'",
    ["student's", "students", "students's"],
    "adds only an apostrophe to 'students', a plural that ends in -s.",
  ],
  [
    "The car belongs to my sister. It is my ___ car.",
    "sister's",
    ["sisters'", "sisters", "sister"],
    "adds 's to the singular noun 'sister'.",
  ],
  [
    "The house belongs to Abebe. It is ___ house.",
    "Abebe's",
    ["Abebes'", "Abebes", "Abebe"],
    "adds 's to the name 'Abebe'.",
  ],
  [
    "The office belongs to all the teachers. It is the ___ office.",
    "teachers'",
    ["teacher's", "teachers", "teacher"],
    "adds only an apostrophe to 'teachers', a plural that ends in -s.",
  ],
  [
    "The books belong to the women. They are the ___ books.",
    "women's",
    ["womens'", "womens", "woman's"],
    "adds 's to 'women', a plural that does not end in -s.",
  ],
  [
    "The tail belongs to the dog. It is the ___ tail.",
    "dog's",
    ["dogs'", "dogs", "dog"],
    "adds 's to the singular noun 'dog'.",
  ],
  [
    "The decision was made by the whole team. It was the ___ decision.",
    "team's",
    ["teams'", "teams", "team"],
    "adds 's to the singular noun 'team'.",
  ],
];

/** [first clause, second clause, conjunction that joins them]: comma splices to repair. */
const SPLICES: ReadonlyArray<readonly [string, string, string]> = [
  ["The rain stopped", "we went outside", "so"],
  ["She studied hard", "she passed the exam", "so"],
  ["The bus was late", "we missed the start of the film", "so"],
  ["He wanted to help", "he did not have time", "but"],
  ["The exam was difficult", "most students passed", "but"],
  ["The shop was open", "the shelves were empty", "but"],
  ["My sister plays the krar", "my brother sings", "and"],
  ["The sun set", "the air grew cold", "and"],
];

function spliceQuestion(r: Rng): GenItem {
  const [first, second, conj] = r.pick(SPLICES);
  const answer = r.pick([
    `${first}; ${second}.`,
    `${first}, ${conj} ${second}.`,
    `${first}. ${cap(second)}.`,
  ]);
  return textItem(
    `Which of these correctly fixes the comma splice "${first}, ${second}."?`,
    answer,
    r.shuffle([`${first} ${second}.`, `${first} ${conj}, ${second}.`, `${first}, ${cap(second)}.`]),
    `"${answer}" is correct. Two independent clauses can be joined with a semicolon, with a comma plus a conjunction such as "${conj}", or written as two sentences; a comma alone, or no punctuation at all, is not enough.`,
  );
}

const CONDITIONAL_GLOSS: Record<string, string> = {
  "a zero conditional": "if + present, present: always true",
  "a first conditional": "if + present, will: a real future possibility",
  "a second conditional": "if + past, would: unreal or unlikely now",
  "a third conditional": "if + past perfect, would have: an unreal past",
};

const grammarGens: Generator[] = [
  gen("irregular-verbs", verbQuestion),
  blankGen("agreement", AGREEMENT),
  gen("passive", passiveQuestion),
  blankGen("prepositions", PREPOSITIONS, "Choose the preposition that completes the sentence"),
  gen("plurals", pluralQuestion),
  gen("comparison", comparisonQuestion),
  gen("articles", articleQuestion),
  blankGen("question-tags", QUESTION_TAGS, "Choose the correct question tag"),
  blankGen("quantifiers", QUANTIFIERS),
  blankGen("possessives", POSSESSIVES, "Choose the correct possessive form"),
  gen("comma-splice", spliceQuestion),
  groupGen(
    "countable-nouns",
    {
      uncountable: [
        "advice",
        "information",
        "furniture",
        "equipment",
        "luggage",
        "homework",
        "news",
        "traffic",
        "progress",
        "evidence",
      ],
      countable: [
        "chair",
        "suitcase",
        "table",
        "pencil",
        "bottle",
        "student",
        "idea",
        "suggestion",
        "tool",
        "coin",
      ],
    },
    {
      ask: (label) => `Which of these nouns is ${label}?`,
      explain: (item, label) => `"${item}" is ${label}`,
    },
  ),
  groupGen(
    "tenses",
    {
      "the present simple": ["She walks to school every day.", "Water boils at 100 °C."],
      "the present continuous": [
        "They are studying for the exam now.",
        "I am writing an essay at the moment.",
      ],
      "the present perfect": [
        "He has finished his homework.",
        "We have lived in Bahir Dar since 2019.",
      ],
      "the past simple": ["They visited Lalibela last year.", "She wrote the letter yesterday."],
      "the past continuous": [
        "At eight o'clock last night, I was reading a novel.",
        "They were playing football all afternoon.",
      ],
      "the past perfect": [
        "By noon, she had already eaten lunch.",
        "By 2010 they had built three schools.",
      ],
      "the simple future": ["I will call you tomorrow.", "The meeting will start at nine."],
    },
    {
      ask: (label) => `Which sentence is in ${label}?`,
      explain: (item, label) => `"${item}" is in ${label}`,
    },
  ),
  groupGen(
    "conditionals",
    {
      "a zero conditional": ["If you heat ice, it melts.", "If plants get no light, they die."],
      "a first conditional": [
        "If it rains tomorrow, we will stay at home.",
        "If you study hard, you will pass.",
      ],
      "a second conditional": [
        "If I had more money, I would buy a laptop.",
        "If she lived nearer, she would visit more often.",
      ],
      "a third conditional": [
        "If she had studied harder, she would have passed the exam.",
        "If we had left earlier, we would have caught the bus.",
      ],
    },
    {
      ask: (label) => `Which sentence is ${label}?`,
      explain: (item, label) => `"${item}" is ${label} (${CONDITIONAL_GLOSS[label]})`,
    },
  ),
  groupGen(
    "sentence-types",
    {
      "a simple sentence": ["The students passed the exam.", "My brother works in Mekelle."],
      "a compound sentence": [
        "I wanted to go, but it was raining.",
        "She cooked dinner, and he washed the dishes.",
      ],
      "a complex sentence": [
        "Although it was raining, we went out.",
        "When the bell rang, the students left.",
      ],
      "a compound-complex sentence": [
        "Although it was late, we stayed, and we finished the project.",
        "When the rain stopped, the children went outside, but their parents stayed in.",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      explain: (item, label) => `"${item}" is ${label}`,
    },
  ),
  groupGen(
    "sentence-errors",
    {
      "a sentence fragment": [
        "Because the bus was late.",
        "Running to catch the train.",
        "Which surprised everyone.",
      ],
      "a fused (run-on) sentence": [
        "I love reading it helps me relax.",
        "The rain stopped we went outside.",
      ],
      "a comma splice": [
        "I love reading, it helps me relax.",
        "The rain stopped, we went outside.",
      ],
      "a correct sentence": [
        "I love reading because it helps me relax.",
        "The rain stopped, so we went outside.",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      explain: (item, label) => `"${item}" is ${label}`,
    },
  ),
  groupGen(
    "parts-of-speech",
    {
      "a noun": [
        '"happiness" in "Her happiness was obvious."',
        '"decision" in "It was a hard decision."',
      ],
      "a verb": ['"runs" in "He runs every morning."', '"became" in "She became a doctor."'],
      "an adjective": [
        '"tall" in "The tall tree fell."',
        '"careful" in "Be careful on the stairs."',
      ],
      "an adverb": [
        '"quickly" in "She ran quickly."',
        '"very" in "It is very hot."',
        '"yesterday" in "They arrived yesterday."',
      ],
      "a pronoun": ['"they" in "They left early."', '"herself" in "She hurt herself."'],
      "a preposition": [
        '"under" in "The cat is under the table."',
        '"during" in "He slept during the film."',
      ],
      "a conjunction": [
        '"but" in "I was tired but happy."',
        '"because" in "We stayed in because it rained."',
      ],
      "an interjection": ['"Wow" in "Wow, that was fast!"', '"Ouch" in "Ouch! That hurt."'],
    },
    {
      ask: (label) => `In which of these is the quoted word used as ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
    },
  ),
  pairGen(
    "modals",
    [
      ["You must wear a helmet on a motorbike.", "obligation"],
      ["It might rain this afternoon.", "possibility"],
      ["She can speak three languages.", "ability"],
      ["You should see a doctor about that cough.", "advice"],
      ["You may leave when you have finished the test.", "permission"],
      ["Would you open the window, please?", "a polite request"],
    ],
    {
      ask: (sentence) => `What does the modal verb express in "${sentence}"?`,
      askReverse: (use) => `Which sentence uses a modal verb to express ${use}?`,
      explain: (sentence, use) => `"${sentence}" expresses ${use}.`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-4 Listening & Note-taking ───────────────────────── */

const listeningFacts: FactRow[] = [
  ["hearing", "the physical process of sound waves reaching the ear", undefined, "listening"],
  [
    "listening",
    "the mental process of paying attention to sounds and working out their meaning",
    undefined,
    "listening",
  ],
  [
    "active listening",
    "listening with full attention, showing interest, asking questions and checking understanding",
    undefined,
    "listening",
  ],
  [
    "passive listening",
    "hearing a message without really concentrating on it or responding to it",
    undefined,
    "listening",
  ],
  [
    "informational listening",
    "listening to understand and remember information, as in a lecture",
    undefined,
    "type",
  ],
  [
    "critical listening",
    "listening to judge whether a message is logical, reliable and well supported",
    undefined,
    "type",
  ],
  [
    "empathic listening",
    "listening to understand a speaker's feelings and point of view",
    undefined,
    "type",
  ],
  [
    "appreciative listening",
    "listening for enjoyment, as with music or a story",
    undefined,
    "type",
  ],
  [
    "the Cornell method",
    "a note-taking system with a narrow cue column, a wide notes column and a summary area at the bottom",
    undefined,
    "method",
  ],
  [
    "the outline method",
    "note-taking that arranges main points and sub-points with indentation or numbering",
    undefined,
    "method",
  ],
  [
    "the mapping method",
    "note-taking that shows ideas as a diagram of connected bubbles and branches",
    undefined,
    "method",
  ],
  [
    "the charting method",
    "note-taking that organises information in columns and rows, useful for comparisons",
    undefined,
    "method",
  ],
  [
    "the sentence method",
    "writing each new idea as a separate numbered sentence",
    undefined,
    "method",
  ],
  [
    "reviewing notes",
    "rereading and summarising notes soon after a lecture to fix the ideas in memory",
    undefined,
    "method",
  ],
  [
    "signal phrases",
    "phrases such as 'the main point is' or 'in conclusion' that tell listeners what is important",
    undefined,
    "lecture",
  ],
  ["a digression", "a part of a talk that wanders away from the main topic", undefined, "lecture"],
  [
    "physical noise",
    "sounds around the listener, such as traffic or chatting, that interfere with listening",
    undefined,
    "barrier",
  ],
  [
    "psychological noise",
    "distractions inside the listener's mind, such as worry or prejudice",
    undefined,
    "barrier",
  ],
  [
    "physiological noise",
    "bodily states such as hunger, tiredness or illness that make it hard to listen",
    undefined,
    "barrier",
  ],
  [
    "semantic noise",
    "confusion caused by unfamiliar words or meanings, such as technical jargon",
    undefined,
    "barrier",
  ],
  [
    "feedback",
    "the listener's response, spoken or unspoken, that shows how a message was received",
    undefined,
    "communication",
  ],
  [
    "non-verbal communication",
    "communicating through gestures, facial expressions, posture and eye contact",
    undefined,
    "communication",
  ],
];

/** Where each note-taking abbreviation comes from, or how it is used. */
const NOTE_SYMBOL_USES: Readonly<Record<string, string>> = {
  "e.g.": 'it is short for the Latin exempli gratia, as in "fruits, e.g. mangoes and bananas"',
  "i.e.":
    'it is short for the Latin id est and says exactly what is meant, as in "the capital, i.e. Addis Ababa"',
  "etc.": 'it is short for the Latin et cetera, as in "pens, pencils, rulers, etc."',
  "cf.": "it is short for the Latin confer and tells the reader to compare two ideas or sources",
  "N.B.": "it is short for the Latin nota bene and marks something important to remember",
  "∴": 'it introduces a conclusion, as in "heavy rain ∴ match cancelled"',
  "∵": 'it introduces a reason, as in "match cancelled ∵ heavy rain"',
  "≈": 'it shows a value is not exact, as in "π ≈ 3.14"',
  "→": 'it shows a result, as in "heat → expansion"',
  "w/o": 'as in "tea w/o sugar"',
  "↑": 'as in "prices ↑" (prices rise)',
  "↓": 'as in "sales ↓" (sales fall)',
};

const listeningGens: Generator[] = [
  pairGen(
    "note-symbols",
    [
      ["e.g.", "for example"],
      ["i.e.", "that is"],
      ["etc.", "and so on"],
      ["cf.", "compare"],
      ["N.B.", "note well"],
      ["∴", "therefore"],
      ["∵", "because"],
      ["≈", "approximately"],
      ["→", "leads to"],
      ["w/o", "without"],
      ["↑", "increase"],
      ["↓", "decrease"],
    ],
    {
      ask: (symbol) => `In notes, what does "${symbol}" mean?`,
      askReverse: (meaning) => `Which abbreviation or symbol means "${meaning}"?`,
      explain: (symbol, meaning) =>
        NOTE_SYMBOL_USES[symbol]
          ? `"${symbol}" means "${meaning}": ${NOTE_SYMBOL_USES[symbol]}.`
          : `"${symbol}" means "${meaning}".`,
      capitalize: false,
    },
  ),
  groupGen(
    "listening-types",
    {
      "informational listening": [
        "taking notes during a history lecture",
        "following directions to a new office",
      ],
      "critical listening": [
        "judging whether a politician's claims are backed by evidence",
        "deciding whether an advertisement's promises are believable",
      ],
      "empathic listening": [
        "listening to a friend explain why they are upset",
        "a counsellor listening to a worried student",
      ],
      "appreciative listening": [
        "enjoying a krar performance",
        "listening to a radio drama for fun",
      ],
    },
    {
      ask: (label) => `Which situation is mainly ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "listening-barriers",
    {
      "physical noise": [
        "traffic noise outside the lecture hall",
        "a loud generator running nearby",
      ],
      "psychological noise": [
        "worrying about an exam while the teacher talks",
        "disliking the speaker and ignoring what they say",
      ],
      "physiological noise": [
        "feeling hungry and tired during a late class",
        "a headache that makes it hard to focus",
      ],
      "semantic noise": [
        "a lecturer using technical words the students do not know",
        "a speaker using a phrase that means different things to different listeners",
      ],
    },
    {
      ask: (label) => `Which of these is an example of ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "signal-phrases",
    [
      ["the most important point is", "a main idea"],
      ["for instance", "an example"],
      ["on the other hand", "a contrast"],
      ["to sum up", "a conclusion"],
      ["firstly … secondly", "a sequence of points"],
      ["as a result", "an effect"],
    ],
    {
      ask: (phrase) => `In a lecture, what does the phrase "${phrase}" usually signal?`,
      askReverse: (meaning) => `Which phrase usually signals ${meaning}?`,
      explain: (phrase, meaning) => `"${phrase}" signals ${meaning}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "cornell-parts",
    [
      ["the notes column", "the main notes, taken during the lecture"],
      ["the cue column", "key words and questions, added after the lecture"],
      ["the summary area", "a few sentences at the bottom summing up the page"],
      ["the heading", "the course, the topic and the date"],
    ],
    {
      ask: (part) => `In Cornell notes, what goes in ${part}?`,
      askReverse: (content) => `In Cornell notes, where do you write ${content}?`,
      explain: (part, content) => `${cap(part)}: ${content}.`,
      capitalize: true,
    },
  ),
  gen("note-taking-maths", (r) => {
    const minutes = r.pick([40, 45, 50, 60, 90]);
    const rate = r.pick([100, 110, 120, 125, 130, 140, 150]);
    const pct = r.pick([10, 15, 20, 25]);
    const words = minutes * rate;
    const notes = (words * pct) / 100;
    if (!Number.isInteger(notes)) return null;
    return numItem({
      q: `A lecturer speaks for ${minutes} minutes at about ${rate} words per minute. If a student's notes are about ${pct}% as long as the lecture, about how many words of notes is that?`,
      ans: notes,
      unit: "words",
      wrong: [words, words / pct, notes * 10, notes / 2],
      why: `${minutes} × ${rate} = ${n(words)} words spoken; ${pct}% of ${n(words)} = ${n(notes)} words.`,
    });
  }),
];

/* ───────────────────────── ch-5 Vocabulary Building ───────────────────────── */

const vocabFacts: FactRow[] = [
  ["denotation", "the literal, dictionary meaning of a word", undefined, "meaning"],
  [
    "connotation",
    "the feelings or ideas that a word suggests beyond its literal meaning",
    "The warm, safe feeling that the word 'home' carries.",
    "meaning",
  ],
  ["literal language", "words used in their ordinary, exact meaning", undefined, "meaning"],
  [
    "figurative language",
    "words used in a non-literal way to create an effect, as in similes and metaphors",
    undefined,
    "meaning",
  ],
  [
    "a synonym",
    "a word with the same or nearly the same meaning as another",
    "Big and large.",
    "relation",
  ],
  ["an antonym", "a word with the opposite meaning to another", "Hot and cold.", "relation"],
  [
    "a homophone",
    "a word that sounds the same as another but differs in meaning or spelling",
    "Their, there and they're.",
    "relation",
  ],
  [
    "a homograph",
    "a word spelled the same as another but with a different meaning, and sometimes a different sound",
    "'Lead' (to guide) and 'lead' (a metal).",
    "relation",
  ],
  [
    "a prefix",
    "a group of letters added to the beginning of a word to change its meaning",
    "Un- in 'unhappy'.",
    "part",
  ],
  [
    "a suffix",
    "a group of letters added to the end of a word, often changing its word class",
    "-ness in 'kindness'.",
    "part",
  ],
  [
    "a root",
    "the core part of a word that carries its basic meaning",
    "'Graph' in 'photograph'.",
    "part",
  ],
  ["a compound word", "a word made by joining two or more words", "Classroom, notebook.", "part"],
  [
    "a collocation",
    "words that are often used together and sound natural together",
    "'Make a decision' and 'heavy rain'.",
    "usage",
  ],
  [
    "an idiom",
    "an expression whose meaning cannot be worked out from the meanings of its separate words",
    "Saying 'it's raining cats and dogs' to mean that it is raining very heavily.",
    "usage",
  ],
  ["an acronym", "a word formed from the first letters of other words", "UNESCO.", "usage"],
  [
    "jargon",
    "special words used by a particular profession or group that outsiders may not understand",
    undefined,
    "usage",
  ],
  [
    "formal register",
    "careful, polite language used in academic writing and official situations",
    undefined,
    "usage",
  ],
  [
    "slang",
    "very informal words used mainly in speech among particular groups",
    undefined,
    "usage",
  ],
  [
    "a word family",
    "a group of words that share the same root",
    "Act, action, active, activity.",
    "usage",
  ],
];

/** A common word showing each prefix, suffix or root in use, for the explanations. */
const WORD_PART_EXAMPLES: Readonly<Record<string, string>> = {
  "re-": '"rewrite" (write again)',
  "pre-": '"preview" (see before)',
  "post-": '"postwar" (after a war)',
  "mis-": '"misspell" (spell wrongly)',
  "sub-": '"submarine" (under the sea)',
  "inter-": '"international" (between nations)',
  "trans-": '"transport" (carry across)',
  "anti-": '"antiwar" (against war)',
  "co-": '"co-author" (someone who writes a book together with another author)',
  "multi-": '"multilingual" (speaking many languages)',
  "bi-": '"bicycle" (two wheels)',
  "tri-": '"triangle" (three angles)',
  "semi-": '"semicircle" (half a circle)',
  "over-": '"overcook" (cook too much)',
  "ex-": '"ex-president" (a former president)',
  "auto-": '"autobiography" (the story of one\'s own life, written by oneself)',
  "micro-": '"microscope" (an instrument for seeing very small things)',
  "un-": '"unhappy" (not happy)',
  "-less": '"hopeless" (without hope)',
  "-ful": '"joyful" (full of joy)',
  "-able": '"readable" (able to be read)',
  "-ology": '"geology" (the study of the earth)',
  "-er": '"teacher" (a person who teaches)',
  "-ward": '"homeward" (in the direction of home)',
  "-ish": '"reddish" (somewhat red)',
  "-ness": '"kindness" (the quality of being kind)',
  "-ify": '"simplify" (to make simple)',
  "-cide": '"insecticide" (a substance for killing insects)',
  "-phobia": '"arachnophobia" (fear of spiders)',
  bio: '"biology" (the study of life)',
  geo: '"geography" (the study of the earth\'s surface)',
  graph: '"autograph" (a person\'s own handwritten name)',
  chron: '"chronological" (in time order)',
  phon: '"telephone" (sound carried from far away)',
  port: '"portable" (able to be carried)',
  spect: '"spectator" (a person who looks on)',
  dict: '"predict" (say beforehand)',
  aud: '"audible" (able to be heard)',
  hydr: '"dehydrated" (having lost water)',
  therm: '"thermometer" (an instrument that measures heat)',
  photo: '"photosynthesis" (plants making food using light)',
  manu: '"manual" (done by hand)',
  cred: '"credible" (able to be believed)',
  mort: '"mortal" (certain to die)',
  struct: '"construct" (build)',
  rupt: '"interrupt" (break into)',
};
const asIn = (part: string) =>
  WORD_PART_EXAMPLES[part] ? `, as in ${WORD_PART_EXAMPLES[part]}` : "";

/** Each synonym pair in use, for the explanations. */
const SYNONYM_USES: Readonly<Record<string, string>> = {
  abundant: "an abundant harvest is a plentiful one",
  assist: "to assist a teacher is to help them",
  commence: '"the meeting will commence at nine" means it will begin at nine',
  brief: "a brief meeting is a short one",
  conceal: "to conceal a gift is to hide it",
  purchase: "to purchase a ticket is to buy one",
  require: '"the job requires experience" means the job needs experience',
  enormous: "an enormous building is a huge one",
  rapid: "rapid growth is fast growth",
  reside: "to reside in Adama is to live there",
  sufficient: "sufficient time is enough time",
  vanish: '"the sun vanished behind the clouds" means it disappeared',
  diligent: "a diligent student is a hard-working one",
  courageous: "a courageous act is a brave one",
  frequently: '"she frequently visits" means she often visits',
  inquire: "to inquire about a price is to ask about it",
};

const vocabGens: Generator[] = [
  pairGen(
    "prefixes",
    [
      ["re-", "again"],
      ["pre-", "before"],
      ["post-", "after"],
      ["mis-", "wrongly"],
      ["sub-", "under or below"],
      ["inter-", "between"],
      ["trans-", "across"],
      ["anti-", "against"],
      ["co-", "together"],
      ["multi-", "many"],
      ["bi-", "two"],
      ["tri-", "three"],
      ["semi-", "half"],
      ["over-", "too much"],
      ["ex-", "former"],
      ["auto-", "self"],
      ["micro-", "small"],
      ["un-", "not"],
    ],
    {
      ask: (prefix) => `What does the prefix "${prefix}" mean, as in common English words?`,
      askReverse: (meaning) => `Which prefix means "${meaning}"?`,
      explain: (prefix, meaning) => `"${prefix}" means "${meaning}"${asIn(prefix)}.`,
    },
  ),
  pairGen(
    "suffixes",
    [
      ["-less", "without"],
      ["-ful", "full of"],
      ["-able", "able to be"],
      ["-ology", "the study of"],
      ["-er", "a person or thing that does something"],
      ["-ward", "in the direction of"],
      ["-ish", "somewhat or rather"],
      ["-ness", "a state or quality"],
      ["-ify", "to make or become"],
      ["-cide", "killing"],
      ["-phobia", "fear of"],
    ],
    {
      ask: (suffix) => `What does the suffix "${suffix}" usually mean?`,
      askReverse: (meaning) => `Which suffix usually means "${meaning}"?`,
      explain: (suffix, meaning) => `"${suffix}" means "${meaning}"${asIn(suffix)}.`,
    },
  ),
  pairGen(
    "roots",
    [
      ["bio", "life"],
      ["geo", "earth"],
      ["graph", "write"],
      ["chron", "time"],
      ["phon", "sound"],
      ["port", "carry"],
      ["spect", "look"],
      ["dict", "say"],
      ["aud", "hear"],
      ["hydr", "water"],
      ["therm", "heat"],
      ["photo", "light"],
      ["manu", "hand"],
      ["cred", "believe"],
      ["mort", "death"],
      ["struct", "build"],
      ["rupt", "break"],
    ],
    {
      ask: (root) => `What does the root "${root}" mean, as in English words that contain it?`,
      askReverse: (meaning) => `Which root means "${meaning}"?`,
      explain: (root, meaning) => `"${root}" means "${meaning}"${asIn(root)}.`,
    },
  ),
  pairGen(
    "synonyms",
    [
      ["abundant", "plentiful"],
      ["assist", "help"],
      ["commence", "begin"],
      ["brief", "short"],
      ["conceal", "hide"],
      ["purchase", "buy"],
      ["require", "need"],
      ["enormous", "huge"],
      ["rapid", "fast"],
      ["reside", "live"],
      ["sufficient", "enough"],
      ["vanish", "disappear"],
      ["diligent", "hard-working"],
      ["courageous", "brave"],
      ["frequently", "often"],
      ["inquire", "ask"],
    ],
    {
      ask: (word) => `Which word is closest in meaning to "${word}"?`,
      askReverse: (meaning) => `Which word means the same as "${meaning}"?`,
      explain: (word, meaning) =>
        SYNONYM_USES[word]
          ? `"${word}" means "${meaning}": ${SYNONYM_USES[word]}.`
          : `"${word}" means "${meaning}".`,
    },
  ),
  pairGen(
    "antonyms",
    [
      ["increase", "decrease"],
      ["ancient", "modern"],
      ["accept", "reject"],
      ["maximum", "minimum"],
      ["include", "exclude"],
      ["import", "export"],
      ["victory", "defeat"],
      ["temporary", "permanent"],
      ["optimistic", "pessimistic"],
      ["superior", "inferior"],
      ["transparent", "opaque"],
      ["generous", "stingy"],
      ["scarce", "plentiful"],
    ],
    {
      ask: (word) => `Which word is the opposite of "${word}"?`,
      askReverse: (opposite) => `Which word is the opposite of "${opposite}"?`,
      explain: (word, opposite) => `"${word}" and "${opposite}" are opposites.`,
    },
  ),
  blankGen("confused-words", CONFUSED_WORDS),
  groupGen(
    "make-do",
    {
      'goes with "make"': [
        "a decision",
        "a mistake",
        "progress",
        "an effort",
        "a promise",
        "a phone call",
        "a suggestion",
        "noise",
      ],
      'goes with "do"': [
        "homework",
        "research",
        "the dishes",
        "business",
        "your best",
        "a favour",
        "damage",
      ],
    },
    {
      ask: (label) => `Which of these ${label}?`,
      askNot: (label) => `Which of these does NOT go with ${label.replace("goes with ", "")}?`,
      explain: (item, label) => `"${item}" ${label}`,
      explainMembers: (items, label) =>
        `${listJoin(items.map((x) => `"${x}"`))} each ${label.replace("goes", "go")}`,
    },
  ),
  pairGen(
    "idioms",
    [
      ["break the ice", "start a conversation in an awkward situation"],
      ["a piece of cake", "something very easy"],
      ["hit the books", "study hard"],
      ["under the weather", "slightly ill"],
      ["once in a blue moon", "very rarely"],
      ["cost an arm and a leg", "be very expensive"],
      ["let the cat out of the bag", "reveal a secret"],
      ["on cloud nine", "extremely happy"],
      ["the ball is in your court", "it is your turn to decide or act"],
      ["bite the bullet", "face something unpleasant bravely"],
    ],
    {
      ask: (idiom) => `What does the idiom "${idiom}" mean?`,
      askReverse: (meaning) => `Which idiom means "${meaning}"?`,
      explain: (idiom, meaning) => `"${idiom}" means "${meaning}".`,
      capitalize: true,
    },
  ),
  groupGen(
    "connotation",
    {
      "a positive connotation": [
        "slim",
        "thrifty",
        "confident",
        "curious",
        "determined",
        "youthful",
      ],
      "a negative connotation": ["skinny", "stingy", "arrogant", "nosy", "stubborn", "childish"],
    },
    {
      ask: (label) => `Which word has ${label}?`,
      askNot: (label) => `Which word does NOT have ${label}?`,
      explain: (item, label) => `"${item}" has ${label}`,
      explainMembers: (items, label) =>
        `${listJoin(items.map((x) => `"${x}"`))} each have ${label}`,
    },
  ),
  pairGen(
    "word-forms",
    [
      ["decide", "decision"],
      ["explain", "explanation"],
      ["succeed", "success"],
      ["develop", "development"],
      ["describe", "description"],
      ["choose", "choice"],
      ["grow", "growth"],
      ["behave", "behaviour"],
      ["refuse", "refusal"],
      ["arrive", "arrival"],
      ["believe", "belief"],
      ["analyse", "analysis"],
    ],
    {
      ask: (verb) => `What is the noun form of the verb "${verb}"?`,
      askReverse: (noun) => `"${noun}" is the noun form of which verb?`,
      explain: (verb, noun) => `The noun form of "${verb}" is "${noun}".`,
    },
  ),
];

const spec: CourseSpec = {
  "ch-1": { facts: readingFacts, gens: readingGens, genShare: 0.4 },
  "ch-2": { facts: writingFacts, gens: writingGens, genShare: 0.35 },
  "ch-3": { facts: grammarFacts, gens: grammarGens, genShare: 0.7 },
  "ch-4": { facts: listeningFacts, gens: listeningGens, genShare: 0.4 },
  "ch-5": { facts: vocabFacts, gens: vocabGens, genShare: 0.75 },
};

export default spec;
