/**
 * General Psychology — introduction, research methods, biological bases of behaviour, sensation
 * and perception, learning and memory, motivation and emotion, development and social psychology.
 *
 * Every score, sample, study result and measurement in a calculation is invented ("Suppose…",
 * "In a hypothetical study…") and never presented as a real finding. Classic studies are
 * described only by their well-established results.
 */

import { cap, fixed, listJoin, num, sup } from "../format";
import { definer, gen, groupGen, labelGen, numItem, pairGen, textItem } from "../helpers";
import type { Rng } from "../rng";
import type { CourseSpec, FactRow, GenItem, Generator } from "../types";

const n = (x: number) => num(x);
const f1 = (x: number) => fixed(x, 1);
const f2 = (x: number) => fixed(x, 2);
const pct1 = (x: number) => `${fixed(x, 1)}%`;

/**
 * What each classification label means, added to the explanations of "which X is this?" items
 * so they say why, not only name the answer. Labels that are also key facts of a chapter take
 * their meaning from the facts instead (see meaningOf).
 */
const LABEL_MEANINGS: Readonly<Record<string, string>> = {
  "the behavioural perspective":
    "it explains behaviour by what has been learned through rewards, punishments and associations",
  "the biological perspective":
    "it explains behaviour through the brain, nervous system, hormones and genes",
  "the cognitive perspective":
    "it explains behaviour through mental processes such as thinking, memory, attention and problem solving",
  "the evolutionary perspective":
    "it explains behaviour as traits that helped our ancestors survive and reproduce",
  "the humanistic perspective":
    "it stresses free will, personal growth and each person's drive to reach their potential",
  "the psychodynamic perspective":
    "it explains behaviour through unconscious motives and conflicts, often rooted in childhood",
  "the sociocultural perspective":
    "it explains behaviour through the influence of other people, social groups and culture",
  description: "observing and recording what behaviour occurs",
  explanation: "finding out why a behaviour occurs",
  prediction: "forecasting when or how a behaviour will occur",
  "control (changing behaviour)": "using what is known to change or improve behaviour",
  "clinical psychology": "the field that assesses and treats mental disorders",
  "counselling psychology":
    "the field that helps people cope with everyday problems and life changes",
  "developmental psychology":
    "the field that studies how people change physically, mentally and socially across the lifespan",
  "educational psychology":
    "the field that studies how people learn and how teaching can be improved",
  "forensic psychology":
    "the field that applies psychology to the law, the courts and criminal justice",
  "health psychology":
    "the field that studies how psychological factors affect physical health and illness",
  "industrial-organisational psychology":
    "the field that applies psychology to the workplace, such as hiring, training and motivation",
  "social psychology":
    "the field that studies how people think about, influence and relate to one another",
  "a curvilinear relationship":
    "the two variables are related, but not along a straight line (one rises and then falls as the other increases, for example)",
  "a negative correlation": "as one variable increases, the other tends to decrease",
  "a positive correlation": "as one variable increases, the other tends to increase too",
  "no correlation": "the two variables show no consistent relationship",
  closure: "we fill in gaps and see a complete figure",
  connectedness: "items that are linked to each other are seen as one unit",
  continuity: "we see smooth, continuous lines and patterns rather than broken ones",
  "figure–ground": "we see a figure that stands out from its background",
  proximity: "items that are close together are seen as a group",
  similarity: "items that look alike are seen as a group",
  "colour constancy": "a familiar object's colour is seen as the same under different lighting",
  "lightness (brightness) constancy":
    "an object is seen as equally light or dark even when the light falling on it changes",
  "shape constancy":
    "an object's shape is seen as the same even when it is viewed from different angles",
  "size constancy": "an object is seen as the same size whether it is near or far away",
  "a fixed-interval schedule":
    "reinforcement comes for the first response after a set amount of time has passed",
  "a fixed-ratio schedule": "reinforcement comes after a set number of responses",
  "a variable-interval schedule":
    "reinforcement comes for the first response after an unpredictable amount of time",
  "a variable-ratio schedule": "reinforcement comes after an unpredictable number of responses",
  "physiological needs": "the most basic needs, such as food, water, sleep and warmth",
  "safety needs": "the need for security, stability and freedom from danger",
  "belongingness and love needs": "the need for friendship, love and acceptance by others",
  "esteem needs": "the need for self-respect, achievement and recognition from others",
  "self-actualisation": "the need to reach one's full potential, at the top of Maslow's hierarchy",
  denial: "refusing to accept a painful reality",
  displacement: "redirecting a feeling such as anger onto a safer target than its real source",
  projection: "seeing one's own unacceptable feelings or traits in other people",
  rationalisation:
    "giving a reasonable-sounding excuse that hides the real reason for one's behaviour",
  "reaction formation": "acting in the opposite way to one's unacceptable feelings",
  regression: "falling back to behaviour typical of an earlier stage of development",
  repression: "pushing painful thoughts or memories out of conscious awareness",
  sublimation: "channelling unacceptable impulses into socially acceptable activities",
  "the sensorimotor stage":
    "from birth to about 2 years, infants learn through their senses and actions and come to understand object permanence",
  "the preoperational stage":
    "from about 2 to 7 years, children use language and symbols but think egocentrically and do not yet understand conservation",
  "the concrete operational stage":
    "from about 7 to 11 years, children think logically about concrete things and understand conservation",
  "the formal operational stage":
    "from about 12 years, people can reason abstractly and test hypotheses",
  "trust versus mistrust": "in infancy, learning whether the world and caregivers can be relied on",
  "autonomy versus shame and doubt": "in toddlerhood, learning to do things for oneself",
  "initiative versus guilt": "in the preschool years, learning to start activities and make plans",
  "industry versus inferiority":
    "in the primary-school years, learning to feel competent through work and achievement",
  "identity versus role confusion": "in adolescence, forming a clear sense of who one is",
  "intimacy versus isolation": "in young adulthood, forming close, loving relationships",
  "generativity versus stagnation":
    "in middle adulthood, contributing to the next generation through work, family or community",
  "integrity versus despair":
    "in late adulthood, looking back on life with a sense of fulfilment rather than regret",
  "stage 1 (obedience and punishment)":
    "right and wrong are judged by whether an action is punished",
  "stage 2 (self-interest)":
    "right is whatever serves one's own needs, sometimes through a fair exchange",
  "stage 3 (good boy–good girl)":
    "right is what wins other people's approval and keeps good relationships",
  "stage 4 (law and order)": "right is obeying the law and doing one's duty to keep social order",
  "stage 5 (social contract)":
    "laws are agreements that should be changed when they fail to protect people's rights and welfare",
  "stage 6 (universal ethical principles)":
    "right is acting on self-chosen principles of justice and human dignity, even against the law",
  "authoritarian parenting": "strict rules and demands with little warmth or explanation",
  "authoritative parenting":
    "clear, firm rules combined with warmth, explanation and responsiveness",
  "neglectful (uninvolved) parenting": "few demands and little warmth or attention",
  "permissive parenting": "much warmth but few rules or demands",
  "secure attachment":
    "the child is upset when the caregiver leaves, is comforted on their return, and uses them as a safe base for exploring",
  "insecure-avoidant attachment":
    "the child shows little distress when the caregiver leaves and avoids them on their return",
  "insecure-resistant (ambivalent) attachment":
    "the child is very upset when the caregiver leaves and both seeks and resists comfort on their return",
  "disorganised attachment":
    "the child shows confused or contradictory behaviour towards the caregiver",
  "the door-in-the-face technique":
    "a large request that will be refused comes first, so a smaller one seems reasonable by comparison",
  "the foot-in-the-door technique":
    "agreeing to a small request first makes a person more likely to agree to a larger one",
  "the low-ball technique":
    "an attractive offer is agreed to, and extra costs are added once the person has committed",
  "the that's-not-all technique":
    "extra benefits are added, or the price is lowered, before the person has decided",
};

let factMeanings: Map<string, string> | null = null;

/** What a classification label means: LABEL_MEANINGS, or the course's own key facts. */
function meaningOf(label: string): string | undefined {
  const key = label.toLowerCase();
  if (LABEL_MEANINGS[key]) return LABEL_MEANINGS[key];
  // Built on first use, after the module (and `spec` below) has loaded.
  factMeanings ??= new Map(
    Object.values(spec).flatMap((chapter) =>
      (chapter.facts ?? []).map((f) => [f[0].toLowerCase(), f[1]] as const),
    ),
  );
  return factMeanings.get(key);
}

/** "=" when x is exact at this many decimals, otherwise "≈". */
function eq(x: number, decimals: number): string {
  const scaled = x * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-9 ? "=" : "≈";
}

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

/** `count` distinct integers between `low` and `high` inclusive. */
function distinctInts(r: Rng, count: number, low: number, high: number): number[] {
  const all: number[] = [];
  for (let x = low; x <= high; x++) all.push(x);
  return r.sample(all, count);
}

/** A percentage answer whose distractors all stay strictly between 0% and 100%. */
function pctItem(
  q: string,
  ans: number,
  wrong: readonly number[],
  why: string,
  topics?: readonly string[],
): GenItem {
  const extras = [100 - ans, ans * 0.5, ans * 1.5, ans * 0.75, ans + 10, ans - 10, ans * 1.25];
  const options = [...wrong, ...extras].filter((x) => x > 0 && x < 100).map(pct1);
  return textItem(q, pct1(ans), options, why, topics);
}

// ─── ch-1 Introduction to Psychology ────────────────────────────────────────────────────────

const introFacts: FactRow[] = [
  [
    "structuralism",
    "the early school that used introspection to break conscious experience down into its basic elements",
    undefined,
    "school",
  ],
  [
    "functionalism",
    "the early school that studied how mental processes help people adapt to their environment and survive",
    undefined,
    "school",
  ],
  [
    "Gestalt psychology",
    "the school holding that we perceive organised wholes, which are more than the sum of their parts",
    undefined,
    "school",
  ],
  [
    "behaviourism",
    "the school holding that psychology should study only observable behaviour, not inner mental processes",
    undefined,
    "school",
  ],
  [
    "psychoanalysis",
    "Freud's approach, which explains behaviour by unconscious motives and conflicts rooted in childhood",
    undefined,
    "school",
  ],
  [
    "humanistic psychology",
    "the approach that stresses free will, personal growth and the drive to fulfil one's potential",
    undefined,
    "school",
  ],
  [
    "cognitive psychology",
    "the study of mental processes such as attention, memory, thinking and language",
    undefined,
    "school",
  ],
  [
    "Wilhelm Wundt",
    "the German scientist who opened the first psychology laboratory, in Leipzig in 1879",
    undefined,
    "person",
  ],
  [
    "William James",
    "the American who wrote The Principles of Psychology (1890) and led the functionalist school",
    undefined,
    "person",
  ],
  [
    "Sigmund Freud",
    "the Austrian physician who founded psychoanalysis and stressed the role of the unconscious mind",
    undefined,
    "person",
  ],
  [
    "John B. Watson",
    "the American who founded behaviourism and argued that psychology should study only observable behaviour",
    undefined,
    "person",
  ],
  [
    "B. F. Skinner",
    "the American behaviourist who studied how consequences shape behaviour through operant conditioning",
    undefined,
    "person",
  ],
  [
    "Abraham Maslow",
    "the humanistic psychologist who proposed a hierarchy of needs topped by self-actualisation",
    undefined,
    "person",
  ],
  [
    "Carl Rogers",
    "the humanistic psychologist who developed client-centred therapy, built on unconditional positive regard",
    undefined,
    "person",
  ],
  [
    "Max Wertheimer",
    "the German psychologist who helped found Gestalt psychology through his studies of apparent motion",
    undefined,
    "person",
  ],
  [
    "Edward Titchener",
    "the English-born psychologist who brought structuralism to the United States, at Cornell University",
    undefined,
    "person",
  ],
  [
    "Mary Whiton Calkins",
    "the first woman to become president of the American Psychological Association, in 1905",
    undefined,
    "person",
  ],
  [
    "John Locke",
    "the English philosopher who described the mind at birth as a 'blank slate' written on by experience",
    undefined,
    "person",
  ],
  [
    "Charles Darwin",
    "the naturalist whose theory of natural selection inspired functionalism and evolutionary psychology",
    undefined,
    "person",
  ],
  [
    "Ulric Neisser",
    "the psychologist whose 1967 book Cognitive Psychology gave the cognitive approach its name",
    undefined,
    "person",
  ],
  [
    "introspection",
    "the method of looking inward and reporting one's own sensations, thoughts and feelings",
    undefined,
    "concept",
  ],
  [
    "the nature–nurture issue",
    "the long debate about how much genes and how much experience contribute to our traits and behaviour",
    undefined,
    "concept",
  ],
  [
    "the biopsychosocial approach",
    "explaining behaviour by combining biological, psychological and social-cultural influences",
    undefined,
    "concept",
  ],
  [
    "empiricism",
    "the view that knowledge comes from experience and that science should rely on observation and experiment",
    undefined,
    "concept",
  ],
  [
    "critical thinking",
    "thinking that does not blindly accept claims but examines assumptions, weighs evidence and assesses conclusions",
    undefined,
    "concept",
  ],
  [
    "behaviour",
    "anything an organism does that can be observed and recorded",
    undefined,
    "concept",
  ],
  [
    "mental processes",
    "the internal experiences, such as thoughts, dreams and feelings, that cannot be observed directly",
    undefined,
    "concept",
  ],
  [
    "basic research",
    "pure science that aims to increase knowledge, without a practical goal in mind",
    undefined,
    "concept",
  ],
  [
    "applied research",
    "scientific study that aims to solve practical problems",
    undefined,
    "concept",
  ],
  [
    "the eclectic approach",
    "drawing on ideas and methods from several perspectives rather than relying on one",
    undefined,
    "concept",
  ],
  [
    "a psychiatrist",
    "a medical doctor who specialises in mental disorders and can prescribe medication",
    undefined,
    "profession",
  ],
  [
    "a clinical psychologist",
    "a psychologist trained to assess and treat people with psychological disorders, mainly through psychotherapy",
    undefined,
    "profession",
  ],
  [
    "a counselling psychologist",
    "a psychologist who helps people cope with everyday challenges in study, work and relationships",
    undefined,
    "profession",
  ],
  [
    "a school psychologist",
    "a psychologist who works with pupils, parents and teachers to assess and support children's learning and behaviour",
    undefined,
    "profession",
  ],
];

const PERSPECTIVES: Readonly<Record<string, readonly string[]>> = {
  "the biological perspective": [
    "Explaining a student's exam anxiety by stress hormones and activity in the amygdala.",
    "Explaining depression by an imbalance of neurotransmitters such as serotonin.",
    "Explaining why some people need more sleep than others by differences in their genes.",
  ],
  "the behavioural perspective": [
    "Explaining a child's tantrums as behaviour that continues because it has been rewarded with attention.",
    "Explaining a fear of dogs as a response learned after being bitten.",
    "Explaining why a student studies harder after being praised for good marks.",
  ],
  "the cognitive perspective": [
    "Explaining depression as the result of negative, distorted patterns of thinking.",
    "Explaining poor exam performance by the way a student encodes and retrieves information.",
    "Explaining why two witnesses remember the same accident differently by how each attended to and interpreted it.",
  ],
  "the psychodynamic perspective": [
    "Explaining a fear of commitment by unresolved childhood conflicts outside conscious awareness.",
    "Explaining a slip of the tongue as a sign of a hidden, unconscious wish.",
    "Explaining a man's constant arguments with his boss as anger at his father that he has never faced.",
  ],
  "the humanistic perspective": [
    "Explaining a person's life choices as attempts to grow and reach their full potential.",
    "Explaining a student's improvement by the warm acceptance and respect shown by a counsellor.",
    "Explaining a student's choice to study art instead of medicine as following her own sense of who she wants to become.",
  ],
  "the sociocultural perspective": [
    "Explaining eating habits by the norms and values of one's culture and community.",
    "Explaining differences in how people show grief by the customs of their society.",
    "Explaining how young people greet their elders by the traditions of the community they grew up in.",
  ],
  "the evolutionary perspective": [
    "Explaining a common fear of snakes as a trait that helped our ancestors survive.",
    "Explaining parents' strong care for their children as behaviour favoured by natural selection.",
    "Explaining how quickly people notice angry faces as a skill that helped our ancestors avoid danger.",
  ],
};

const GOALS: Readonly<Record<string, readonly string[]>> = {
  description: [
    "Recording how many hours a week first-year students spend on social media.",
    "Counting how often children in a playground share their toys.",
    "Surveying how many hours of sleep first-year students get each night.",
  ],
  explanation: [
    "Testing whether lack of sleep causes poorer memory.",
    "Finding out why some students procrastinate more than others.",
    "Investigating why people forget names more easily than faces.",
  ],
  prediction: [
    "Using entrance test scores to estimate which students are likely to need extra tutoring.",
    "Using a stress questionnaire to forecast which employees may soon quit.",
    "Using a child's reading level at age 6 to estimate how well she will do in secondary school.",
  ],
  "control (changing behaviour)": [
    "Designing a programme that helps students reduce exam anxiety.",
    "Using rewards to help a child learn to brush his teeth every night.",
    "Using therapy to help a person overcome a fear of flying.",
  ],
};

