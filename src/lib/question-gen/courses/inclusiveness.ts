/** Inclusiveness — key ideas per chapter, situation questions and a few accessibility calculations. */

import { cap, fixed, num } from "../format";
import { gen, groupGen, labelGen, numItem, pairGen, textItem } from "../helpers";
import type { CourseSpec, FactRow, Generator } from "../types";

const n = (x: number) => num(x);

/** "=" when x is exact at this many decimals, otherwise "≈". */
function eqSign(x: number, decimals: number): string {
  const scaled = x * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-9 ? "=" : "≈";
}

/** Explanation for a classification item, with a short reminder of what the label means. */
function glossed(glosses: Readonly<Record<string, string>>) {
  return (item: string, label: string) =>
    `${item}: ${label}${glosses[label] ? ` (${glosses[label]})` : ""}`;
}

/* ───────────────────────── ch-1 Understanding Diversity ───────────────────────── */

const diversityFacts: FactRow[] = [
  [
    "diversity",
    "the range of differences among people, such as ethnicity, language, religion, gender, age and ability",
    undefined,
    "core",
  ],
  [
    "inclusion",
    "actively making sure that everyone can take part fully and is valued, whatever their differences",
    undefined,
    "core",
  ],
  [
    "equity",
    "giving each person the support they need, which may differ, so that everyone has a fair chance",
    "Giving a learner with low vision a large-print exam paper while others get the standard paper.",
    "core",
  ],
  [
    "equality",
    "treating everyone the same and giving everyone the same resources",
    "Giving every learner exactly the same textbook and the same exam time.",
    "core",
  ],
  [
    "exclusion",
    "keeping people out of opportunities, services or community life",
    undefined,
    "core",
  ],
  [
    "marginalization",
    "pushing a group to the edge of society, where it has little power, voice or access to services",
    undefined,
    "core",
  ],
  [
    "discrimination",
    "treating someone unfairly because of who they are, such as their ethnicity, gender, religion or disability",
    undefined,
    "attitude",
  ],
  [
    "prejudice",
    "a negative attitude towards a person or group that is formed without knowledge or reason",
    undefined,
    "attitude",
  ],
  [
    "a stereotype",
    "an oversimplified belief that all members of a group share the same characteristics",
    "Assuming that girls cannot be good at mathematics.",
    "attitude",
  ],
  [
    "stigma",
    "a mark of shame attached to a condition or identity, which leads others to avoid or reject people",
    "A family hiding a child with epilepsy because neighbours believe the condition is a curse.",
    "attitude",
  ],
  [
    "unconscious bias",
    "attitudes or stereotypes that affect our judgements without our being aware of them",
    undefined,
    "attitude",
  ],
  [
    "ethnocentrism",
    "judging other cultures by the standards of your own and seeing your own culture as superior",
    undefined,
    "culture",
  ],
  [
    "cultural relativism",
    "understanding a culture's practices in terms of that culture's own values and context",
    undefined,
    "culture",
  ],
  [
    "multiculturalism",
    "the peaceful coexistence of several cultures in one society, each respected and valued",
    undefined,
    "culture",
  ],
  [
    "tolerance",
    "accepting and respecting beliefs and practices that differ from your own",
    undefined,
    "value",
  ],
  ["empathy", "understanding and sharing the feelings of another person", undefined, "value"],
  [
    "intersectionality",
    "the way different parts of a person's identity, such as gender, disability and poverty, combine to shape their experience of disadvantage",
    "A poor girl with a disability in a remote village facing more barriers than any one of those factors would cause alone.",
    "identity",
  ],
  [
    "gender",
    "the roles, behaviours and expectations that a society considers appropriate for women and men",
    undefined,
    "identity",
  ],
  [
    "sex",
    "the biological characteristics that define humans as female or male",
    undefined,
    "identity",
  ],
  [
    "vulnerable groups",
    "groups at higher risk of harm or exclusion, such as children, older people and people with disabilities",
    undefined,
    "identity",
  ],
  [
    "affirmative action",
    "measures that give extra support or opportunities to groups that have faced past discrimination",
    "Reserving scholarships for groups that have been under-represented at university.",
    "policy",
  ],
  [
    "social justice",
    "the fair distribution of opportunities, resources and rights in a society",
    undefined,
    "policy",
  ],
  ["human dignity", "the worth that every person has simply by being human", undefined, "policy"],
];

/** Situations that each show exactly one of these ideas (none of them is used as a fact example). */
const CONCEPT_CASES: Readonly<Record<string, readonly string[]>> = {
  ethnocentrism: [
    "A student says his own group's wedding customs are the only civilised ones and laughs at everyone else's.",
    "A visitor decides that a community's food is primitive simply because it differs from what she eats at home.",
  ],
  "cultural relativism": [
    "Before judging a neighbour's mourning custom, a teacher asks the family what it means to them and why they keep it.",
    "A researcher explains a community's marriage rules through that community's own history and values.",
  ],
  tolerance: [
    "Two neighbours of different faiths disagree about religion, but each respects the other's right to worship.",
    "A student does not share a classmate's political views but listens to them without insult.",
  ],
  empathy: [
    "A student imagines how a new classmate who speaks little Amharic feels on her first day and walks her to each lesson.",
    "A nurse tries to see a frightened patient's situation through the patient's eyes before explaining the treatment.",
  ],
  stigma: [
    "Neighbours avoid a woman after learning that she is living with HIV, and she stops going to the market.",
    "A family hides a son with a mental illness because it fears the community will see the illness as shameful.",
  ],
  marginalization: [
    "A minority community far from any road has no school, no clinic and no voice in local decisions.",
    "A group is kept out of the local council, and its needs are left out of every development plan.",
  ],
  "unconscious bias": [
    "An interviewer who believes he is completely fair keeps giving higher marks to applicants from his home town without noticing.",
    "A teacher who supports gender equality still calls on boys more often than girls without realising it.",
  ],
  intersectionality: [
    "A widowed woman with a disability in a poor rural area faces barriers that no single label of gender, disability or poverty explains.",
    "A poor girl from a minority-language family finds school harder than being a girl, being poor or speaking another language would make it on its own.",
  ],
  "affirmative action": [
    "A university admits women with slightly lower entrance scores to make up for their past under-representation.",
    "A government reserves a share of civil-service posts for qualified people with disabilities.",
  ],
};

