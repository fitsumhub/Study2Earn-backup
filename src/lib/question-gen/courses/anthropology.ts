/**
 * Social Anthropology — situation questions (which subfield, method, norm, rite or theory a case
 * shows), descent and kinship rules worked out from a family tree, and calculations with
 * hypothetical numbers (dating, sampling, kin counts, language diversity, population change).
 *
 * Each chapter also keeps its 50 hand-written questions, which already ask for the core
 * definitions, so this file asks mostly for applications of them.
 */

import { cap, exact, fixed, listJoin, num, sup } from "../format";
import { gen, groupGen, labelGen, numItem, pairGen, textItem } from "../helpers";
import type { Rng } from "../rng";
import type { CourseSpec, FactRow, Generator } from "../types";

const fmt = (x: number) => num(x);
/** Exact when the value ends within two decimals (12.5), otherwise rounded to one (16.7). */
const pctText = (x: number) =>
  Math.abs(x * 100 - Math.round(x * 100)) < 1e-9 ? exact(x) : fixed(x, 1);

/** "=" when x is exact at this many decimals, otherwise "≈". */
function eq(x: number, decimals: number): string {
  const scaled = x * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-9 ? "=" : "≈";
}

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st. */
function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

const pct = (x: number) => `${pctText(x)}%`;

/** A meaning for each label, for the explanations of "which X is this?" questions. */
function meanings(map: Readonly<Record<string, string>>) {
  return (label: string) => map[label.toLowerCase()];
}

/* ───────────────────────── ch-1 What is Anthropology? ───────────────────────── */

const introFacts: FactRow[] = [
  [
    "paleoanthropology",
    "the study of human evolution through fossils, stone tools and the sites where they are found",
    "A team searches the Middle Awash valley for hominin teeth and jaw bones to learn how early humans changed over time.",
    "subfield",
  ],
  [
    "ethnohistory",
    "the study of a people's past using written records, oral traditions and ethnographic evidence together",
    "A researcher combines old travellers' accounts with elders' stories to reconstruct how a town's markets worked two centuries ago.",
    "approach",
  ],
  [
    "bipedalism",
    "walking upright on two legs, one of the earliest traits that set hominins apart from other apes",
    undefined,
    "evolution",
  ],
  [
    "a hominin",
    "a member of the group made up of modern humans and their extinct close relatives since the split from the chimpanzee line",
    undefined,
    "evolution",
  ],
  [
    "Dinkinesh",
    "the Amharic name, meaning 'you are marvellous', given to the Lucy skeleton",
    undefined,
    "evolution",
  ],
  [
    "the law of superposition",
    "the rule that in undisturbed layers of soil or rock, lower layers were laid down before the layers above them",
    "An archaeologist concludes that pottery found two metres down is older than the coins found near the surface of the same undisturbed deposit.",
    "dating",
  ],
  [
    "relative dating",
    "placing finds in order (older or younger than each other) without giving an age in years",
    "Archaeologists say a stone tool is older than a pot because it lay in a deeper layer, without stating either one's age.",
    "dating",
  ],
  [
    "absolute (chronometric) dating",
    "giving a find an age in years, for example by radiocarbon or potassium-argon dating",
    "A laboratory reports that charcoal from a hearth is about 2,000 years old.",
    "dating",
  ],
  [
    "radiocarbon dating",
    "dating once-living material, such as bone, wood or charcoal, by how much of its carbon-14 has decayed",
    undefined,
    "dating",
  ],
  [
    "potassium-argon dating",
    "dating volcanic rock layers by the argon produced as potassium decays, used for very old sites such as those in the Afar",
    undefined,
    "dating",
  ],
  [
    "a field note",
    "the written record an ethnographer makes, usually each day, of what was observed and heard",
    undefined,
    "method",
  ],
  [
    "systematic sampling",
    "choosing every k-th person or household from a list after a random start",
    undefined,
    "method",
  ],
];

const SUBFIELD_CASES: Readonly<Record<string, readonly string[]>> = {
  "sociocultural anthropology": [
    "A researcher lives in a Hamer village for a year to understand how bull jumping marks a young man's move to adulthood.",
    "A researcher studies how young migrants from rural areas build new support networks in Addis Ababa.",
    "A researcher records how a village council of elders settles disputes over grazing land.",
    "A researcher compares wedding customs in three communities to find what they share and how they differ.",
  ],
  "biological (physical) anthropology": [
    "A researcher measures how children's growth differs between highland and lowland communities.",
    "A researcher observes how gelada monkeys in the Simien Mountains groom one another.",
    "A researcher studies how people who live at high altitude cope with low oxygen.",
    "A researcher compares the shape of fossil hominin teeth to work out what early humans ate.",
  ],
  archaeology: [
    "A team excavates house foundations and broken pottery at an ancient Aksumite town.",
    "A researcher studies stone tools left at an ancient campsite to learn how they were made.",
    "A team maps a cemetery that is centuries old to learn how a past community buried its dead.",
    "A researcher studies burnt seeds from an ancient storage pit to learn which crops were grown.",
  ],
  "linguistic anthropology": [
    "A researcher records how speakers switch between Amharic and Afaan Oromo depending on whom they are talking to.",
    "A researcher documents an endangered language that only a few elderly people still speak.",
    "A researcher studies how forms of address show respect for elders in everyday speech.",
    "A researcher compares word lists of two related languages to estimate how long ago they split.",
  ],
};

const SUBFIELD_MEANINGS = meanings({
  "sociocultural anthropology":
    "the study of living peoples' ways of life, social relations and beliefs, usually through fieldwork",
  "biological (physical) anthropology":
    "the study of humans as biological beings: evolution, fossils, primates, genetics, growth and adaptation",
  archaeology:
    "the study of past human life through material remains such as tools, pottery and buildings",
  "linguistic anthropology": "the study of language in its social and cultural setting",
});

const METHOD_CASES: Readonly<Record<string, readonly string[]>> = {
  "participant observation": [
    "A researcher joins a family's coffee ceremony every day for months, taking part while noting who serves whom.",
    "A researcher works alongside farmers during the harvest and writes notes each evening about how the work is shared.",
  ],
  "a semi-structured interview": [
    "A researcher meets each elder with a short list of topics but lets the conversation follow what the elder raises.",
    "A researcher uses a guide of six open questions with market traders and adds follow-up questions when something new comes up.",
  ],
  "the genealogical method": [
    "A researcher draws a chart of everyone a woman is related to by birth and marriage, going back three generations.",
    "A researcher records who is descended from whom in a village to see how farmland passes between generations.",
  ],
  "a life history": [
    "A researcher records one elderly woman's account of her whole life, from childhood to the changes she has seen in old age.",
    "Over many sessions, a retired soldier tells a researcher the story of his life, which she records and writes up.",
  ],
  "a questionnaire survey": [
    "A research team asks 400 households the same written questions, each with fixed answer choices.",
    "Every household in a district fills in the same form about where it gets its drinking water.",
  ],
  "a focus group discussion": [
    "A researcher brings eight young mothers together to discuss, as a group, their views of the local clinic.",
    "A researcher leads one discussion among six farmers at once and notes where their opinions differ.",
  ],
};

const METHOD_MEANINGS = meanings({
  "participant observation":
    "taking part in daily life while observing it, the central method of ethnographic fieldwork",
  "a semi-structured interview":
    "an interview guided by planned topics but open to follow-up questions",
  "the genealogical method": "recording kinship and marriage ties to map how people are related",
  "a life history": "one person's account of their own life, showing how wider changes were lived",
  "a questionnaire survey":
    "the same fixed questions put to many people, giving answers that can be counted",
  "a focus group discussion": "a guided discussion with a small group about one topic",
});

const VIEW_CASES: Readonly<Record<string, readonly string[]>> = {
  ethnocentrism: [
    "A visitor calls a community's food disgusting only because it is not eaten in his home town.",
    "A student says that people who eat with their hands are less civilised than people who use forks.",
  ],
  "cultural relativism": [
    "A researcher avoids judging a community's funeral customs by her own culture's standards and tries to understand them in their own setting.",
    "An anthropologist explains a marriage custom through the community's own values and history instead of ranking it against her own.",
  ],
  "an emic view": [
    "A researcher describes an illness using the names and causes that local healers themselves give it.",
    "A study explains a festival exactly as the people taking part understand and describe it.",
  ],
  "an etic view": [
    "A researcher classifies the same illness with international medical categories so it can be compared with other countries.",
    "A study measures each household's farmland in hectares so that holdings can be compared across regions.",
  ],
};

const VIEW_MEANINGS = meanings({
  ethnocentrism: "judging other cultures by the standards of one's own, which is taken as the norm",
  "cultural relativism":
    "understanding a practice within its own cultural context before evaluating it",
  "an emic view": "describing a culture in the insiders' own terms and categories",
  "an etic view":
    "describing a culture in the outside observer's categories, which allow comparison",
});

const C14_HALF_LIFE = 5730;
const MATERIALS = [
  "charcoal from an ancient hearth",
  "a piece of animal bone",
  "burnt seeds from a storage pit",
  "a wooden post from a buried house",
];

const LAYER_SETS = [
  ["A", "B", "C", "D", "E"],
  ["K", "L", "M", "N", "P"],
  ["Q", "R", "S", "T", "U"],
  ["V", "W", "X", "Y", "Z"],
] as const;