const SUBFIELDS: Readonly<Record<string, readonly string[]>> = {
  "developmental psychology": [
    "A psychologist studies how children's language develops from infancy to adolescence.",
    "A psychologist studies how memory changes from early adulthood into old age.",
  ],
  "industrial-organisational psychology": [
    "A psychologist helps a company select employees and improve morale at work.",
    "A psychologist designs a training programme to help factory teams work together more effectively.",
  ],
  "forensic psychology": [
    "A psychologist assesses whether a defendant understands the charges well enough to stand trial.",
    "A psychologist advises a court on how reliable a child witness's testimony is likely to be.",
  ],
  "clinical psychology": [
    "A psychologist diagnoses and treats people with severe depression and anxiety disorders.",
    "A psychologist assesses and treats a patient with schizophrenia in a hospital.",
  ],
  "counselling psychology": [
    "A psychologist helps a student choose a career and adjust to university life.",
    "A psychologist helps a couple improve how they communicate during everyday disagreements.",
  ],
  "educational psychology": [
    "A psychologist designs teaching methods that help pupils learn and remember better.",
    "A psychologist studies how class size affects how much pupils learn.",
  ],
  "social psychology": [
    "A psychologist studies how the presence of other people changes how individuals behave.",
    "A psychologist studies why people often agree with a group rather than stand alone.",
  ],
  "health psychology": [
    "A psychologist helps patients with diabetes stick to their treatment and cope with long-term illness.",
    "A psychologist designs a campaign to help people stop smoking.",
  ],
};

/** Questions each school would have cared most about. */
const SCHOOL_QUESTIONS: Readonly<Record<string, readonly string[]>> = {
  structuralism: [
    "What are the basic elements, such as sensations and feelings, that make up conscious experience?",
    "Which simple sensations combine to make up the experience of tasting a lemon?",
  ],
  functionalism: [
    "How does the ability to remember help people adapt to their environment?",
    "What purpose does consciousness serve in helping us survive?",
  ],
  "Gestalt psychology": [
    "Why do we hear a melody as a whole tune rather than as a string of separate notes?",
    "Why does a whole pattern look different from the sum of its separate parts?",
  ],
  behaviourism: [
    "How do rewards and punishments change what a child does?",
    "Which observable responses does a particular stimulus produce?",
  ],
  psychoanalysis: [
    "What hidden childhood conflicts might lie behind a patient's anxiety?",
    "What unconscious wishes might a person's dreams reveal?",
  ],
  "humanistic psychology": [
    "How can people grow and reach their full potential?",
    "How does unconditional acceptance from others help a person develop?",
  ],
  "cognitive psychology": [
    "How do people store and retrieve information in memory?",
    "How do people solve problems and make decisions?",
  ],
};

const SCHOOL_FIGURES: ReadonlyArray<readonly [string, string]> = [
  ["structuralism", "Wilhelm Wundt and Edward Titchener"],
  ["functionalism", "William James"],
  ["Gestalt psychology", "Max Wertheimer"],
  ["behaviourism", "John B. Watson"],
  ["psychoanalysis", "Sigmund Freud"],
  ["humanistic psychology", "Abraham Maslow and Carl Rogers"],
];

const introDef = definer(introFacts);

const HISTORY_ITEMS: readonly FixedItem[] = [
  [
    "In which year did Wilhelm Wundt open the first psychology laboratory, in Leipzig?",
    "1879",
    ["1859", "1890", "1913"],
    "Wundt's Leipzig laboratory, opened in 1879, is usually taken as the birth of psychology as a separate science.",
  ],
  [
    "Which book did William James publish in 1890?",
    "The Principles of Psychology",
    ["The Interpretation of Dreams", "On the Origin of Species", "Walden Two"],
    "William James's The Principles of Psychology (1890) became a founding textbook of the field.",
  ],
  [
    "Who was the first woman to serve as president of the American Psychological Association?",
    "Mary Whiton Calkins",
    ["Margaret Floy Washburn", "Mary Ainsworth", "Karen Horney"],
    "Mary Whiton Calkins became APA president in 1905; Margaret Floy Washburn was the second woman to hold the post.",
  ],
  [
    "Who was the first woman to be awarded a PhD in psychology, in 1894?",
    "Margaret Floy Washburn",
    ["Mary Whiton Calkins", "Anna Freud", "Mary Ainsworth"],
    "Margaret Floy Washburn earned her PhD in 1894. Mary Whiton Calkins completed the requirements at Harvard but was refused the degree because she was a woman.",
  ],
  [
    "Freud's The Interpretation of Dreams was published around which year?",
    "1900",
    ["1850", "1879", "1950"],
    "The Interpretation of Dreams appeared at the very end of 1899, dated 1900.",
  ],
  [
    "Watson's 1913 article 'Psychology as the Behaviorist Views It' launched which school?",
    "Behaviourism",
    ["Structuralism", "Gestalt psychology", "Humanistic psychology"],
    "Watson's 1913 article called for psychology to study only observable behaviour, launching behaviourism.",
  ],
  [
    "The word 'psychology' comes from Greek words meaning what?",
    "The study of the mind (psyche, 'soul' or 'mind', and logos, 'study')",
    ["The study of behaviour only", "The treatment of illness", "The measurement of the brain"],
    "Psyche means soul or mind and logos means study or word.",
  ],
  [
    "Which definition of psychology is most widely used today?",
    "The science of behaviour and mental processes",
    ["The study of the soul", "The treatment of mental illness", "The study of the nervous system"],
    "Modern psychology is defined as the scientific study of behaviour and mental processes.",
  ],
];