const CONCEPT_MEANINGS: Readonly<Record<string, string>> = {
  ethnocentrism: "judging other cultures by the standards of one's own",
  "cultural relativism":
    "understanding a practice in terms of its own culture's values and context",
  tolerance: "accepting and respecting beliefs and practices that differ from one's own",
  empathy: "understanding and sharing another person's feelings",
  stigma: "a mark of shame attached to a condition or identity, which leads others to avoid people",
  marginalization:
    "pushing a group to the edge of society, with little power, voice or access to services",
  "unconscious bias": "attitudes that shape our judgements without our being aware of them",
  intersectionality:
    "several parts of a person's identity combining to shape the disadvantage they face",
  "affirmative action":
    "extra support or opportunities for groups that have faced past discrimination",
};

const diversityGens: Generator[] = [
  groupGen(
    "belief-attitude-action",
    {
      "a stereotype": [
        "believing that all people from one region are good at trade",
        "assuming that girls are naturally weak at mathematics",
        "thinking that every person with a disability needs help with everything",
        "assuming that older people cannot learn to use computers",
      ],
      prejudice: [
        "disliking a new classmate just because of their ethnic group",
        "feeling suspicious of people from another religion without knowing any of them",
        "feeling uneasy around wheelchair users without ever having met one",
      ],
      discrimination: [
        "refusing to rent a house to someone because of their religion",
        "paying women less than men for the same work",
        "turning away a qualified job applicant because they are deaf",
        "refusing to serve customers who speak a different language",
      ],
    },
    {
      ask: (label) => `Which of the following is an example of ${label}?`,
      explain: glossed({
        "a stereotype": "a fixed belief about a whole group",
        prejudice: "a negative attitude or feeling",
        discrimination: "unfair treatment, an action",
      }),
      capitalize: true,
    },
  ),
  groupGen(
    "direct-indirect",
    {
      "direct discrimination": [
        "a school refuses to admit a child because the child is blind",
        "an employer rejects an applicant only because of their religion",
        "a landlord will not rent to people from a particular ethnic group",
      ],
      "indirect discrimination": [
        "a job requires every applicant to be at least 1.80 m tall, which excludes most women",
        "a school prints every exam only in small type, which disadvantages learners with low vision",
        "a company holds all its training on a religious holy day, so some staff can never attend",
        "the only entrance to a public office has steep stairs, so wheelchair users cannot get in",
      ],
    },
    {
      ask: (label) => `Which situation is an example of ${label}?`,
      explain: glossed({
        "direct discrimination": "treating someone worse because of who they are",
        "indirect discrimination":
          "a rule or arrangement that applies to everyone but puts one group at a disadvantage",
      }),
      capitalize: true,
    },
  ),
  groupGen(
    "gender-sex",
    {
      "a gender role or expectation (social)": [
        "the expectation that only girls should fetch water",
        "the idea that men should be the main earners in a family",
        "the belief that boys should not cry",
        "the expectation that women should do all the cooking",
      ],
      "a sex characteristic (biological)": [
        "differences in sex chromosomes",
        "the ability to breastfeed a baby",
        "differences in reproductive organs",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "equity-equality",
    {
      "equity (fair support according to need)": [
        "giving a learner who is blind exam papers in Braille",
        "offering extra tutoring to learners who missed school through illness",
        "providing ramps so that wheelchair users can reach the same classroom",
      ],
      "equality (the same for everyone)": [
        "giving every learner the same textbook",
        "allowing every candidate exactly two hours for the exam",
        "giving every household the same amount of seed, whatever its size",
      ],
    },
    {
      ask: (label) => `Which of the following is an example of ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  labelGen("concept-cases", CONCEPT_CASES, {
    ask: (case_) => `Which idea does this situation show? ${case_}`,
    explain: (_case, label) => `This shows ${label}`,
    define: (label) => CONCEPT_MEANINGS[label],
    capitalize: true,
  }),
  gen("gender-parity", (r) => {
    const boys = r.int(20, 80) * 25;
    const girls = Math.round((boys * r.int(60, 125)) / 100 / 5) * 5;
    // Equal counts would make "exactly equal numbers" a second correct reading of parity.
    if (girls === boys) return null;
    const gpi = girls / boys;
    // Judged on the value students see, so 0.966… shown as 0.97 counts as parity.
    const rounded = Math.round(gpi * 100) / 100;
    const shown = rounded.toFixed(2);
    const setting = `A hypothetical woreda has ${n(girls)} girls and ${n(boys)} boys enrolled in secondary school, and equal numbers of girls and boys of that age live there. The gender parity index (GPI) is the girls' figure divided by the boys' figure.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${setting} What is the GPI, to two decimal places?`,
        ans: gpi,
        format: (x) => x.toFixed(2),
        wrong: [boys / girls, girls / (girls + boys), gpi + 0.1, gpi - 0.1],
        why: `GPI = girls ÷ boys = ${n(girls)} ÷ ${n(boys)} ${eqSign(gpi, 2)} ${shown}. A value of 1 means parity; below 1 favours boys and above 1 favours girls.`,
      });
    }
    const options = {
      boys: "A gap in favour of boys",
      girls: "A gap in favour of girls",
      parity: "Parity: no meaningful gap",
    };
    const band = rounded < 0.97 ? options.boys : rounded > 1.03 ? options.girls : options.parity;
    return textItem(
      `${setting} The GPI here is ${shown}. Using the usual convention that 0.97 to 1.03 counts as parity, what does it show?`,
      band,
      [
        options.boys,
        options.girls,
        options.parity,
        "Exactly equal numbers of girls and boys enrolled",
      ].filter((x) => x !== band),
      `${shown} is ${rounded < 0.97 ? "below 0.97, so fewer girls than boys are enrolled for their numbers" : rounded > 1.03 ? "above 1.03, so more girls than boys are enrolled for their numbers" : "between 0.97 and 1.03, close enough to 1 to count as parity, though the counts are not exactly equal"}.`,
    );
  }),
  gen("representation", (r) => {
    const seats = r.pick([60, 80, 100, 120, 150, 200, 240, 300]);
    const target = r.pick([30, 40, 50]);
    const women = r.int(Math.round(seats * 0.05), Math.round((seats * target) / 100) - 2);
    const share = (100 * women) / seats;
    const setting = `Women hold ${women} of the ${seats} seats on a hypothetical regional council, although they are about half of the population.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${setting} What percentage of the seats do women hold?`,
        ans: share,
        format: (x) => `${Number.isInteger(x) ? n(x) : fixed(x, 1)}%`,
        wrong: [100 - share, (100 * women) / (seats - women), share * 2, women],
        why: `${women} ÷ ${seats} × 100 ${eqSign(share, 1)} ${Number.isInteger(share) ? n(share) : fixed(share, 1)}%, far below their share of the population.`,
      });
    }
    const needed = (seats * target) / 100;
    return numItem({
      q: `${setting} How many more seats would women need to hold ${target}% of the seats?`,
      ans: needed - women,
      format: n,
      wrong: [needed, target - Math.round(share), seats / 2 - women, needed - women + 1],
      why: `${target}% of ${seats} seats = ${needed} seats, and ${needed} − ${women} = ${needed - women} more.`,
    });
  }),
];

/* ───────────────────────── ch-2 Inclusive Classrooms ───────────────────────── */

const classroomFacts: FactRow[] = [
  [
    "inclusive education",
    "all learners, including those with disabilities, learning together in ordinary schools with the support they need",
    undefined,
    "approach",
  ],
  [
    "special needs education",
    "education adapted for learners who need extra support because of a disability, a learning difficulty or exceptional gifts",
    undefined,
    "approach",
  ],
  [
    "segregation",
    "educating learners with disabilities separately, for example in special schools only for them",
    undefined,
    "approach",
  ],
  [
    "integration",
    "placing learners with disabilities in ordinary schools without changing the school to meet their needs",
    undefined,
    "approach",
  ],
  [
    "differentiated instruction",
    "adapting the content, process or products of teaching to fit learners' different needs",
    "Giving some learners a simpler reading text and others an extension task on the same topic.",
    "method",
  ],
  [
    "universal design for learning (UDL)",
    "planning lessons from the start with several ways to engage learners, present information and let learners show what they know",
    undefined,
    "method",
  ],
  [
    "cooperative learning",
    "learners working in small groups towards shared goals, each with a role",
    undefined,
    "method",
  ],
  [
    "peer tutoring",
    "one learner helping another to learn, under the teacher's guidance",
    undefined,
    "method",
  ],
  [
    "co-teaching",
    "a general teacher and a special needs teacher teaching the same class together",
    undefined,
    "method",
  ],
  [
    "scaffolding",
    "temporary support from a teacher that is gradually removed as the learner becomes able to work alone",
    undefined,
    "method",
  ],
  [
    "multiple means of engagement",
    "the UDL principle of offering different ways to interest and motivate learners: the 'why' of learning",
    undefined,
    "udl",
  ],
  [
    "multiple means of representation",
    "the UDL principle of presenting information in different ways, such as text, audio and pictures: the 'what' of learning",
    undefined,
    "udl",
  ],
  [
    "multiple means of action and expression",
    "the UDL principle of offering different ways for learners to show what they know: the 'how' of learning",
    undefined,
    "udl",
  ],
  [
    "the zone of proximal development",
    "the gap between what a learner can do alone and what they can do with help",
    undefined,
    "theory",
  ],
  [
    "multiple intelligences",
    "the theory that people have several distinct kinds of intelligence, such as linguistic, musical and interpersonal",
    undefined,
    "theory",
  ],
  [
    "an individualized education plan (IEP)",
    "a written plan that sets out the goals, support and services for one learner with special needs",
    undefined,
    "support",
  ],
  [
    "an accommodation",
    "a change in how a learner learns or is assessed that does not change what they are expected to learn",
    "Giving a learner with dyslexia extra time in an exam.",
    "support",
  ],
  [
    "a modification",
    "a change in what a learner is expected to learn or show",
    "Giving a learner fewer and simpler questions on the same topic.",
    "support",
  ],
  [
    "a resource room",
    "a room where learners with special needs get extra support for part of the school day",
    undefined,
    "support",
  ],
  [
    "an itinerant teacher",
    "a specialist teacher who travels between schools to support learners with special needs",
    undefined,
    "support",
  ],
  [
    "early identification",
    "finding learners' difficulties as early as possible so that support can start quickly",
    undefined,
    "assessment",
  ],
  [
    "screening",
    "a quick check to find learners who may need a fuller assessment",
    "Testing every new pupil's eyesight with a simple chart.",
    "assessment",
  ],
  [
    "formative assessment",
    "assessment during learning that is used to guide teaching",
    "Short quizzes that show the teacher what to teach again.",
    "assessment",
  ],
  [
    "summative assessment",
    "assessment at the end of a unit or course that measures what has been learned",
    "A final exam.",
    "assessment",
  ],
  [
    "positive behaviour support",
    "teaching and rewarding good behaviour instead of relying only on punishment",
    undefined,
    "climate",
  ],
  [
    "the least restrictive environment",
    "the setting closest to an ordinary classroom in which a learner with special needs can still succeed",
    undefined,
    "climate",
  ],
  [
    "the Salamanca Statement",
    "the 1994 UNESCO declaration that ordinary schools with an inclusive approach are the most effective way to fight discrimination and achieve education for all",
    undefined,
    "policy",
  ],
  [
    "Education for All",
    "the global movement, launched at Jomtien in Thailand in 1990, to give every child, young person and adult a basic education",
    undefined,
    "policy",
  ],
  [
    "Lev Vygotsky",
    "the psychologist who described the zone of proximal development",
    undefined,
    "person",
  ],
  [
    "Howard Gardner",
    "the psychologist who proposed the theory of multiple intelligences",
    undefined,
    "person",
  ],
  [
    "Maria Montessori",
    "the Italian doctor and educator who developed a child-centred method built on hands-on learning materials",
    undefined,
    "person",
  ],
  [
    "Benjamin Bloom",
    "the educational psychologist whose taxonomy sorts learning objectives into levels of thinking",
    undefined,
    "person",
  ],
];

const classroomGens: Generator[] = [
  groupGen(
    "placements",
    {
      exclusion: [
        "a child who is deaf is kept at home and never enrolled in school",
        "a school turns away a child with an intellectual disability, and no other school is offered",
      ],
      segregation: [
        "learners who are blind are taught only at a separate boarding school for the blind",
        "every learner with a disability is placed in a separate special school",
      ],
      integration: [
        "a wheelchair user joins an ordinary class, but the classroom stays upstairs and lessons are unchanged",
        "a deaf learner sits in an ordinary class with no interpreter and must cope alone",
      ],
      inclusion: [
        "a deaf learner attends the local school with a sign language interpreter, and the teacher adapts lessons",
        "the school builds ramps and the teacher plans lessons so that every learner in the class can take part",
      ],
    },
    {
      ask: (label) => `Which situation is an example of ${label}?`,
      explain: glossed({
        exclusion: "no access to education at all",
        segregation: "taught separately",
        integration: "placed in an ordinary school that does not change",
        inclusion: "the ordinary school changes so that everyone can learn together",
      }),
      capitalize: true,
    },
  ),
  groupGen(
    "accommodation-modification",
    {
      "an accommodation": [
        "extra time on a test",
        "an exam paper printed in large type",
        "answering exam questions aloud instead of in writing",
        "a seat near the board",
        "a Braille version of the exam paper",
        "rest breaks during a long test",
        "a quiet room in which to sit the exam",
      ],
      "a modification": [
        "fewer questions covering only the main ideas",
        "an easier reading text on the same topic",
        "a different, simpler set of learning goals",
        "grading against personal goals instead of the class standard",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      askNot: (label) => `Which of the following is NOT ${label}?`,
      explain: glossed({
        "an accommodation": "it changes how, not what, the learner learns or shows",
        "a modification": "it changes what the learner is expected to learn or show",
      }),
      capitalize: true,
    },
  ),
  pairGen(
    "support-needs",
    [
      ["a learner who is blind", "Braille materials and a screen reader"],
      ["a learner who is deaf", "a sign language interpreter"],
      ["a learner who uses a wheelchair", "ramps, wide doorways and a ground-floor classroom"],
      ["a learner with low vision", "large-print materials and good lighting"],
      ["a learner with dyslexia", "audiobooks and extra time for reading"],
      ["a learner with ADHD", "short tasks, clear routines and a seat away from distractions"],
      ["a gifted learner", "enrichment tasks and the chance to move ahead faster"],
    ],
    {
      ask: (who) => `Which support would most help ${who}?`,
      askReverse: (support) => `Who would be helped most by ${support}?`,
      explain: (who, support) => `${cap(support)} would most help ${who}.`,
      capitalize: true,
    },
  ),
  groupGen(
    "assessment-types",
    {
      "formative assessment": [
        "a quick quiz at the start of a lesson to see what learners remember",
        "the teacher checking pupils' work while they are still doing a task",
        "exit tickets at the end of a lesson that show what to teach again",
      ],
      "summative assessment": [
        "a final exam at the end of the semester",
        "a national school-leaving exam",
        "an end-of-unit test that counts towards the final grade",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  gen("extra-time", (r) => {
    const minutes = r.pick([45, 60, 90, 120, 150, 180]);
    const extra = r.pick([10, 20, 25, 50]);
    if ((minutes * extra) % 100 !== 0) return null;
    const added = (minutes * extra) / 100;
    const total = minutes + added;
    if (r.next() < 0.5) {
      return numItem({
        q: `A learner with low vision is allowed ${extra}% extra time on a ${minutes}-minute exam. How many minutes do they have in total?`,
        ans: total,
        unit: "minutes",
        wrong: [minutes + extra, added, minutes * (1 + extra / 10), total + added],
        why: `${extra}% of ${minutes} = ${n(added)} minutes, so the total is ${minutes} + ${n(added)} = ${n(total)} minutes.`,
      });
    }
    return numItem({
      q: `A learner with dyslexia gets ${extra}% extra time. The standard exam lasts ${minutes} minutes. How many extra minutes does the learner get?`,
      ans: added,
      unit: "minutes",
      wrong: [extra, total, minutes / extra, added * 2],
      why: `${extra}% of ${minutes} = ${minutes} × ${extra} ÷ 100 = ${n(added)} extra minutes.`,
    });
  }),
];

/* ───────────────────────── ch-3 Disability & Access ───────────────────────── */

const accessFacts: FactRow[] = [
  [
    "impairment",
    "a loss or difference in the structure or function of part of the body or mind, such as loss of sight",
    undefined,
    "concept",
  ],
  [
    "disability",
    "what results when a person's impairment meets barriers in attitudes or surroundings that stop them taking part equally",
    undefined,
    "concept",
  ],
  [
    "a barrier",
    "anything in attitudes, buildings, information or rules that stops people with impairments from taking part equally",
    "A public office that can only be reached by stairs.",
    "concept",
  ],
  [
    "the medical model of disability",
    "the view that disability is a problem in a person's body that doctors should treat or cure",
    undefined,
    "model",
  ],
  [
    "the social model of disability",
    "the view that people are disabled mainly by barriers in society, such as stairs, attitudes and inaccessible information",
    undefined,
    "model",
  ],
  [
    "the charity model of disability",
    "the view that people with disabilities are unfortunate and should be helped out of pity",
    undefined,
    "model",
  ],
  [
    "the moral model of disability",
    "the view that disability is a punishment for sin or a sign of bad fate",
    undefined,
    "model",
  ],
  [
    "the human rights model of disability",
    "the view that people with disabilities hold the same rights as everyone else, which society must respect and protect",
    undefined,
    "model",
  ],
  [
    "accessibility",
    "making places, information and services usable by everyone, including people with disabilities",
    undefined,
    "access",
  ],
  [
    "reasonable accommodation",
    "necessary changes that let a person with a disability take part on an equal basis, without placing an undue burden on others",
    "Moving a worker's desk to the ground floor because they use a wheelchair.",
    "access",
  ],
  [
    "universal design",
    "designing products and places so that everyone can use them, as far as possible, without special adaptation",
    "Automatic doors that help wheelchair users, parents with prams and people carrying loads.",
    "access",
  ],
  [
    "assistive technology",
    "devices or software that help a person with a disability do things they would otherwise find hard",
    "A hearing aid, a screen reader or a wheelchair.",
    "access",
  ],
  ["Braille", "a writing system of raised dots that blind people read by touch", undefined, "tool"],
  [
    "sign language",
    "a complete language that uses hand shapes, movements and facial expressions",
    "Ethiopian Sign Language.",
    "tool",
  ],
  ["a screen reader", "software that reads aloud the text shown on a screen", undefined, "tool"],
  [
    "a white cane",
    "a cane that helps a blind person detect obstacles and shows others that the person cannot see well",
    undefined,
    "tool",
  ],
  [
    "visual impairment",
    "loss of sight that cannot be fully corrected with ordinary glasses",
    undefined,
    "type",
  ],
  [
    "low vision",
    "sight loss that glasses cannot fully correct but that still leaves some useful sight",
    undefined,
    "type",
  ],
  ["hearing impairment", "partial or total loss of the ability to hear", undefined, "type"],
  ["deafblindness", "a combined loss of sight and hearing", undefined, "type"],
  [
    "a physical disability",
    "a condition that limits movement or physical functioning, such as the use of the arms or legs",
    undefined,
    "type",
  ],
  [
    "cerebral palsy",
    "a group of conditions affecting movement and posture, caused by damage to the developing brain",
    undefined,
    "type",
  ],
  [
    "intellectual disability",
    "significant limits in reasoning, learning and everyday living skills that begin during childhood",
    undefined,
    "type",
  ],
  [
    "a specific learning disability",
    "difficulty with one area of learning, such as reading or mathematics, in a learner of average or above-average intelligence",
    undefined,
    "learning",
  ],
  [
    "dyslexia",
    "a specific learning difficulty that mainly affects reading and spelling",
    undefined,
    "learning",
  ],
  [
    "dyscalculia",
    "a specific learning difficulty with understanding numbers and arithmetic",
    undefined,
    "learning",
  ],
  [
    "dysgraphia",
    "a specific learning difficulty with handwriting and putting thoughts into writing",
    undefined,
    "learning",
  ],
  [
    "autism spectrum disorder",
    "a developmental condition that affects social communication and interaction, often with repetitive behaviours or narrow interests",
    undefined,
    "learning",
  ],
  [
    "ADHD",
    "a condition marked by ongoing inattention, hyperactivity or impulsiveness that gets in the way of daily life",
    undefined,
    "learning",
  ],
  [
    "giftedness",
    "unusually high ability in one or more areas, which also calls for special support",
    undefined,
    "learning",
  ],
  [
    "the Convention on the Rights of Persons with Disabilities (CRPD)",
    "the United Nations treaty, adopted in 2006, that protects the rights and dignity of persons with disabilities",
    undefined,
    "law",
  ],
  [
    "Sustainable Development Goal 4",
    "the global goal that calls for inclusive and equitable quality education and lifelong learning for all",
    undefined,
    "law",
  ],
  [
    "Louis Braille",
    "the Frenchman, blind from childhood, who invented the raised-dot reading system",
    undefined,
    "person",
  ],
  [
    "Helen Keller",
    "the American author and campaigner who was both deaf and blind",
    undefined,
    "person",
  ],
  ["Anne Sullivan", "the teacher who taught Helen Keller to communicate", undefined, "person"],
  [
    "Ronald Mace",
    "the American architect who coined the term 'universal design'",
    undefined,
    "person",
  ],
];

const accessGens: Generator[] = [
  groupGen(
    "disability-models",
    {
      "the medical model": [
        "the problem lies in the person's body and must be fixed",
        "doctors should find a cure so that the person can fit in",
      ],
      "the social model": [
        "stairs, not the wheelchair, are what keep a wheelchair user out of a building",
        "society must remove barriers in buildings, information and attitudes",
      ],
      "the charity model": [
        "people with disabilities should be given donations because they are to be pitied",
        "disabled people are helpless and depend on the kindness of others",
      ],
      "the moral model": [
        "a child's disability is a punishment for the parents' sins",
        "disability is a curse or the result of bad fate",
      ],
      "the human rights model": [
        "education, work and voting are rights that people with disabilities hold equally",
        "the state must protect the rights of persons with disabilities by law",
      ],
    },
    {
      ask: (label) => `Which statement reflects ${label} of disability?`,
      explain: (item, label) => `"${cap(item)}" reflects ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "universal-design",
    [
      [
        "equitable use",
        "the design is useful to people with different abilities, without singling anyone out",
      ],
      [
        "flexibility in use",
        "the design suits a wide range of preferences and abilities, such as right- or left-handed use",
      ],
      [
        "simple and intuitive use",
        "the design is easy to understand, whatever the user's experience, language or concentration",
      ],
      [
        "perceptible information",
        "the design gets information across in several ways, for example with sound as well as text",
      ],
      [
        "tolerance for error",
        "the design reduces the harm caused by accidental or unintended actions",
      ],
      ["low physical effort", "the design can be used comfortably, with little effort or fatigue"],
      [
        "size and space for approach and use",
        "there is enough room to reach and use the design, whatever the user's size, posture or mobility",
      ],
    ],
    {
      ask: (principle) =>
        `Which description matches the universal design principle "${principle}"?`,
      askReverse: (description) => `Which universal design principle is this: ${description}?`,
      explain: (principle, description) => `${cap(principle)}: ${description}.`,
      capitalize: true,
    },
  ),
  groupGen(
    "barrier-types",
    {
      "an attitudinal barrier": [
        "teachers assuming that a blind learner cannot study science",
        "neighbours believing that a disability is a curse",
        "an employer doubting that a deaf person can do the job",
      ],
      "a physical barrier": [
        "classrooms that can only be reached by stairs",
        "toilets too narrow for a wheelchair",
        "rough, broken paths between home and school",
      ],
      "a communication barrier": [
        "a public announcement given only by loudspeaker",
        "official forms available only in small print",
        "a website that cannot be used with a screen reader",
      ],
      "a policy barrier": [
        "admission rules that send every disabled child to a special school",
        "a job rule demanding perfect eyesight for office work that does not need it",
        "a scholarship that allows no part-time study for students who need it",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "assistive-devices",
    [
      ["a screen reader", "reading aloud the text on a computer or phone screen"],
      ["a hearing aid", "making sounds louder for someone with partial hearing loss"],
      ["a white cane", "finding obstacles on the path of a person who is blind"],
      ["a wheelchair", "getting around for someone who cannot walk"],
      ["a Braille slate and stylus", "writing raised-dot text by hand"],
      ["a magnifier", "enlarging print for a person with low vision"],
      ["crutches", "taking weight off a leg that is injured or weak"],
      ["a communication board", "pointing to pictures or letters to communicate without speech"],
    ],
    {
      ask: (device) => `What is ${device} mainly used for?`,
      askReverse: (use) => `Which assistive device is mainly used for ${use}?`,
      explain: (device, use) => `${cap(device)} is used for ${use}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "agreements",
    [
      ["the Universal Declaration of Human Rights", "1948"],
      ["the Convention on the Rights of the Child", "1989"],
      ["the World Declaration on Education for All (Jomtien)", "1990"],
      ["the Salamanca Statement on special needs education", "1994"],
      ["the Dakar Framework for Action on Education for All", "2000"],
      ["the Convention on the Rights of Persons with Disabilities", "2006"],
      ["the Sustainable Development Goals", "2015"],
    ],
    {
      ask: (agreement) => `In which year was ${agreement} adopted?`,
      askReverse: (year) => `Which of these was adopted in ${year}?`,
      explain: (agreement, year) => `${cap(agreement)} was adopted in ${year}.`,
      capitalize: true,
    },
  ),
  gen("ramp", (r) => {
    const ratio = r.pick([12, 15, 16, 20]);
    const type = r.int(0, 2);
    if (type === 0) {
      const rise = r.pick([15, 18, 20, 24, 30, 36, 40, 45, 48, 50, 60, 72, 75, 80, 90]);
      const metres = (rise * ratio) / 100;
      return numItem({
        q: `A wheelchair ramp must rise ${rise} cm. Its slope may be no steeper than 1:${ratio} (1 unit up for every ${ratio} units along). What is the shortest horizontal length it can have?`,
        ans: metres,
        unit: "m",
        sig: 4,
        wrong: [
          rise / ratio,
          metres / 10,
          (rise * (ratio - 1)) / 100,
          metres * 2,
          (rise + ratio) / 100,
        ],
        why: `Each 1 cm of rise needs ${ratio} cm of length: ${rise} × ${ratio} = ${n(rise * ratio)} cm = ${num(metres, 4)} m.`,
      });
    }
    if (type === 1) {
      const rise = r.pick([20, 25, 30, 40, 50, 60]);
      const x = r.pick([8, 10, 12, 15, 16, 20]);
      const length = (rise * x) / 100;
      const ok = x >= ratio;
      return textItem(
        `A ramp rises ${rise} cm over a horizontal length of ${num(length, 4)} m. A guideline says ramps should be no steeper than 1:${ratio}. Does this ramp meet the guideline?`,
        ok
          ? `Yes: its slope is 1:${x}, which is ${x === ratio ? "exactly the limit" : "gentler than the limit"}`
          : `No: its slope is 1:${x}, which is steeper than the limit`,
        ok
          ? [
              `No: its slope is 1:${x}, which is steeper than the limit`,
              `No: its slope is 1:${Math.round(x / 2)}, which is steeper than the limit`,
              `Yes: its slope is 1:${x * 2}, which is gentler than the limit`,
            ]
          : [
              `Yes: its slope is 1:${x}, which is gentler than the limit`,
              `Yes: its slope is 1:${x * 2}, which is gentler than the limit`,
              `No: its slope is 1:${Math.round(x / 2)}, which is steeper than the limit`,
            ],
        `Slope = rise : length = ${rise} cm : ${n(rise * x)} cm = 1:${x}. A larger second number means a gentler ramp, and 1:${x} is ${x === ratio ? "exactly the limit" : ok ? "gentler" : "steeper"} than 1:${ratio}.`,
      );
    }
    const percent = 100 / ratio;
    return numItem({
      q: `A ramp rises 1 m for every ${ratio} m along. What is its gradient as a percentage, to one decimal place?`,
      ans: percent,
      format: (x) => `${fixed(x, 1)}%`,
      wrong: [ratio, 100 - percent, percent * 10, 1 / ratio],
      why: `Gradient = rise ÷ run × 100 = 1 ÷ ${ratio} × 100 = ${fixed(percent, 1)}%.`,
    });
  }),
];

/* ───────────────────────── ch-4 Community & Belonging ───────────────────────── */

const communityFacts: FactRow[] = [
  [
    "a sense of belonging",
    "feeling accepted, valued and connected as a member of a group",
    undefined,
    "feeling",
  ],
  ["social isolation", "having few social contacts or relationships", undefined, "feeling"],
  [
    "social inclusion",
    "improving the ability and opportunity of disadvantaged people to take part in society",
    undefined,
    "society",
  ],
  [
    "social cohesion",
    "the bonds of trust and shared values that hold the members of a society together",
    undefined,
    "society",
  ],
  [
    "social capital",
    "the networks of relationships and trust that help people act together",
    "Neighbours who trust each other organising to repair a village road.",
    "society",
  ],
  [
    "a community",
    "a group of people who share a place, interests or identity and interact with one another",
    undefined,
    "society",
  ],
  [
    "community-based rehabilitation (CBR)",
    "an approach in which families, communities and people with disabilities work together locally on rehabilitation, opportunities and inclusion",
    undefined,
    "support",
  ],
  [
    "advocacy",
    "speaking up for the rights and needs of a person or group",
    "A parents' association campaigning for ramps at the local school.",
    "support",
  ],
  [
    "self-advocacy",
    "people speaking up for their own rights and needs",
    "A deaf student asking the university for a sign language interpreter.",
    "support",
  ],
  [
    "peer support",
    "help and encouragement from people who share similar experiences",
    undefined,
    "support",
  ],
  [
    "a support network",
    "the family members, friends and services a person can rely on for help",
    undefined,
    "support",
  ],
  [
    "volunteerism",
    "giving time and effort freely to help others, without pay",
    undefined,
    "participation",
  ],
  [
    "civic engagement",
    "taking part in activities that improve the life of a community, such as voting or community service",
    undefined,
    "participation",
  ],
  [
    "collaboration",
    "working together with others towards a shared goal",
    undefined,
    "participation",
  ],
  ["dialogue", "an open exchange of views aimed at understanding one another", undefined, "peace"],
  [
    "conflict resolution",
    "settling disagreements peacefully, in a way that both sides can accept",
    undefined,
    "peace",
  ],
  [
    "negotiation",
    "the two sides in a dispute discussing it directly to reach an agreement",
    undefined,
    "peace",
  ],
  [
    "mediation",
    "a neutral third person helping the two sides in a dispute reach their own agreement",
    undefined,
    "peace",
  ],
  [
    "arbitration",
    "a neutral third person hearing both sides of a dispute and making a decision that they have agreed to accept",
    undefined,
    "peace",
  ],
  [
    "shimgilina",
    "traditional Ethiopian mediation in which respected elders help the sides in a dispute reconcile",
    undefined,
    "peace",
  ],
  ["reconciliation", "restoring friendly relations after a conflict", undefined, "peace"],
  [
    "bullying",
    "repeated, deliberate behaviour meant to hurt someone who finds it hard to defend themselves",
    undefined,
    "harm",
  ],
  [
    "a harmful traditional practice",
    "a long-standing custom that damages people's health or rights",
    "Child marriage.",
    "harm",
  ],
  [
    "iddir",
    "a traditional Ethiopian community association whose members contribute regularly and support each other, especially with funeral costs",
    undefined,
    "institution",
  ],
  [
    "equb",
    "a traditional rotating savings group in which members pay in regularly and take turns receiving the pooled money",
    undefined,
    "institution",
  ],
  [
    "debo",
    "a traditional work party in which neighbours help one another with farm work such as harvesting",
    undefined,
    "institution",
  ],
  [
    "mahber",
    "a traditional, often religious, association whose members take turns hosting gatherings to share food and support each other",
    undefined,
    "institution",
  ],
  [
    "ubuntu",
    "the southern African idea that a person becomes a person through other people",
    undefined,
    "value",
  ],
  [
    "solidarity",
    "unity and mutual support among people with a shared interest or concern",
    undefined,
    "value",
  ],
  [
    "mutual respect",
    "people treating each other with consideration and valuing each other's dignity",
    undefined,
    "value",
  ],
];

const communityGens: Generator[] = [
  pairGen(
    "institutions",
    [
      [
        "each member pays a fixed amount every week, and each week one member takes the whole pot",
        "equb",
      ],
      [
        "members pay a small monthly fee, and when a member's relative dies the group pays for the funeral and comforts the family",
        "iddir",
      ],
      [
        "neighbours gather to harvest one family's teff in a day, and that family later helps them in turn",
        "debo",
      ],
      [
        "members of a religious association take turns hosting a monthly meal in honour of a saint",
        "mahber",
      ],
    ],
    {
      ask: (practice) => `Which traditional institution is described here: ${practice}?`,
      explain: (practice, institution) => `${cap(institution)}: ${practice}.`,
      capitalize: true,
    },
  ),
  groupGen(
    "inclusive-practice",
    {
      "an inclusive practice": [
        "holding community meetings in a building with a ramp",
        "providing a sign language interpreter at a public meeting",
        "choosing teams so that every child gets to play",
        "sharing notices in local languages as well as the working language",
        "inviting people with disabilities to help plan a new health post",
      ],
      "an exclusionary practice": [
        "holding the only community meeting upstairs with no lift",
        "posting important notices in a language few residents can read",
        "keeping a child with a disability at home during festivals",
        "letting only the strongest children join school sports",
        "choosing committee members from only one ethnic group",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      askNot: (label) => `Which of the following is NOT ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "bullying-types",
    {
      "physical bullying": [
        "hitting or pushing a classmate",
        "damaging someone's belongings on purpose",
      ],
      "verbal bullying": [
        "repeatedly calling a classmate insulting names",
        "mocking the way someone speaks",
      ],
      "social bullying": [
        "spreading rumours to turn a group against someone",
        "deliberately leaving someone out of every game",
      ],
      cyberbullying: [
        "posting embarrassing photos of someone online",
        "sending threatening messages to someone's phone",
      ],
    },
    {
      ask: (label) => `Which of the following is an example of ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "dispute-methods",
    {
      negotiation: [
        "two neighbours talk directly and agree where the boundary fence should go",
        "a worker and a manager discuss pay together until they agree",
      ],
      mediation: [
        "respected elders help two families talk until they reach their own agreement",
        "a neutral counsellor helps two classmates find a solution they both accept",
      ],
      arbitration: [
        "both sides agree in advance to accept the decision of a neutral panel that hears them",
        "a neutral expert hears two businesses and issues a binding decision on their contract",
      ],
    },
    {
      ask: (label) => `Which situation is an example of ${label}?`,
      explain: glossed({
        negotiation: "the two sides settle it themselves",
        mediation: "a neutral helper guides, but the sides decide",
        arbitration: "a neutral third party decides",
      }),
      capitalize: true,
    },
  ),
  gen("equb", (r) => {
    const members = r.int(5, 30);
    const payment = r.pick([100, 200, 250, 500, 1000, 1500, 2000]);
    const period = r.pick(["week", "month"]);
    const pot = members * payment;
    const intro = `An equb has ${members} members, and each pays ${n(payment)} birr every ${period}. Each ${period} one member takes the whole pot.`;
    const type = r.int(0, 2);
    if (type === 0) {
      return numItem({
        q: `${intro} How much does the member whose turn it is receive?`,
        ans: pot,
        unit: "birr",
        wrong: [pot - payment, payment, pot + payment, pot * 2],
        why: `All ${members} members pay ${n(payment)} birr, so the pot is ${members} × ${n(payment)} = ${n(pot)} birr.`,
      });
    }
    if (type === 1) {
      return numItem({
        q: `${intro} How many ${period}s does it take for every member to receive the pot once?`,
        ans: members,
        unit: `${period}s`,
        wrong: [members - 1, members + 1, members * 2, Math.ceil(members / 2)],
        why: `One member collects each ${period}, so ${members} members need ${members} ${period}s.`,
      });
    }
    const k = r.int(2, members);
    return numItem({
      q: `${intro} You collect in ${period} ${k}. Counting that ${period}'s payment, how much have you paid in by then?`,
      ans: k * payment,
      unit: "birr",
      wrong: [(k - 1) * payment, pot, (k + 1) * payment, pot - k * payment, payment],
      why: `You pay ${n(payment)} birr in each of the ${k} ${period}s up to and including your turn: ${k} × ${n(payment)} = ${n(k * payment)} birr. You then receive ${n(pot)} birr and keep paying until the cycle ends.`,
    });
  }),
];

const spec: CourseSpec = {
  "ch-1": { facts: diversityFacts, gens: diversityGens, genShare: 0.35 },
  "ch-2": { facts: classroomFacts, gens: classroomGens, genShare: 0.4 },
  "ch-3": { facts: accessFacts, gens: accessGens, genShare: 0.45 },
  "ch-4": { facts: communityFacts, gens: communityGens, genShare: 0.4 },
};

export default spec;