const introGens: Generator[] = [
  labelGen("subfields", SUBFIELD_CASES, {
    ask: (work) => `Which subfield of anthropology does this work belong to? ${work}`,
    explain: (_work, label) => `This is ${label}`,
    define: SUBFIELD_MEANINGS,
    capitalize: true,
  }),
  labelGen("field-methods", METHOD_CASES, {
    ask: (work) => `Which research method is being used? ${work}`,
    explain: (_work, label) => `This is ${label}`,
    define: METHOD_MEANINGS,
    capitalize: true,
  }),
  labelGen("viewpoints", VIEW_CASES, {
    ask: (case_) => `Which idea does this example show? ${case_}`,
    explain: (_case, label) => `This shows ${label}`,
    define: VIEW_MEANINGS,
    capitalize: true,
  }),
  gen("radiocarbon", (r) => {
    const k = r.int(1, 5);
    const left = 100 / 2 ** k;
    const age = C14_HALF_LIFE * k;
    const material = r.pick(MATERIALS);
    if (r.next() < 0.5) {
      return numItem({
        q: `Carbon-14 has a half-life of about 5,730 years. A sample of ${material} still has ${exact(left)}% of the carbon-14 found in living material. About how old is it?`,
        ans: age,
        unit: "years",
        format: fmt,
        wrong: [
          age + C14_HALF_LIFE,
          k > 1 ? age - C14_HALF_LIFE : 2865,
          (C14_HALF_LIFE * (100 - left)) / 100,
          5730 * (100 / left),
        ],
        why: `${exact(left)}% is 1/${2 ** k} of the original amount, and each half-life halves it, so ${k} half-li${k === 1 ? "fe has" : "ves have"} passed: ${k} × 5,730 = ${fmt(age)} years.`,
      });
    }
    return numItem({
      q: `Carbon-14 has a half-life of about 5,730 years. A sample of ${material} is ${fmt(age)} years old. What percentage of its original carbon-14 is left?`,
      ans: left,
      format: (x) => `${exact(x)}%`,
      wrong: [left * 2, left / 2, 100 - left, 100 / k].filter((x) => x !== left),
      why: `${fmt(age)} ÷ 5,730 = ${k} half-li${k === 1 ? "fe" : "ves"}, and each halves the carbon-14: 100% × (1/2)${sup(k)} = ${exact(left)}%.`,
    });
  }),
  gen("superposition", (r) => {
    const count = r.int(4, 5);
    // Listed from the bottom (oldest) to the top (youngest).
    const order = r.shuffle([...r.pick(LAYER_SETS)]).slice(0, count);
    const statements = r.shuffle(
      order
        .slice(1)
        .map((upper, i) =>
          r.next() < 0.5
            ? `layer ${upper} lies directly on top of layer ${order[i]}`
            : `layer ${order[i]} lies directly beneath layer ${upper}`,
        ),
    );
    const asks = [
      ["the oldest", 0],
      ["the youngest", count - 1],
      ["the second oldest", 1],
      ["the second youngest", count - 2],
    ] as const;
    const [wording, position] = r.pick(asks);
    const target = order[position];
    return textItem(
      `An archaeologist records ${count} undisturbed layers at a site: ${listJoin(statements)}. Which layer is ${wording}?`,
      `Layer ${target}`,
      r
        .sample(
          order.filter((l) => l !== target),
          3,
        )
        .map((l) => `Layer ${l}`),
      `By the law of superposition, lower layers in an undisturbed deposit formed first. From the bottom (oldest) to the top (youngest) the layers are ${order.join(", ")}, so ${wording} is layer ${target}.`,
    );
  }),
  gen("bracket-dating", (r) => {
    const lower = r.int(25, 45) / 10;
    const upper = Math.round((lower - r.int(1, 6) / 10) * 10) / 10;
    const mid = Math.round(((lower + upper) / 2) * 100) / 100;
    return textItem(
      `A hominin fossil lies between two volcanic ash layers. The ash below it has been dated to ${lower} million years ago and the ash above it to ${upper} million years ago. What can be concluded about the fossil's age?`,
      `It is between ${upper} and ${lower} million years old`,
      [
        `It is older than ${lower} million years`,
        `It is younger than ${upper} million years`,
        `It is exactly ${mid} million years old`,
      ],
      `The fossil was buried after the lower ash fell (${lower} million years ago) and before the upper ash covered it (${upper} million years ago), so its age lies between the two. Dating the volcanic layers brackets a fossil that cannot be dated directly.`,
    );
  }),
  gen("systematic-sample", (r) => {
    const k = r.pick([4, 5, 6, 8, 10, 12, 15, 20, 25]);
    const size = r.int(4, 30) * 5;
    const total = size * k;
    if (r.next() < 0.5) {
      return numItem({
        q: `An ethnographer has a list of the ${fmt(total)} households in a town and wants a systematic sample of ${size} households, taking every k-th household on the list. What is the sampling interval k?`,
        ans: k,
        format: fmt,
        wrong: [total - size, Math.round(size / k), 2 * k, k + 5],
        why: `Sampling interval = number on the list ÷ sample size = ${fmt(total)} ÷ ${size} = ${k}, so she picks every ${k}th household after a random start between 1 and ${k}.`,
      });
    }
    const share = (100 * size) / total;
    return numItem({
      q: `A research team takes a sample of ${size} households from a list of ${fmt(total)} households in a district. What percentage of the households is in the sample?`,
      ans: share,
      format: pct,
      wrong: [k, 100 - share, share * 10, share / 10],
      why: `${size} ÷ ${fmt(total)} × 100 ${eq(share, 1)} ${pct(share)}: one household in every ${k}.`,
    });
  }),
  gen("isotope-decay", (r) => {
    const halfLife = r.pick([
      150, 200, 250, 300, 400, 500, 600, 750, 800, 900, 1_200, 1_500, 2_000, 2_400, 3_000,
    ]);
    const k = r.int(2, 6);
    const age = halfLife * k;
    const left = 100 / 2 ** k;
    const setting = `A dating method uses a hypothetical isotope with a half-life of ${fmt(halfLife)} years.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${setting} A sample now holds ${exact(left)}% of the isotope it started with. How old is the sample?`,
        ans: age,
        unit: "years",
        format: fmt,
        wrong: [age + halfLife, age - halfLife, (halfLife * (100 - left)) / 100, halfLife * 2 ** k],
        why: `${exact(left)}% = 1/${2 ** k} of the start, and each half-life halves what is left, so ${k} half-lives have passed: ${k} × ${fmt(halfLife)} = ${fmt(age)} years.`,
      });
    }
    return numItem({
      q: `${setting} A sample is ${fmt(age)} years old. What percentage of the isotope it started with is left?`,
      ans: left,
      format: (x) => `${exact(x)}%`,
      wrong: [left * 2, left / 2, 100 - left, 100 / k],
      why: `${fmt(age)} ÷ ${fmt(halfLife)} = ${k} half-lives, and each halves the isotope: 100% × (1/2)${sup(k)} = ${exact(left)}%.`,
    });
  }),
  gen("stratified-sample", (r) => {
    const parts = [r.int(2, 9), r.int(2, 9), r.int(2, 9)];
    const step = r.pick([2, 4, 5, 6, 8, 10]);
    const scale = r.pick([20, 25, 40, 50]);
    const sample = parts.map((p) => p * step);
    const sizes = sample.map((x) => x * scale);
    const n = sample[0] + sample[1] + sample[2];
    const total = sizes[0] + sizes[1] + sizes[2];
    const t = r.int(0, 2);
    return numItem({
      q: `A district has three kebeles with ${fmt(sizes[0])}, ${fmt(sizes[1])} and ${fmt(sizes[2])} households. A researcher draws a stratified sample of ${n} households, taking from each kebele in proportion to its size. How many households should come from the kebele with ${fmt(sizes[t])} households?`,
      ans: sample[t],
      format: fmt,
      wrong: [Math.round(n / 3), sizes[t] / 10, sample[(t + 1) % 3], sample[t] + step],
      why: `The sampling fraction is ${n} ÷ ${fmt(total)} = 1/${scale}, the same in every kebele, so that kebele gives ${fmt(sizes[t])} ÷ ${scale} = ${sample[t]} households.`,
    });
  }),
];

/* ───────────────────────── ch-2 Culture & Society ───────────────────────── */

const cultureFacts: FactRow[] = [
  [
    "a cultural universal",
    "a trait found in every known human society, such as language, family life, music and some form of marriage",
    undefined,
    "core",
  ],
  [
    "a subculture",
    "a group within a larger society that shares the main culture but also has its own distinctive practices",
    "University students in a city share their own slang, music and dress while still taking part in the wider national culture.",
    "core",
  ],
  [
    "a counterculture",
    "a group whose values and norms openly reject those of the mainstream culture",
    undefined,
    "core",
  ],
  [
    "a sanction",
    "a reward or penalty that encourages people to follow a norm",
    "Neighbours stop greeting a man who refuses to help at funerals, and he soon starts helping again.",
    "control",
  ],
  [
    "social control",
    "the ways a society encourages conformity to its norms, from gossip and ridicule to courts and police",
    undefined,
    "control",
  ],
  [
    "a status",
    "a social position, such as elder, mother or teacher, that carries expected rights and duties",
    undefined,
    "structure",
  ],
  [
    "an ascribed status",
    "a position one is born into or gains without effort, such as sex, age or birth order",
    "A child is treated as the eldest son of the family from the day he is born.",
    "structure",
  ],
  [
    "an achieved status",
    "a position gained through one's own effort or choices, such as doctor, judge or champion runner",
    "After years of training, a woman becomes the first surgeon in her family.",
    "structure",
  ],
  [
    "a role",
    "the behaviour expected of someone who holds a particular status",
    undefined,
    "structure",
  ],
  [
    "a social institution",
    "an organised and lasting pattern of social life that meets a basic need, such as the family, religion, education or the economy",
    undefined,
    "structure",
  ],
  [
    "an age set",
    "a group of people of about the same age who pass through life stages together, with shared rights and duties",
    "Boys initiated in the same years form one group that moves together from warriors to elders.",
    "structure",
  ],
  [
    "the Kula ring",
    "a ceremonial exchange in the Trobriand Islands, described by Bronisław Malinowski, in which shell necklaces and armbands travel between islands in opposite directions",
    undefined,
    "exchange",
  ],
  [
    "the potlatch",
    "a feast among peoples of the Pacific Northwest coast of North America at which a host gains prestige by giving away wealth",
    undefined,
    "exchange",
  ],
  [
    "a big man",
    "a leader in parts of Melanesia whose influence comes from personal skill and generous feasts rather than from an inherited office",
    undefined,
    "structure",
  ],
];

const TRAIT_CASES: Readonly<Record<string, readonly string[]>> = {
  "culture is learned": [
    "A child adopted at birth into a family abroad grows up speaking that country's language and following its customs.",
    "Children learn how to greet elders by watching and copying their parents.",
  ],
  "culture is shared": [
    "Everyone at a wedding knows when to ululate, when to dance and when to sit quietly.",
    "Members of a community all understand that a certain gesture means 'yes'.",
  ],
  "culture is symbolic": [
    "A national flag stands for the country and its people's sense of belonging.",
    "In a community, wearing a particular colour at a funeral signals mourning, a meaning its members have agreed on.",
  ],
  "culture is integrated": [
    "When girls stay in school longer, the usual age of marriage and the size of families change too.",
    "A new road to the market changes what farmers grow, what families eat and how they spend their time.",
  ],
  "culture is adaptive": [
    "Herders move their animals with the seasons to find water and grass in a dry land.",
    "Families in a hot lowland build houses with thick walls and small windows to keep cool.",
  ],
};

const TRAIT_MEANINGS = meanings({
  "culture is learned": "it is acquired by growing up in a society, not inherited biologically",
  "culture is shared":
    "members of a group hold the same understandings, so they can predict one another's behaviour",
  "culture is symbolic":
    "it rests on symbols, such as words, objects and gestures, whose meanings people agree on",
  "culture is integrated": "its parts are linked, so a change in one part affects others",
  "culture is adaptive": "it helps people meet the challenges of their environment",
});

const NORM_CASES: Readonly<Record<string, readonly string[]>> = {
  "a folkway": [
    "Offering a visitor coffee soon after they arrive.",
    "Standing in line at a bus stop instead of pushing to the front.",
    "Shaking hands when meeting a colleague in the morning.",
  ],
  "a more": [
    "Caring for one's parents when they grow old.",
    "Remaining faithful to one's spouse.",
    "Telling the truth when giving evidence about a neighbour.",
  ],
  "a taboo": [
    "The ban on marrying a brother, sister or parent.",
    "A clan's strict ban on killing or eating its sacred animal.",
  ],
  "a law": [
    "A written rule passed by the state that sets the minimum age of marriage at 18.",
    "A tax every licensed business must pay under a written government regulation.",
  ],
};

const NORM_MEANINGS = meanings({
  "a folkway": "an everyday convention whose breach brings only mild disapproval",
  "a more": "a norm with strong moral weight whose breach brings serious condemnation",
  "a taboo": "a prohibition so strong that even thinking of breaking it causes horror or disgust",
  "a law": "a formal written rule made and enforced by the state",
});

const SOCIETY_CASES: Readonly<Record<string, readonly string[]>> = {
  "a band": [
    "About 30 related foragers move camp together and make decisions by discussion, with no permanent leader.",
    "A small group of hunter-gatherers shares food widely, and leadership goes to whoever is most skilled at the task at hand.",
  ],
  "a tribe": [
    "Several farming villages are linked by clans and age sets; leaders persuade rather than command, and there is no central ruler.",
    "Herding communities join together for defence through clan ties, but no one has the authority to give orders to all of them.",
  ],
  "a chiefdom": [
    "A leader who inherits his office ranks above everyone else, collects goods from many villages and gives them out again at feasts.",
    "Society is divided into ranked families, and one hereditary leader directs work on large projects for many villages.",
  ],
  "a state": [
    "A central government with a capital, a permanent army, courts and taxes rules many thousands of people.",
    "Officials collect taxes from millions of citizens and enforce written laws through police and courts.",
  ],
};