const introGens: Generator[] = [
  labelGen("perspectives", PERSPECTIVES, {
    ask: (example) => `Which perspective in psychology does this explanation reflect? ${example}`,
    define: meaningOf,
    explain: (_example, label) => `This reflects ${label}`,
    capitalize: true,
  }),
  labelGen("goals", GOALS, {
    ask: (example) => `Which goal of psychology does this activity mainly serve? ${example}`,
    define: meaningOf,
    explain: (_example, label) => `This mainly serves the goal of ${label}`,
    capitalize: true,
  }),
  labelGen("subfields", SUBFIELDS, {
    ask: (example) => `Which field of psychology does this work belong to? ${example}`,
    define: meaningOf,
    explain: (_example, label) => `This is ${label}`,
    capitalize: true,
  }),
  groupGen(
    "overt-covert",
    {
      "an overt (observable) behaviour": [
        "running to catch a bus",
        "writing an essay",
        "smiling at a friend",
        "raising a hand in class",
        "nodding in agreement",
        "crying at a sad film",
      ],
      "a covert mental process": [
        "silently planning tomorrow's schedule",
        "remembering a childhood holiday",
        "dreaming while asleep",
        "feeling worried about an exam",
        "imagining a holiday at the beach",
        "solving a maths problem in one's head",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      askNot: (label) => `Which of these is NOT ${label}?`,
      capitalize: true,
    },
  ),
  labelGen("school-questions", SCHOOL_QUESTIONS, {
    ask: (question) =>
      `Which school of psychology would have been most interested in this question? "${question}"`,
    explain: (_question, school) => `This question fits ${school}${introDef(school)}`,
    capitalize: true,
  }),
  pairGen("school-figures", SCHOOL_FIGURES, {
    ask: (school) => `Who is most closely linked with ${school}?`,
    askReverse: (people) => `Which school of psychology is most closely linked with ${people}?`,
    explain: (school, people) => `${cap(school)}: ${people}.`,
    capitalize: true,
  }),
  groupGen(
    "biopsychosocial",
    {
      "a biological influence": [
        "the genes a person inherits from their parents",
        "a person's hormone levels",
        "an injury to the brain",
        "the effects of a drug on the nervous system",
      ],
      "a psychological influence": [
        "fears learned from past experiences",
        "a person's beliefs about their own abilities",
        "the way a person interprets events",
        "memories of earlier successes and failures",
      ],
      "a social-cultural influence": [
        "the cultural norms of a person's community",
        "the expectations of family and friends",
        "pressure from classmates to fit in",
        "the messages a person sees in the media",
      ],
    },
    {
      ask: (label) => `In the biopsychosocial approach, which of these is ${label} on behaviour?`,
      askNot: (label) =>
        `In the biopsychosocial approach, which of these is NOT ${label} on behaviour?`,
      capitalize: true,
    },
  ),
  groupGen(
    "basic-applied",
    {
      "basic research": [
        "studying how memory works in general",
        "investigating how neurons communicate with each other",
        "testing how people divide their attention between two tasks",
        "finding out how infants come to recognise faces",
      ],
      "applied research": [
        "designing a programme to reduce bullying in schools",
        "redesigning a cockpit so that pilots make fewer errors",
        "helping a company choose better employees",
        "testing which therapy best reduces a fear of flying",
      ],
    },
    {
      ask: (label) => `Which of these is an example of ${label}?`,
      askNot: (label) => `Which of these is NOT an example of ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
      explainMembers: (items, label) => `${listJoin(items)} are each ${label}`,
      capitalize: true,
    },
  ),
  listGen("history", HISTORY_ITEMS),
];

// ─── ch-2 Research Methods ──────────────────────────────────────────────────────────────────

const methodFacts: FactRow[] = [
  [
    "naturalistic observation",
    "watching and recording behaviour in its natural setting without interfering",
    "A researcher sits at the edge of a school playground and records how children play, without speaking to them.",
    "method",
  ],
  [
    "a case study",
    "an in-depth investigation of one person or a small group",
    "A psychologist studies one patient with a rare brain injury in great depth, using interviews, tests and medical records.",
    "method",
  ],
  [
    "a survey",
    "asking a large group of people questions about their attitudes, opinions or behaviour",
    "Researchers ask 2,000 students to complete a questionnaire about their sleep habits.",
    "method",
  ],
  [
    "a correlational study",
    "measuring two or more variables to see how strongly they are related, without manipulating either",
    "Using sleep-tracker data and school records, a researcher checks whether students who sleep more tend to get higher grades.",
    "method",
  ],
  [
    "an experiment",
    "manipulating one variable while controlling others to see its effect on another variable",
    "Participants are randomly given caffeine or a placebo, and their reaction times are compared.",
    "method",
  ],
  [
    "a longitudinal study",
    "following the same people over a long period and measuring them repeatedly",
    "Researchers test the memory of the same group of children every two years from age 5 to 15.",
    "method",
  ],
  [
    "a cross-sectional study",
    "comparing people of different ages at one point in time",
    "Researchers test the memory of separate groups of 5-, 10- and 15-year-olds in the same month.",
    "method",
  ],
  [
    "the independent variable",
    "the factor that the experimenter deliberately manipulates",
    undefined,
    "variable",
  ],
  [
    "the dependent variable",
    "the outcome that is measured to see whether it changes when the manipulated factor changes",
    undefined,
    "variable",
  ],
  [
    "a confounding variable",
    "an uncontrolled factor, other than the one being tested, that could explain the results",
    undefined,
    "variable",
  ],
  [
    "an operational definition",
    "a precise statement of the procedures used to measure or produce a variable",
    undefined,
    "variable",
  ],
  [
    "the control group",
    "the participants who do not receive the treatment being tested, used for comparison",
    undefined,
    "variable",
  ],
  [
    "the experimental group",
    "the participants who receive the treatment being tested",
    undefined,
    "variable",
  ],
  [
    "random assignment",
    "placing participants into groups by chance, so that the groups are alike at the start",
    undefined,
    "variable",
  ],
  [
    "a placebo",
    "an inactive substance or fake treatment given in place of the real one",
    undefined,
    "variable",
  ],
  [
    "the population",
    "the whole group that a researcher wants to draw conclusions about",
    undefined,
    "sampling",
  ],
  [
    "a simple random sample",
    "a sample chosen so that every member of the population has an equal chance of being selected",
    undefined,
    "sampling",
  ],
  [
    "a stratified sample",
    "a sample built by dividing the population into subgroups, such as by sex or region, and choosing from each in proportion to its size",
    undefined,
    "sampling",
  ],
  [
    "a convenience sample",
    "a sample made up of people who are easy to reach, such as the researcher's own classmates",
    undefined,
    "sampling",
  ],
  [
    "informed consent",
    "agreeing to take part in a study after being told what it involves and what its risks are",
    undefined,
    "ethics",
  ],
  [
    "debriefing",
    "explaining the true purpose of a study to participants after it ends, especially if they were deceived",
    undefined,
    "ethics",
  ],
  [
    "confidentiality",
    "keeping participants' personal information and individual results private",
    undefined,
    "ethics",
  ],
  [
    "the right to withdraw",
    "participants' freedom to leave a study at any time without penalty",
    undefined,
    "ethics",
  ],
  [
    "reliability",
    "the consistency of a measure: it gives similar results each time it is used",
    undefined,
    "quality",
  ],
  [
    "validity",
    "the extent to which a test measures what it is supposed to measure",
    undefined,
    "quality",
  ],
  [
    "the placebo effect",
    "improvement caused only by participants' expectations, not by the treatment itself",
    undefined,
    "quality",
  ],
  [
    "experimenter bias",
    "the influence of a researcher's expectations on the results of a study",
    undefined,
    "quality",
  ],
  [
    "a double-blind procedure",
    "a design in which neither the participants nor the staff collecting the data know who is in which group",
    undefined,
    "quality",
  ],
  [
    "replication",
    "repeating a study, often with different participants, to see whether the findings hold",
    undefined,
    "quality",
  ],
];

type Study = {
  setup: string;
  iv: string;
  dv: string;
  /** Two factors deliberately kept the same for everyone. */
  held: readonly [string, string];
};

const STUDIES: readonly Study[] = [
  {
    setup:
      "A researcher randomly gives half of a group of students coffee with caffeine and the other half decaffeinated coffee that tastes the same, then measures how quickly each student presses a button when a light flashes.",
    iv: "whether the coffee contained caffeine",
    dv: "how quickly the students pressed the button",
    held: ["the brightness of the light", "the size of the cup"],
  },
  {
    setup:
      "Students are randomly assigned to sleep either 4 hours or 8 hours, and the next morning all of them take the same memory test.",
    iv: "the number of hours the students slept",
    dv: "the students' scores on the memory test",
    held: ["the memory test used", "the time the test was taken"],
  },
  {
    setup:
      "A teacher has one class study with music playing and another, matched class study in silence, then compares their scores on the same quiz.",
    iv: "whether music was played during study",
    dv: "the quiz scores",
    held: ["the quiz questions", "the time allowed for studying"],
  },
  {
    setup:
      "Participants watch either a violent or a non-violent film clip, and are then observed for aggressive behaviour while playing a game.",
    iv: "the type of film clip watched",
    dv: "the amount of aggressive behaviour during the game",
    held: ["the length of the clips", "the game played afterwards"],
  },
  {
    setup:
      "Researchers give one group of patients a new pain drug and another group a sugar pill, then ask both groups to rate their pain on a 10-point scale.",
    iv: "whether the patients received the drug or the sugar pill",
    dv: "the patients' pain ratings",
    held: ["the rating scale used", "the time of day the pills were given"],
  },
  {
    setup:
      "Children are praised either for their effort or for their intelligence, and then the number of difficult puzzles each child chooses to try is counted.",
    iv: "the type of praise given",
    dv: "the number of difficult puzzles chosen",
    held: ["the set of puzzles available", "the person giving the praise"],
  },
  {
    setup:
      "Participants learn a list of words either in one 60-minute session or in three 20-minute sessions, and their recall is tested a week later.",
    iv: "how the study time was spaced",
    dv: "the number of words recalled a week later",
    held: ["the list of words", "the total study time"],
  },
  {
    setup:
      "Shoppers are offered free samples by an assistant who either smiles or keeps a neutral face, and the number of samples taken is recorded.",
    iv: "whether the assistant smiled",
    dv: "the number of samples taken",
    held: ["the type of sample offered", "the location of the stand"],
  },
  {
    setup:
      "Participants complete the same test in a room heated to 20 °C, 27 °C or 34 °C, and the number of errors they make is counted.",
    iv: "the room temperature",
    dv: "the number of errors made",
    held: ["the test given", "the lighting in the room"],
  },
  {
    setup:
      "Drivers in a simulator either talk on a hands-free phone or drive in silence, and the time they take to brake for a sudden hazard is measured.",
    iv: "whether the driver was talking on the phone",
    dv: "the time taken to brake",
    held: ["the hazard shown", "the simulator used"],
  },
];

const CORRELATION_TYPES: Readonly<Record<string, readonly string[]>> = {
  "a positive correlation": [
    "The more hours students study, the higher their exam scores tend to be.",
    "Taller people tend to weigh more.",
  ],
  "a negative correlation": [
    "The more hours students spend on their phones at night, the lower their grades tend to be.",
    "As the number of absences rises, test scores tend to fall.",
  ],
  "no correlation": [
    "Shoe size tells us nothing about how well people solve puzzles.",
    "Students' birth months are unrelated to their exam results.",
  ],
  "a curvilinear relationship": [
    "Performance improves as arousal rises up to a moderate level and then gets worse as arousal keeps rising.",
    "Reaction speed improves with a little caffeine but worsens with a lot.",
  ],
};

const RESEARCH_ITEMS: readonly FixedItem[] = [
  [
    "A researcher finds that ice-cream sales and drowning deaths rise and fall together. What is the best conclusion?",
    "The two are correlated, perhaps because both rise in hot weather",
    [
      "Eating ice cream causes drowning",
      "Drowning makes people buy ice cream",
      "The two are not related",
    ],
    "Correlation does not show cause: a third variable, hot weather, increases both swimming and ice-cream sales.",
  ],
  [
    "Why can't a correlational study prove cause and effect?",
    "A third variable might cause both, and the direction of influence is unknown",
    [
      "Correlations can only be negative",
      "Correlational studies never use numbers",
      "The variables are always manipulated by the researcher",
    ],
    "In a correlational study nothing is manipulated, so a third variable or reverse causation can't be ruled out.",
  ],
  [
    "Which measure of central tendency is most affected by a few extreme scores?",
    "The mean",
    ["The median", "The mode", "None of them is affected"],
    "The mean uses every score's value, so extreme scores pull it towards them; the median and mode are much less affected.",
  ],
  [
    "What is a hypothesis?",
    "A testable prediction, often derived from a theory",
    [
      "A proven fact that needs no testing",
      "A summary of a study's results",
      "A list of the participants in a study",
    ],
    "A hypothesis is a testable prediction; research then supports or fails to support it.",
  ],
  [
    "What is the main purpose of random sampling?",
    "To make the sample representative of the population",
    [
      "To make the experimental and control groups equal",
      "To hide the purpose of the study",
      "To increase the number of variables studied",
    ],
    "Random sampling aims for a sample that represents the population. Making groups equal is the job of random assignment.",
  ],
  [
    "In an experiment, why are participants randomly assigned to groups?",
    "To make the groups alike at the start, so later differences can be put down to the independent variable",
    [
      "To make the sample representative of the whole population",
      "To let participants choose the group they prefer",
      "To make sure the researcher knows who is in each group",
    ],
    "Random assignment spreads other differences evenly between the groups; it is different from random sampling.",
  ],
  [
    "What is the purpose of a placebo in a drug trial?",
    "To separate the drug's real effect from the effect of expecting to be helped",
    [
      "To make the drug work faster",
      "To reduce the number of participants needed",
      "To let the researchers know who is getting the drug",
    ],
    "Comparing the drug with a placebo shows how much of any improvement comes from the drug itself rather than from expectations.",
  ],
  [
    "Which statistic describes how spread out the scores are around the mean?",
    "The standard deviation",
    ["The mean", "The median", "The mode"],
    "The standard deviation measures how much scores typically differ from the mean; the others describe the centre.",
  ],
];

const methodGens: Generator[] = [
  gen("descriptive-stats", (r) => {
    const type = r.int(0, 3);
    if (type === 3) {
      // Mode: one value appears two or three times, every other value once.
      const [mode, ...rest] = distinctInts(r, 5, 2, 20);
      const times = r.int(2, 3);
      const data = r.shuffle([...Array<number>(times).fill(mode), ...rest]);
      const sorted = [...data].sort((a, b) => a - b);
      const mean = data.reduce((a, b) => a + b, 0) / data.length;
      const mid = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      return textItem(
        `What is the mode of these scores: ${data.join(", ")}?`,
        n(mode),
        [f1(median), f1(mean), n(sorted[sorted.length - 1]), n(sorted[0]), n(rest[0]), n(rest[1])],
        `The mode is the most frequent score: ${mode} appears ${times} times and every other score appears once.`,
      );
    }
    const size = r.pick([5, 6, 7]);
    const data = distinctInts(r, size, 2, 30);
    const sorted = [...data].sort((a, b) => a - b);
    const sum = data.reduce((a, b) => a + b, 0);
    const mean = sum / size;
    const mid = Math.floor(size / 2);
    const median = size % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    const list = data.join(", ");
    if (type === 0) {
      return numItem({
        q: `What is the mean of these scores: ${list}?`,
        ans: mean,
        wrong: [median, sum / (size - 1), sorted[size - 1] - sorted[0]],
        format: f2,
        why: `Mean = (${data.join(" + ")}) ÷ ${size} = ${sum} ÷ ${size} ${eq(mean, 2)} ${f2(mean)}.`,
      });
    }
    if (type === 1) {
      const unsortedMiddle = size % 2 === 1 ? data[mid] : (data[mid - 1] + data[mid]) / 2;
      return numItem({
        q: `What is the median of these scores: ${list}?`,
        ans: median,
        wrong: [unsortedMiddle, mean, sorted[mid + 1]],
        format: f1,
        why: `In order: ${sorted.join(", ")}. ${
          size % 2 === 1
            ? `The middle score is ${median}.`
            : `With ${size} scores the median is the average of the two middle ones: (${sorted[mid - 1]} + ${sorted[mid]}) ÷ 2 = ${f1(median)}.`
        }`,
      });
    }
    const range = sorted[size - 1] - sorted[0];
    return numItem({
      q: `What is the range of these scores: ${list}?`,
      ans: range,
      wrong: [sorted[size - 1], sorted[size - 1] - sorted[1], sorted[size - 2] - sorted[0]],
      format: n,
      why: `Range = highest − lowest = ${sorted[size - 1]} − ${sorted[0]} = ${range}.`,
    });
  }),

  gen("z-scores", (r) => {
    const type = r.int(0, 3);
    const mean = r.int(40, 80);
    const signedZ = (z: number) => (z > 0 ? `+${f2(z)}` : f2(z));
    if (type <= 1) {
      const z = r.pick([-2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2, 2.5]);
      const sd = r.pick([4, 6, 8, 10, 12]);
      const x = mean + z * sd;
      if (type === 0) {
        return numItem({
          q: `A test has a mean of ${mean} and a standard deviation of ${sd}. What is the z-score of a student who scored ${n(x)}?`,
          ans: z,
          wrong: [-z, (x - mean) / mean, x / sd, z / 2],
          format: signedZ,
          why: `z = (score − mean) ÷ SD = (${n(x)} − ${mean}) ÷ ${sd} = ${signedZ(z)}.`,
        });
      }
      return numItem({
        q: `A test has a mean of ${mean} and a standard deviation of ${sd}. What raw score has a z-score of ${signedZ(z)}?`,
        ans: x,
        wrong: [mean - z * sd, mean + z, 50 + 10 * z],
        format: n,
        why: `Score = mean + z × SD = ${mean} + (${signedZ(z)} × ${sd}) = ${n(x)}.`,
      });
    }
    const sd = r.pick([5, 8, 10, 12, 15]);
    if (type === 2) {
      const k = r.int(1, 3);
      const share = [68, 95, 99.7][k - 1];
      return textItem(
        `Scores on a test are normally distributed with a mean of ${mean} and a standard deviation of ${sd}. Using the 68–95–99.7 rule, about what percentage of scores fall between ${mean - k * sd} and ${mean + k * sd}?`,
        `${share}%`,
        ["68%", "95%", "99.7%", "50%", "34%"],
        `${mean - k * sd} to ${mean + k * sd} is within ${k} standard deviation${k === 1 ? "" : "s"} of the mean, which holds about ${share}% of scores.`,
      );
    }
    const k = r.pick([-2, -1, 1, 2]);
    const half = Math.abs(k) === 1 ? 34 : 47.5;
    const below = k > 0 ? 50 + half : 50 - half;
    const score = mean + k * sd;
    return textItem(
      `Scores are normally distributed with a mean of ${mean} and a standard deviation of ${sd}. Using the 68–95–99.7 rule, about what percentage of scores fall below ${score}?`,
      `${below}%`,
      ["2.5%", "16%", "84%", "97.5%", "34%", "68%"],
      `${score} is ${Math.abs(k)} SD ${k > 0 ? "above" : "below"} the mean. Half the scores lie below the mean and about ${half}% lie between the mean and ${score}, so about 50% ${k > 0 ? "+" : "−"} ${half}% = ${below}% fall below ${score}.`,
    );
  }),

  gen("correlation-strength", (r) => {
    const pool = [-0.95, -0.82, -0.67, -0.45, -0.3, -0.12, 0.05, 0.18, 0.36, 0.52, 0.71, 0.88];
    const picks = r.sample(pool, 4);
    const show = (x: number) => `r = ${x < 0 ? "−" : "+"}${Math.abs(x).toFixed(2)}`;
    const type = r.int(0, 2);
    if (type === 2) {
      const negatives = picks.filter((x) => x < 0);
      if (negatives.length === 0) return null;
      const answer = Math.min(...negatives);
      return textItem(
        "Which of these correlation coefficients shows the strongest negative relationship?",
        show(answer),
        picks.filter((x) => x !== answer).map(show),
        `A negative coefficient means one variable falls as the other rises; ${show(answer)} is the negative value furthest from 0.`,
      );
    }
    const byStrength = [...picks].sort((a, b) => Math.abs(b) - Math.abs(a));
    const answer = type === 0 ? byStrength[0] : byStrength[3];
    return textItem(
      `Which of these correlation coefficients shows the ${type === 0 ? "strongest" : "weakest"} relationship between two variables?`,
      show(answer),
      picks.filter((x) => x !== answer).map(show),
      `Strength depends on how far r is from 0, not on its sign: ${show(answer)} is the ${type === 0 ? "furthest from" : "closest to"} 0 of these.`,
    );
  }),

  gen("experiment-design", (r) => {
    const s = r.pick(STUDIES);
    const askIv = r.next() < 0.5;
    const answer = askIv ? s.iv : s.dv;
    const other = askIv ? s.dv : s.iv;
    return textItem(
      `${s.setup} What is the ${askIv ? "independent" : "dependent"} variable?`,
      cap(answer),
      [cap(other), cap(s.held[0]), cap(s.held[1])],
      `The independent variable is what the researcher changes: ${s.iv}. The dependent variable is what is measured: ${s.dv}. ${cap(s.held[0])} and ${s.held[1]} are kept the same for everyone.`,
      [`experiment-design:${s.iv}`],
    );
  }),

  gen("sampling", (r) => {
    if (r.next() < 0.6) {
      const total = r.int(20, 150) * 100;
      const share = r.int(20, 80);
      const group = (total * share) / 100;
      const sample = r.pick([100, 200, 300, 400, 500]);
      const fromGroup = (sample * share) / 100;
      const [part, whole] = r.pick([
        ["first-year students", "students"],
        ["women", "employees"],
        ["rural residents", "residents"],
      ] as const);
      return numItem({
        q: `A population of ${n(total)} ${whole} includes ${n(group)} ${part}. A stratified sample of ${sample} is drawn in proportion. How many ${part} should it include?`,
        ans: fromGroup,
        wrong: [sample / 2, sample - fromGroup, share, group / sample],
        format: (x) => n(Math.round(x)),
        why: `${cap(part)} make up ${n(group)} ÷ ${n(total)} = ${share}% of the population, and ${share}% of ${sample} is ${n(fromGroup)}.`,
      });
    }
    const groupSize = r.pick([20, 25, 40, 50]);
    const improvedA = r.int(Math.ceil(groupSize * 0.4), groupSize);
    const improvedB = r.int(Math.ceil(groupSize * 0.1), improvedA - 1);
    const a = (improvedA / groupSize) * 100;
    const b = (improvedB / groupSize) * 100;
    return numItem({
      q: `In a hypothetical study, ${improvedA} of ${groupSize} participants in the experimental group improved, compared with ${improvedB} of ${groupSize} in the control group. What is the difference between the groups in percentage points?`,
      ans: a - b,
      wrong: [improvedA - improvedB, ((improvedA - improvedB) / (2 * groupSize)) * 100, a],
      format: (x) => `${f1(x)} percentage points`,
      why: `Experimental: ${improvedA} ÷ ${groupSize} = ${f1(a)}%; control: ${improvedB} ÷ ${groupSize} = ${f1(b)}%. Difference = ${f1(a)} − ${f1(b)} = ${f1(a - b)} percentage points.`,
    });
  }),

  labelGen("correlation-types", CORRELATION_TYPES, {
    ask: (example) => `Which kind of relationship does this describe? ${example}`,
    define: meaningOf,
    explain: (_example, label) => `This is ${label}`,
    capitalize: true,
  }),

  groupGen(
    "ethics",
    {
      "an ethical research practice": [
        "obtaining informed consent before the study begins",
        "debriefing participants who were misled about the study's aim",
        "storing results under code numbers instead of names",
        "letting participants leave the study whenever they wish",
      ],
      "a breach of research ethics": [
        "pressuring a participant to finish a study after she asks to stop",
        "publishing participants' names alongside their results",
        "exposing participants to lasting harm without warning them",
        "never telling participants that they were deceived",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      askNot: (label) => `Which of these is NOT ${label}?`,
      capitalize: true,
    },
  ),

  listGen("research-ideas", RESEARCH_ITEMS),
];

// ─── ch-3 Biological Bases of Behaviour ─────────────────────────────────────────────────────

const biologyFacts: FactRow[] = [
  [
    "dendrites",
    "the branching fibres of a neuron that receive messages from other neurons",
    undefined,
    "neuron",
  ],
  [
    "the axon",
    "the long fibre that carries electrical impulses out from a neuron towards other cells",
    undefined,
    "neuron",
  ],
  [
    "the myelin sheath",
    "the fatty insulating layer wrapped around many nerve fibres, which speeds up impulses",
    undefined,
    "neuron",
  ],
  [
    "the cell body (soma)",
    "the part of a neuron that contains the nucleus and keeps the cell alive",
    undefined,
    "neuron",
  ],
  [
    "the synapse",
    "the tiny gap across which one neuron sends chemical messages to another",
    undefined,
    "neuron",
  ],
  [
    "axon terminals",
    "the branched endings of a neuron's long fibre, which release neurotransmitters",
    undefined,
    "neuron",
  ],
  [
    "glial cells",
    "cells of the nervous system that support, nourish and protect neurons",
    undefined,
    "neuron",
  ],
  [
    "the action potential",
    "the brief electrical impulse that travels along a neuron when it fires",
    undefined,
    "neuron",
  ],
  [
    "the all-or-none principle",
    "the rule that a neuron either fires at full strength or does not fire at all",
    undefined,
    "neuron",
  ],
  [
    "acetylcholine",
    "the neurotransmitter that triggers muscle contraction and helps with learning and memory; its loss is linked to Alzheimer's disease",
    undefined,
    "transmitter",
  ],
  [
    "dopamine",
    "the neurotransmitter involved in movement, reward and attention; its loss causes the tremors of Parkinson's disease",
    undefined,
    "transmitter",
  ],
  [
    "serotonin",
    "the neurotransmitter that affects mood, hunger and sleep; low levels are linked to depression",
    undefined,
    "transmitter",
  ],
  [
    "GABA",
    "the brain's main inhibitory neurotransmitter, which calms neural activity",
    undefined,
    "transmitter",
  ],
  [
    "glutamate",
    "the brain's main excitatory neurotransmitter, important for learning and memory",
    undefined,
    "transmitter",
  ],
  [
    "norepinephrine",
    "the neurotransmitter that raises alertness and arousal, especially during the fight-or-flight response",
    undefined,
    "transmitter",
  ],
  [
    "endorphins",
    "the body's natural painkillers, released in response to pain and vigorous exercise",
    undefined,
    "transmitter",
  ],
  ["the central nervous system", "the brain and the spinal cord", undefined, "system"],
  [
    "the somatic nervous system",
    "the part of the peripheral nervous system that controls the voluntary movements of the skeletal muscles",
    undefined,
    "system",
  ],
  [
    "the sympathetic nervous system",
    "the part of the autonomic nervous system that arouses the body for fight or flight",
    undefined,
    "system",
  ],
  [
    "the parasympathetic nervous system",
    "the part of the autonomic nervous system that calms the body and conserves its energy",
    undefined,
    "system",
  ],
  [
    "the medulla",
    "the base of the brainstem, which controls heartbeat and breathing",
    undefined,
    "brain",
  ],
  [
    "the cerebellum",
    "the 'little brain' at the back of the brainstem that coordinates balance and smooth movement",
    undefined,
    "brain",
  ],
  [
    "the thalamus",
    "the brain's sensory relay station, which passes information from every sense except smell on to the cortex",
    undefined,
    "brain",
  ],
  [
    "the hypothalamus",
    "a small structure that regulates hunger, thirst and body temperature and controls the pituitary gland",
    undefined,
    "brain",
  ],
  [
    "the amygdala",
    "two almond-shaped clusters in the limbic system that are linked to fear and aggression",
    undefined,
    "brain",
  ],
  [
    "the hippocampus",
    "a seahorse-shaped structure in the limbic system that helps form new conscious memories",
    undefined,
    "brain",
  ],
  [
    "the corpus callosum",
    "the thick band of nerve fibres that connects the two cerebral hemispheres",
    undefined,
    "brain",
  ],
  [
    "the reticular formation",
    "a network of neurons running through the brainstem that controls arousal and alertness",
    undefined,
    "brain",
  ],
  [
    "Paul Broca",
    "the French physician who found that damage to an area of the left frontal lobe impairs speech production",
    undefined,
    "person",
  ],
  [
    "Carl Wernicke",
    "the German neurologist who linked damage to an area of the left temporal lobe with difficulty understanding language",
    undefined,
    "person",
  ],
  [
    "Roger Sperry",
    "the Nobel-winning researcher whose split-brain studies showed how the two hemispheres specialise",
    undefined,
    "person",
  ],
  [
    "Phineas Gage",
    "the railway worker whose personality changed after an iron rod passed through his frontal lobe in 1848",
    undefined,
    "person",
  ],
  [
    "Wilder Penfield",
    "the neurosurgeon who mapped the motor and sensory areas of the cortex by stimulating patients' brains during surgery",
    undefined,
    "person",
  ],
];

const LOBES: Readonly<Record<string, readonly string[]>> = {
  "the frontal lobe": [
    "planning, decision-making and controlling impulses",
    "controlling voluntary movement (the motor cortex)",
    "producing speech (Broca's area)",
  ],
  "the parietal lobe": [
    "registering touch, temperature and pain (the somatosensory cortex)",
    "sensing where the body and nearby objects are in space",
  ],
  "the temporal lobe": [
    "processing sound (the auditory cortex)",
    "understanding spoken language (Wernicke's area)",
  ],
  "the occipital lobe": ["processing visual information from the eyes (the visual cortex)"],
};

const GLANDS: ReadonlyArray<readonly [string, string]> = [
  ["the pituitary gland", "growth hormone, and hormones that control many other glands"],
  ["the thyroid gland", "thyroxine, which regulates the rate of metabolism"],
  ["the adrenal glands", "adrenaline (epinephrine) and cortisol in response to stress"],
  ["the pancreas", "insulin and glucagon, which regulate blood sugar"],
  ["the pineal gland", "melatonin, which helps regulate sleep"],
  ["the ovaries", "oestrogen and progesterone"],
  ["the testes", "testosterone"],
];

const BRAIN_DAMAGE: Readonly<Record<string, readonly string[]>> = {
  "Broca's area": [
    "After a stroke, a patient understands what is said to her but struggles to produce words.",
  ],
  "Wernicke's area": [
    "After a stroke, a patient speaks fluently but his sentences make little sense and he cannot understand others.",
  ],
  "the hippocampus": [
    "After surgery, a patient can remember his childhood but cannot form any new memories of recent events.",
  ],
  "the cerebellum": [
    "After an injury, a man walks unsteadily and cannot make smooth, coordinated movements.",
  ],
  "the amygdala": [
    "After damage to a part of her limbic system, a woman no longer shows normal fear of threatening situations.",
  ],
  "the occipital lobe": [
    "After an injury at the back of the head, a patient with healthy eyes loses part of his vision.",
  ],
};

const HEMISPHERE_ITEMS: readonly FixedItem[] = [
  [
    "In most people, which hemisphere is mainly responsible for language?",
    "The left hemisphere",
    [
      "The right hemisphere",
      "Both hemispheres equally",
      "Neither: language is controlled by the cerebellum",
    ],
    "For most people, especially right-handers, language depends mainly on the left hemisphere.",
  ],
  [
    "The left hemisphere controls movement on which side of the body?",
    "The right side",
    ["The left side", "Both sides equally", "Only the face"],
    "Each hemisphere controls movement on the opposite side of the body.",
  ],
  [
    "Information from the left visual field goes first to which hemisphere?",
    "The right hemisphere",
    ["The left hemisphere", "Both hemispheres at once", "Neither: it goes to the cerebellum"],
    "Each visual field is processed by the opposite hemisphere: the left visual field goes to the right hemisphere.",
  ],
  [
    "What is cut in split-brain surgery?",
    "The corpus callosum",
    ["The spinal cord", "The optic nerve", "The hippocampus"],
    "Split-brain surgery cuts the corpus callosum, the fibre band linking the two hemispheres.",
  ],
  [
    "Why was split-brain surgery performed on some patients?",
    "To control severe epilepsy",
    ["To treat depression", "To improve memory", "To cure blindness"],
    "Cutting the corpus callosum stopped severe epileptic seizures from spreading between the hemispheres.",
  ],
  [
    "A split-brain patient briefly sees a picture of a key only in the left visual field. What is the patient most likely to do?",
    "Pick out the key with the left hand but be unable to name it",
    [
      "Name the key aloud but be unable to pick it out",
      "Neither name the key nor pick it out",
      "Name it and pick it out with the right hand",
    ],
    "The left visual field goes to the right hemisphere, which controls the left hand but usually cannot speak; the language areas are in the left hemisphere.",
  ],
];

const biologyGens: Generator[] = [
  labelGen("lobes", LOBES, {
    ask: (role) => `Which lobe of the cerebral cortex is mainly responsible for ${role}?`,
    capitalize: true,
  }),

  pairGen("glands", GLANDS, {
    ask: (gland) => `Which of these is mainly released by ${gland}?`,
    askReverse: (hormone) => `Which part of the endocrine system releases ${hormone}?`,
    explain: (gland, hormone) => `${cap(gland)}: ${hormone}.`,
    capitalize: true,
  }),

  groupGen(
    "autonomic",
    {
      "the sympathetic nervous system": [
        "speeding up the heartbeat",
        "widening (dilating) the pupils",
        "slowing digestion",
        "reducing saliva",
        "increasing sweating",
      ],
      "the parasympathetic nervous system": [
        "slowing the heartbeat",
        "narrowing (constricting) the pupils",
        "stimulating digestion",
        "increasing saliva",
      ],
    },
    {
      ask: (label) => `Which of these effects is caused by ${label}?`,
      askNot: (label) => `Which of these effects is NOT caused by ${label}?`,
      explain: (item, label) => `${item} is caused by ${label}`,
      explainMembers: (items, label) => `${listJoin(items)} are each caused by ${label}`,
      capitalize: true,
    },
  ),

  labelGen("brain-damage", BRAIN_DAMAGE, {
    ask: (story) => `${story} Which area of the brain is most likely damaged?`,
    explain: (_story, area) => `These symptoms point to ${area}`,
    capitalize: true,
  }),

  gen("conduction", (r) => {
    const type = r.int(0, 2);
    if (type === 0) {
      const speed = r.pick([50, 60, 80, 100, 120]);
      const distance = r.int(2, 20) / 10;
      const ms = (distance / speed) * 1000;
      return numItem({
        q: `Suppose an impulse travels along a myelinated axon at ${speed} m/s. How long does it take to travel ${f1(distance)} m?`,
        ans: ms,
        wrong: [ms * 10, ms / 10, speed * distance],
        format: (x) => `${f2(x)} ms`,
        why: `Time = distance ÷ speed = ${f1(distance)} ÷ ${speed} ${eq(distance / speed, 5)} ${fixed(distance / speed, 5)} s ${eq(ms, 2)} ${f2(ms)} ms.`,
      });
    }
    if (type === 1) {
      const fast = r.pick([60, 80, 100, 120]);
      const slow = r.pick([0.5, 1, 2]);
      const ratio = fast / slow;
      return numItem({
        q: `Suppose impulses travel at ${fast} m/s along a myelinated axon but only ${f1(slow)} m/s along an unmyelinated one. How many times faster is the myelinated axon?`,
        ans: ratio,
        wrong: [fast - slow, ratio / 10, ratio * 2],
        format: (x) => `${f2(x)} times`,
        why: `${fast} ÷ ${f1(slow)} = ${f2(ratio)}, so the myelinated axon is ${f2(ratio)} times faster: myelin lets the impulse jump from gap to gap.`,
      });
    }
    const seconds = r.int(2, 8);
    const rate = r.pick([20, 40, 50, 80, 100, 150]);
    const spikes = rate * seconds;
    return numItem({
      q: `Suppose a neuron fires ${n(spikes)} action potentials in ${seconds} seconds. What is its average firing rate?`,
      ans: rate,
      wrong: [spikes * seconds, spikes, rate / 10],
      format: (x) => `${n(x)} per second`,
      why: `${n(spikes)} ÷ ${seconds} = ${rate} action potentials per second. A stronger stimulus raises the firing rate, not the size of each impulse.`,
    });
  }),

  gen("concordance", (r) => {
    const pairs = r.int(30, 120);
    const both = r.int(Math.ceil(pairs * 0.2), Math.floor(pairs * 0.45));
    const one = pairs - both;
    const rate = (both / pairs) * 100;
    if (r.next() < 0.5) {
      return pctItem(
        `In a hypothetical twin study, there are ${pairs} pairs of identical twins in which at least one twin has a condition. In ${both} of these pairs both twins have it; in the other ${one}, only one twin does. What is the concordance rate?`,
        rate,
        [(both / one) * 100, 100 - rate, (both / (pairs * 2)) * 100],
        `Concordance = pairs where both twins have it ÷ all pairs with at least one affected twin × 100 = ${both} ÷ ${pairs} × 100 ${eq(rate, 1)} ${pct1(rate)}.`,
      );
    }
    const fraternal = r.int(5, Math.floor(rate) - 5);
    const gap = rate - fraternal;
    return numItem({
      q: `In a hypothetical study, the concordance rate for a trait is ${pct1(rate)} in identical twins and ${fraternal}% in fraternal twins. By how many percentage points is it higher in identical twins?`,
      ans: gap,
      wrong: [rate + fraternal, (gap / rate) * 100, rate / fraternal],
      format: (x) => `${f1(x)} percentage points`,
      why: `${f1(rate)} − ${fraternal} = ${f1(gap)} percentage points. A higher rate in identical twins, who share all their genes, suggests a genetic influence.`,
    });
  }),

  listGen("hemispheres", HEMISPHERE_ITEMS),
];

// ─── ch-4 Sensation & Perception ────────────────────────────────────────────────────────────

const senseFacts: FactRow[] = [
  [
    "sensation",
    "the process by which the sense organs receive stimulus energy from the environment and pass it to the brain",
    undefined,
    "basic",
  ],
  [
    "perception",
    "the process of organising and interpreting sensory information so that it becomes meaningful",
    undefined,
    "basic",
  ],
  [
    "transduction",
    "the conversion of one form of energy, such as light or sound, into neural impulses",
    undefined,
    "basic",
  ],
  [
    "the absolute threshold",
    "the weakest stimulus that a person can detect 50% of the time",
    undefined,
    "basic",
  ],
  [
    "the difference threshold",
    "the smallest difference between two stimuli that a person can detect 50% of the time, also called the just-noticeable difference",
    undefined,
    "basic",
  ],
  [
    "sensory adaptation",
    "reduced sensitivity to a constant, unchanging stimulus",
    "After a few minutes in a kitchen you no longer notice the smell of the onions cooking.",
    "basic",
  ],
  [
    "selective attention",
    "focusing awareness on one stimulus while ignoring others",
    "At a noisy wedding you follow one conversation and tune out all the others.",
    "basic",
  ],
  [
    "top-down processing",
    "interpretation guided by our knowledge, experience and expectations",
    undefined,
    "basic",
  ],
  [
    "bottom-up processing",
    "analysis that begins with the sense receptors and builds up to the brain's interpretation",
    undefined,
    "basic",
  ],
  [
    "the cornea",
    "the clear, curved front surface of the eye that bends light to begin focusing it",
    undefined,
    "eye",
  ],
  [
    "the iris",
    "the coloured ring of muscle that controls how much light enters the eye",
    undefined,
    "eye",
  ],
  [
    "the pupil",
    "the adjustable opening in the centre of the eye through which light enters",
    undefined,
    "eye",
  ],
  [
    "the lens",
    "the transparent structure that changes shape to focus light on the back of the eye",
    undefined,
    "eye",
  ],
  [
    "the retina",
    "the light-sensitive inner surface at the back of the eye, which holds the receptor cells",
    undefined,
    "eye",
  ],
  [
    "rods",
    "receptor cells that detect black, white and grey and work well in dim light",
    undefined,
    "eye",
  ],
  [
    "cones",
    "receptor cells, clustered near the centre of the eye's inner surface, that detect fine detail and colour in good light",
    undefined,
    "eye",
  ],
  [
    "the fovea",
    "the central point of the eye's inner surface, where colour receptors cluster, giving the sharpest vision",
    undefined,
    "eye",
  ],
  [
    "the blind spot",
    "the point where the optic nerve leaves the eye, which has no receptor cells",
    undefined,
    "eye",
  ],
  [
    "the eardrum",
    "the tight membrane between the outer and middle ear that vibrates when sound waves strike it",
    undefined,
    "ear",
  ],
  [
    "the ossicles",
    "the three tiny bones of the middle ear (hammer, anvil and stirrup) that pass vibrations to the inner ear",
    undefined,
    "ear",
  ],
  [
    "the cochlea",
    "the coiled, fluid-filled tube in the inner ear where sound vibrations are turned into neural impulses",
    undefined,
    "ear",
  ],
  [
    "the semicircular canals",
    "fluid-filled loops in the inner ear that sense head movement and help keep balance",
    undefined,
    "ear",
  ],
  [
    "the auditory nerve",
    "the nerve that carries sound messages from the inner ear to the brain",
    undefined,
    "ear",
  ],
  [
    "the trichromatic theory",
    "the Young–Helmholtz theory that the retina has three kinds of cones, most sensitive to red, green and blue light",
    undefined,
    "theory",
  ],
  [
    "the opponent-process theory",
    "the theory that colour vision depends on opposing pairs of processes: red–green, blue–yellow and black–white",
    undefined,
    "theory",
  ],
  [
    "place theory",
    "the theory that we hear different pitches because different sound frequencies stimulate different places along the cochlea's membrane",
    undefined,
    "theory",
  ],
  [
    "frequency theory",
    "the theory that pitch is sensed from the rate at which the cochlea's membrane vibrates and its neurons fire",
    undefined,
    "theory",
  ],
  [
    "gate-control theory",
    "the theory that the spinal cord contains a neural 'gate' that can block pain signals or let them pass to the brain",
    undefined,
    "theory",
  ],
];

const GESTALT: Readonly<Record<string, readonly string[]>> = {
  proximity: [
    "Dots printed close together in pairs are seen as pairs.",
    "Six lines spaced as three close pairs are seen as three groups.",
  ],
  similarity: [
    "In a grid of circles and squares, we see rows of circles and rows of squares.",
    "In a crowd, players wearing the same shirt colour are seen as one team.",
  ],
  closure: [
    "A circle drawn with small gaps is still seen as a complete circle.",
    "A logo made of broken lines is still recognised as a whole letter.",
  ],
  continuity: [
    "Two lines that cross are seen as two smooth lines, not four short lines meeting at a point.",
    "A river that passes behind a hill is seen as one continuous river.",
  ],
  "figure–ground": [
    "A drawing can be seen either as a white vase or as two black faces in profile.",
    "Words on this page stand out as objects against the background of the paper.",
  ],
  connectedness: [
    "Shapes joined by a line are seen as a single unit.",
    "Two dots linked by a bar look like one dumbbell rather than two dots.",
  ],
};

const CONSTANCY: Readonly<Record<string, readonly string[]>> = {
  "shape constancy": [
    "A door is still seen as rectangular as it swings open, although its image on the retina becomes a trapezium.",
  ],
  "size constancy": [
    "A friend walking away from you does not seem to shrink, although her image on the retina gets smaller.",
  ],
  "colour constancy": [
    "A red apple still looks red under both sunlight and yellowish indoor light.",
  ],
  "lightness (brightness) constancy": [
    "A sheet of white paper looks white both in the shade and in bright sunshine.",
  ],
};

const BINOCULAR_CUES = [
  "retinal disparity (the slightly different views from the two eyes)",
  "convergence (the eyes turning inward for near objects)",
] as const;

const MONOCULAR_CUES = [
  "relative size",
  "interposition (one object blocking another)",
  "linear perspective (parallel lines seeming to meet in the distance)",
  "texture gradient",
  "relative height in the visual field",
  "shading (light and shadow)",
  "motion parallax",
] as const;

const SENSES: ReadonlyArray<readonly [string, string]> = [
  ["gustation", "taste"],
  ["olfaction", "smell"],
  ["audition", "hearing"],
  ["kinesthesis", "the sense of the position and movement of body parts"],
  ["the vestibular sense", "the sense of balance and head movement"],
];

const WAVE_ITEMS: readonly FixedItem[] = [
  [
    "Which colour of visible light has the longest wavelength?",
    "Red",
    ["Violet", "Green", "Blue"],
    "Visible light runs from violet (shortest wavelengths, about 400 nm) to red (longest, about 700 nm).",
  ],
  [
    "Which colour of visible light has the shortest wavelength?",
    "Violet",
    ["Red", "Orange", "Yellow"],
    "Violet has the shortest wavelengths we can see, about 400 nm; red has the longest.",
  ],
  [
    "Roughly what range of wavelengths can the human eye see?",
    "About 400 to 700 nanometres",
    ["About 20 to 20,000 hertz", "About 1 to 10 millimetres", "About 700 to 1,200 nanometres"],
    "Visible light spans roughly 400 to 700 nanometres; 20 to 20,000 hertz is the range of human hearing.",
  ],
  [
    "Roughly what range of sound frequencies can a young adult hear?",
    "About 20 to 20,000 hertz",
    ["About 400 to 700 hertz", "About 2,000 to 200,000 hertz", "About 1 to 100 hertz"],
    "Young adults hear roughly 20 to 20,000 hertz; the upper limit falls with age.",
  ],
  [
    "Which property of a sound wave do we hear as pitch?",
    "Its frequency",
    ["Its amplitude", "Its duration", "Its complexity"],
    "Pitch depends on frequency: more waves per second sound higher.",
  ],
  [
    "Which property of a sound wave do we hear as loudness?",
    "Its amplitude",
    ["Its frequency", "Its complexity", "Its speed"],
    "Loudness depends on amplitude: taller waves sound louder.",
  ],
  [
    "Which property of light do we see as brightness?",
    "Its amplitude (intensity)",
    ["Its wavelength", "Its speed", "Its purity"],
    "Brightness depends on the amplitude, or intensity, of light; wavelength gives its hue.",
  ],
  [
    "Damage to which part of the ear most often causes sensorineural (nerve) hearing loss?",
    "The hair cells of the cochlea",
    ["The eardrum", "The ossicles", "The outer ear canal"],
    "Sensorineural loss comes from damaged hair cells in the cochlea or the auditory nerve; eardrum and ossicle problems cause conduction loss.",
  ],
];

const senseGens: Generator[] = [
  gen("weber", (r) => {
    const type = r.int(0, 2);
    const k = r.pick([0.02, 0.03, 0.05, 0.08, 0.1]);
    const [thing, unit] = r.pick([
      ["the weight of an object", "g"],
      ["the brightness of a light", "lux"],
      ["the length of a line", "mm"],
    ] as const);
    const intensity = r.int(5, 60) * 20;
    const jnd = intensity * k;
    if (type === 0) {
      return numItem({
        q: `Suppose the Weber fraction for ${thing} is ${k}. If the standard stimulus is ${n(intensity)} ${unit}, how much must it change to be noticed (the just-noticeable difference)?`,
        ans: jnd,
        wrong: [k * 100, intensity + jnd, jnd * 10],
        format: (x) => `${f2(x)} ${unit}`,
        why: `Weber's law: JND = k × intensity = ${k} × ${n(intensity)} = ${f2(jnd)} ${unit}.`,
      });
    }
    if (type === 1) {
      return numItem({
        q: `Suppose the Weber fraction for ${thing} is ${k}. Starting from ${n(intensity)} ${unit}, what is the smallest larger stimulus a person can tell apart from it?`,
        ans: intensity + jnd,
        wrong: [jnd, intensity + k, intensity * (1 + k * 10)],
        format: (x) => `${f2(x)} ${unit}`,
        why: `JND = ${k} × ${n(intensity)} = ${f2(jnd)} ${unit}, so the stimulus must reach ${n(intensity)} + ${f2(jnd)} = ${f2(intensity + jnd)} ${unit}.`,
      });
    }
    return numItem({
      q: `Suppose a person can just detect a change from ${n(intensity)} ${unit} to ${f2(intensity + jnd)} ${unit} in ${thing}. What is the Weber fraction?`,
      ans: k,
      wrong: [jnd, 1 / k, k * 10],
      format: (x) => fixed(x, 3),
      why: `Weber fraction = JND ÷ intensity = ${f2(jnd)} ÷ ${n(intensity)} = ${fixed(k, 3)}.`,
    });
  }),

  gen("decibels", (r) => {
    const low = r.int(3, 9) * 10;
    const steps = r.int(1, 5);
    const high = low + steps * 10;
    const times = 10 ** steps;
    const power = steps === 1 ? "10" : `10${sup(steps)}`;
    const stepText = `${steps} step${steps === 1 ? "" : "s"} of 10 dB`;
    if (r.next() < 0.6) {
      return numItem({
        q: `Each increase of 10 decibels means a sound is 10 times more intense. How many times more intense is a ${high} dB sound than a ${low} dB sound?`,
        ans: times,
        wrong: [steps * 10, 2 ** steps, steps * 100],
        format: (x) => `${n(x)} times`,
        why: `${high} − ${low} = ${steps * 10} dB, which is ${stepText}, so the sound is ${power} = ${n(times)} times as intense.`,
      });
    }
    return numItem({
      q: `Each increase of 10 decibels means a sound is 10 times more intense. How loud is a sound that is ${n(times)} times more intense than a ${low} dB sound?`,
      ans: high,
      wrong: [low + steps, low + steps * 20, low * 2],
      format: (x) => `${n(x)} dB`,
      why: `${n(times)} = ${power}, which is ${stepText}: ${low} + ${steps * 10} = ${high} dB.`,
    });
  }),

  gen("signal-detection", (r) => {
    const trials = r.pick([40, 50, 60, 80, 100]);
    const hits = r.int(Math.ceil(trials * 0.5), trials - 1);
    const falseAlarms = r.int(1, Math.floor(trials * 0.4));
    const stem = `In a hearing test, a faint tone was played on ${trials} trials and the listener said "yes" on ${hits} of them. On another ${trials} trials with no tone, the listener said "yes" ${falseAlarms === 1 ? "once" : `${falseAlarms} times`}.`;
    if (r.next() < 0.5) {
      const rate = (hits / trials) * 100;
      return pctItem(
        `${stem} What is the hit rate?`,
        rate,
        [(falseAlarms / trials) * 100, 100 - rate, ((hits - falseAlarms) / trials) * 100],
        `Hit rate = "yes" answers when the tone was played ÷ tone trials × 100 = ${hits} ÷ ${trials} × 100 ${eq(rate, 1)} ${pct1(rate)}.`,
      );
    }
    const rate = (falseAlarms / trials) * 100;
    return pctItem(
      `${stem} What is the false-alarm rate?`,
      rate,
      [(hits / trials) * 100, 100 - rate, (falseAlarms / (hits + falseAlarms)) * 100],
      `False-alarm rate = "yes" answers when no tone was played ÷ no-tone trials × 100 = ${falseAlarms} ÷ ${trials} × 100 ${eq(rate, 1)} ${pct1(rate)}.`,
    );
  }),

  labelGen("gestalt", GESTALT, {
    ask: (example) => `Which Gestalt principle does this illustrate? ${example}`,
    define: meaningOf,
    explain: (_example, principle) => `This illustrates the principle of ${principle}`,
    capitalize: true,
  }),

  gen("depth-cues", (r) => {
    const answer = r.pick(BINOCULAR_CUES);
    const wrong = r.sample(MONOCULAR_CUES, 3);
    const askNot = r.next() < 0.4;
    return textItem(
      askNot
        ? "Which of these is NOT a monocular depth cue?"
        : "Which of these is a binocular depth cue?",
      cap(answer),
      wrong.map(cap),
      `${cap(answer)} is a binocular cue: it needs both eyes. ${cap(listJoin(wrong))} are monocular cues, which work with one eye.`,
      ["depth-cues"],
    );
  }),

  labelGen("constancy", CONSTANCY, {
    ask: (example) => `Which perceptual constancy does this show? ${example}`,
    define: meaningOf,
    explain: (_example, label) => `This shows ${label}`,
    capitalize: true,
  }),

  pairGen("senses", SENSES, {
    ask: (name) => `What is ${name}?`,
    askReverse: (meaning) => `What is the scientific name for ${meaning}?`,
    explain: (name, meaning) =>
      `${cap(name)} is ${meaning}${
        {
          gustation: ", sensed by receptor cells in the taste buds",
          olfaction: ", sensed by receptors high in the nasal cavity",
          audition: ", sensed by hair cells in the cochlea of the inner ear",
          kinesthesis: ", sensed by receptors in the muscles, tendons and joints",
          "the vestibular sense":
            ", sensed by the semicircular canals and vestibular sacs of the inner ear",
        }[name] ?? ""
      }.`,
    capitalize: true,
  }),

  listGen("waves", WAVE_ITEMS),
];