const SOCIETY_MEANINGS = meanings({
  "a band": "a small, mobile, egalitarian group of foragers with informal leadership",
  "a tribe":
    "a set of villages or camps linked by kinship groups such as clans and age sets, without central rule",
  "a chiefdom": "a ranked society under a hereditary leader who redistributes goods",
  "a state":
    "a society with a central government, social classes, and a monopoly on the legitimate use of force",
});

const EXCHANGE_CASES: Readonly<Record<string, readonly string[]>> = {
  "generalised reciprocity": [
    "Parents give food and clothing to their children without expecting anything back.",
    "Close relatives share meat after a slaughter without keeping count of who owes whom.",
  ],
  "balanced reciprocity": [
    "Two neighbours help each other with the harvest, each expecting the same number of days' work in return.",
    "A family gives a wedding gift, expecting a gift of similar value when its own daughter marries.",
  ],
  "negative reciprocity": [
    "A trader tries to get as much as possible from a stranger while giving as little as possible.",
    "Young men raid a rival group's cattle, taking without giving anything in return.",
  ],
  redistribution: [
    "Villagers bring part of their harvest to a chief, who later shares it out at a public feast.",
    "The government collects taxes and spends them on roads, schools and clinics.",
  ],
  "market exchange": [
    "A farmer buys teff at the weekly market at a price set by supply and demand.",
    "A coffee grower sells her beans to a trader for cash.",
  ],
};

const EXCHANGE_MEANINGS = meanings({
  "generalised reciprocity": "giving without expecting a set return, usual among close kin",
  "balanced reciprocity": "giving with the expectation of an equal return within a set time",
  "negative reciprocity": "trying to get something for nothing or for less than it is worth",
  redistribution:
    "goods flow to a centre, such as a chief or a state, and are then given out again",
  "market exchange": "buying and selling at prices set by supply and demand, usually with money",
});

const SUBSISTENCE_CASES: Readonly<Record<string, readonly string[]>> = {
  foraging: [
    "Small groups live by hunting wild animals and gathering wild plants, fruit and honey, moving camp as these run out.",
    "A community grows no crops and keeps no herds, living on wild game, fish and wild plants.",
  ],
  horticulture: [
    "Families clear a forest plot, plant it with hoes and digging sticks for a few years, then leave it to recover while they clear another.",
    "People farm with hand tools only, and each field rests for many years after a short period of use.",
  ],
  pastoralism: [
    "Families move their cattle, camels and goats between dry-season and wet-season pastures and live mainly on milk, meat and trade.",
    "A community counts its wealth in livestock, which herders take across the lowlands in search of water and grass.",
  ],
  "intensive agriculture": [
    "Farmers plough the same permanent fields every year with oxen, adding manure and building terraces.",
    "Farmers irrigate permanent fields so that they can harvest two crops a year.",
  ],
  industrialism: [
    "Most people work for wages in factories and offices and buy almost all of their food.",
    "Fuel-powered machines turn out goods in large factories, and few families grow their own food.",
  ],
};

const SUBSISTENCE_MEANINGS = meanings({
  foraging: "living on wild plants and animals, without farming or herding",
  horticulture:
    "farming with hand tools and long fallow periods, often by shifting (slash-and-burn) cultivation",
  pastoralism: "living mainly from herds of domesticated animals, often moving with them",
  "intensive agriculture":
    "farming the same fields permanently with ploughs, draught animals, irrigation or manure",
  industrialism: "production by machines and wage labour, with food bought rather than grown",
});

const STATUS_KINDS: Readonly<Record<string, readonly string[]>> = {
  "an ascribed status": [
    "being the first-born son of a family",
    "being a woman",
    "being 70 years old",
    "being born into a royal family",
    "being born into one's father's clan",
    "being a twin",
  ],
  "an achieved status": [
    "being a qualified nurse",
    "being an elected kebele chairperson",
    "being a university graduate",
    "being a champion marathon runner",
    "being a shop owner",
    "being a husband",
  ],
};

const ASSOCIATIONS: ReadonlyArray<readonly [string, string]> = [
  [
    "an equb",
    "a rotating savings group whose members pay in regularly and take turns receiving the whole pot",
  ],
  [
    "an iddir",
    "a community association whose members pay regular dues and support one another at funerals",
  ],
  [
    "a debo",
    "a work party in which neighbours help one family with a big task such as harvesting, usually for food and drink",
  ],
  [
    "a mahber",
    "a religious association whose members meet regularly, often on a saint's day, to eat and pray together",
  ],
];

const cultureGens: Generator[] = [
  labelGen("culture-traits", TRAIT_CASES, {
    ask: (case_) => `Which characteristic of culture does this example show best? ${case_}`,
    explain: (_case, label) => `This shows that ${label}`,
    define: TRAIT_MEANINGS,
    capitalize: true,
  }),
  labelGen("norm-types", NORM_CASES, {
    ask: (norm) => `Which kind of norm is this? ${norm}`,
    explain: (_norm, label) => `This is ${label}`,
    define: NORM_MEANINGS,
    capitalize: true,
  }),
  labelGen("society-types", SOCIETY_CASES, {
    ask: (case_) => `Which type of political organisation does this describe? ${case_}`,
    explain: (_case, label) => `This describes ${label}`,
    define: SOCIETY_MEANINGS,
    capitalize: true,
  }),
  labelGen("exchange-types", EXCHANGE_CASES, {
    ask: (case_) => `Which form of exchange does this show? ${case_}`,
    explain: (_case, label) => `This is ${label}`,
    define: EXCHANGE_MEANINGS,
    capitalize: true,
  }),
  groupGen(
    "material-culture",
    {
      "material culture": [
        "a mesob (woven basket table)",
        "a jebena (clay coffee pot)",
        "an ox-drawn plough",
        "a krar (five- or six-stringed lyre)",
        "a netela (cotton shawl)",
        "a round thatched house",
      ],
      "non-material culture": [
        "the belief that elders deserve respect",
        "a proverb used to settle quarrels",
        "rules about whom one may marry",
        "the custom of greeting with three kisses on the cheek",
        "a story about how the clan began",
        "the meaning given to a colour at a funeral",
      ],
    },
    {
      ask: (label) => `Which of these is part of ${label}?`,
      askNot: (label) => `Which of these is NOT part of ${label}?`,
      explain: (item, label) => `${item} is part of ${label}`,
      explainMembers: (items, label) => `${listJoin(items)} are all part of ${label}`,
    },
  ),
  labelGen("subsistence", SUBSISTENCE_CASES, {
    ask: (case_) => `Which way of making a living does this describe? ${case_}`,
    explain: (_case, label) => `This is ${label}`,
    define: SUBSISTENCE_MEANINGS,
    capitalize: true,
  }),
  groupGen("status-kinds", STATUS_KINDS, {
    ask: (label) => `Which of these is ${label}?`,
    askNot: (label) => `Which of these is NOT ${label}?`,
    explain: (item, label) =>
      `${item} is ${label}: ${label === "an ascribed status" ? "it comes with birth or age, not effort" : "it is gained by effort or choice"}`,
    explainMembers: (items, label) => `${listJoin(items)} are each ${label}`,
    capitalize: true,
  }),
  gen("equb", (r) => {
    const members = r.int(6, 20);
    const pay = r.pick([100, 200, 250, 300, 500, 1_000, 1_500, 2_000]);
    const period = r.pick(["week", "month"] as const);
    const pot = members * pay;
    const setting = `An equb has ${members} members who each pay ${fmt(pay)} birr every ${period}, and each ${period} one member takes the whole pot.`;
    const form = r.int(0, 2);
    if (form === 0) {
      return numItem({
        q: `${setting} How much does a member receive on their turn?`,
        ans: pot,
        unit: "birr",
        format: fmt,
        wrong: [pot - pay, pay, pot + pay, pay * members * 2],
        why: `Everyone, including the member whose turn it is, pays in: ${members} × ${fmt(pay)} = ${fmt(pot)} birr.`,
      });
    }
    const turn = r.int(2, members - 1);
    if (form === 1) {
      return numItem({
        q: `${setting} Almaz takes the pot in the ${ordinal(turn)} ${period}. By the end of that ${period}, how much has she paid in?`,
        ans: turn * pay,
        unit: "birr",
        format: fmt,
        wrong: [(turn - 1) * pay, pot, (members - turn) * pay, (turn + 1) * pay],
        why: `She pays ${fmt(pay)} birr in each of the first ${turn} ${period}s, her own turn included: ${turn} × ${fmt(pay)} = ${fmt(turn * pay)} birr. She receives ${fmt(pot)} birr, so the rest of the pot is in effect an interest-free loan that she repays in later ${period}s.`,
      });
    }
    return numItem({
      q: `${setting} Almaz takes the pot in the ${ordinal(turn)} ${period}. How much must she still pay in after that ${period}, until the cycle ends?`,
      ans: (members - turn) * pay,
      unit: "birr",
      format: fmt,
      wrong: [turn * pay, (members - turn + 1) * pay, pot, (members - turn - 1) * pay],
      why: `The cycle lasts ${members} ${period}s, one turn per member. After the ${ordinal(turn)} ${period}, ${members} − ${turn} = ${members - turn} ${period}s remain: ${members - turn} × ${fmt(pay)} = ${fmt((members - turn) * pay)} birr. Over the whole cycle she pays in exactly the ${fmt(pot)} birr she received.`,
    });
  }),
  gen("iddir", (r) => {
    const members = r.int(4, 30) * 5;
    const dues = r.pick([20, 25, 30, 40, 50, 100]);
    const months = r.pick([3, 4, 6, 12]);
    const payout = r.pick([2_000, 2_500, 3_000, 4_000, 5_000]);
    const collected = members * dues * months;
    const setting = `An iddir has ${members} member households, and each pays dues of ${fmt(dues)} birr a month.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${setting} How much does the iddir collect in ${months} months?`,
        ans: collected,
        unit: "birr",
        format: fmt,
        wrong: [members * dues, members * months, collected + members * dues, dues * months],
        why: `${members} households × ${fmt(dues)} birr × ${months} months = ${fmt(collected)} birr.`,
      });
    }
    const funerals = Math.floor(collected / payout);
    if (funerals < 1) return null;
    return numItem({
      q: `${setting} It gives ${fmt(payout)} birr to the family at each funeral. How many funerals can ${months} months of dues pay for in full?`,
      ans: funerals,
      format: fmt,
      wrong: [
        funerals + 1,
        Math.floor((members * dues) / payout),
        funerals * 2,
        Math.max(1, funerals - 1),
      ],
      why: `Dues: ${members} × ${fmt(dues)} × ${months} = ${fmt(collected)} birr. ${fmt(collected)} ÷ ${fmt(payout)} ${eq(collected / payout, 2)} ${Number.isInteger(collected / payout) ? fmt(collected / payout) : fixed(collected / payout, 2)}, so ${funerals} payment${funerals === 1 ? "" : "s"} can be made in full${Number.isInteger(collected / payout) ? "" : " and the remainder stays in the fund"}.`,
    });
  }),
  gen("debo", (r) => {
    const people = r.int(6, 30);
    const days = r.int(2, 6);
    if (r.next() < 0.5) {
      const work = people * days;
      return numItem({
        q: `Harvesting a farmer's fields takes ${work} person-days of work. If ${people} neighbours come to a debo and work every day until it is done, how many days will it take?`,
        ans: days,
        unit: "days",
        format: fmt,
        wrong: [days + 1, work - people, Math.round(people / days), days * 2],
        why: `Days = person-days ÷ workers = ${work} ÷ ${people} = ${days}. A debo turns a job that would take one family weeks into a few days of shared work.`,
      });
    }
    const alone = (people + 1) * days;
    return numItem({
      q: `Working alone, a farmer would need ${alone} days to weed his fields. In a debo, ${people} neighbours work alongside him, each doing as much as he does. How many days does the job take?`,
      ans: days,
      unit: "days",
      format: fmt,
      wrong: [alone / people, days + 1, alone - people, days - 1],
      why: `${people} neighbours plus the farmer make ${people + 1} workers, so the job takes ${alone} ÷ ${people + 1} = ${days} days.`,
    });
  }),
  pairGen("associations", ASSOCIATIONS, {
    ask: (name) => `In Ethiopian communities, what is ${name}?`,
    askReverse: (description) => `Which community institution is ${description}?`,
    explain: (name, description) =>
      `${cap(name)} is ${description}. Such voluntary associations show how communities pool money and labour without the state.`,
    capitalize: true,
  }),
];

/* ───────────────────────── ch-3 Kinship & Family ───────────────────────── */

const kinshipFacts: FactRow[] = [
  [
    "consanguineal kin",
    "relatives by birth (blood), such as parents, siblings and cousins",
    undefined,
    "kin",
  ],
  [
    "affinal kin",
    "relatives by marriage, such as a spouse, a spouse's parents or a sibling's spouse",
    "A woman calls her husband's mother and her brother's wife her relatives.",
    "kin",
  ],
  [
    "fictive kin",
    "people treated as relatives although they are not related by birth or marriage, such as godparents",
    "A boy calls his father's closest friend 'uncle' and the man helps pay for his schooling.",
    "kin",
  ],
  [
    "a lineage",
    "a descent group whose members can trace their links, step by step, to a known common ancestor",
    undefined,
    "descent",
  ],
  [
    "a clan",
    "a descent group whose members believe they share a common ancestor but cannot trace every link to them",
    undefined,
    "descent",
  ],
  [
    "Ego",
    "the person from whose point of view a kinship diagram or term is described",
    undefined,
    "kin",
  ],
  [
    "exogamy",
    "the rule that people must marry outside their own group, such as their lineage or clan",
    "Members of a clan may not marry each other and must find spouses from other clans.",
    "marriage",
  ],
  [
    "endogamy",
    "the rule that people must marry within their own group, such as their caste, religion or community",
    "A community expects its members to marry only people of the same faith.",
    "marriage",
  ],
  [
    "the incest taboo",
    "the near-universal ban on sexual relations and marriage between close relatives",
    undefined,
    "marriage",
  ],
  [
    "a kinship diagram",
    "a chart that uses symbols (triangles for males, circles for females) and lines to show how relatives are linked",
    undefined,
    "kin",
  ],
];

const MARRIAGE_CASES: Readonly<Record<string, readonly string[]>> = {
  monogamy: [
    "A man and a woman are married only to each other.",
    "A woman divorces and later remarries, but she is never married to two people at the same time.",
  ],
  polygyny: [
    "A man is married to three wives at the same time, each with her own house in his compound.",
    "A wealthy herder takes a second wife while remaining married to his first.",
  ],
  polyandry: [
    "A woman is married to two brothers at the same time.",
    "A woman has two husbands at once who share one household.",
  ],
  "the levirate": [
    "When a man dies, his widow marries his brother, who then supports her children.",
    "A widow stays in her late husband's family by marrying his younger brother.",
  ],
  "the sororate": [
    "When a wife dies, her widower marries her younger sister.",
    "After his wife's death, a man's in-laws give him her sister as his new wife.",
  ],
};

const MARRIAGE_MEANINGS = meanings({
  monogamy: "marriage to one spouse at a time",
  polygyny: "a man married to two or more wives at the same time",
  polyandry: "a woman married to two or more husbands at the same time",
  "the levirate": "a widow marries a brother of her dead husband",
  "the sororate": "a widower marries a sister of his dead wife",
});

const RESIDENCE_CASES: Readonly<Record<string, readonly string[]>> = {
  "patrilocal (virilocal) residence": [
    "After the wedding, the bride moves into her husband's father's homestead.",
    "A newly married couple builds a house inside the groom's father's compound.",
  ],
  "matrilocal (uxorilocal) residence": [
    "After marriage, the husband moves in with his wife's mother's family.",
    "A newly married man goes to live and farm in his wife's home village.",
  ],
  "neolocal residence": [
    "A newly married couple rents their own flat in the city, away from both sets of parents.",
    "After the wedding, the couple sets up a new home of their own instead of joining either family.",
  ],
  "avunculocal residence": [
    "After marriage, a couple goes to live with the husband's mother's brother.",
    "A young husband moves to the village of his maternal uncle, whose land he will inherit.",
  ],
  "bilocal (ambilocal) residence": [
    "A couple may choose to live with either the husband's or the wife's parents.",
    "Newly married couples settle with whichever set of parents has more land to share.",
  ],
};

const RESIDENCE_MEANINGS = meanings({
  "patrilocal (virilocal) residence": "a married couple lives with or near the husband's family",
  "matrilocal (uxorilocal) residence": "a married couple lives with or near the wife's family",
  "neolocal residence": "a married couple sets up a new home apart from both families",
  "avunculocal residence": "a married couple lives with or near the husband's mother's brother",
  "bilocal (ambilocal) residence":
    "a married couple may live with either the husband's or the wife's family",
});

const TRANSFER_CASES: Readonly<Record<string, readonly string[]>> = {
  bridewealth: [
    "Before the wedding, the groom's family gives cattle to the bride's family.",
    "A young man's relatives help him gather the livestock his bride's father asks for.",
  ],
  dowry: [
    "At marriage, the bride's family gives money, household goods and jewellery to the new couple.",
    "A bride arrives at her new home with property provided by her own parents.",
  ],
  "bride service": [
    "Before he may marry, the groom works for several years on his future wife's parents' farm.",
    "A young man pays for his bride with his labour, herding his future father-in-law's animals.",
  ],
  "sister exchange": [
    "Two men marry each other's sisters, so neither family has to make a payment.",
    "Two families arrange that a son of each marries a daughter of the other at the same time.",
  ],
};

const TRANSFER_MEANINGS = meanings({
  bridewealth: "goods, often livestock, given by the groom's kin to the bride's kin",
  dowry: "property given by the bride's family to the couple or to the groom's family",
  "bride service": "work done by the groom for the bride's family in place of payment",
  "sister exchange": "two groups exchange women as wives, so no payment is needed",
});

const DESCENT_CASES: Readonly<Record<string, readonly string[]>> = {
  "patrilineal descent": [
    "Children belong to their father's clan, and land passes from fathers to sons.",
    "A person's clan name and lineage come only through the line of fathers.",
  ],
  "matrilineal descent": [
    "Children belong to their mother's clan, and a man's property passes to his sister's sons.",
    "Membership of a descent group passes only through women, from mother to children.",
  ],
  "bilateral descent": [
    "People count relatives on their mother's and father's sides equally, and there are no clans.",
    "A person inherits from both parents and treats both grandmothers' families alike.",
  ],
  "double descent": [
    "A person belongs to the father's group for land and to the mother's group for movable property.",
    "Everyone is a member of two descent groups at once: one through the father and one through the mother.",
  ],
};

const DESCENT_MEANINGS = meanings({
  "patrilineal descent": "membership is traced through males only",
  "matrilineal descent": "membership is traced through females only",
  "bilateral descent": "relatives on both the mother's and the father's side count equally",
  "double descent": "a person belongs to a patrilineal and a matrilineal group at the same time",
});

const TERMINOLOGY_CASES: Readonly<Record<string, readonly string[]>> = {
  "the Eskimo system": [
    "Brothers and sisters have their own terms, while every cousin on either side is simply called 'cousin', as in English.",
    "The father's brother and the mother's brother are both called 'uncle', and the nuclear family's members have terms used for no one else.",
  ],
  "the Hawaiian system": [
    "All relatives of one's own generation, cousins included, are called 'brother' or 'sister'.",
    "One term is used for the father, the father's brother and the mother's brother alike.",
  ],
  "the Iroquois system": [
    "Parallel cousins are called 'brother' and 'sister', but cross cousins have a separate term.",
    "The father's brother is called 'father', but the mother's brother has a different term.",
  ],
  "the Sudanese system": [
    "Every kind of relative has its own term, so the father's brother's son and the mother's brother's son are called differently.",
    "Each of the eight kinds of first cousin is named with a different term.",
  ],
};

const TERMINOLOGY_MEANINGS = meanings({
  "the eskimo system":
    "it separates the nuclear family from all other relatives, merging cousins under one term",
  "the hawaiian system": "it uses the fewest terms, merging relatives by generation and sex",
  "the iroquois system": "it merges parallel cousins with siblings but separates cross cousins",
  "the sudanese system": "it gives each kind of relative a separate term (descriptive terminology)",
});

type Rule = "patrilineal" | "matrilineal";
type Sex = "man" | "woman";
/** Membership of Ego's descent group, as worked out from the family tree with exogamy. */
type Membership = { in: boolean; why: string };
type KinRow = {
  kin: string;
  patri?: Membership | Partial<Record<Sex, Membership>>;
  matri?: Membership | Partial<Record<Sex, Membership>>;
};

const yes = (why: string): Membership => ({ in: true, why });
const no = (why: string): Membership => ({ in: false, why });

/**
 * Relatives whose membership is settled by the rule plus exogamy (everyone marries outside their
 * own lineage). Relatives it does not settle, such as a mother's sister's son under patrilineal
 * descent (his father could come from any other lineage, Ego's included), are left out.
 */