// ─── ch-5 Learning & Memory ─────────────────────────────────────────────────────────────────

const learningFacts: FactRow[] = [
  [
    "the unconditioned stimulus",
    "a stimulus that naturally and automatically triggers a response without any learning",
    undefined,
    "classical",
  ],
  [
    "the unconditioned response",
    "the unlearned, natural response to a stimulus that triggers it automatically",
    undefined,
    "classical",
  ],
  [
    "the conditioned stimulus",
    "an originally neutral stimulus that comes to trigger a response after being paired with one that triggers it naturally",
    undefined,
    "classical",
  ],
  [
    "the conditioned response",
    "the learned response to a previously neutral stimulus",
    undefined,
    "classical",
  ],
  [
    "extinction",
    "the gradual weakening of a learned response when it is no longer paired with, or followed by, the original stimulus or reward",
    undefined,
    "classical",
  ],
  [
    "spontaneous recovery",
    "the reappearance, after a pause, of a learned response that had died out",
    undefined,
    "classical",
  ],
  [
    "stimulus generalisation",
    "responding in the same way to stimuli that resemble the one originally learned",
    "A child bitten by a large dog becomes afraid of all dogs, even tiny puppies.",
    "classical",
  ],
  [
    "stimulus discrimination",
    "learning to respond only to the original signal and not to other, similar stimuli",
    "A dog salivates at the sound of its owner's car but not at the sound of other cars.",
    "classical",
  ],
  [
    "positive reinforcement",
    "strengthening a behaviour by adding something pleasant after it",
    undefined,
    "operant",
  ],
  [
    "negative reinforcement",
    "strengthening a behaviour by removing something unpleasant after it",
    undefined,
    "operant",
  ],
  [
    "positive punishment",
    "weakening a behaviour by adding something unpleasant after it",
    undefined,
    "operant",
  ],
  [
    "negative punishment",
    "weakening a behaviour by taking away something pleasant after it",
    undefined,
    "operant",
  ],
  [
    "shaping",
    "reinforcing behaviours that come closer and closer to a desired behaviour",
    undefined,
    "operant",
  ],
  [
    "the law of effect",
    "Thorndike's principle that behaviours followed by satisfying results become more likely",
    undefined,
    "operant",
  ],
  [
    "a primary reinforcer",
    "something naturally rewarding because it meets a biological need, such as food or water",
    undefined,
    "operant",
  ],
  [
    "a secondary reinforcer",
    "something that becomes rewarding through its link with basic rewards, such as money or good grades",
    undefined,
    "operant",
  ],
  [
    "observational learning",
    "learning by watching and imitating the behaviour of others",
    "After watching her older sister, a girl learns to make coffee the same way.",
    "cognitive",
  ],
  [
    "latent learning",
    "learning that happens without obvious reward and shows itself only when there is a reason to use it",
    undefined,
    "cognitive",
  ],
  [
    "insight learning",
    "a sudden realisation of how to solve a problem, without trial and error",
    undefined,
    "cognitive",
  ],
  [
    "a cognitive map",
    "a mental picture of the layout of one's surroundings",
    undefined,
    "cognitive",
  ],
  [
    "encoding",
    "getting information into the memory system, for example by attending to its meaning",
    undefined,
    "memory",
  ],
  ["storage", "keeping encoded information in memory over time", undefined, "memory"],
  ["retrieval", "recalling or recognising information that is held in memory", undefined, "memory"],
  [
    "chunking",
    "organising items into familiar, manageable units so that more can be held in short-term memory",
    undefined,
    "memory",
  ],
  [
    "episodic memory",
    "memory of personal experiences tied to a particular time and place",
    "You remember exactly where you were and who was with you when you got your exam results.",
    "long-term",
  ],
  [
    "semantic memory",
    "memory of general facts and knowledge, independent of when they were learned",
    "You know that the Abay flows out of Lake Tana, but not when you learned it.",
    "long-term",
  ],
  [
    "procedural memory",
    "memory of how to perform skills, such as riding a bicycle, often without conscious recall",
    undefined,
    "long-term",
  ],
  [
    "priming",
    "the unconscious activation of particular associations in memory, which shapes later responses",
    undefined,
    "long-term",
  ],
  [
    "proactive interference",
    "difficulty recalling new information because older learning gets in the way",
    "After moving house, you keep giving your old address when asked for your new one.",
    "forgetting",
  ],
  [
    "retroactive interference",
    "difficulty recalling old information because newer learning gets in the way",
    "After learning a friend's new phone number, you can no longer remember her old one.",
    "forgetting",
  ],
  [
    "anterograde amnesia",
    "an inability to form new memories after a brain injury",
    undefined,
    "forgetting",
  ],
  [
    "retrograde amnesia",
    "an inability to recall memories from before a brain injury",
    undefined,
    "forgetting",
  ],
  [
    "the tip-of-the-tongue phenomenon",
    "feeling sure that you know a word or name but being unable to recall it for the moment",
    undefined,
    "forgetting",
  ],
  [
    "the serial position effect",
    "the tendency to recall the first and last items of a list better than those in the middle",
    undefined,
    "effect",
  ],
  [
    "the misinformation effect",
    "the distortion of a memory by misleading information received after the event",
    undefined,
    "effect",
  ],
  [
    "the spacing effect",
    "better long-term memory from study spread out over time than from cramming in one session",
    undefined,
    "effect",
  ],
  [
    "context-dependent memory",
    "better recall in the same place or setting where the information was learned",
    undefined,
    "effect",
  ],
  [
    "Ivan Pavlov",
    "the Russian physiologist who discovered classical conditioning while studying digestion in dogs",
    undefined,
    "person",
  ],
  [
    "Edward Thorndike",
    "the American psychologist whose puzzle-box experiments with cats led to the law of effect",
    undefined,
    "person",
  ],
  [
    "Albert Bandura",
    "the psychologist whose Bobo doll experiments showed that children imitate aggression they have watched",
    undefined,
    "person",
  ],
  [
    "Edward Tolman",
    "the psychologist whose maze studies with rats showed latent learning and cognitive maps",
    undefined,
    "person",
  ],
  [
    "Wolfgang Köhler",
    "the Gestalt psychologist who described insight learning in chimpanzees that stacked boxes to reach bananas",
    undefined,
    "person",
  ],
  [
    "Hermann Ebbinghaus",
    "the German psychologist who studied his own memory for nonsense syllables and plotted a forgetting curve",
    undefined,
    "person",
  ],
  [
    "George Miller",
    "the psychologist who argued that short-term memory holds about seven items, plus or minus two",
    undefined,
    "person",
  ],
  [
    "Elizabeth Loftus",
    "the psychologist whose eyewitness studies showed how leading questions can alter memories",
    undefined,
    "person",
  ],
];