const KIN: readonly KinRow[] = [
  {
    kin: "father",
    patri: yes("a child takes the father's lineage, so Ego and the father share it"),
    matri: no(
      "he belongs to his own mother's lineage, which cannot be Ego's mother's because people marry outside their lineage",
    ),
  },
  {
    kin: "mother",
    patri: no(
      "she was born into her own father's lineage, which differs from her husband's because people marry outside their lineage",
    ),
    matri: yes("a child takes the mother's lineage, so Ego and the mother share it"),
  },
  {
    kin: "father's brother",
    patri: yes("he and Ego's father share their own father's lineage, which is Ego's"),
    matri: no("he belongs to Ego's father's mother's lineage, not Ego's mother's"),
  },
  {
    kin: "father's sister",
    patri: yes(
      "she was born into Ego's father's lineage and stays a member, though her children will not be",
    ),
    matri: no("she belongs to Ego's father's mother's lineage, not Ego's mother's"),
  },
  {
    kin: "mother's brother",
    patri: no("he belongs to Ego's mother's father's lineage, not Ego's father's"),
    matri: yes("he and Ego's mother share their own mother's lineage, which is Ego's"),
  },
  {
    kin: "mother's sister",
    patri: no("she belongs to Ego's mother's father's lineage, not Ego's father's"),
    matri: yes("she and Ego's mother share their own mother's lineage, which is Ego's"),
  },
  {
    kin: "brother",
    patri: yes("children of the same father share his lineage"),
    matri: yes("children of the same mother share her lineage"),
  },
  {
    kin: "sister",
    patri: yes("children of the same father share his lineage"),
    matri: yes("children of the same mother share her lineage"),
  },
  {
    kin: "son",
    patri: {
      man: yes("a man's children take his lineage"),
      woman: no(
        "a woman's children take their father's lineage, and her husband comes from another lineage",
      ),
    },
    matri: {
      man: no(
        "a man's children take their mother's lineage, and his wife comes from another lineage",
      ),
      woman: yes("a woman's children take her lineage"),
    },
  },
  {
    kin: "daughter",
    patri: {
      man: yes("a man's children take his lineage"),
      woman: no(
        "a woman's children take their father's lineage, and her husband comes from another lineage",
      ),
    },
    matri: {
      man: no(
        "a man's children take their mother's lineage, and his wife comes from another lineage",
      ),
      woman: yes("a woman's children take her lineage"),
    },
  },
  {
    kin: "brother's son",
    patri: yes("a brother's children take his lineage, which is Ego's"),
    matri: no(
      "he takes the lineage of his mother, the brother's wife, who comes from another lineage",
    ),
  },
  {
    kin: "brother's daughter",
    patri: yes("a brother's children take his lineage, which is Ego's"),
    matri: no(
      "she takes the lineage of her mother, the brother's wife, who comes from another lineage",
    ),
  },
  {
    kin: "sister's son",
    patri: no(
      "he takes the lineage of his father, the sister's husband, who comes from another lineage",
    ),
    matri: yes("a sister's children take her lineage, which is Ego's"),
  },
  {
    kin: "sister's daughter",
    patri: no(
      "she takes the lineage of her father, the sister's husband, who comes from another lineage",
    ),
    matri: yes("a sister's children take her lineage, which is Ego's"),
  },
  {
    kin: "father's brother's son",
    patri: yes("he takes the lineage of his father, Ego's father's brother, which is Ego's"),
  },
  {
    kin: "father's brother's daughter",
    patri: yes("she takes the lineage of her father, Ego's father's brother, which is Ego's"),
  },
  {
    kin: "father's sister's son",
    patri: no(
      "he takes the lineage of his father, who married into the family from another lineage",
    ),
    matri: no("he takes his mother's lineage, which is Ego's father's lineage, not Ego's"),
  },
  {
    kin: "mother's brother's daughter",
    patri: no("she takes her father's lineage, which is Ego's mother's lineage, not Ego's"),
    matri: no(
      "she takes the lineage of her mother, who married into the family from another lineage",
    ),
  },
  {
    kin: "mother's sister's son",
    matri: yes("he takes the lineage of his mother, Ego's mother's sister, which is Ego's"),
  },
  {
    kin: "mother's sister's daughter",
    matri: yes("she takes the lineage of her mother, Ego's mother's sister, which is Ego's"),
  },
  {
    kin: "father's father",
    patri: yes("Ego's father took his lineage from him"),
  },
  {
    kin: "mother's mother",
    matri: yes("Ego's mother took her lineage from her"),
  },
  {
    kin: "father's mother",
    patri: no("she was born into another lineage and married into Ego's father's lineage"),
    matri: no("she belongs to Ego's father's matrilineage, which differs from Ego's mother's"),
  },
  {
    kin: "mother's father",
    patri: no("he belongs to Ego's mother's patrilineage, which differs from Ego's father's"),
    matri: no("he belongs to his own mother's lineage, which differs from his wife's"),
  },
];

function membership(row: KinRow, rule: Rule, ego: Sex): Membership | undefined {
  const entry = rule === "patrilineal" ? row.patri : row.matri;
  if (!entry) return undefined;
  return "in" in entry ? (entry as Membership) : (entry as Partial<Record<Sex, Membership>>)[ego];
}

const descentGen = gen("lineage-membership", (r) => {
  const rule: Rule = r.next() < 0.5 ? "patrilineal" : "matrilineal";
  const ego: Sex = r.next() < 0.5 ? "man" : "woman";
  const his = ego === "man" ? "his" : "her";
  const settled = KIN.flatMap((row) => {
    const m = membership(row, rule, ego);
    return m ? [{ kin: row.kin, ...m }] : [];
  });
  const inside = settled.filter((k) => k.in);
  const outside = settled.filter((k) => !k.in);
  const askNot = r.next() < 0.4;
  const [answer, wrong] = askNot
    ? [r.pick(outside), r.sample(inside, 3)]
    : [r.pick(inside), r.sample(outside, 3)];
  if (!answer || wrong.length < 3) return null;
  const through = rule === "patrilineal" ? "fathers" : "mothers";
  return {
    q: `In a society with ${rule} descent, where everyone must marry outside their own lineage, which of these relatives ${askNot ? "does NOT belong" : "belongs"} to the same lineage as a ${ego}?`,
    a: `${cap(his)} ${answer.kin}`,
    w: wrong.map((k) => `${cap(his)} ${k.kin}`),
    why: `${cap(rule)} descent passes membership only through ${through}. ${cap(his)} ${answer.kin}: ${answer.why}. ${wrong.map((k) => `${cap(his)} ${k.kin}: ${k.why}`).join("; ")}.`,
    topics: [`lineage:${rule}:${answer.kin}`],
    concept: `lineage:${rule}:${ego}:${askNot ? "out" : "in"}:${answer.kin}`,
  };
});

const cousinsGen = gen("cousin-count", (r) => {
  const fb = r.int(1, 5);
  const fz = r.int(1, 5);
  const mb = r.int(1, 4);
  const mz = r.int(1, 4);
  const per = [r.int(1, 5), r.int(1, 5), r.int(1, 5), r.int(1, 5)] as const;
  const [cFb, cFz, cMb, cMz] = per;
  const parallel = fb * cFb + mz * cMz;
  const cross = fz * cFz + mb * cMb;
  const siblings = (count: number, kind: "brother" | "sister", kids: number) =>
    `${count} ${kind}${count > 1 ? "s" : ""} with ${kids} child${kids > 1 ? "ren" : ""}${count > 1 ? " each" : ""}`;
  const facts = `Kebede's father has ${siblings(fb, "brother", cFb)} and ${siblings(fz, "sister", cFz)}. His mother has ${siblings(mb, "brother", cMb)} and ${siblings(mz, "sister", cMz)}.`;
  const type = r.int(0, 2);
  if (type === 2) {
    const own = fb * cFb;
    return numItem({
      q: `${facts} If Kebede's society has patrilineal descent and lineage exogamy, how many of his first cousins belong to his own lineage?`,
      ans: own,
      format: fmt,
      wrong: [parallel, own + fz * cFz, mz * cMz, cross],
      why: `Only the children of his father's brothers take Kebede's father's lineage: ${fb} × ${cFb} = ${own}. His father's sisters' children take their own fathers' lineages, and his mother's siblings' children belong to other lineages too.`,
    });
  }
  const askParallel = type === 0;
  return numItem({
    q: `${facts} How many ${askParallel ? "parallel" : "cross"} cousins does Kebede have?`,
    ans: askParallel ? parallel : cross,
    format: fmt,
    wrong: askParallel
      ? [cross, fb * cFb + fz * cFz, parallel + cross, fb * cFb]
      : [parallel, fz * cFz + mz * cMz, parallel + cross, fz * cFz],
    why: askParallel
      ? `Parallel cousins are children of siblings of the same sex: the father's brothers' and the mother's sisters' children. ${fb} × ${cFb} + ${mz} × ${cMz} = ${parallel}.`
      : `Cross cousins are children of siblings of opposite sex: the father's sisters' and the mother's brothers' children. ${fz} × ${cFz} + ${mb} × ${cMb} = ${cross}.`,
  });
});

const bridewealthGen = gen("bridewealth-shares", (r) => {
  const total = r.int(4, 12) * 5;
  const fatherShare = r.pick([2, 3, 4, 5]);
  const father = total / fatherShare;
  if (!Number.isInteger(father)) return null;
  const uncles = r.int(2, 4);
  const each = r.int(1, 4);
  const fromUncles = uncles * each;
  const rest = total - father - fromUncles;
  if (rest <= 0) return null;
  return numItem({
    q: `A young herder must give ${total} cattle as bridewealth. His father gives 1/${fatherShare} of them, and each of his ${uncles} father's brothers gives ${each}. His mother's brother gives the rest. How many cattle does the mother's brother give?`,
    ans: rest,
    unit: "cattle",
    format: fmt,
    wrong: [total - father, total - fromUncles, rest + each, father],
    why: `Father: ${total} ÷ ${fatherShare} = ${father}. Father's brothers: ${uncles} × ${each} = ${fromUncles}. Mother's brother: ${total} − ${father} − ${fromUncles} = ${rest}. Spreading bridewealth across kin ties many relatives to the marriage.`,
  });
});

const kinshipGens: Generator[] = [
  labelGen("marriage-forms", MARRIAGE_CASES, {
    ask: (case_) => `Which form of marriage does this describe? ${case_}`,
    explain: (_case, label) => `This is ${label}`,
    define: MARRIAGE_MEANINGS,
    capitalize: true,
  }),
  labelGen("residence-rules", RESIDENCE_CASES, {
    ask: (case_) => `Which rule of post-marital residence does this follow? ${case_}`,
    explain: (_case, label) => `This is ${label}`,
    define: RESIDENCE_MEANINGS,
    capitalize: true,
  }),
  labelGen("marriage-transfers", TRANSFER_CASES, {
    ask: (case_) => `Which marriage transaction is this? ${case_}`,
    explain: (_case, label) => `This is ${label}`,
    define: TRANSFER_MEANINGS,
    capitalize: true,
  }),
  labelGen("descent-systems", DESCENT_CASES, {
    ask: (case_) => `Which system of descent does this describe? ${case_}`,
    explain: (_case, label) => `This is ${label}`,
    define: DESCENT_MEANINGS,
    capitalize: true,
  }),
  labelGen("kin-terminology", TERMINOLOGY_CASES, {
    ask: (case_) => `Which system of kinship terminology does this describe? ${case_}`,
    explain: (_case, label) => `This is ${label}`,
    define: TERMINOLOGY_MEANINGS,
    capitalize: true,
  }),
  groupGen(
    "cousin-types",
    {
      "a parallel cousin": [
        "father's brother's son",
        "father's brother's daughter",
        "mother's sister's son",
        "mother's sister's daughter",
      ],
      "a cross cousin": [
        "father's sister's son",
        "father's sister's daughter",
        "mother's brother's son",
        "mother's brother's daughter",
      ],
    },
    {
      ask: (label) => `Which of these relatives is Ego's ${label.replace(/^a /, "")}?`,
      askNot: (label) => `Which of these relatives is NOT Ego's ${label.replace(/^a /, "")}?`,
      explain: (item, label) =>
        `Ego's ${item} is ${label}: ${label === "a parallel cousin" ? "the linking parents are siblings of the same sex" : "the linking parents are a brother and a sister"}`,
      explainMembers: (items, label) =>
        `${listJoin(items.map((x) => `Ego's ${x}`))} are each ${label}`,
      capitalize: true,
    },
  ),
  descentGen,
  cousinsGen,
  bridewealthGen,
];

/* ───────────────────────── ch-4 Ethiopian Ethnic Groups ───────────────────────── */

const ethnicFacts: FactRow[] = [
  [
    "an ethnic group",
    "a group whose members see themselves, and are seen by others, as sharing a common origin, history and culture, often including a language",
    undefined,
    "core",
  ],
  ["ethnic identity", "a person's sense of belonging to an ethnic group", undefined, "core"],
  [
    "Afroasiatic",
    "the language phylum (superfamily) that includes the Semitic, Cushitic and Omotic families spoken in Ethiopia",
    undefined,
    "language",
  ],
  [
    "Nilo-Saharan",
    "the language phylum of many peoples of Ethiopia's western and south-western lowlands, such as the Nuer, Anywaa and Gumuz",
    undefined,
    "language",
  ],
  [
    "the Gadaa system",
    "the Oromo's traditional democratic institution, in which generation grades take on duties in turn and leaders hand over power every eight years",
    undefined,
    "heritage",
  ],
  [
    "Fichee-Chambalaalla",
    "the New Year festival of the Sidama people, recognised by UNESCO as intangible cultural heritage",
    undefined,
    "heritage",
  ],
  [
    "Meskel",
    "the festival marking the finding of the True Cross, celebrated with the lighting of the Demera bonfire",
    undefined,
    "heritage",
  ],
  [
    "Timket",
    "the Ethiopian Orthodox celebration of Epiphany, when the tabot is carried in procession to water",
    undefined,
    "heritage",
  ],
  [
    "Irreecha",
    "the Oromo thanksgiving festival held beside lakes and rivers at the end of the rainy season",
    undefined,
    "heritage",
  ],
  [
    "Ashenda",
    "a festival in Tigray in August in which girls and young women sing, dance and wear skirts decorated with tall grass",
    undefined,
    "heritage",
  ],
  [
    "the Konso cultural landscape",
    "the stone-terraced hills and walled towns of the Konso people, with carved wooden grave markers (waga), a UNESCO World Heritage Site",
    undefined,
    "heritage",
  ],
  [
    "Harar Jugol",
    "the walled historic town of Harar, a UNESCO World Heritage Site known for its many mosques and shrines",
    undefined,
    "heritage",
  ],
  [
    "the Hamer bull jump",
    "a rite of passage in which a young Hamer man must run across the backs of a line of cattle before he may marry",
    undefined,
    "heritage",
  ],
  [
    "dagu",
    "the Afar custom of exchanging news whenever people meet, which spreads information quickly across a wide area",
    undefined,
    "heritage",
  ],
  [
    "a stereotype",
    "a fixed, oversimplified belief about all members of a group",
    "A student assumes that everyone from a certain region must be good at business.",
    "relations",
  ],
  [
    "prejudice",
    "a negative attitude towards people because of the group they belong to, formed without real knowledge of them",
    undefined,
    "relations",
  ],
  [
    "multiculturalism",
    "the view that a society should recognise and value the cultures of all its groups equally",
    undefined,
    "relations",
  ],
];

const LANGUAGE_FAMILIES: Readonly<Record<string, readonly string[]>> = {
  Semitic: [
    "Amharic",
    "Tigrinya",
    "Tigre",
    "Harari",
    "Argobba",
    "Silt'e",
    "Chaha (Gurage)",
    "Ge'ez",
    "Kistane (Soddo)",
    "Zay",
    "Inor (Gurage)",
  ],
  Cushitic: [
    "Afaan Oromo",
    "Somali",
    "Afar",
    "Saho",
    "Sidama",
    "Hadiyya",
    "Kambaata",
    "Gedeo",
    "Konso",
    "Awngi (Agaw)",
    "Burji",
    "Daasanach",
    "Arbore",
    "Xamtanga (Agaw)",
    "Alaba",
  ],
  Omotic: [
    "Wolaytta",
    "Gamo",
    "Gofa",
    "Dawro",
    "Kafa",
    "Bench",
    "Aari",
    "Hamer",
    "Maale",
    "Dizi",
    "Basketo",
    "Yemsa",
    "Shinasha (Boro)",
    "Dime",
    "Sheko",
  ],
  "Nilo-Saharan": [
    "Nuer",
    "Anywaa (Anuak)",
    "Gumuz",
    "Berta",
    "Kunama",
    "Majang",
    "Mursi",
    "Suri",
    "Nyangatom",
    "Me'en",
    "Komo",
    "Gwama",
    "Opuuo",
    "Kwegu",
  ],
};

const FAMILY_MEANINGS = meanings({
  semitic: "an Afroasiatic family spoken mainly in the northern and central highlands",
  cushitic: "an Afroasiatic family spoken across much of central, eastern and southern Ethiopia",
  omotic: "an Afroasiatic family spoken mainly in the south-west, around the Omo valley",
  "nilo-saharan": "a separate phylum spoken mainly in the western and south-western lowlands",
});

const ETHNICITY_VIEWS: Readonly<Record<string, readonly string[]>> = {
  "the primordialist view": [
    "Ethnic identity is a deep, inborn attachment to one's group, fixed by birth and shared ancestry.",
    "People feel their ethnic bonds as natural and unchanging, like ties of blood.",
  ],
  "the instrumentalist view": [
    "Leaders stress ethnic identity when it helps their group compete for land, jobs or political power.",
    "Ethnicity matters mainly as a tool people use to pursue economic and political interests.",
  ],
  "the constructivist view": [
    "Ethnic groups and their boundaries are created and changed through history, colonial rule and everyday interaction.",
    "A group's identity was shaped over time by how it was named, counted and governed.",
  ],
};

/** Three or four first-language shares in whole multiples of 5%, largest first, adding to 100. */
function languageShares(r: Rng): number[] {
  const count = r.int(3, 4);
  const cuts = r
    .sample(
      Array.from({ length: 19 }, (_, i) => (i + 1) * 5),
      count - 1,
    )
    .sort((a, b) => a - b);
  const bounds = [0, ...cuts, 100];
  return bounds
    .slice(1)
    .map((b, i) => b - bounds[i])
    .sort((a, b) => b - a);
}

const SPOKEN = ["Amharic", "Afaan Oromo", "Tigrinya", "Somali", "Sidama", "Wolaytta", "Afar"];

const ethnicGens: Generator[] = [
  labelGen("language-families", LANGUAGE_FAMILIES, {
    ask: (language) => `To which language family does ${language} belong?`,
    explain: (language, family) => `${language} belongs to the ${family} family`,
    define: FAMILY_MEANINGS,
  }),
  groupGen("ethnicity-views", ETHNICITY_VIEWS, {
    ask: (label) => `Which statement expresses ${label} of ethnicity?`,
    askNot: (label) => `Which statement does NOT express ${label} of ethnicity?`,
    explain: (item, label) => `"${item}" expresses ${label}`,
    explainMembers: (items, label) =>
      `${listJoin(items.map((x) => `"${x}"`))} each express ${label}`,
  }),
  gen("language-diversity", (r) => {
    const shares = languageShares(r);
    const names = ["A", "B", "C", "D"];
    const squares = shares.map((p) => (p / 100) ** 2);
    const sum = squares.reduce((a, b) => a + b, 0);
    const index = 1 - sum;
    const list = listJoin(shares.map((p, i) => `${p}% speak language ${names[i]}`));
    return numItem({
      q: `In a hypothetical town, ${list} as their first language. Greenberg's diversity index is 1 − Σp², where p is each language's share. What is the town's index (the chance that two residents picked at random have different first languages)?`,
      ans: index,
      format: exact,
      wrong: [sum, 1 - shares[0] / 100, index / 2, Math.min(0.99, index + 0.15)],
      why: `Σp² = ${shares.map((p) => `${exact(p / 100)}²`).join(" + ")} = ${squares.map((x) => exact(x)).join(" + ")} = ${exact(sum)}, so the index = 1 − ${exact(sum)} = ${exact(index)}. The closer to 1, the more linguistically diverse the town.`,
    });
  }),
  gen("multilingual-count", (r) => {
    const [first, second] = r.sample(SPOKEN, 2);
    const both = r.int(2, 12) * 25;
    const onlyFirst = r.int(4, 16) * 25;
    const onlySecond = r.int(2, 12) * 25;
    const total = r.int(10, 40) * 50;
    const neither = total - both - onlyFirst - onlySecond;
    if (neither <= 0) return null;
    const speakFirst = onlyFirst + both;
    const speakSecond = onlySecond + both;
    const setting = `A survey of ${fmt(total)} adults in a hypothetical town finds that ${fmt(speakFirst)} speak ${first}, ${fmt(speakSecond)} speak ${second} and ${fmt(both)} speak both.`;
    const form = r.int(0, 2);
    if (form === 0) {
      return numItem({
        q: `${setting} How many speak neither language?`,
        ans: neither,
        format: fmt,
        wrong: [total - speakFirst - speakSecond, total - both, neither + both, total - speakFirst],
        why: `Speakers of at least one = ${fmt(speakFirst)} + ${fmt(speakSecond)} − ${fmt(both)} = ${fmt(total - neither)} (the ${fmt(both)} who speak both were counted twice). Neither = ${fmt(total)} − ${fmt(total - neither)} = ${fmt(neither)}.`,
      });
    }
    if (form === 1) {
      return numItem({
        q: `${setting} How many speak ${first} but not ${second}?`,
        ans: onlyFirst,
        format: fmt,
        wrong: [speakFirst, speakFirst + both, onlySecond, total - speakSecond],
        why: `${first} speakers minus those who also speak ${second}: ${fmt(speakFirst)} − ${fmt(both)} = ${fmt(onlyFirst)}.`,
      });
    }
    const share = (100 * both) / total;
    return numItem({
      q: `${setting} What percentage of the adults speak both languages?`,
      ans: share,
      format: pct,
      wrong: [
        (100 * both) / speakFirst,
        (100 * (speakFirst + speakSecond)) / total,
        share * 2,
        100 - share,
      ],
      why: `${fmt(both)} ÷ ${fmt(total)} × 100 ${eq(share, 1)} ${pct(share)}.`,
    });
  }),
];

/* ───────────────────────── ch-5 Ritual & Religion ───────────────────────── */

const religionFacts: FactRow[] = [
  [
    "the sacred",
    "in Durkheim's terms, things set apart and treated with awe and reverence",
    undefined,
    "core",
  ],
  [
    "the profane",
    "in Durkheim's terms, the ordinary, everyday world that is not set apart as sacred",
    undefined,
    "core",
  ],
  [
    "a myth",
    "a sacred story that explains how the world, a people or a custom came to be",
    undefined,
    "core",
  ],
  [
    "communitas",
    "Victor Turner's term for the strong sense of equality and togetherness among people going through a ritual together",
    "Initiates who live apart in the bush for weeks feel a bond of equality with one another that lasts for life.",
    "ritual",
  ],
  [
    "syncretism",
    "the blending of elements from different religious traditions into a new practice or belief",
    "A community keeps visiting its old sacred tree after converting, now saying prayers of the new religion there.",
    "change",
  ],
  [
    "a revitalisation movement",
    "in Anthony Wallace's term, a deliberate effort by a group in crisis to build a more satisfying culture, often led by a prophet",
    undefined,
    "change",
  ],
  [
    "a cargo cult",
    "a revitalisation movement in Melanesia whose followers expected the arrival of Western goods through ritual",
    undefined,
    "change",
  ],
  [
    "a pilgrimage",
    "a journey to a holy place undertaken as an act of devotion",
    "Thousands of believers walk for days to a famous monastery for its annual feast day.",
    "ritual",
  ],
  [
    "secularisation",
    "the process by which religion loses influence over public life and institutions",
    undefined,
    "change",
  ],
];

const RITE_STAGES: Readonly<Record<string, readonly string[]>> = {
  separation: [
    "Boys about to be initiated are taken away from the village and from their mothers.",
    "A bride leaves her parents' home in a procession on her wedding day.",
    "Mourners cut their hair and set aside their ordinary clothes when a death occurs.",
    "A young woman about to be initiated is led out of her mother's house to a hut at the edge of the village.",
    "A soldier-to-be hands in his civilian clothes and leaves home for the training camp.",
  ],
  "the liminal (transition) stage": [
    "During initiation, the young people live apart in the bush, wear no ordinary clothes and are treated as neither children nor adults.",
    "A novice monk spends a period of seclusion and fasting before taking his vows.",
    "Newly circumcised youths stay in a special hut, follow strict food rules and may not be seen by everyone.",
    "For forty days after giving birth, a new mother stays indoors, receives visitors only at set times and does no ordinary work.",
    "Recruits in basic training all wear the same uniform, lose their old ranks and follow strict new rules.",
  ],
  incorporation: [
    "After initiation, the young men return home with new names and are welcomed as adults.",
    "At the end of the wedding, the couple is received at their new home as husband and wife.",
    "Mourners hold a final feast after the mourning period and take up ordinary life again.",
    "At the end of her seclusion, the new mother is presented to the community at a feast and resumes her household work.",
    "At a passing-out parade, recruits receive their badges and join their units as soldiers.",
  ],
};