type Conditioning = { story: string; ucs: string; ucr: string; cs: string; cr: string };

const CONDITIONING: readonly Conditioning[] = [
  {
    story:
      "In Pavlov's laboratory, a dog salivates when food is put in its mouth. A bell is rung just before the food is given, many times, until the dog salivates at the sound of the bell alone.",
    ucs: "the food",
    ucr: "salivating when the food is in its mouth",
    cs: "the bell",
    cr: "salivating at the sound of the bell alone",
  },
  {
    story:
      "A child cries from the pain of an injection given by a nurse in a white coat. After several visits, the child starts crying as soon as she sees anyone in a white coat.",
    ucs: "the painful injection",
    ucr: "crying from the pain of the injection",
    cs: "the white coat",
    cr: "crying at the sight of a white coat",
  },
  {
    story:
      "In Watson's study, a loud clanging noise frightened baby Albert. The noise was made each time Albert reached for a white rat, until Albert showed fear of the rat alone.",
    ucs: "the loud noise",
    ucr: "fear at the loud noise",
    cs: "the white rat",
    cr: "fear at the sight of the rat",
  },
  {
    story:
      "A student gets food poisoning after eating fish at a restaurant and feels very sick. Since then, the smell of fish makes her feel sick.",
    ucs: "the food poisoning",
    ucr: "feeling sick from the food poisoning",
    cs: "the smell of fish",
    cr: "feeling sick at the smell of fish",
  },
  {
    story:
      "A puff of air blown into a person's eye makes him blink. A tone is sounded just before each puff, and soon the tone alone makes him blink.",
    ucs: "the puff of air",
    ucr: "blinking at the puff of air",
    cs: "the tone",
    cr: "blinking at the tone alone",
  },
  {
    story:
      "Each time a certain ringtone sounds, an employee's harsh boss is calling with bad news, and the news makes the employee's stomach tighten. Now the ringtone alone makes his stomach tighten.",
    ucs: "the bad news",
    ucr: "the stomach tightening at the bad news",
    cs: "the ringtone",
    cr: "the stomach tightening at the ringtone",
  },
];

const ROLE_LABELS = {
  ucs: "the unconditioned stimulus (UCS)",
  ucr: "the unconditioned response (UCR)",
  cs: "the conditioned stimulus (CS)",
  cr: "the conditioned response (CR)",
} as const;
type Role = keyof typeof ROLE_LABELS;
const ROLES: readonly Role[] = ["ucs", "ucr", "cs", "cr"];