const STAGE_MEANINGS: Readonly<Record<string, string>> = {
  separation: "the person is removed from their old status and its everyday setting",
  "the liminal (transition) stage":
    "the person is between statuses, neither what they were nor what they will be, often secluded and under special rules",
  incorporation: "the person returns to society and is accepted in their new status",
};

const RITE_KINDS: Readonly<Record<string, readonly string[]>> = {
  "a rite of passage": [
    "a wedding",
    "a funeral",
    "a naming ceremony for a newborn",
    "an initiation into adulthood",
    "a graduation ceremony",
    "a christening",
    "a retirement ceremony",
  ],
  "a rite of intensification": [
    "a community prayer for rain during a drought",
    "a harvest thanksgiving festival",
    "an annual festival celebrated by the whole community",
    "a ritual held to end an epidemic",
    "a New Year festival held by the whole community",
    "a ceremony to bless the seed before planting",
  ],
};

const MAGIC_KINDS: Readonly<Record<string, readonly string[]>> = {
  "imitative (homeopathic) magic": [
    "sticking pins into a doll made to look like an enemy",
    "pouring water on the ground to make rain fall",
    "acting out a successful hunt before the real hunt begins",
    "beating a drum that sounds like thunder to bring a storm",
  ],
  "contagious magic": [
    "using a lock of someone's hair to cast a spell on them",
    "burning an enemy's cast-off clothing to harm him",
    "treating a wound by putting medicine on the knife that caused it",
    "burying an enemy's footprint soil to harm him",
  ],
};

const SPECIALIST_CASES: Readonly<Record<string, readonly string[]>> = {
  "a shaman": [
    "A part-time specialist enters a trance to contact spirits on behalf of a sick person.",
    "A healer who received his gift through a calling from the spirits drums and dances until the spirits speak through him.",
  ],
  "a priest": [
    "A full-time specialist trained in a formal religious organisation leads regular worship.",
    "An official of an established church performs the community's rituals according to set texts.",
  ],
  "a diviner": [
    "A specialist reads the pattern of thrown seeds to find out who caused a misfortune.",
    "A specialist examines the entrails of a slaughtered goat to foretell the coming season.",
  ],
  "a sorcerer": [
    "A person deliberately uses spells and medicines, learned from others, to harm an enemy.",
    "Someone buys harmful medicines and performs a rite to bring illness to a rival.",
  ],
  "a witch": [
    "Among the Azande, a person is believed to harm others through an inborn power, sometimes without knowing it.",
    "People believe a neighbour's envy alone, working through a power inside her body, made a child fall ill.",
  ],
};

const SPECIALIST_MEANINGS = meanings({
  "a shaman": "a part-time specialist who deals with spirits directly, often through trance",
  "a priest": "a full-time specialist who serves in a formal religious organisation",
  "a diviner": "a specialist who uses signs or techniques to discover hidden causes or the future",
  "a sorcerer": "someone who deliberately uses learned magic, often to harm",
  "a witch":
    "in Evans-Pritchard's account of the Azande, someone with an inborn power to harm, which may work unconsciously",
});

const BELIEF_CASES: Readonly<Record<string, readonly string[]>> = {
  animism: [
    "People believe that rivers, trees and mountains each have their own spirit.",
    "Hunters ask the spirit of an animal for forgiveness before they kill it.",
  ],
  totemism: [
    "Members of a clan believe they descend from the crocodile and must never kill or eat one.",
    "Each clan has a sacred animal or plant that stands for the clan and is protected by its members.",
  ],
  "ancestor veneration": [
    "Families pour a little drink on the ground for their dead grandparents, who are believed to protect them.",
    "Before an important decision, elders make offerings at the graves of the lineage's founders.",
  ],
  monotheism: [
    "Believers worship one all-powerful God.",
    "A faith holds that there is only one God, creator of everything.",
  ],
  polytheism: [
    "Believers worship many gods, each in charge of a different part of life, such as rain, war or birth.",
    "A people builds separate shrines for the god of the sea, the god of the harvest and the goddess of childbirth.",
  ],
};

const BELIEF_MEANINGS = meanings({
  animism: "Tylor's term for belief in spirits and souls in people, animals and nature",
  totemism: "a special spiritual link between a social group and an animal or plant",
  "ancestor veneration":
    "honouring dead kin who are believed to stay involved in the living family's affairs",
  monotheism: "belief in a single god",
  polytheism: "belief in many gods",
});

const THEORIST_CLAIMS: Readonly<Record<string, readonly string[]>> = {
  "Émile Durkheim": [
    "Religion divides the world into the sacred and the profane and binds believers into a moral community.",
    "When people worship together, they are in effect worshipping their own society.",
  ],
  "Bronisław Malinowski": [
    "People turn to magic when the outcome is uncertain, as Trobriand islanders did for fishing on the open sea but not in the safe lagoon.",
  ],
  "Karl Marx": [
    "Religion is 'the opium of the people', easing the suffering of the oppressed while keeping them from changing their situation.",
  ],
  "Max Weber": [
    "Protestant teachings about hard work and thrift helped the spirit of capitalism to grow.",
  ],
  "James Frazer": [
    "Human thought moved from magic, to religion, to science, and magic rests on the laws of similarity and contact.",
  ],
  "E. B. Tylor": [
    "The earliest form of religion was animism, the belief in souls, which arose as people tried to explain dreams and death.",
  ],
  "Clifford Geertz": [
    "Religion is a system of symbols that gives people a sense of order and meaning in the world.",
  ],
  "E. E. Evans-Pritchard": [
    "Among the Azande, witchcraft beliefs explain why a misfortune struck a particular person at a particular time.",
  ],
};

const THEORIST_WORKS = meanings({
  "émile durkheim":
    "the French sociologist who wrote The Elementary Forms of Religious Life (1912)",
  "bronisław malinowski":
    "a founder of functionalism, known for long fieldwork in the Trobriand Islands",
  "karl marx": "the German thinker who saw religion as part of the ideology of an unequal society",
  "max weber": "the German sociologist who wrote The Protestant Ethic and the Spirit of Capitalism",
  "james frazer": "the British scholar who wrote The Golden Bough",
  "e. b. tylor":
    "the British anthropologist who wrote Primitive Culture (1871) and defined religion as belief in spiritual beings",
  "clifford geertz":
    "the American anthropologist who wrote the essay Religion as a Cultural System (1966)",
  "e. e. evans-pritchard":
    "the British anthropologist who wrote Witchcraft, Oracles and Magic among the Azande (1937)",
});

/**
 * Ethiopian months and the Gregorian date of each month's first day, in a year whose Meskerem 1
 * is 11 September (Feast dates check out: Meskel, Meskerem 17 = 27 September; Genna, Tahsas 29 =
 * 7 January; Timket, Tir 11 = 19 January; Buhe, Nehase 13 = 19 August).
 */