const OPERANT: Readonly<Record<string, readonly string[]>> = {
  "positive reinforcement": [
    "A girl is praised each time she finishes her homework, and she starts doing her homework more often.",
    "A salesperson earns a bonus for every extra sale and begins working longer hours to make more sales.",
  ],
  "negative reinforcement": [
    "A driver buckles her seat belt to stop the car's annoying beeping, and from then on she buckles up straight away.",
    "Taking a painkiller makes a headache go away, so the person takes painkillers again at the next headache.",
  ],
  "positive punishment": [
    "A student who talks during class is given extra homework, and he talks less in class afterwards.",
    "A child touches a hot stove, gets burned and does not touch the stove again.",
  ],
  "negative punishment": [
    "A teenager who comes home late loses her phone for a week, and she comes home on time afterwards.",
    "A footballer who argues with the referee is fined part of his wages and argues less afterwards.",
  ],
};

const SCHEDULES: Readonly<Record<string, readonly string[]>> = {
  "a fixed-ratio schedule": [
    "A tailor is paid for every 10 shirts he sews.",
    "A coffee shop gives a free drink after every 9 drinks bought.",
  ],
  "a variable-ratio schedule": [
    "A gambler wins on a slot machine after an unpredictable number of plays.",
    "A salesperson makes a sale after an unpredictable number of calls.",
  ],
  "a fixed-interval schedule": [
    "A student studies hardest just before the weekly quiz that is always held on Friday.",
    "A worker checks the oven only when the 30-minute baking time is nearly up.",
  ],
  "a variable-interval schedule": [
    "A fisherman catches a fish after unpredictable lengths of time.",
    "A student checks for messages that arrive at random times of day.",
  ],
};

const LONG_TERM: Readonly<Record<string, readonly string[]>> = {
  "episodic memory": [
    "Remembering your 18th birthday party and who was there.",
    "Recalling what you ate at a friend's wedding last month.",
  ],
  "semantic memory": [
    "Knowing that a neuron carries electrical impulses.",
    "Knowing the meaning of the word 'photosynthesis'.",
  ],
  "procedural memory": [
    "Typing quickly without looking at the keyboard.",
    "Riding a bicycle without thinking about how to balance.",
  ],
  priming: [
    "After seeing the word 'yellow', you recognise the word 'banana' slightly faster.",
    "Having just heard a song on the radio, you find yourself choosing it when asked to name any song.",
  ],
};

const MEMORY_ITEMS: readonly FixedItem[] = [
  [
    "Roughly how long does iconic (visual sensory) memory last?",
    "Less than half a second",
    ["About 3 to 4 seconds", "About 30 seconds", "Several minutes"],
    "Iconic memory holds a picture-like image for only a few tenths of a second; echoic (sound) memory lasts about 3 to 4 seconds.",
  ],
  [
    "Without rehearsal, about how long does information stay in short-term memory?",
    "About 15 to 30 seconds",
    ["Less than half a second", "About 10 minutes", "Several days"],
    "Unless it is rehearsed, most information fades from short-term memory within about 15 to 30 seconds.",
  ],
  [
    "According to George Miller, about how many items can short-term memory hold?",
    "About 7, plus or minus 2",
    ["About 20, plus or minus 5", "Exactly 12", "About 100"],
    "Miller's 'magical number seven, plus or minus two' describes the usual span of short-term memory.",
  ],
  [
    "What is the capacity of long-term memory?",
    "Essentially unlimited",
    ["About 7 items", "About 1,000 facts", "It fills up by about age 30"],
    "Long-term memory has no known limit: it keeps taking in new information throughout life.",
  ],
  [
    "Before conditioning, what was the bell in Pavlov's experiments?",
    "A neutral stimulus",
    ["An unconditioned stimulus", "An unconditioned response", "A conditioned response"],
    "Before conditioning the bell triggered no salivation, so it was a neutral stimulus; after pairing with food it became a conditioned stimulus.",
  ],
  [
    "In Bandura's Bobo doll study, what did children tend to do after watching an adult hit the doll?",
    "Imitate the adult's aggressive behaviour",
    [
      "Avoid the doll completely",
      "Comfort the doll",
      "Behave less aggressively than other children",
    ],
    "Children who watched an aggressive adult model copied the aggression: an example of observational learning.",
  ],
  [
    "Which of these is a secondary (conditioned) reinforcer?",
    "Money",
    ["Food", "Water", "Warmth"],
    "Money is rewarding only because it is linked with other rewards; food, water and warmth meet biological needs directly.",
  ],
  [
    "When you study a list and then try to recall it at once, which items are you most likely to forget?",
    "The items in the middle of the list",
    ["The first items", "The last items", "All items equally"],
    "The serial position effect: the first items (primacy) and last items (recency) are recalled best, the middle ones worst.",
  ],
];

const learningGens: Generator[] = [
  gen("conditioning-elements", (r) => {
    const c = r.pick(CONDITIONING);
    const role = r.pick(ROLES);
    const summary = `UCS: ${c.ucs}; UCR: ${c.ucr}; CS: ${c.cs}; CR: ${c.cr}.`;
    if (r.next() < 0.5) {
      return textItem(
        `${c.story} In this example, what is ${c[role]}?`,
        cap(ROLE_LABELS[role]),
        ROLES.filter((x) => x !== role).map((x) => cap(ROLE_LABELS[x])),
        `${cap(c[role])} is ${ROLE_LABELS[role]}. ${summary}`,
        [`conditioning:${c.cs}`],
      );
    }
    return textItem(
      `${c.story} In this example, what is ${ROLE_LABELS[role]}?`,
      cap(c[role]),
      ROLES.filter((x) => x !== role).map((x) => cap(c[x])),
      `${cap(ROLE_LABELS[role])} is ${c[role]}. ${summary}`,
      [`conditioning:${c.cs}`],
    );
  }),

  labelGen("operant-consequences", OPERANT, {
    ask: (example) => `Which operant conditioning process does this show? ${example}`,
    define: meaningOf,
    explain: (_example, label) => `This is ${label}`,
    capitalize: true,
  }),

  labelGen("schedules", SCHEDULES, {
    ask: (example) => `Which reinforcement schedule does this describe? ${example}`,
    define: meaningOf,
    explain: (_example, label) => `This is ${label}`,
    capitalize: true,
  }),

  labelGen("long-term-memory", LONG_TERM, {
    ask: (example) => `Which kind of long-term memory does this show? ${example}`,
    define: meaningOf,
    explain: (_example, label) => `This shows ${label}`,
    capitalize: true,
  }),

  gen("savings", (r) => {
    const unit = r.pick(["trials", "minutes"]);
    const original = r.int(10, 40);
    if (r.next() < 0.6) {
      const relearn = r.int(Math.ceil(original * 0.3), original - 1);
      const savings = ((original - relearn) / original) * 100;
      return pctItem(
        `Suppose it took ${original} ${unit} to learn a list of nonsense syllables perfectly, and ${relearn} ${unit} to relearn it a week later. What is the savings score?`,
        savings,
        [(relearn / original) * 100, ((original - relearn) / relearn) * 100, original - relearn],
        `Savings = (original − relearning) ÷ original × 100 = (${original} − ${relearn}) ÷ ${original} × 100 ${eq(savings, 1)} ${pct1(savings)}.`,
      );
    }
    const savings = r.pick([20, 25, 40, 50, 60, 75, 80]);
    const relearn = (original * (100 - savings)) / 100;
    if (!Number.isInteger(relearn)) return null;
    return numItem({
      q: `Suppose it took ${original} ${unit} to learn a list perfectly, and the savings score on relearning a week later was ${savings}%. How long did relearning take?`,
      ans: relearn,
      wrong: [(original * savings) / 100, original],
      format: (x) => `${n(Math.round(x))} ${unit}`,
      why: `Relearning = original × (100% − savings) = ${original} × ${100 - savings}% = ${n(relearn)} ${unit}.`,
    });
  }),

  gen("chunking", (r) => {
    const size = r.pick([2, 3, 4]);
    const chunks = r.int(2, 6);
    const digits = size * chunks;
    return numItem({
      q: `A ${digits}-digit number is remembered as groups of ${size} digits. How many chunks must short-term memory hold?`,
      ans: chunks,
      wrong: [digits, digits - size, size],
      format: (x) => `${n(x)} chunk${x === 1 ? "" : "s"}`,
      why: `${digits} ÷ ${size} = ${chunks} chunks, so short-term memory holds ${chunks} units instead of ${digits} separate digits; its usual span is about 7 ± 2 items.`,
    });
  }),

  listGen("memory-facts", MEMORY_ITEMS),
];

// ─── ch-6 Motivation & Emotion ──────────────────────────────────────────────────────────────

const motivationFacts: FactRow[] = [
  [
    "instinct theory",
    "the view that behaviour is driven by inborn, unlearned patterns common to a whole species",
    undefined,
    "theory",
  ],
  [
    "drive-reduction theory",
    "the idea that a physiological need creates a tense state that motivates us to satisfy the need and restore balance",
    undefined,
    "theory",
  ],
  [
    "arousal theory",
    "the idea that people are motivated to keep an optimal level of arousal, neither bored nor overstimulated",
    undefined,
    "theory",
  ],
  [
    "incentive theory",
    "the idea that behaviour is pulled by external rewards and the wish to avoid punishments",
    undefined,
    "theory",
  ],
  [
    "Maslow's hierarchy of needs",
    "the theory that basic needs must be met before higher needs, rising to self-actualisation",
    undefined,
    "theory",
  ],
  [
    "self-determination theory",
    "the theory that people are motivated by needs for competence, autonomy and relatedness",
    undefined,
    "theory",
  ],
  [
    "homeostasis",
    "the body's tendency to keep a steady internal state, such as a constant temperature",
    undefined,
    "concept",
  ],
  [
    "intrinsic motivation",
    "the desire to do something for its own sake, because it is enjoyable or satisfying",
    "A student reads about the history of mathematics in her free time just because she finds it fascinating.",
    "concept",
  ],
  [
    "extrinsic motivation",
    "the desire to do something to gain a reward or avoid a punishment",
    "A student studies a subject he finds dull only because he wants to win a scholarship.",
    "concept",
  ],
  [
    "the Yerkes–Dodson law",
    "the principle that performance is best at a moderate level of arousal, and at a lower level for difficult tasks",
    undefined,
    "concept",
  ],
  [
    "achievement motivation",
    "a desire for significant accomplishment and for mastering skills and ideas",
    undefined,
    "concept",
  ],
  [
    "the set point",
    "the weight level that the body tries to maintain by adjusting hunger and metabolism",
    undefined,
    "concept",
  ],
  [
    "the James–Lange theory",
    "the theory that we feel emotion because we notice our body's physical reaction to a stimulus",
    undefined,
    "emotion",
  ],
  [
    "the Cannon–Bard theory",
    "the theory that bodily arousal and the felt emotion happen at the same time, independently of each other",
    undefined,
    "emotion",
  ],
  [
    "the two-factor theory",
    "Schachter and Singer's theory that emotion comes from physical arousal plus a cognitive label for that arousal",
    undefined,
    "emotion",
  ],
  [
    "cognitive appraisal theory",
    "Lazarus's theory that our interpretation of an event determines which emotion we feel",
    undefined,
    "emotion",
  ],
  [
    "the facial feedback hypothesis",
    "the idea that our facial expressions can influence the emotions we feel",
    "A woman who makes herself smile while waiting for a late bus notices that she starts to feel a little less annoyed.",
    "emotion",
  ],
  [
    "a stressor",
    "an event or situation that we judge to be threatening or challenging",
    undefined,
    "stress",
  ],
  [
    "the general adaptation syndrome",
    "Selye's three-stage pattern of the body's response to prolonged stress: alarm, resistance and exhaustion",
    undefined,
    "stress",
  ],
  [
    "the fight-or-flight response",
    "a rapid sympathetic reaction that prepares the body to confront or escape a threat",
    undefined,
    "stress",
  ],
  [
    "the Type A behaviour pattern",
    "a competitive, hard-driving, impatient and easily angered style of behaviour",
    undefined,
    "stress",
  ],
  [
    "the Type B behaviour pattern",
    "an easy-going, relaxed style of behaviour",
    undefined,
    "stress",
  ],
  [
    "problem-focused coping",
    "dealing with stress by tackling the stressor directly",
    "A student worried about failing makes a study timetable and asks the teacher for extra help.",
    "stress",
  ],
  [
    "emotion-focused coping",
    "dealing with stress by managing one's emotional reaction to it",
    "A student worried about an exam goes for a run and talks with friends to calm down.",
    "stress",
  ],
  [
    "ghrelin",
    "a hormone released by an empty stomach that sends 'I'm hungry' signals to the brain",
    undefined,
    "hunger",
  ],
  [
    "leptin",
    "a hormone released by fat cells that signals the brain to reduce appetite",
    undefined,
    "hunger",
  ],
  [
    "anorexia nervosa",
    "an eating disorder in which a person keeps to a starvation diet despite being significantly underweight",
    undefined,
    "hunger",
  ],
  [
    "bulimia nervosa",
    "an eating disorder of repeated binge eating followed by vomiting, laxative use, fasting or excessive exercise",
    undefined,
    "hunger",
  ],
];

const MASLOW: Readonly<Record<string, readonly string[]>> = {
  "physiological needs": [
    "Finding food and water after a long journey.",
    "Getting enough sleep after several restless nights.",
  ],
  "safety needs": [
    "Moving to a neighbourhood with less crime.",
    "Wanting a secure job so the rent can always be paid.",
  ],
  "belongingness and love needs": [
    "Joining a club to make friends in a new town.",
    "Wanting to feel accepted by one's classmates.",
  ],
  "esteem needs": [
    "Wanting recognition and respect for one's work.",
    "Working hard to feel competent and confident.",
  ],
  "self-actualisation": [
    "Becoming the best painter one can be, for the sake of personal growth.",
    "Taking up a challenging new interest simply to fulfil one's potential.",
  ],
};

const EMOTION_THEORIES: Readonly<Record<string, readonly string[]>> = {
  "the James–Lange theory": [
    "I notice that I am trembling and my heart is pounding, so I realise I must be afraid.",
    "We feel sad because we cry, not the other way round.",
  ],
  "the Cannon–Bard theory": [
    "My heart races and I feel afraid at the very same moment, as the brain sends both signals at once.",
    "The racing heart and the feeling of fear happen together, neither causing the other.",
  ],
  "the two-factor theory": [
    "My heart is pounding; seeing that everyone around me is cheering, I decide that what I feel is excitement.",
    "The same physical arousal can be felt as anger or joy depending on how we label it.",
  ],
  "cognitive appraisal theory": [
    "Whether I feel fear or eagerness before an exam depends on whether I judge it a threat or a challenge.",
    "Two students fail the same quiz; one sees it as a disaster, the other as useful feedback, and they feel different emotions.",
  ],
};

const DEFENCES: Readonly<Record<string, readonly string[]>> = {
  displacement: [
    "After being shouted at by his boss, a man comes home and shouts at his younger brother.",
    "Angry after losing a match, a footballer kicks the dressing-room door.",
  ],
  projection: [
    "A student who dislikes a classmate insists that it is the classmate who dislikes her.",
    "A man who is tempted to cheat on his wife keeps accusing her of being unfaithful.",
  ],
  rationalisation: [
    "After failing to get a job, a man says he never really wanted it anyway.",
    "A student who did not study for a test tells herself that marks do not really matter.",
  ],
  denial: [
    "A heavy smoker refuses to believe that smoking harms health, despite clear evidence.",
    "A patient told she has a serious illness insists that the doctors must have made a mistake.",
  ],
  repression: [
    "A woman cannot remember anything about a frightening accident she was in as a child.",
    "A man has no memory of being bullied as a child, although his family remembers it clearly.",
  ],
  sublimation: [
    "A young man with strong aggressive urges channels them into becoming a successful boxer.",
    "A woman channels her frustration into writing powerful poems.",
  ],
  "reaction formation": [
    "A man who secretly feels hostile towards his neighbour is excessively friendly to him.",
    "A man who is secretly attracted to a colleague acts as if he strongly dislikes her.",
  ],
  regression: [
    "Under the stress of a new baby in the family, a 7-year-old starts sucking his thumb again.",
    "After failing an exam, a university student stays in bed and wants his mother to look after him like a small child.",
  ],
};

const STRESS_ITEMS: readonly FixedItem[] = [
  [
    "In Selye's general adaptation syndrome, what happens in the alarm stage?",
    "The sympathetic nervous system is suddenly activated to meet the stressor",
    [
      "The body stays aroused for a long time as it tries to cope",
      "The body's reserves run down and illness becomes more likely",
      "The person denies that the stressor exists",
    ],
    "The GAS runs alarm (sudden sympathetic arousal), resistance (continued arousal while coping) and exhaustion (reserves depleted).",
  ],
  [
    "In Selye's general adaptation syndrome, what happens in the resistance stage?",
    "The body stays aroused for a long time as it tries to cope",
    [
      "The sympathetic nervous system is suddenly activated for the first time",
      "The body's reserves run down and illness becomes more likely",
      "The stressor is forgotten and arousal stops at once",
    ],
    "In the resistance stage, temperature, blood pressure and breathing stay high while stress hormones keep flowing.",
  ],
  [
    "In Selye's general adaptation syndrome, what happens in the exhaustion stage?",
    "The body's reserves run down and illness becomes more likely",
    [
      "The sympathetic nervous system is suddenly activated for the first time",
      "The body stays aroused while coping successfully",
      "The body becomes immune to all stressors",
    ],
    "With prolonged stress the body's reserves are depleted, leaving it more open to illness.",
  ],
  [
    "According to the Yerkes–Dodson law, at what level of arousal is performance on a simple, well-practised task usually best?",
    "A fairly high level",
    ["A very low level", "Zero arousal, as when asleep", "Arousal makes no difference"],
    "Easy tasks are done best at fairly high arousal; difficult tasks are done best at lower arousal.",
  ],
  [
    "Which part of the brain plays a central role in regulating hunger?",
    "The hypothalamus",
    ["The cerebellum", "The occipital lobe", "The medulla"],
    "Areas of the hypothalamus monitor blood chemistry and hormones such as ghrelin and leptin to regulate hunger.",
  ],
  [
    "Which of these is an example of problem-focused coping?",
    "Making a timetable to prepare for exams",
    [
      "Going for a run to calm down",
      "Talking with a friend about one's worries",
      "Meditating to feel less anxious",
    ],
    "Problem-focused coping tackles the stressor itself; the other options manage the emotional reaction.",
  ],
  [
    "Which of these is an example of emotion-focused coping?",
    "Practising deep breathing to calm down before an exam",
    [
      "Asking the teacher to explain a difficult topic",
      "Making a study plan for the exam",
      "Forming a study group to cover the syllabus",
    ],
    "Emotion-focused coping manages feelings; the other options deal with the stressor directly.",
  ],
];

const BMI_BANDS: ReadonlyArray<readonly [label: string, low: number, high: number]> = [
  ["underweight", 0, 18.5],
  ["normal weight", 18.5, 25],
  ["overweight", 25, 30],
  ["obese", 30, 100],
];

const motivationGens: Generator[] = [
  labelGen("maslow", MASLOW, {
    ask: (example) =>
      `Which level of Maslow's hierarchy of needs does this mainly reflect? ${example}`,
    define: meaningOf,
    explain: (_example, level) => `This reflects ${level}`,
    capitalize: true,
  }),

  labelGen("emotion-theories", EMOTION_THEORIES, {
    ask: (statement) => `Which theory of emotion does this statement fit best? "${statement}"`,
    define: meaningOf,
    explain: (_statement, theory) => `This fits ${theory}`,
    capitalize: true,
  }),

  labelGen("defences", DEFENCES, {
    ask: (example) => `Which defence mechanism does this illustrate? ${example}`,
    define: meaningOf,
    explain: (_example, label) => `This illustrates ${label}`,
    capitalize: true,
  }),

  groupGen(
    "intrinsic-extrinsic",
    {
      "intrinsic motivation": [
        "reading novels purely for pleasure",
        "solving puzzles because they are fun",
        "playing football with friends just for enjoyment",
        "learning to draw out of curiosity",
      ],
      "extrinsic motivation": [
        "studying hard only to win a scholarship",
        "working overtime for the extra pay",
        "tidying a room only to avoid being punished",
        "entering a competition only for the prize money",
      ],
    },
    {
      ask: (label) => `Which of these is driven by ${label}?`,
      askNot: (label) => `Which of these is NOT driven by ${label}?`,
      explain: (item, label) => `${item} is driven by ${label}`,
      explainMembers: (items, label) => `${listJoin(items)} are each driven by ${label}`,
      capitalize: true,
    },
  ),

  gen("bmi", (r) => {
    const height = r.int(150, 195);
    const weight = r.int(45, 115);
    const metres = height / 100;
    const bmi = weight / (metres * metres);
    if (r.next() < 0.5) {
      return numItem({
        q: `Body mass index (BMI) = weight in kg ÷ (height in m)². What is the BMI of a person who weighs ${weight} kg and is ${f2(metres)} m tall?`,
        ans: bmi,
        wrong: [weight / metres, weight / (metres * 2)],
        format: f1,
        why: `BMI = ${weight} ÷ (${f2(metres)} × ${f2(metres)}) = ${weight} ÷ ${fixed(metres * metres, 4)} ${eq(bmi, 1)} ${f1(bmi)}.`,
      });
    }
    if (BMI_BANDS.some(([, low]) => low > 0 && Math.abs(bmi - low) < 0.15)) return null;
    const band = BMI_BANDS.find(([, low, high]) => bmi >= low && bmi < high) ?? BMI_BANDS[0];
    return textItem(
      `Using the adult BMI categories (below 18.5 underweight; 18.5–24.9 normal weight; 25–29.9 overweight; 30 or more obese), which category fits a person who weighs ${weight} kg and is ${f2(metres)} m tall?`,
      cap(band[0]),
      BMI_BANDS.filter(([label]) => label !== band[0]).map(([label]) => cap(label)),
      `BMI = ${weight} ÷ ${f2(metres)}² ${eq(bmi, 1)} ${f1(bmi)}, which falls in the ${band[0]} range.`,
    );
  }),

  listGen("stress-facts", STRESS_ITEMS),
];

// ─── ch-7 Developmental Psychology ──────────────────────────────────────────────────────────

const developmentFacts: FactRow[] = [
  [
    "the zygote",
    "the fertilised egg during its first two weeks of rapid cell division",
    undefined,
    "prenatal",
  ],
  [
    "the embryo",
    "the developing human from about two weeks to eight weeks after conception, while the organs begin to form",
    undefined,
    "prenatal",
  ],
  [
    "the fetus",
    "the developing human from nine weeks after conception until birth",
    undefined,
    "prenatal",
  ],
  [
    "a teratogen",
    "any agent, such as a drug, chemical or virus, that can harm a developing baby before birth",
    undefined,
    "prenatal",
  ],
  [
    "fetal alcohol syndrome",
    "physical and mental abnormalities in a child caused by the mother's heavy drinking during pregnancy",
    undefined,
    "prenatal",
  ],
  // Frameworks, kept apart from the processes so that the processes' examples never fit them.
  [
    "a schema",
    "a mental framework that organises and interprets information",
    undefined,
    "framework",
  ],
  [
    "the zone of proximal development",
    "Vygotsky's term for the gap between what a child can do alone and what the child can do with help",
    undefined,
    "framework",
  ],
  [
    "assimilation",
    "interpreting new experiences in terms of the schemas one already has",
    "A toddler who knows the word 'dog' sees a cow for the first time and calls it 'dog'.",
    "cognitive",
  ],
  [
    "accommodation",
    "adjusting existing schemas, or creating new ones, to fit new information",
    "A toddler learns that the big animal that moos is a cow, not a kind of dog.",
    "cognitive",
  ],
  [
    "object permanence",
    "the awareness that things continue to exist even when they cannot be seen",
    "A baby keeps searching under a blanket for a toy she watched being hidden there.",
    "cognitive",
  ],
  [
    "conservation",
    "the understanding that an amount stays the same despite changes in its shape or appearance",
    "A child knows that water poured from a short, wide glass into a tall, thin glass is still the same amount.",
    "cognitive",
  ],
  [
    "egocentrism",
    "a young child's difficulty in seeing things from another person's point of view",
    "A 4-year-old covers her own eyes and believes that no one can see her.",
    "cognitive",
  ],
  [
    "scaffolding",
    "temporary support from a more skilled person that is withdrawn as the learner becomes able to work alone",
    "A tutor gives a pupil hints at each step of a maths problem and then gradually stops giving them.",
    "cognitive",
  ],
  [
    "attachment",
    "an emotional bond with another person, shown in infants by seeking closeness to the caregiver",
    undefined,
    "early",
  ],
  [
    "imprinting",
    "the process by which some animals, such as ducklings, form strong attachments soon after birth or hatching",
    undefined,
    "early",
  ],
  [
    "stranger anxiety",
    "the fear of unfamiliar people that infants commonly show from about 8 months of age",
    undefined,
    "early",
  ],
  [
    "a critical period",
    "an optimal period early in life when exposure to certain stimuli or experiences is needed for normal development",
    undefined,
    "early",
  ],
  [
    "temperament",
    "a person's typical emotional reactivity and intensity, visible from early infancy",
    undefined,
    "early",
  ],
  [
    "maturation",
    "biological growth processes that bring orderly changes in behaviour, largely unaffected by experience",
    undefined,
    "early",
  ],
  [
    "the cephalocaudal principle",
    "the pattern in which growth and control proceed from the head downward",
    "A baby can hold up its head well before it can sit, and sit before it can walk.",
    "growth",
  ],
  [
    "the proximodistal principle",
    "the pattern in which growth and control proceed from the centre of the body outward",
    "A baby controls its shoulders and arms before it can use its fingers precisely.",
    "growth",
  ],
  [
    "puberty",
    "the period of sexual maturation during which a person becomes able to reproduce",
    undefined,
    "growth",
  ],
  [
    "crystallised intelligence",
    "accumulated knowledge and verbal skills, which tend to grow with age",
    undefined,
    "growth",
  ],
  [
    "fluid intelligence",
    "the ability to reason quickly and abstractly, which tends to decline in later adulthood",
    undefined,
    "growth",
  ],
  [
    "Jean Piaget",
    "the Swiss psychologist who proposed four stages of cognitive development in children",
    undefined,
    "person",
  ],
  [
    "Lev Vygotsky",
    "the Russian psychologist who stressed social interaction and the zone of proximal development in learning",
    undefined,
    "person",
  ],
  [
    "Erik Erikson",
    "the psychologist who described eight psychosocial stages across the lifespan, each with its own crisis",
    undefined,
    "person",
  ],
  [
    "Lawrence Kohlberg",
    "the psychologist who proposed preconventional, conventional and postconventional levels of moral reasoning",
    undefined,
    "person",
  ],
  [
    "Mary Ainsworth",
    "the psychologist who devised the 'Strange Situation' to classify infants' attachment",
    undefined,
    "person",
  ],
  [
    "John Bowlby",
    "the British psychiatrist who proposed that infants have an inborn need to form an attachment to a caregiver",
    undefined,
    "person",
  ],
  [
    "Harry Harlow",
    "the researcher whose infant monkeys preferred a soft cloth 'mother' to a wire one that gave milk",
    undefined,
    "person",
  ],
  [
    "Diana Baumrind",
    "the psychologist who identified authoritarian, permissive and authoritative parenting styles",
    undefined,
    "person",
  ],
  [
    "Konrad Lorenz",
    "the scientist who showed that newly hatched goslings imprint on the first moving object they see",
    undefined,
    "person",
  ],
];

const PIAGET: Readonly<Record<string, readonly string[]>> = {
  "the sensorimotor stage": [
    "An 8-month-old explores the world by putting objects in her mouth and shaking them.",
    "A baby gradually learns that a toy still exists after it is hidden under a blanket.",
  ],
  "the preoperational stage": [
    "A 4-year-old uses a banana as a pretend telephone but thinks a tall, thin glass holds more juice than a short, wide one.",
    "A 3-year-old believes the moon follows her because it seems to move when she walks.",
  ],
  "the concrete operational stage": [
    "A 9-year-old understands that a squashed ball of clay still has the same amount of clay but struggles with purely abstract problems.",
    "An 8-year-old can sort her stamps by country and size and do simple arithmetic in her head.",
  ],
  "the formal operational stage": [
    "A 15-year-old tests hypotheses systematically and argues about abstract ideas such as justice.",
    "A teenager reasons about 'what if' situations that he has never experienced.",
  ],
};

const ERIKSON: Readonly<Record<string, readonly string[]>> = {
  "trust versus mistrust": [
    "An infant whose cries are reliably answered with feeding and comfort comes to see the world as safe.",
    "A baby whose caregivers are often absent or harsh comes to expect the world to be unpredictable.",
  ],
  "autonomy versus shame and doubt": [
    "A 2-year-old insists on feeding and dressing herself and is upset when not allowed to try.",
    "A toddler who is scolded for every accident during toilet training starts to doubt her own abilities.",
  ],
  "initiative versus guilt": [
    "A 4-year-old plans games and starts activities with friends, but feels guilty when scolded for being too bossy.",
    "A 5-year-old eagerly sets up a pretend shop and directs his friends' roles in the game.",
  ],
  "industry versus inferiority": [
    "A 9-year-old works hard to master reading and football and feels proud when he succeeds.",
    "A 10-year-old who keeps falling behind her classmates in schoolwork starts to feel incompetent.",
  ],
  "identity versus role confusion": [
    "A 16-year-old tries out different styles, friendships and career ideas while asking 'Who am I?'.",
    "A teenager unsure of her own values keeps changing her plans to match whichever friends she is with.",
  ],
  "intimacy versus isolation": [
    "A 25-year-old works at forming a close, committed relationship.",
    "A young adult who fears getting close to anyone keeps ending relationships and feels lonely.",
  ],
  "generativity versus stagnation": [
    "A 45-year-old finds meaning in raising her children and mentoring young colleagues.",
    "A middle-aged man feels his life has no purpose because he contributes nothing to the next generation.",
  ],
  "integrity versus despair": [
    "A 75-year-old looks back on her life with a sense of satisfaction and acceptance.",
    "An 80-year-old is full of regret, feeling that her life was wasted and that it is too late to change.",
  ],
};

const KOHLBERG: Readonly<Record<string, readonly string[]>> = {
  "stage 1 (obedience and punishment)": [
    "\"You shouldn't steal, because you'll be punished if you get caught.\"",
  ],
  "stage 2 (self-interest)": [
    '"Help your classmate today, because then he\'ll help you tomorrow."',
  ],
  "stage 3 (good boy–good girl)": [
    "\"Don't cheat, because your friends and family will think you're a bad person.\"",
  ],
  "stage 4 (law and order)": [
    '"You must obey the law, because society would fall apart if everyone broke the rules."',
  ],
  "stage 5 (social contract)": [
    '"Laws are agreements made to protect people\'s rights, so an unjust law should be changed by agreement."',
  ],
  "stage 6 (universal ethical principles)": [
    '"I must follow my conscience about justice and human dignity, even if the law says otherwise."',
  ],
};

const KOHLBERG_LEVELS: Readonly<Record<string, string>> = {
  "stage 1 (obedience and punishment)": "the preconventional level",
  "stage 2 (self-interest)": "the preconventional level",
  "stage 3 (good boy–good girl)": "the conventional level",
  "stage 4 (law and order)": "the conventional level",
  "stage 5 (social contract)": "the postconventional level",
  "stage 6 (universal ethical principles)": "the postconventional level",
};

const PARENTING: Readonly<Record<string, readonly string[]>> = {
  "authoritative parenting": [
    "Parents set clear rules and explain the reasons for them, while being warm and listening to their children's views.",
    "A mother insists on a bedtime but discusses it with her son and is open to changing it as he grows.",
  ],
  "authoritarian parenting": [
    "Parents impose strict rules and expect obedience without question: 'Because I said so.'",
    "A father punishes his daughter harshly for any disobedience and never explains his rules.",
  ],
  "permissive parenting": [
    "Parents are warm and loving but make few demands and rarely enforce any rules.",
    "A mother lets her son decide his own bedtime and what he eats, because she doesn't want to upset him.",
  ],
  "neglectful (uninvolved) parenting": [
    "Parents make few demands and show little warmth or interest in their child's life.",
    "A father rarely knows where his son is and pays little attention to his needs.",
  ],
};

const ATTACHMENT: Readonly<Record<string, readonly string[]>> = {
  "secure attachment": [
    "In the Strange Situation, an infant explores happily while the mother is present, is distressed when she leaves, and is quickly comforted when she returns.",
    "A toddler uses her father as a safe base, exploring the room and returning to him now and then for comfort.",
  ],
  "insecure-avoidant attachment": [
    "In the Strange Situation, an infant shows little distress when the mother leaves and ignores or avoids her when she returns.",
    "A 1-year-old seems indifferent to whether his mother is in the room and does not seek comfort from her when upset.",
  ],
  "insecure-resistant (ambivalent) attachment": [
    "In the Strange Situation, an infant is very upset when the mother leaves, then clings to her and pushes her away by turns when she returns.",
    "A 1-year-old stays close to her mother instead of exploring and, after a short separation, is both clingy and angry.",
  ],
  "disorganised attachment": [
    "In the Strange Situation, an infant behaves in confused, contradictory ways on the mother's return, such as approaching her and then freezing.",
    "A 1-year-old seems frightened of her caregiver and shows no consistent way of seeking comfort.",
  ],
};

/** Months → "8 years 6 months". */
function yearsMonths(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  const years = `${y} year${y === 1 ? "" : "s"}`;
  return m === 0 ? years : `${years} ${m} month${m === 1 ? "" : "s"}`;
}