const ET_MONTHS: ReadonlyArray<readonly [string, number, number]> = [
  ["Meskerem", 9, 11],
  ["Tikimt", 10, 11],
  ["Hidar", 11, 10],
  ["Tahsas", 12, 10],
  ["Tir", 1, 9],
  ["Yekatit", 2, 8],
  ["Megabit", 3, 10],
  ["Miyazya", 4, 9],
  ["Ginbot", 5, 9],
  ["Sene", 6, 8],
  ["Hamle", 7, 8],
  ["Nehase", 8, 7],
];
const G_MONTHS = [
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
/** Days in each Gregorian month in such a year (its February has 28 days). */
const G_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function addDays(month: number, day: number, add: number): readonly [number, number] {
  let m = month;
  let d = day + add;
  while (d > G_DAYS[m - 1]) {
    d -= G_DAYS[m - 1];
    m = (m % 12) + 1;
  }
  return [m, d];
}

const gDate = ([m, d]: readonly [number, number]) => `${d} ${G_MONTHS[m - 1]}`;

const OCCASIONS = [
  "a family's memorial feast (tazkar)",
  "a mahber's monthly gathering",
  "a wedding",
  "a village festival",
];

const religionGens: Generator[] = [
  groupGen("rite-stages", RITE_STAGES, {
    ask: (label) => `Which of these belongs to ${label} of a rite of passage?`,
    askNot: (label) => `Which of these does NOT belong to ${label} of a rite of passage?`,
    explain: (item, label) => `"${item}" belongs to ${label}: ${STAGE_MEANINGS[label]}`,
    explainMembers: (items, label) =>
      `${listJoin(items.map((x) => `"${x}"`))} each belong to ${label}`,
  }),
  groupGen("rite-kinds", RITE_KINDS, {
    ask: (label) => `Which of these is ${label}?`,
    askNot: (label) => `Which of these is NOT ${label}?`,
    explain: (item, label) =>
      `${item} is ${label}: ${label === "a rite of passage" ? "it marks a person's move from one social status to another" : "it brings the whole community together at a time of need or on a fixed date, strengthening its unity"}`,
    explainMembers: (items, label) => `${listJoin(items)} are each ${label}`,
    capitalize: true,
  }),
  groupGen("magic-kinds", MAGIC_KINDS, {
    ask: (label) => `Which of these is an example of ${label}?`,
    askNot: (label) => `Which of these is NOT an example of ${label}?`,
    explain: (item, label) =>
      `${item} is ${label}: ${label.startsWith("imitative") ? "Frazer's law of similarity, that like produces like" : "Frazer's law of contact, that things once in contact keep influencing each other"}`,
    explainMembers: (items, label) => `${listJoin(items)} are each ${label}`,
    capitalize: true,
  }),
  labelGen("specialists", SPECIALIST_CASES, {
    ask: (case_) => `Which religious specialist does this describe? ${case_}`,
    explain: (_case, label) => `This describes ${label}`,
    define: SPECIALIST_MEANINGS,
    capitalize: true,
  }),
  labelGen("belief-systems", BELIEF_CASES, {
    ask: (case_) => `Which kind of belief does this show? ${case_}`,
    explain: (_case, label) => `This shows ${label}`,
    define: BELIEF_MEANINGS,
    capitalize: true,
  }),
  labelGen("religion-theorists", THEORIST_CLAIMS, {
    ask: (claim) => `Which scholar is best known for this argument? "${claim}"`,
    explain: (_claim, label) => `This is the argument of ${label}`,
    define: THEORIST_WORKS,
  }),
  gen("calendar-date", (r) => {
    const [month, gm, gd] = r.pick(ET_MONTHS);
    const day = r.int(2, 30);
    const answer = addDays(gm, gd, day - 1);
    const naive: readonly [number, number] = [gm, Math.min(day, G_DAYS[gm - 1])];
    const crosses = answer[0] !== gm;
    return textItem(
      `In a year when the Ethiopian New Year (Meskerem 1) falls on 11 September, ${month} 1 falls on ${gDate([gm, gd])}. Every Ethiopian month has 30 days. If ${r.pick(OCCASIONS)} is held on ${month} ${day}, on which Gregorian date is it?`,
      gDate(answer),
      [gDate(addDays(gm, gd, day)), gDate(addDays(gm, gd, day - 2)), gDate(naive)].filter(
        (x) => x !== gDate(answer),
      ),
      `${month} ${day} is ${day - 1} day${day === 2 ? "" : "s"} after ${month} 1 (${gDate([gm, gd])}).${crosses ? ` ${G_MONTHS[gm - 1]} has ${G_DAYS[gm - 1]} days, so the count runs into ${G_MONTHS[answer[0] - 1]}.` : ""} ${gDate([gm, gd])} + ${day - 1} days = ${gDate(answer)}.`,
    );
  }),
  gen("calendar-year", (r) => {
    const year = r.int(2020, 2035);
    const late = r.next() < 0.5;
    const month = late ? r.pick([10, 11, 12]) : r.pick([1, 2, 3, 4, 5, 6, 7, 8]);
    const ethiopian = late ? year - 7 : year - 8;
    return numItem({
      q: `The Ethiopian calendar year begins on Meskerem 1 (11 September in most Gregorian years) and runs 7 to 8 years behind the Gregorian count. Which Ethiopian year (E.C.) includes 15 ${G_MONTHS[month - 1]} ${year}?`,
      ans: ethiopian,
      format: (x) => `${x} E.C.`,
      wrong: [late ? year - 8 : year - 7, year - 9, year - 6],
      why: late
        ? `15 ${G_MONTHS[month - 1]} comes after the Ethiopian New Year in September, so a new Ethiopian year has already begun: ${year} − 7 = ${ethiopian} E.C.`
        : `15 ${G_MONTHS[month - 1]} comes before the Ethiopian New Year in September, so the Ethiopian year that began in September ${year - 1} is still running: ${year} − 8 = ${ethiopian} E.C.`,
    });
  }),
];

/* ───────────────────────── ch-6 Modernization & Change ───────────────────────── */

const changeFacts: FactRow[] = [
  [
    "modernisation",
    "the change from a mainly rural, agricultural society towards an urban, industrial one with new technology and institutions",
    undefined,
    "core",
  ],
  [
    "globalisation",
    "the growing worldwide links of trade, migration, media and ideas that tie distant places together",
    undefined,
    "core",
  ],
  [
    "urbanisation",
    "the growth in the share of a population that lives in towns and cities",
    undefined,
    "core",
  ],
  [
    "remittances",
    "money that migrants send back to their families at home",
    "A woman working abroad sends part of her monthly wage to her parents in their village.",
    "migration",
  ],
  [
    "brain drain",
    "the emigration of highly educated people, such as doctors and engineers, from poorer to richer countries",
    undefined,
    "migration",
  ],
  [
    "the informal sector",
    "economic activity that is not registered or regulated by the state, such as street vending and shoe shining",
    undefined,
    "economy",
  ],
  [
    "indigenous knowledge",
    "the knowledge a local community has built up over generations, such as ways of farming, healing and managing land",
    "Farmers predict the start of the rains from the flowering of certain trees, a skill passed down by their grandparents.",
    "core",
  ],
  [
    "development-induced displacement",
    "the forced moving of people from their homes to make way for projects such as dams, mines or plantations",
    undefined,
    "economy",
  ],
  [
    "cultural commodification",
    "turning cultural practices or objects into goods sold for money, often to tourists",
    "A village stages its traditional dances every day for paying tourists instead of only on festival days.",
    "core",
  ],
];

const CHANGE_CASES: Readonly<Record<string, readonly string[]>> = {
  diffusion: [
    "Coffee drinking spread from the Horn of Africa to Arabia and later to Europe.",
    "Farmers copy a neighbouring village's way of terracing fields after seeing that it works.",
  ],
  acculturation: [
    "After years of close contact, two neighbouring groups each take up some of the other's foods, words and dress.",
    "Migrants and their hosts change each other's habits through long, continuous contact.",
  ],
  assimilation: [
    "Over three generations, a minority family gives up its own language and customs and becomes indistinguishable from the majority.",
    "Children of migrants stop speaking their parents' language and no longer see themselves as a separate group.",
  ],
  "innovation (invention)": [
    "A blacksmith designs a new kind of plough that needs only one ox to pull it.",
    "Engineers create a mobile money service that did not exist anywhere before.",
  ],
};

const CHANGE_MEANINGS = meanings({
  diffusion: "the spread of a cultural trait from one group to another",
  acculturation: "the exchange of traits that follows continuous first-hand contact between groups",
  assimilation: "a minority group is absorbed into the dominant culture and stops being distinct",
  "innovation (invention)": "the creation of something new within a culture",
});

const THEORY_CASES: Readonly<Record<string, readonly string[]>> = {
  "modernisation theory": [
    "Poor countries will develop by adopting the technology, values and institutions of industrial countries, passing through set stages.",
    "Traditional values hold societies back, and development means replacing them with modern ones.",
  ],
  "dependency theory": [
    "Poor countries stay poor because their economies were shaped to export raw materials to rich countries.",
    "Underdevelopment is not an original state but the result of exploitation by the industrial centre.",
  ],
  "world-systems theory": [
    "The world economy has a core, a semi-periphery and a periphery, and countries can move between them.",
    "One world economy links all countries, with wealth flowing from the periphery to the core.",
  ],
  "sustainable development": [
    "Development should meet the needs of the present without harming future generations' ability to meet theirs.",
    "Growth must be balanced with protecting forests, water and soil for the future.",
  ],
};

const THEORY_MEANINGS = meanings({
  "modernisation theory":
    "development is a series of stages towards an industrial, Western-style society (associated with W. W. Rostow)",
  "dependency theory":
    "rich countries keep poor ones underdeveloped through unequal trade (associated with A. G. Frank)",
  "world-systems theory":
    "a single capitalist world economy divided into core, semi-periphery and periphery (Immanuel Wallerstein)",
  "sustainable development":
    "development that meets present needs without compromising future generations (the 1987 Brundtland Report)",
});

const STAGES = [
  { name: "stage 1 (high birth and death rates)", cbr: [38, 48], cdr: [32, 42] },
  { name: "stage 2 (death rate falling, birth rate still high)", cbr: [38, 46], cdr: [12, 22] },
  { name: "stage 3 (birth rate falling, death rate low)", cbr: [20, 28], cdr: [6, 10] },
  { name: "stage 4 (low birth and death rates)", cbr: [9, 13], cdr: [8, 11] },
] as const;

function stageGrowth(r: Rng) {
  const stage = r.int(0, STAGES.length - 1);
  const s = STAGES[stage];
  return { stage, cbr: r.int(s.cbr[0], s.cbr[1]), cdr: r.int(s.cdr[0], s.cdr[1]) };
}

const changeGens: Generator[] = [
  labelGen("change-processes", CHANGE_CASES, {
    ask: (case_) => `Which process of culture change does this show? ${case_}`,
    explain: (_case, label) => `This is ${label}`,
    define: CHANGE_MEANINGS,
    capitalize: true,
  }),
  labelGen("development-theories", THEORY_CASES, {
    ask: (claim) => `Which approach to development makes this argument? "${claim}"`,
    explain: (_claim, label) => `This is ${label}`,
    define: THEORY_MEANINGS,
    capitalize: true,
  }),
  groupGen(
    "push-pull",
    {
      "a push factor": [
        "repeated drought that ruins harvests",
        "too little farmland to divide among sons",
        "conflict in the home area",
        "no paid work in the village",
      ],
      "a pull factor": [
        "jobs on construction sites in the city",
        "a university in the regional capital",
        "better hospitals in town",
        "relatives already settled in the city who can help newcomers",
      ],
    },
    {
      ask: (label) =>
        `For a young person thinking of moving from a village to a city, which of these is ${label}?`,
      askNot: (label) =>
        `For a young person thinking of moving from a village to a city, which of these is NOT ${label}?`,
      explain: (item, label) =>
        `${item} is ${label}: ${label === "a push factor" ? "it drives people away from where they live" : "it attracts people to a new place"}`,
      explainMembers: (items, label) => `${listJoin(items)} are each ${label}`,
      capitalize: true,
    },
  ),
  gen("transition-stage", (r) => {
    const { stage, cbr, cdr } = stageGrowth(r);
    return textItem(
      `A hypothetical country has a crude birth rate of ${cbr} per 1,000 people and a crude death rate of ${cdr} per 1,000. Which stage of the demographic transition model fits it best?`,
      cap(STAGES[stage].name),
      STAGES.filter((_, i) => i !== stage).map((s) => cap(s.name)),
      `Births ${cbr} and deaths ${cdr} per 1,000 fit ${STAGES[stage].name}. In stage 1 both rates are high; in stage 2 deaths fall while births stay high, so the population grows fast; in stage 3 births fall too; in stage 4 both are low.`,
    );
  }),
  gen("natural-increase", (r) => {
    const { cbr, cdr } = stageGrowth(r);
    const rate = (cbr - cdr) / 10;
    if (rate <= 0) return null;
    if (r.next() < 0.5) {
      return numItem({
        q: `A hypothetical country has ${cbr} births and ${cdr} deaths per 1,000 people a year. What is its rate of natural increase, as a percentage?`,
        ans: rate,
        format: (x) => `${exact(x)}%`,
        wrong: [cbr - cdr, (cbr + cdr) / 10, rate * 10, cbr / 10],
        why: `Rate of natural increase = (births − deaths) ÷ 10 = (${cbr} − ${cdr}) ÷ 10 = ${exact(rate)}%. Dividing by 10 turns "per 1,000" into "per 100".`,
      });
    }
    const doubling = 70 / rate;
    return numItem({
      q: `A hypothetical country has ${cbr} births and ${cdr} deaths per 1,000 people a year and no migration. Using the rule of 70, about how many years will its population take to double?`,
      ans: doubling,
      unit: "years",
      format: (x) => fixed(x, 0),
      wrong: [70 * rate, 100 / rate, 70 / (cbr / 10), doubling * 2],
      why: `Growth rate = (${cbr} − ${cdr}) ÷ 10 = ${exact(rate)}% a year, and doubling time ≈ 70 ÷ ${exact(rate)} ${eq(doubling, 0)} ${fixed(doubling, 0)} years.`,
    });
  }),
  gen("dependency-ratio", (r) => {
    const young = r.int(25, 45);
    const old = r.int(3, 10);
    const working = 100 - young - old;
    const ratio = ((young + old) / working) * 100;
    return numItem({
      q: `In a hypothetical district, ${young}% of the people are aged 0–14, ${old}% are 65 or older and the rest are 15–64. What is the dependency ratio (dependants per 100 people of working age)?`,
      ans: ratio,
      format: (x) => fixed(x, 1),
      wrong: [
        young + old,
        (young / working) * 100,
        (working / (young + old)) * 100,
        ((young + old) / 100) * 100 + 10,
      ],
      why: `Of every 100 people, 100 − ${young} − ${old} = ${working} are of working age. Dependency ratio = (${young} + ${old}) ÷ ${working} × 100 ${eq(ratio, 1)} ${fixed(ratio, 1)}.`,
    });
  }),
  gen("urban-share", (r) => {
    const total = r.int(20, 90) * 10_000;
    const share = r.pick([12, 15, 18, 20, 22, 25, 28, 30, 35, 40]);
    const urban = (total * share) / 100;
    return numItem({
      q: `A hypothetical zone has ${fmt(total)} people, of whom ${fmt(urban)} live in towns. What percentage of its population is urban?`,
      ans: share,
      format: (x) => `${fmt(x)}%`,
      wrong: [100 - share, share / 10, share * 2, (urban / (total - urban)) * 100],
      why: `Urban share = urban population ÷ total population × 100 = ${fmt(urban)} ÷ ${fmt(total)} × 100 = ${share}%.`,
    });
  }),
];

const spec: CourseSpec = {
  "ch-1": { facts: introFacts, gens: introGens, genShare: 0.75 },
  "ch-2": { facts: cultureFacts, gens: cultureGens, genShare: 0.7 },
  "ch-3": { facts: kinshipFacts, gens: kinshipGens, genShare: 0.75 },
  "ch-4": { facts: ethnicFacts, gens: ethnicGens, genShare: 0.6 },
  "ch-5": { facts: religionFacts, gens: religionGens, genShare: 0.7 },
  "ch-6": { facts: changeFacts, gens: changeGens, genShare: 0.75 },
};

export default spec;