const developmentGens: Generator[] = [
  labelGen("piaget-stages", PIAGET, {
    ask: (example) => `Which of Piaget's stages does this describe? ${example}`,
    define: meaningOf,
    explain: (_example, stage) => `This describes ${stage}`,
    capitalize: true,
  }),

  labelGen("erikson-stages", ERIKSON, {
    ask: (example) => `Which of Erikson's psychosocial stages does this describe? ${example}`,
    define: meaningOf,
    explain: (_example, stage) => `This describes the stage of ${stage}`,
    capitalize: true,
  }),

  labelGen("kohlberg-stages", KOHLBERG, {
    ask: (statement) =>
      `Which of Kohlberg's stages of moral reasoning does this statement reflect? ${statement}`,
    define: meaningOf,
    explain: (_statement, stage) => `This reflects ${stage}, part of ${KOHLBERG_LEVELS[stage]}`,
    capitalize: true,
  }),

  labelGen("parenting-styles", PARENTING, {
    ask: (example) => `Which parenting style does this describe? ${example}`,
    define: meaningOf,
    explain: (_example, style) => `This describes ${style}`,
    capitalize: true,
  }),

  labelGen("attachment-styles", ATTACHMENT, {
    ask: (example) => `Which attachment pattern does this describe? ${example}`,
    define: meaningOf,
    explain: (_example, style) => `This describes ${style}`,
    capitalize: true,
  }),

  gen("ratio-iq", (r) => {
    const ageYears = r.int(5, 14);
    const age = ageYears * 12;
    if (r.next() < 0.6) {
      const mental = age + r.int(-30, 36);
      if (mental < 36 || mental === age) return null;
      const iq = (mental / age) * 100;
      // A common slip: reading "8 years 6 months" as 8.6 years.
      const asDecimal = Number(`${Math.floor(mental / 12)}.${mental % 12}`);
      return numItem({
        q: `Using the ratio formula IQ = (mental age ÷ chronological age) × 100, what is the IQ of a child aged ${ageYears} whose mental age is ${yearsMonths(mental)}? Give it to the nearest whole number.`,
        ans: Math.round(iq),
        wrong: [
          Math.round((age / mental) * 100),
          Math.round((asDecimal / ageYears) * 100),
          100 + (mental - age),
        ],
        format: n,
        why: `${yearsMonths(mental)} = ${mental} months and ${ageYears} years = ${age} months, so IQ = ${mental} ÷ ${age} × 100 ${eq(iq, 0)} ${n(Math.round(iq))}. (Modern tests use deviation IQs instead.)`,
      });
    }
    const iq = r.pick([75, 80, 90, 110, 120, 125, 130, 150]);
    const mental = (age * iq) / 100;
    if (!Number.isInteger(mental)) return null;
    return numItem({
      q: `Using the ratio formula IQ = (mental age ÷ chronological age) × 100, what is the mental age of a ${ageYears}-year-old with an IQ of ${iq}?`,
      ans: mental,
      wrong: [(age * 100) / iq, age + (iq - 100), age],
      format: (x) => yearsMonths(Math.round(x)),
      why: `Mental age = IQ × chronological age ÷ 100 = ${iq} × ${age} months ÷ 100 = ${mental} months = ${yearsMonths(mental)}.`,
    });
  }),
];

// ─── ch-8 Social Psychology ─────────────────────────────────────────────────────────────────

const socialFacts: FactRow[] = [
  [
    "the fundamental attribution error",
    "the tendency to overestimate personality and underestimate the situation when explaining other people's behaviour",
    "When a classmate arrives late, you assume he is lazy, without considering that his bus may have broken down.",
    "cognition",
  ],
  [
    "the self-serving bias",
    "the tendency to credit ourselves for successes and to blame outside factors for failures",
    "A student says her high mark shows her intelligence but blames a low mark on an unfair teacher.",
    "cognition",
  ],
  [
    "cognitive dissonance",
    "the discomfort felt when our actions conflict with our beliefs, which pushes us to change one of them",
    undefined,
    "cognition",
  ],
  [
    "the just-world phenomenon",
    "the tendency to believe that people get what they deserve and deserve what they get",
    undefined,
    "cognition",
  ],
  [
    "the halo effect",
    "the tendency for one good quality, such as attractiveness, to colour our judgment of a person's other qualities",
    undefined,
    "cognition",
  ],
  [
    "a stereotype",
    "a generalised, often oversimplified belief about a group of people",
    undefined,
    "attitude",
  ],
  [
    "prejudice",
    "an unjustified, usually negative attitude toward a group and its members",
    undefined,
    "attitude",
  ],
  [
    "discrimination",
    "unjustified negative behaviour toward a group or its members",
    undefined,
    "attitude",
  ],
  [
    "in-group bias",
    "the tendency to favour one's own group over other groups",
    undefined,
    "attitude",
  ],
  [
    "conformity",
    "adjusting one's behaviour or thinking to match a group standard",
    undefined,
    "influence",
  ],
  [
    "obedience",
    "following the direct orders of an authority figure",
    "A nurse gives a patient a dose she thinks is too high because the doctor in charge orders her to.",
    "influence",
  ],
  [
    "compliance",
    "agreeing to a direct request from someone who has no authority over you",
    "A shopper agrees to fill in a short questionnaire when a stranger in the street politely asks him to.",
    "influence",
  ],
  [
    "normative social influence",
    "influence that comes from wanting to be accepted and to avoid rejection",
    undefined,
    "influence",
  ],
  [
    "informational social influence",
    "influence that comes from accepting other people's opinions as evidence about what is true",
    undefined,
    "influence",
  ],
  [
    "social facilitation",
    "better performance on simple or well-learned tasks when other people are present",
    undefined,
    "group",
  ],
  [
    "social loafing",
    "the tendency to put in less effort when working in a group toward a shared goal",
    undefined,
    "group",
  ],
  [
    "deindividuation",
    "the loss of self-awareness and self-restraint in group situations that encourage arousal and anonymity",
    undefined,
    "group",
  ],
  [
    "groupthink",
    "a way of thinking in which the wish for harmony in a decision-making group overrides a realistic look at the alternatives",
    undefined,
    "group",
  ],
  [
    "group polarisation",
    "the strengthening of a group's existing views through discussion within the group",
    undefined,
    "group",
  ],
  [
    "the bystander effect",
    "the tendency for any one bystander to be less likely to help when other bystanders are present",
    undefined,
    "group",
  ],
  [
    "the mere exposure effect",
    "the tendency for repeated exposure to something to increase our liking of it",
    undefined,
    "relations",
  ],
  ["altruism", "unselfish concern for the welfare of others", undefined, "relations"],
  [
    "the reciprocity norm",
    "the expectation that we should return help, and not harm, to those who have helped us",
    undefined,
    "relations",
  ],
  [
    "social exchange theory",
    "the theory that our social behaviour aims to maximise our benefits and minimise our costs",
    undefined,
    "relations",
  ],
  [
    "Solomon Asch",
    "the psychologist whose line-judgment experiments showed people conforming to an obviously wrong group answer",
    undefined,
    "person",
  ],
  [
    "Stanley Milgram",
    "the psychologist whose experiments showed that many people would obey orders to give what they believed were dangerous electric shocks",
    undefined,
    "person",
  ],
  [
    "Philip Zimbardo",
    "the psychologist who ran the 1971 Stanford prison simulation, in which students playing guards became abusive",
    undefined,
    "person",
  ],
  [
    "Leon Festinger",
    "the psychologist who proposed the theory of cognitive dissonance",
    undefined,
    "person",
  ],
  [
    "Muzafer Sherif",
    "the psychologist whose Robbers Cave study showed how competition between groups of boys bred hostility and shared goals reduced it",
    undefined,
    "person",
  ],
  [
    "Fritz Heider",
    "the psychologist who founded attribution theory, distinguishing situational from dispositional causes of behaviour",
    undefined,
    "person",
  ],
  [
    "Henri Tajfel",
    "the psychologist who developed social identity theory to explain favouritism toward one's own group",
    undefined,
    "person",
  ],
];

const PERSUASION: Readonly<Record<string, readonly string[]>> = {
  "the foot-in-the-door technique": [
    "A charity first asks you to sign a petition, then a week later asks you to volunteer for a whole weekend.",
    "A friend borrows a pen, then a notebook, and finally asks to copy your entire assignment.",
  ],
  "the door-in-the-face technique": [
    "A fundraiser first asks for a very large donation, which you refuse, then asks for a much smaller one.",
    "A student asks a teacher for a two-week extension, is refused, and then asks for two extra days.",
  ],
  "the low-ball technique": [
    "A car dealer agrees a low price with you, then adds extra charges once you have committed to buying.",
    "A friend gets you to agree to help him move, and only then mentions that he lives on the fifth floor with no lift.",
  ],
  "the that's-not-all technique": [
    "Before you can decide, a seller says, 'And that's not all: I'll add a free cover and a second charger.'",
    "A TV advert keeps adding free extras to the offer while the price stays the same.",
  ],
};

const GROUP_EFFECTS: Readonly<Record<string, readonly string[]>> = {
  "social facilitation": [
    "A skilled runner sets her best time when racing in front of a large crowd.",
  ],
  "social loafing": [
    "In a group project, several members do little work because they expect the others to cover for them.",
  ],
  deindividuation: [
    "Hidden among a large, excited crowd, people who are normally law-abiding join in breaking shop windows.",
  ],
  groupthink: [
    "A planning committee ignores warning signs and approves a risky plan because no one wants to spoil the team's agreement.",
  ],
  "group polarisation": [
    "After discussing the issue together, a group of students who were mildly against a new rule become strongly against it.",
  ],
  "the bystander effect": [
    "A man collapses in a busy market, and each passer-by assumes someone else will call for help.",
  ],
};

const SOCIAL_ITEMS: readonly FixedItem[] = [
  [
    "In Darley and Latané's experiments, how did the number of other people present affect helping?",
    "The more people present, the less likely any one person was to help",
    [
      "The more people present, the faster people helped",
      "The number of people made no difference",
      "People helped only when they were completely alone with no one else nearby",
    ],
    "Participants who believed others were also present were slower and less likely to help: the bystander effect.",
  ],
  [
    "What happened in Zimbardo's 1971 Stanford prison simulation?",
    "Students playing guards became abusive, and the study was stopped early",
    [
      "The prisoners took over the prison",
      "All the participants stayed calm and friendly",
      "The study ran for a full year as planned",
    ],
    "Within days, some 'guards' became cruel and 'prisoners' showed distress, so the planned two-week study was ended after six days.",
  ],
  [
    "In Sherif's Robbers Cave study, what reduced the hostility between the two groups of boys?",
    "Working together on goals that needed both groups (superordinate goals)",
    [
      "Competitive games with prizes for the winners",
      "Simply spending more time near each other",
      "Lectures about the value of friendship",
    ],
    "Contact alone did not end the hostility; cooperating on shared goals, such as fixing the camp's water supply, did.",
  ],
  [
    "In Festinger and Carlsmith's study, students were paid either $1 or $20 to tell others a boring task was fun. How did the $1 group later rate the task?",
    "As more enjoyable than the $20 group did",
    [
      "As less enjoyable than the $20 group did",
      "The same as the $20 group did",
      "As the most boring task they had ever done",
    ],
    "With only $1 as a reason for lying, the students reduced their dissonance by deciding the task really was fairly enjoyable.",
  ],
];

const socialGens: Generator[] = [
  labelGen("persuasion", PERSUASION, {
    ask: (example) => `Which compliance technique does this illustrate? ${example}`,
    define: meaningOf,
    explain: (_example, label) => `This illustrates ${label}`,
    capitalize: true,
  }),

  labelGen("group-effects", GROUP_EFFECTS, {
    ask: (example) => `Which social phenomenon does this illustrate? ${example}`,
    define: meaningOf,
    explain: (_example, label) => `This illustrates ${label}`,
    capitalize: true,
  }),

  groupGen(
    "attributions",
    {
      "a dispositional (internal) attribution": [
        '"She failed the exam because she is lazy."',
        '"He won the race because he is naturally talented."',
        '"They shouted at the waiter because they are rude people."',
      ],
      "a situational (external) attribution": [
        '"He was late because the bus broke down."',
        '"She failed because the exam was unusually hard."',
        '"They shouted because the music in the restaurant was extremely loud."',
      ],
    },
    {
      ask: (label) => `Which of these statements makes ${label}?`,
      askNot: (label) => `Which of these statements does NOT make ${label}?`,
      explain: (item, label) => `${item} makes ${label}`,
    },
  ),

  groupGen(
    "stereotype-prejudice-discrimination",
    {
      "a stereotype (a belief)": [
        "believing that all engineers are poor at art",
        "assuming that older people cannot learn to use computers",
      ],
      "prejudice (a feeling)": [
        "feeling dislike for people from another region",
        "feeling uneasy around members of a different religious group",
      ],
      "discrimination (an action)": [
        "refusing to rent a house to someone because of their ethnic group",
        "paying women less than men for the same work",
      ],
    },
    {
      ask: (label) => `Which of these is an example of ${label}?`,
      capitalize: true,
    },
  ),

  gen("conformity-rates", (r) => {
    const people = r.pick([20, 25, 40, 50, 60, 80]);
    if (r.next() < 0.5) {
      const trials = r.pick([10, 12, 15]);
      const total = people * trials;
      const conforming = r.int(Math.round(total * 0.15), Math.round(total * 0.5));
      const rate = (conforming / total) * 100;
      return pctItem(
        `In a hypothetical repeat of Asch's study, ${people} participants each faced ${trials} critical trials in which the group gave a wrong answer. There were ${conforming} conforming answers in all. On what percentage of critical trials did participants conform?`,
        rate,
        [(conforming / people) * 100, 100 - rate, (conforming / trials) * 100],
        `Critical trials = ${people} × ${trials} = ${total}; ${conforming} ÷ ${total} × 100 ${eq(rate, 1)} ${pct1(rate)}.`,
      );
    }
    const share = r.pick([20, 25, 30, 40, 60, 65, 75, 80]);
    const count = (people * share) / 100;
    if (!Number.isInteger(count)) return null;
    const candidates = [
      people - count,
      share,
      count * 2,
      Math.round(count / 2),
      count + 5,
      count - 5,
    ];
    return textItem(
      `In a hypothetical conformity study with ${people} participants, ${share}% conformed at least once. How many participants is that?`,
      n(count),
      candidates.filter((x) => x > 0 && x < people).map(n),
      `${share}% of ${people} = ${people} × ${share} ÷ 100 = ${n(count)} participants.`,
    );
  }),

  gen("social-loafing", (r) => {
    const solo = r.pick([40, 50, 60, 80, 100]);
    const size = r.int(3, 8);
    const effort = r.int(55, 95);
    const group = Math.round((solo * size * effort) / 100);
    const perPerson = group / size;
    const share = (perPerson / solo) * 100;
    return pctItem(
      `In a hypothetical rope-pulling study, each person alone pulls with an average force of ${solo} kg. A group of ${size} pulling together manages ${n(group)} kg in total. What percentage of their solo effort does each member give on average?`,
      share,
      [(group / solo) * 100, 100 - share, (group / (solo * (size + 1))) * 100],
      `Each member pulls ${n(group)} ÷ ${size} ${eq(perPerson, 2)} ${f2(perPerson)} kg on average, and ${f2(perPerson)} ÷ ${solo} × 100 ${eq(share, 1)} ${pct1(share)} of the solo effort: social loafing.`,
    );
  }),

  gen("attitude-scale", (r) => {
    const items = r.int(4, 6);
    const scores = Array.from({ length: items }, () => r.int(1, 5));
    const total = scores.reduce((a, b) => a + b, 0);
    const mean = total / items;
    return numItem({
      q: `A respondent answers a ${items}-item attitude scale, each item scored from 1 (strongly disagree) to 5 (strongly agree), with these scores: ${scores.join(", ")}. What is the respondent's mean score?`,
      ans: mean,
      wrong: [
        total / (items - 1),
        (Math.max(...scores) + Math.min(...scores)) / 2,
        total / (items + 1),
      ],
      format: f2,
      why: `Total = ${scores.join(" + ")} = ${total}, and ${total} ÷ ${items} ${eq(mean, 2)} ${f2(mean)}.`,
    });
  }),

  listGen("classic-studies", SOCIAL_ITEMS),
];

const spec: CourseSpec = {
  "ch-1": { facts: introFacts, gens: introGens, genShare: 0.5 },
  "ch-2": { facts: methodFacts, gens: methodGens, genShare: 0.5 },
  "ch-3": { facts: biologyFacts, gens: biologyGens, genShare: 0.45 },
  "ch-4": { facts: senseFacts, gens: senseGens, genShare: 0.45 },
  "ch-5": { facts: learningFacts, gens: learningGens, genShare: 0.45 },
  "ch-6": { facts: motivationFacts, gens: motivationGens, genShare: 0.45 },
  "ch-7": { facts: developmentFacts, gens: developmentGens, genShare: 0.45 },
  "ch-8": { facts: socialFacts, gens: socialGens, genShare: 0.45 },
};

export default spec;
