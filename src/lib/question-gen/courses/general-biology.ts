/** General Biology — key terms per chapter, plus genetics, molecular, ecology and lab calculations. */

import { articleFor, cap, frac, num, sup } from "../format";
import { fracItem, gen, groupGen, numItem, pairGen, textItem } from "../helpers";
import type { Rng } from "../rng";
import type { CourseSpec, FactRow, Generator } from "../types";

const n = (x: number) => num(x);

/** Text options other than `answer`, shuffled; `clean()` keeps the first three distinct ones. */
function others(r: Rng, pool: readonly string[], answer: string): string[] {
  return r.shuffle(pool.filter((x) => x !== answer));
}

/** "1/4", "1/2", "none of them", "all of them" for a probability given in quarters. */
const SHARE_TEXT = ["none of them", "1/4", "1/2", "3/4", "all of them"] as const;

/* ───────────────────────── ch-1 Introduction to Biology ───────────────────────── */

const introFacts: FactRow[] = [
  ["biology", "the scientific study of living things and how they interact with their environment"],
  [
    "homeostasis",
    "keeping a stable internal environment even when conditions outside change",
    "Your body sweats on a hot day to keep its temperature near 37 °C.",
    "life",
  ],
  [
    "metabolism",
    "all the chemical reactions that take place inside a living organism",
    undefined,
    "life",
  ],
  [
    "growth",
    "a permanent increase in the size or mass of an organism",
    "A maize seedling becomes taller and heavier over several weeks.",
    "life",
  ],
  ["reproduction", "the production of new individuals of the same kind", undefined, "life"],
  [
    "response to stimuli",
    "the ability of an organism to detect changes in its surroundings and react to them",
    "A person blinks when dust blows towards their eyes.",
    "life",
  ],
  [
    "an adaptation",
    "an inherited feature that helps an organism survive and reproduce in its environment",
    "A camel can go for days without drinking water.",
    "life",
  ],
  ["a cell", "the smallest unit that can carry out all the processes of life", undefined, "level"],
  [
    "a tissue",
    "a group of similar cells working together to carry out a particular function",
    "Many muscle cells grouped together so that they can contract.",
    "level",
  ],
  [
    "an organ",
    "a structure made of different tissues working together to do a job",
    "The heart, built from muscle, nerve and connective tissue, pumps blood.",
    "level",
  ],
  [
    "an organ system",
    "a group of organs that work together to carry out a major body function",
    "The mouth, stomach and intestines working together to break down food.",
    "level",
  ],
  [
    "a population",
    "all the organisms of one species living in the same area at the same time",
    "All the gelada monkeys living in the Simien Mountains.",
    "level",
  ],
  [
    "a community",
    "all the populations of different species living and interacting in one area",
    undefined,
    "level",
  ],
  [
    "an ecosystem",
    "a community of organisms together with the non-living parts of their environment",
    "Lake Tana with its fish, birds and plants, and its water, sunlight and mud.",
    "level",
  ],
  ["the biosphere", "all the parts of the Earth where life exists", undefined, "level"],
  [
    "a hypothesis",
    "a testable explanation or prediction that can be checked by an experiment",
    "Maize plants given more fertilizer will grow taller.",
    "method",
  ],
  [
    "a scientific theory",
    "a well-tested explanation supported by a large body of evidence",
    undefined,
    "method",
  ],
  [
    "the control group",
    "the group in an experiment that does not receive the treatment being tested, used for comparison",
    "Some plants are grown without fertilizer while the others receive it.",
    "method",
  ],
  [
    "the independent variable",
    "the factor that the experimenter deliberately changes",
    undefined,
    "method",
  ],
  [
    "the dependent variable",
    "the factor that is measured to see the effect of the change",
    undefined,
    "method",
  ],
  [
    "a controlled variable",
    "a factor kept the same throughout an experiment so that the test is fair",
    "Every plant gets the same soil and the same amount of water.",
    "method",
  ],
  [
    "binomial nomenclature",
    "the two-part scientific naming system made of a genus name and a species name",
    "Humans are named Homo sapiens.",
    "classification",
  ],
  [
    "a species",
    "a group of organisms that can interbreed and produce fertile offspring",
    undefined,
    "classification",
  ],
  [
    "taxonomy",
    "the science of naming, describing and classifying organisms",
    undefined,
    "classification",
  ],
];

const LEVELS = [
  "cell",
  "tissue",
  "organ",
  "organ system",
  "organism",
  "population",
  "community",
  "ecosystem",
  "biosphere",
] as const;

const RANKS = [
  "domain",
  "kingdom",
  "phylum",
  "class",
  "order",
  "family",
  "genus",
  "species",
] as const;

/** Ordered lists: "which comes directly above/below X?" with near neighbours as wrong options. */
function orderGen(id: string, list: readonly string[], intro: string, up: string, down: string) {
  return gen(id, (r) => {
    const i = r.int(0, list.length - 1);
    const goUp = i === 0 ? true : i === list.length - 1 ? false : r.next() < 0.5;
    const j = goUp ? i + 1 : i - 1;
    const near = [j + 1, j - 1, i + (goUp ? 2 : -2)].filter(
      (k) => k >= 0 && k < list.length && k !== i && k !== j,
    );
    const rest = r.shuffle(
      list.map((_, k) => k).filter((k) => k !== i && k !== j && !near.includes(k)),
    );
    return textItem(
      `${intro} Which comes directly ${goUp ? up : down} ${list[i]}?`,
      cap(list[j]),
      [...near, ...rest].map((k) => cap(list[k])),
      `The order is ${list.join(" → ")}, so ${list[j]} comes directly ${goUp ? up : down} ${list[i]}.`,
    );
  });
}

const BRANCHES: ReadonlyArray<readonly [string, string]> = [
  ["botany", "plants"],
  ["zoology", "animals"],
  ["microbiology", "microorganisms"],
  ["mycology", "fungi"],
  ["entomology", "insects"],
  ["ornithology", "birds"],
  ["ichthyology", "fish"],
  ["herpetology", "reptiles and amphibians"],
  ["cytology", "cells"],
  ["histology", "tissues"],
  ["genetics", "heredity and variation"],
  ["ecology", "how organisms interact with each other and their environment"],
  ["taxonomy", "the naming and classification of organisms"],
  ["anatomy", "the structure of the body"],
  ["physiology", "how the body and its parts work"],
  ["embryology", "the development of embryos"],
  ["virology", "viruses"],
  ["parasitology", "parasites"],
  ["palaeontology", "fossils and ancient life"],
  ["ethology", "animal behaviour"],
  ["phycology", "algae"],
];

const SCIENTIFIC_NAMES: ReadonlyArray<readonly [string, string]> = [
  ["the lion", "Panthera leo"],
  ["modern humans", "Homo sapiens"],
  ["Arabica coffee", "Coffea arabica"],
  ["teff", "Eragrostis tef"],
  ["maize", "Zea mays"],
  ["the walia ibex", "Capra walie"],
  ["the Ethiopian wolf", "Canis simensis"],
  ["the gelada", "Theropithecus gelada"],
  ["enset (false banana)", "Ensete ventricosum"],
  ["the western honey bee", "Apis mellifera"],
  ["the house cat", "Felis catus"],
];

type Experiment = {
  setup: string;
  independent: string;
  dependent: string;
  kept: readonly string[];
};

const EXPERIMENTS: readonly Experiment[] = [
  {
    setup: "A student tests whether the amount of fertilizer affects how tall maize plants grow.",
    independent: "the amount of fertilizer",
    dependent: "the height of the maize plants",
    kept: ["the type of soil", "the amount of water given"],
  },
  {
    setup: "A researcher measures how temperature affects the rate of an enzyme reaction.",
    independent: "the temperature",
    dependent: "the rate of the reaction",
    kept: ["the pH of the solution", "the amount of enzyme used"],
  },
  {
    setup:
      "A class investigates whether the distance from a lamp affects the rate of photosynthesis in pondweed.",
    independent: "the distance from the lamp",
    dependent: "the number of oxygen bubbles released per minute",
    kept: ["the water temperature", "the length of the pondweed"],
  },
  {
    setup: "A biologist tests whether salt concentration affects the germination of bean seeds.",
    independent: "the salt concentration",
    dependent: "the percentage of seeds that germinate",
    kept: ["the type of bean", "the temperature of the room"],
  },
  {
    setup: "Students test how the amount of sugar affects how much gas yeast produces.",
    independent: "the amount of sugar",
    dependent: "the volume of carbon dioxide produced",
    kept: ["the amount of yeast", "the temperature of the water"],
  },
  {
    setup: "A study measures how the length of exercise affects a person's heart rate.",
    independent: "the length of the exercise",
    dependent: "the heart rate",
    kept: ["the type of exercise", "the time of day"],
  },
  {
    setup:
      "A farmer compares the wheat yield from plots that are irrigated with plots that are not.",
    independent: "whether the plot is irrigated",
    dependent: "the wheat yield",
    kept: ["the wheat variety", "the size of each plot"],
  },
];

const introGens: Generator[] = [
  pairGen("branches", BRANCHES, {
    ask: (branch) => `What does ${branch} study?`,
    askReverse: (field) => `Which branch of biology studies ${field}?`,
    explain: (branch, field) => `${cap(branch)} is the study of ${field}.`,
    capitalize: true,
  }),
  orderGen(
    "levels",
    LEVELS,
    "Living things are organised in levels from simple to complex.",
    "above",
    "below",
  ),
  orderGen(
    "ranks",
    RANKS,
    "In biological classification, ranks run from the broadest to the most specific.",
    "below",
    "above",
  ),
  pairGen("scientific-names", SCIENTIFIC_NAMES, {
    ask: (organism) => `What is the scientific name of ${organism}?`,
    askReverse: (name) => `Which organism has the scientific name ${name}?`,
    explain: (organism, name) =>
      `${cap(organism)} is ${name}: the first word is the genus and the second is the species.`,
  }),
  gen("variables", (r) => {
    const e = r.pick(EXPERIMENTS);
    const askDependent = r.next() < 0.5;
    const answer = askDependent ? e.dependent : e.independent;
    const wrong = [askDependent ? e.independent : e.dependent, ...e.kept];
    return textItem(
      `${e.setup} What is the ${askDependent ? "dependent" : "independent"} variable?`,
      cap(answer),
      r.shuffle(wrong).map(cap),
      `The independent variable is what the experimenter changes (${e.independent}); the dependent variable is what is measured (${e.dependent}). ${cap(e.kept[0])} and ${e.kept[1]} are kept the same.`,
    );
  }),
  gen("microscope", (r) => {
    const type = r.int(0, 2);
    if (type === 0) {
      const eye = r.pick([5, 10, 15]);
      const obj = r.pick([4, 10, 40, 100]);
      return numItem({
        q: `A light microscope has a ×${eye} eyepiece lens and a ×${obj} objective lens. What is the total magnification?`,
        ans: eye * obj,
        format: (x) => `×${num(x)}`,
        wrong: [eye + obj, obj, eye * obj * 10, (eye * obj) / 10],
        why: `Total magnification = eyepiece × objective = ${eye} × ${obj} = ×${n(eye * obj)}.`,
      });
    }
    if (type === 1) {
      const image = r.int(5, 60);
      const M = r.pick([40, 100, 200, 400, 1000]);
      const actual = (image * 1000) / M;
      return numItem({
        q: `A drawing of a cell is ${image} mm long and is magnified ×${M}. What is the actual length of the cell?`,
        ans: actual,
        unit: "µm",
        sig: 4,
        wrong: [image * M, image / M, actual * 10, actual / 10],
        why: `Actual size = image size ÷ magnification = ${image} mm ÷ ${M} = ${num(image / M, 4)} mm. Since 1 mm = 1,000 µm, that is ${num(actual, 4)} µm.`,
      });
    }
    const image = 2 * r.int(5, 40);
    const M = r.pick([100, 200, 250, 400, 500, 1000]);
    const actual = (image * 1000) / M;
    return numItem({
      q: `A photograph of a cell shows it ${image} mm long. The real cell is ${n(actual)} µm long. What is the magnification?`,
      ans: M,
      format: (x) => `×${num(x)}`,
      wrong: [image / actual, M * 10, M / 10, actual / image],
      why: `Convert to the same unit: ${image} mm = ${n(image * 1000)} µm. Magnification = image ÷ actual = ${n(image * 1000)} ÷ ${n(actual)} = ×${n(M)}.`,
    });
  }),
];

/* ───────────────────────── ch-2 Cell Structure & Function ───────────────────────── */

const cellFacts: FactRow[] = [
  [
    "the nucleus",
    "the organelle that contains the cell's DNA and controls its activities",
    undefined,
    "organelle",
  ],
  [
    "the mitochondrion",
    "the organelle where aerobic respiration releases energy in the form of ATP",
    undefined,
    "organelle",
  ],
  [
    "the chloroplast",
    "the organelle that captures light energy for photosynthesis",
    undefined,
    "organelle",
  ],
  [
    "the ribosome",
    "a tiny structure where proteins are made from amino acids",
    undefined,
    "organelle",
  ],
  [
    "the rough endoplasmic reticulum",
    "a network of membranes studded with ribosomes that makes and transports proteins",
    undefined,
    "organelle",
  ],
  [
    "the smooth endoplasmic reticulum",
    "a network of membranes without ribosomes that makes lipids and helps break down toxins",
    undefined,
    "organelle",
  ],
  [
    "the Golgi apparatus",
    "the organelle that modifies, sorts and packages proteins, often for export from the cell",
    undefined,
    "organelle",
  ],
  [
    "the lysosome",
    "a membrane sac of digestive enzymes that breaks down worn-out parts and engulfed material",
    undefined,
    "organelle",
  ],
  [
    "the vacuole",
    "a membrane-bound sac that stores water and dissolved substances; large and permanent in plant cells",
    undefined,
    "organelle",
  ],
  [
    "the cell wall",
    "a rigid outer layer, made of cellulose in plants, that supports and protects the cell",
    undefined,
    "organelle",
  ],
  [
    "the cell membrane",
    "the thin, partially permeable layer that controls what enters and leaves the cell",
    undefined,
    "organelle",
  ],
  [
    "the cytoplasm",
    "the jelly-like material inside the cell membrane where many chemical reactions take place",
    undefined,
    "organelle",
  ],
  [
    "the centriole",
    "a structure in animal cells that helps organise the spindle during cell division",
    undefined,
    "organelle",
  ],
  [
    "the nucleolus",
    "the dense region inside the nucleus where ribosomes are made",
    undefined,
    "organelle",
  ],
  [
    "the cytoskeleton",
    "a network of protein fibres that gives the cell its shape and helps it move",
    undefined,
    "organelle",
  ],
  [
    "diffusion",
    "the net movement of particles from a region of higher concentration to a region of lower concentration",
    "The smell of roasting coffee spreading through a room.",
    "transport",
  ],
  [
    "osmosis",
    "the movement of water across a partially permeable membrane from a dilute solution to a more concentrated one",
    "Dried raisins swelling after being soaked in water.",
    "transport",
  ],
  [
    "active transport",
    "moving substances against their concentration gradient using energy from ATP",
    "Root hair cells taking in mineral ions from soil that contains fewer of those ions.",
    "transport",
  ],
  [
    "facilitated diffusion",
    "passive movement of particles down their concentration gradient through carrier or channel proteins",
    "Glucose entering red blood cells through carrier proteins without using ATP.",
    "transport",
  ],
  [
    "endocytosis",
    "taking material into the cell by folding the cell membrane around it",
    "A white blood cell engulfing a bacterium.",
    "transport",
  ],
  [
    "exocytosis",
    "releasing material from the cell when vesicles fuse with the cell membrane",
    "A gland cell releasing hormone molecules into the blood.",
    "transport",
  ],
  [
    "the cell theory",
    "the idea that all living things are made of cells, that cells are the basic unit of life, and that all cells come from existing cells",
    undefined,
    "concept",
  ],
  [
    "a prokaryotic cell",
    "a cell with no nucleus and no membrane-bound organelles",
    "A bacterium such as Escherichia coli.",
    "concept",
  ],
  [
    "a eukaryotic cell",
    "a cell whose DNA is enclosed in a nucleus and which has membrane-bound organelles",
    undefined,
    "concept",
  ],
  [
    "plasmolysis",
    "the shrinking of a plant cell's contents away from its wall when it loses water",
    "Onion skin cells placed in a strong salt solution.",
    "concept",
  ],
  [
    "Robert Hooke",
    "the English scientist who first used the word 'cell' after looking at cork under a microscope in 1665",
    undefined,
    "person",
  ],
  [
    "Antonie van Leeuwenhoek",
    "the Dutch microscope maker who was first to describe living single-celled organisms, in the 1670s",
    undefined,
    "person",
  ],
  [
    "Matthias Schleiden",
    "the German botanist who concluded in 1838 that all plants are made of cells",
    undefined,
    "person",
  ],
  [
    "Theodor Schwann",
    "the German scientist who concluded in 1839 that all animals are made of cells",
    undefined,
    "person",
  ],
  [
    "Rudolf Virchow",
    "the German doctor who stated in 1855 that all cells come from pre-existing cells",
    undefined,
    "person",
  ],
];

const cellGens: Generator[] = [
  groupGen(
    "plant-animal",
    {
      "found in plant cells but not in animal cells": [
        "a cellulose cell wall",
        "chloroplasts",
        "a large permanent vacuole",
        "plasmodesmata",
      ],
      "found in both plant and animal cells": [
        "a nucleus",
        "mitochondria",
        "ribosomes",
        "a cell membrane",
        "the Golgi apparatus",
        "the endoplasmic reticulum",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "prokaryote-eukaryote",
    {
      "found in both prokaryotic and eukaryotic cells": [
        "ribosomes",
        "a cell membrane",
        "cytoplasm",
        "DNA",
      ],
      "found only in eukaryotic cells": [
        "a nucleus surrounded by a nuclear envelope",
        "mitochondria",
        "the endoplasmic reticulum",
        "the Golgi apparatus",
        "lysosomes",
        "chloroplasts",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "osmosis",
    [
      [
        "a red blood cell placed in pure water",
        "it swells and may burst, because water enters by osmosis",
      ],
      [
        "a red blood cell placed in a strong salt solution",
        "it shrinks and becomes crinkled, because water leaves by osmosis",
      ],
      [
        "a plant cell placed in pure water",
        "it becomes firm (turgid), and its cell wall stops it bursting",
      ],
      [
        "a plant cell placed in a strong sugar solution",
        "its contents shrink away from the cell wall (plasmolysis)",
      ],
      [
        "a cell placed in a solution with the same concentration as its cytoplasm",
        "there is no net movement of water, so it keeps its shape",
      ],
    ],
    {
      ask: (situation) => `What happens to ${situation}?`,
      explain: (situation, outcome) => `${cap(situation)}: ${outcome}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "mitosis",
    [
      ["prophase", "chromosomes condense and become visible, and the nuclear envelope breaks down"],
      ["metaphase", "chromosomes line up across the middle (equator) of the cell"],
      ["anaphase", "sister chromatids are pulled apart to opposite ends of the cell"],
      ["telophase", "new nuclear envelopes form around the two sets of chromosomes"],
      ["cytokinesis", "the cytoplasm divides to form two separate cells"],
      ["interphase", "the cell grows and copies its DNA before dividing"],
    ],
    {
      ask: (stage) => `What happens during ${stage}?`,
      askReverse: (event) => `In the cell cycle, during which stage does this happen: ${event}?`,
      explain: (stage, event) => `During ${stage}, ${event}.`,
      capitalize: true,
    },
  ),
  gen("surface-volume", (r) => {
    const s = r.pick([1, 2, 3, 4, 5, 6, 10]);
    const type = r.int(0, 2);
    if (type === 0) {
      return numItem({
        q: `A cube-shaped cell has sides of ${s} µm. What is its surface area to volume ratio?`,
        ans: 6 / s,
        format: (x) => `${num(x)} : 1`,
        wrong: [s / 6, 6 * s, 6 * s * s, s * s * s],
        why: `Surface area = 6 × ${s}² = ${6 * s * s} µm² and volume = ${s}³ = ${s ** 3} µm³, so the ratio is ${6 * s * s} ÷ ${s ** 3} = ${num(6 / s)} : 1.`,
      });
    }
    if (type === 1) {
      return numItem({
        q: `What is the surface area of a cube-shaped cell with sides of ${s} µm?`,
        ans: 6 * s * s,
        unit: "µm²",
        wrong: [s * s, 4 * s * s, s ** 3, 6 * s],
        why: `A cube has 6 square faces, so its surface area is 6 × ${s}² = ${6 * s * s} µm².`,
      });
    }
    const sides = r.sample([1, 2, 3, 4, 5, 8], 4).sort((a, b) => a - b);
    return textItem(
      `Cube-shaped cells have sides of ${sides.join(" µm, ")} µm. Which has the largest surface area to volume ratio?`,
      `The ${sides[0]} µm cell`,
      sides.slice(1).map((x) => `The ${x} µm cell`),
      `For a cube the ratio is 6 ÷ side, so the smallest cell (${sides[0]} µm) has the largest ratio. This is why cells stay small.`,
    );
  }),
];

/* ───────────────────────── ch-3 Cell Metabolism ───────────────────────── */

const metabolismFacts: FactRow[] = [
  [
    "metabolism",
    "the sum of all the chemical reactions in a cell or organism",
    undefined,
    "reaction",
  ],
  [
    "anabolism",
    "metabolic reactions that build large molecules from smaller ones, using energy",
    "A plant joining glucose molecules together to make starch.",
    "reaction",
  ],
  [
    "catabolism",
    "metabolic reactions that break large molecules into smaller ones, releasing energy",
    "Glucose being broken down during respiration.",
    "reaction",
  ],
  [
    "an enzyme",
    "a protein that speeds up a chemical reaction without being used up",
    undefined,
    "enzyme",
  ],
  ["the active site", "the region of an enzyme where the substrate binds", undefined, "enzyme"],
  [
    "a substrate",
    "the molecule that an enzyme acts on",
    "Starch being broken down by amylase.",
    "enzyme",
  ],
  [
    "denaturation",
    "a permanent change in an enzyme's shape, caused by high temperature or extreme pH, that stops it working",
    "Pepsin no longer works after it has been boiled.",
    "enzyme",
  ],
  [
    "activation energy",
    "the minimum energy needed to start a chemical reaction, which enzymes lower",
    undefined,
    "enzyme",
  ],
  [
    "a competitive inhibitor",
    "a molecule shaped like the substrate that blocks the active site",
    undefined,
    "enzyme",
  ],
  [
    "the lock-and-key model",
    "the idea that only a substrate with exactly the right shape fits an enzyme's active site",
    undefined,
    "enzyme",
  ],
  [
    "the optimum temperature",
    "the temperature at which an enzyme works fastest",
    "Most human enzymes work best at about 37 °C.",
    "enzyme",
  ],
  [
    "ATP",
    "adenosine triphosphate, the molecule cells use to carry energy for immediate use",
    undefined,
    "molecule",
  ],
  [
    "chlorophyll",
    "the green pigment in chloroplasts that absorbs mainly red and blue light",
    undefined,
    "molecule",
  ],
  [
    "photosynthesis",
    "the process in which plants use light energy to make glucose from carbon dioxide and water, releasing oxygen",
    undefined,
    "process",
  ],
  [
    "aerobic respiration",
    "the release of energy from glucose using oxygen, producing carbon dioxide and water",
    undefined,
    "process",
  ],
  [
    "anaerobic respiration",
    "the release of energy from glucose without oxygen, producing much less ATP",
    undefined,
    "process",
  ],
  [
    "glycolysis",
    "the first stage of respiration, which splits glucose into two pyruvate molecules in the cytoplasm",
    undefined,
    "process",
  ],
  [
    "the Krebs cycle",
    "the stage of aerobic respiration in the mitochondrial matrix that releases carbon dioxide and produces NADH",
    undefined,
    "process",
  ],
  [
    "the electron transport chain",
    "the stage on the inner mitochondrial membrane that makes most of the ATP, with oxygen as the final electron acceptor",
    undefined,
    "process",
  ],
  [
    "lactic acid fermentation",
    "anaerobic respiration in muscle cells that turns pyruvate into lactic acid",
    "A sprinter's leg muscles burning near the end of a 400 m race.",
    "process",
  ],
  [
    "alcoholic fermentation",
    "anaerobic respiration in yeast that produces ethanol and carbon dioxide",
    "Honey and water slowly turning into tej as yeast feeds on the sugar.",
    "process",
  ],
  [
    "the light-dependent reactions",
    "the stage of photosynthesis in the thylakoid membranes that uses light to make ATP and NADPH and splits water, releasing oxygen",
    undefined,
    "process",
  ],
  [
    "the Calvin cycle",
    "the light-independent stage of photosynthesis in the stroma that fixes carbon dioxide into sugar",
    undefined,
    "process",
  ],
  [
    "a limiting factor",
    "the factor in shortest supply, which holds back the rate of a process such as photosynthesis",
    "On a cold but bright day, warming a greenhouse speeds up photosynthesis.",
    "process",
  ],
];

const metabolismGens: Generator[] = [
  pairGen(
    "stage-location",
    [
      ["glycolysis", "the cytoplasm"],
      ["the Krebs cycle", "the matrix of the mitochondrion"],
      ["the electron transport chain", "the inner membrane of the mitochondrion"],
      ["the light-dependent reactions", "the thylakoid membranes of the chloroplast"],
      ["the Calvin cycle", "the stroma of the chloroplast"],
    ],
    {
      ask: (stage) => `Where in the cell does ${stage} take place?`,
      askReverse: (place) => `Which stage takes place in ${place}?`,
      explain: (stage, place) => `${cap(stage)} takes place in ${place}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "products",
    [
      ["glycolysis", "two pyruvate molecules, with a net gain of 2 ATP"],
      ["lactic acid fermentation", "lactic acid"],
      ["alcoholic fermentation", "ethanol and carbon dioxide"],
      ["photosynthesis", "glucose and oxygen"],
      ["aerobic respiration", "carbon dioxide, water and a large amount of ATP"],
      ["the light-dependent reactions", "ATP, NADPH and oxygen"],
    ],
    {
      ask: (process) => `What are the main products of ${process}?`,
      askReverse: (products) => `Which process produces ${products}?`,
      explain: (process, products) => `${cap(process)} produces ${products}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "enzyme-conditions",
    [
      [
        "the temperature rises far above the enzyme's optimum",
        "the rate falls sharply because the enzyme is denatured",
      ],
      [
        "the temperature is lowered below the optimum (but not to freezing)",
        "the rate slows because molecules move and collide less often",
      ],
      [
        "more substrate is added while the amount of enzyme stays the same",
        "the rate rises at first, then levels off once all active sites are busy",
      ],
      [
        "the pH moves far from the enzyme's optimum pH",
        "the rate falls because the active site changes shape",
      ],
      [
        "a competitive inhibitor is added",
        "the rate falls, but adding much more substrate can reduce the effect",
      ],
      [
        "more enzyme is added while there is plenty of substrate",
        "the rate increases because more active sites are available",
      ],
    ],
    {
      ask: (change) => `What happens to the rate of an enzyme reaction when ${change}?`,
      explain: (change, effect) => `When ${change}, ${effect}.`,
      capitalize: true,
    },
  ),
  gen("molecule-count", (r) => {
    const g = r.int(2, 30);
    const cases = [
      {
        q: `How many carbon dioxide molecules are released when ${g} glucose molecules are completely broken down in aerobic respiration?`,
        ans: 6 * g,
        wrong: [2 * g, g, 3 * g, 12 * g],
        why: `C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O: each glucose gives 6 CO₂, so ${g} × 6 = ${6 * g}.`,
      },
      {
        q: `How many oxygen molecules are used when ${g} glucose molecules are completely broken down in aerobic respiration?`,
        ans: 6 * g,
        wrong: [2 * g, g, 3 * g, 12 * g],
        why: `C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O: each glucose needs 6 O₂, so ${g} × 6 = ${6 * g}.`,
      },
      {
        q: `How many pyruvate molecules does glycolysis produce from ${g} glucose molecules?`,
        ans: 2 * g,
        wrong: [g, 3 * g, 4 * g, 6 * g],
        why: `Glycolysis splits each glucose (6 carbons) into 2 pyruvate (3 carbons each), so ${g} × 2 = ${2 * g}.`,
      },
      {
        q: `What is the net number of ATP molecules made when yeast ferments ${g} glucose molecules?`,
        ans: 2 * g,
        wrong: [4 * g, g, 6 * g, 3 * g],
        why: `Fermentation makes ATP only in glycolysis: 4 ATP are made but 2 are used, a net gain of 2 per glucose, so ${g} × 2 = ${2 * g}.`,
      },
      {
        q: `How many carbon dioxide molecules does alcoholic fermentation release from ${g} glucose molecules?`,
        ans: 2 * g,
        wrong: [6 * g, g, 3 * g, 4 * g],
        why: `C₆H₁₂O₆ → 2C₂H₅OH + 2CO₂: each glucose gives 2 CO₂, so ${g} × 2 = ${2 * g}.`,
      },
      {
        q: `How many carbon dioxide molecules must a plant fix to make ${g} glucose molecules by photosynthesis?`,
        ans: 6 * g,
        wrong: [g, 2 * g, 3 * g, 12 * g],
        why: `6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂: each glucose needs 6 CO₂, so ${g} × 6 = ${6 * g}.`,
      },
      {
        q: `How many oxygen molecules are released when a plant makes ${g} glucose molecules by photosynthesis?`,
        ans: 6 * g,
        wrong: [g, 2 * g, 3 * g, 12 * g],
        why: `6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂: each glucose made releases 6 O₂, so ${g} × 6 = ${6 * g}.`,
      },
    ];
    return numItem(r.pick(cases));
  }),
  gen("reaction-rate", (r) => {
    const t = r.int(2, 10);
    const rate = r.int(2, 15);
    const V = rate * t;
    return numItem({
      q: `In an experiment, the enzyme catalase broke down hydrogen peroxide and released ${V} cm³ of oxygen in ${t} minutes. What was the average rate of oxygen production?`,
      ans: rate,
      unit: "cm³ per minute",
      wrong: [V * t, t / V, V - t, rate * 2],
      why: `Average rate = volume ÷ time = ${V} ÷ ${t} = ${rate} cm³ per minute.`,
    });
  }),
];

/* ───────────────────────── ch-4 Genetics & Heredity ───────────────────────── */

const geneticsFacts: FactRow[] = [
  [
    "a gene",
    "a section of DNA that codes for a particular protein or characteristic",
    undefined,
    "term",
  ],
  [
    "an allele",
    "one of the different forms of the same gene",
    "The tall and the short versions of the gene for height in pea plants.",
    "term",
  ],
  [
    "a dominant allele",
    "an allele whose effect shows even when only one copy is present",
    undefined,
    "term",
  ],
  [
    "a recessive allele",
    "an allele whose effect shows only when two copies are present",
    undefined,
    "term",
  ],
  [
    "a genotype",
    "the combination of alleles an organism has for a characteristic",
    "A pea plant's alleles for height are written Tt.",
    "term",
  ],
  [
    "a phenotype",
    "the observable characteristics of an organism",
    "A pea plant is tall and has purple flowers.",
    "term",
  ],
  [
    "homozygous",
    "having two identical alleles of a gene",
    "A pea plant whose height alleles are TT.",
    "term",
  ],
  [
    "heterozygous",
    "having two different alleles of a gene",
    "A pea plant whose height alleles are Tt.",
    "term",
  ],
  [
    "a carrier",
    "a person with one copy of a recessive allele for a disorder who does not show the disorder",
    undefined,
    "term",
  ],
  [
    "a monohybrid cross",
    "a cross that follows the inheritance of one characteristic",
    undefined,
    "cross",
  ],
  [
    "a dihybrid cross",
    "a cross that follows two characteristics at the same time",
    undefined,
    "cross",
  ],
  [
    "a test cross",
    "crossing an organism that shows the dominant trait with a homozygous recessive one to find its genotype",
    undefined,
    "cross",
  ],
  [
    "a Punnett square",
    "a grid used to predict the possible genotypes of the offspring of a cross",
    undefined,
    "cross",
  ],
  [
    "a pedigree",
    "a family-tree chart that shows how a trait is passed on over several generations",
    undefined,
    "cross",
  ],
  [
    "the law of segregation",
    "Mendel's law that the two alleles of a gene separate into different gametes",
    undefined,
    "law",
  ],
  [
    "the law of independent assortment",
    "Mendel's law that alleles of different genes are passed on independently of each other",
    undefined,
    "law",
  ],
  [
    "incomplete dominance",
    "a pattern in which the heterozygote shows a blend of the two parental traits",
    "Crossing red and white snapdragons gives pink-flowered offspring.",
    "pattern",
  ],
  [
    "codominance",
    "a pattern in which both alleles are fully expressed in the heterozygote",
    "A person with the alleles Iᴬ and Iᴮ has blood group AB.",
    "pattern",
  ],
  [
    "multiple alleles",
    "three or more alleles of one gene that exist in a population",
    "The Iᴬ, Iᴮ and i alleles that decide ABO blood groups.",
    "pattern",
  ],
  [
    "a sex-linked trait",
    "a trait controlled by a gene on the X chromosome; when recessive, it is more common in males",
    "Red–green colour blindness.",
    "pattern",
  ],
  [
    "mitosis",
    "cell division that produces two genetically identical cells with the full set of chromosomes",
    undefined,
    "division",
  ],
  [
    "meiosis",
    "cell division that produces four genetically different gametes with half the chromosome number",
    undefined,
    "division",
  ],
  [
    "crossing over",
    "the exchange of sections of DNA between homologous chromosomes during meiosis",
    undefined,
    "division",
  ],
  [
    "non-disjunction",
    "the failure of chromosomes to separate properly during meiosis",
    "An extra copy of chromosome 21, which causes Down syndrome.",
    "division",
  ],
  [
    "homologous chromosomes",
    "a pair of chromosomes, one from each parent, that carry the same genes",
    undefined,
    "division",
  ],
  ["a karyotype", "an organised picture of all the chromosomes in a cell", undefined, "division"],
  [
    "Gregor Mendel",
    "the monk whose experiments with pea plants in the 1860s founded the science of genetics",
    undefined,
    "person",
  ],
  [
    "Thomas Hunt Morgan",
    "the American scientist whose experiments with fruit flies discovered sex-linked inheritance",
    undefined,
    "person",
  ],
  [
    "Walter Sutton",
    "the American scientist who proposed in 1902 that chromosomes carry Mendel's hereditary factors",
    undefined,
    "person",
  ],
  [
    "Reginald Punnett",
    "the British geneticist who devised the grid diagram for predicting the offspring of a cross",
    undefined,
    "person",
  ],
  ["William Bateson", "the British biologist who coined the word 'genetics'", undefined, "person"],
];

type Trait = {
  intro: string;
  /** Uppercase allele letter. */
  L: string;
  dom: string;
  rec: string;
  domHave: string;
  recHave: string;
  who: string;
};

const TRAITS: readonly Trait[] = [
  {
    intro:
      "In pea plants, the allele for tall stems (T) is dominant to the allele for short stems (t).",
    L: "T",
    dom: "tall",
    rec: "short",
    domHave: "be tall",
    recHave: "be short",
    who: "plant",
  },
  {
    intro:
      "In pea plants, the allele for purple flowers (P) is dominant to the allele for white flowers (p).",
    L: "P",
    dom: "purple",
    rec: "white",
    domHave: "have purple flowers",
    recHave: "have white flowers",
    who: "plant",
  },
  {
    intro:
      "In pea plants, the allele for round seeds (R) is dominant to the allele for wrinkled seeds (r).",
    L: "R",
    dom: "round",
    rec: "wrinkled",
    domHave: "have round seeds",
    recHave: "have wrinkled seeds",
    who: "plant",
  },
  {
    intro:
      "In pea plants, the allele for yellow seeds (Y) is dominant to the allele for green seeds (y).",
    L: "Y",
    dom: "yellow",
    rec: "green",
    domHave: "have yellow seeds",
    recHave: "have green seeds",
    who: "plant",
  },
  {
    intro:
      "In pea plants, the allele for green pods (G) is dominant to the allele for yellow pods (g).",
    L: "G",
    dom: "green",
    rec: "yellow",
    domHave: "have green pods",
    recHave: "have yellow pods",
    who: "plant",
  },
  {
    intro:
      "In guinea pigs, the allele for black fur (B) is dominant to the allele for white fur (b).",
    L: "B",
    dom: "black",
    rec: "white",
    domHave: "have black fur",
    recHave: "have white fur",
    who: "guinea pig",
  },
];

/** Chance (0, 0.5 or 1) that a parent with genotype index 0 = AA, 1 = Aa, 2 = aa passes on the dominant allele. */
const PASS_DOMINANT = [1, 0.5, 0] as const;

function genotypes(t: Trait): readonly [string, string, string] {
  const l = t.L.toLowerCase();
  return [`${t.L}${t.L}`, `${t.L}${l}`, `${l}${l}`];
}

/** Offspring genotype counts out of 4: [AA, Aa, aa]. */
function crossQuarters(g1: number, g2: number): [number, number, number] {
  const p1 = PASS_DOMINANT[g1];
  const p2 = PASS_DOMINANT[g2];
  const AA = p1 * p2 * 4;
  const aa = (1 - p1) * (1 - p2) * 4;
  return [AA, 4 - AA - aa, aa];
}

function ratioText(parts: ReadonlyArray<readonly [number, string]>): string {
  const used = parts.filter(([count]) => count > 0);
  if (used.length === 1) return `all ${used[0][1]}`;
  const g = used.reduce((acc, [count]) => gcdSmall(acc, count), 0);
  return used.map(([count, label]) => `${count / g} ${label}`).join(" : ");
}

function gcdSmall(a: number, b: number): number {
  return b === 0 ? a : gcdSmall(b, a % b);
}

function genotypeRatio(t: Trait, g1: number, g2: number): string {
  const [AA, Aa, aa] = crossQuarters(g1, g2);
  const [x, y, z] = genotypes(t);
  return ratioText([
    [AA, x],
    [Aa, y],
    [aa, z],
  ]);
}

function phenotypeRatio(t: Trait, g1: number, g2: number): string {
  const [AA, Aa, aa] = crossQuarters(g1, g2);
  return ratioText([
    [AA + Aa, t.dom],
    [aa, t.rec],
  ]);
}

const ALL_CROSSES: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 1],
  [1, 2],
  [2, 2],
];

/** A genotype is read letter by letter: "a Tt plant" but "an Rr plant". */
const an = (genotype: string) => articleFor(genotype) ?? "a";
/** The same article at the start of a sentence ("A Tt plant", "An Rr plant"). */
const An = (genotype: string) => (an(genotype) === "an" ? "An" : "A");

const monohybridGen = gen("monohybrid", (r) => {
  const t = r.pick(TRAITS);
  const G = genotypes(t);
  const [g1, g2] = r.pick(ALL_CROSSES);
  const [AA, Aa, aa] = crossQuarters(g1, g2);
  const cross = `${An(G[g1])} ${G[g1]} ${t.who} is crossed with ${an(G[g2])} ${G[g2]} ${t.who}.`;
  const gametes = (g: number) =>
    g === 1
      ? `${G[g]} passes on ${t.L} or ${t.L.toLowerCase()} with equal chance`
      : `${G[g]} always passes on ${G[g][0]}`;
  const working = `${cap(gametes(g1))}; ${gametes(g2)}. The offspring are expected in the ratio ${genotypeRatio(t, g1, g2)}.`;
  const type = r.int(0, 4);
  if (type === 0 || type === 1) {
    const recessive = type === 0;
    const quarters = recessive ? aa : AA + Aa;
    const answer = SHARE_TEXT[quarters];
    return textItem(
      `${t.intro} ${cross} What fraction of the offspring are expected to ${recessive ? t.recHave : t.domHave}?`,
      cap(answer),
      others(r, [...SHARE_TEXT], answer).map(cap),
      `${working} So ${answer} of them are expected to ${recessive ? t.recHave : t.domHave}.`,
    );
  }
  if (type === 2) {
    const answer = genotypeRatio(t, g1, g2);
    const pool = ALL_CROSSES.map(([a, b]) => genotypeRatio(t, a, b));
    return textItem(
      `${t.intro} ${cross} What is the expected genotype ratio of the offspring?`,
      cap(answer),
      others(r, [...new Set(pool)], answer).map(cap),
      working,
    );
  }
  if (type === 3) {
    const answer = phenotypeRatio(t, g1, g2);
    const pool = [
      `all ${t.dom}`,
      `3 ${t.dom} : 1 ${t.rec}`,
      `1 ${t.dom} : 1 ${t.rec}`,
      `all ${t.rec}`,
      `1 ${t.dom} : 3 ${t.rec}`,
      `1 ${t.dom} : 2 ${t.rec}`,
    ];
    return textItem(
      `${t.intro} ${cross} What is the expected phenotype ratio of the offspring?`,
      cap(answer),
      others(r, pool, answer).map(cap),
      `${working} Any offspring with at least one ${t.L} allele will ${t.domHave}.`,
    );
  }
  // Reverse: work out the parents from the offspring ratio (only ratios with a unique answer).
  const reverse = r.pick([
    [1, 1, `about 3 ${t.dom} : 1 ${t.rec}`],
    [1, 2, `about 1 ${t.dom} : 1 ${t.rec}`],
    [2, 2, `only ${t.rec} offspring`],
  ] as const);
  const [a, b, seen] = reverse;
  const answer = `${G[a]} × ${G[b]}`;
  const pool = ALL_CROSSES.map(([x, y]) => `${G[x]} × ${G[y]}`);
  return textItem(
    `${t.intro} Two ${t.who}s are crossed and produce ${seen}. What are the genotypes of the parents?`,
    answer,
    others(r, pool, answer),
    `${answer} gives the ratio ${genotypeRatio(t, a, b)}, which appears as ${phenotypeRatio(t, a, b)}. No other cross gives this result.`,
  );
});

const testCrossGen = gen("test-cross", (r) => {
  const t = r.pick(TRAITS);
  const G = genotypes(t);
  const half = r.next() < 0.5;
  return textItem(
    `${t.intro} A ${t.who} that shows the dominant trait is crossed with ${an(G[2])} ${G[2]} ${t.who}. ${half ? `About half of the many offspring turn out to ${t.recHave}.` : `All of the many offspring turn out to ${t.domHave}.`} What is the genotype of the first ${t.who}?`,
    half ? G[1] : G[0],
    [half ? G[0] : G[1], G[2], "It cannot be worked out from a test cross"],
    half
      ? `${An(G[2])} ${G[2]} parent can only pass on ${t.L.toLowerCase()}, so offspring that turn out to ${t.recHave} must have received ${t.L.toLowerCase()} from the other parent too: it is ${G[1]}.`
      : `If the parent were ${G[1]}, about half the offspring would ${t.recHave}. Since none do, it is ${G[0]}.`,
  );
});

const dihybridGen = gen("dihybrid", (r) => {
  const selfCross = r.next() < 0.6;
  const combos = [
    ["round and yellow", 9, 1],
    ["round and green", 3, 1],
    ["wrinkled and yellow", 3, 1],
    ["wrinkled and green", 1, 1],
  ] as const;
  const [label, self, test] = r.pick(combos);
  const intro =
    "In pea plants, round seeds (R) are dominant to wrinkled seeds (r), and yellow seeds (Y) are dominant to green seeds (y). The two genes assort independently.";
  const cross = selfCross
    ? "Two RrYy plants are crossed."
    : "An RrYy plant is crossed with an rryy plant.";
  const ans: [number, number] = selfCross ? [self, 16] : [test, 4];
  if (r.next() < 0.5) {
    const total = r.pick([64, 160, 320, 480, 800]);
    const expected = (total * ans[0]) / ans[1];
    return numItem({
      q: `${intro} ${cross} Out of ${total} offspring, about how many are expected to have seeds that are ${label}?`,
      ans: expected,
      wrong: [total / 4, total / 16, (total * 3) / 16, (total * 9) / 16, total / 2],
      why: selfCross
        ? `RrYy × RrYy gives the ratio 9 : 3 : 3 : 1, and ${label} is ${frac(ans[0], ans[1])} of the offspring: ${frac(ans[0], ans[1])} × ${total} = ${n(expected)}.`
        : `RrYy × rryy gives the four phenotypes in equal numbers (1 : 1 : 1 : 1), so ${label} is 1/4 of the offspring: ${total} ÷ 4 = ${n(expected)}.`,
    });
  }
  return fracItem({
    q: `${intro} ${cross} What fraction of the offspring are expected to have seeds that are ${label}?`,
    ans,
    wrong: [
      [9, 16],
      [3, 16],
      [1, 16],
      [1, 4],
      [3, 4],
    ],
    why: selfCross
      ? `RrYy × RrYy gives phenotypes in the ratio 9 round yellow : 3 round green : 3 wrinkled yellow : 1 wrinkled green, so ${label} is ${frac(ans[0], ans[1])}.`
      : `An rryy parent passes on only r and y, so each of the four gametes of the RrYy parent gives a different phenotype: each is 1/4.`,
  });
});

const BLOOD = [
  ["IᴬIᴬ", ["A", "A"]],
  ["Iᴬi", ["A", "O"]],
  ["IᴮIᴮ", ["B", "B"]],
  ["Iᴮi", ["B", "O"]],
  ["IᴬIᴮ", ["A", "B"]],
  ["ii", ["O", "O"]],
] as const;

const alleleName = (a: string) => (a === "A" ? "Iᴬ" : a === "B" ? "Iᴮ" : "i");
const passes = ([a, b]: readonly [string, string]) =>
  a === b ? `only ${alleleName(a)}` : `${alleleName(a)} or ${alleleName(b)}`;

function bloodGroup(a: string, b: string): string {
  const hasA = a === "A" || b === "A";
  const hasB = a === "B" || b === "B";
  if (hasA && hasB) return "AB";
  if (hasA) return "A";
  if (hasB) return "B";
  return "O";
}

const bloodGen = gen("blood-groups", (r) => {
  const [g1, a1] = r.pick(BLOOD);
  const [g2, a2] = r.pick(BLOOD);
  const counts: Record<string, number> = { A: 0, B: 0, AB: 0, O: 0 };
  for (const x of a1) for (const y of a2) counts[bloodGroup(x, y)] += 1;
  const groups = ["A", "B", "AB", "O"];
  const possible = groups.filter((g) => counts[g] > 0);
  const intro = `A father has blood group genotype ${g1} (group ${bloodGroup(a1[0], a1[1])}) and a mother has genotype ${g2} (group ${bloodGroup(a2[0], a2[1])}).`;
  const outcome =
    possible.length === 1
      ? `so every child has group ${possible[0]}`
      : `so the possible groups are ${possible.map((g) => `${g} (${frac(counts[g], 4)})`).join(", ")}`;
  const working = `The father passes on ${passes(a1)}; the mother passes on ${passes(a2)}. Each child gets one allele from each parent, ${outcome}. Iᴬ and Iᴮ are codominant, and both are dominant to i.`;
  if (possible.length === 3 && r.next() < 0.6) {
    const impossible = groups.find((g) => counts[g] === 0) as string;
    return textItem(
      `${intro} Which blood group can their children NOT have?`,
      `Group ${impossible}`,
      possible.map((g) => `Group ${g}`),
      working,
    );
  }
  if (possible.length === 1) {
    // Parents of the children's own group (IᴮIᴮ × Iᴮi, all group B) give the answer away.
    if (bloodGroup(a1[0], a1[1]) === possible[0] && bloodGroup(a2[0], a2[1]) === possible[0]) {
      return null;
    }
    return textItem(
      `${intro} Which blood group will all of their children have?`,
      `Group ${possible[0]}`,
      groups.filter((g) => g !== possible[0]).map((g) => `Group ${g}`),
      working,
    );
  }
  const target = r.pick(groups);
  return fracItem({
    q: `${intro} What is the probability that their first child has blood group ${target}?`,
    ans: [counts[target], 4],
    wrong: [
      [1, 4],
      [1, 2],
      [3, 4],
      [0, 1],
      [1, 1],
    ],
    why: `${working} So the probability that their first child has group ${target} is ${frac(counts[target], 4)}.`,
  });
});

const sexLinkedGen = gen("sex-linked", (r) => {
  const mothers = [
    ["XᴮXᴮ", "has normal colour vision and is not a carrier", 0],
    ["XᴮXᵇ", "has normal colour vision but is a carrier", 0.5],
    ["XᵇXᵇ", "is colour-blind", 1],
  ] as const;
  const fathers = [
    ["XᴮY", "has normal colour vision", 0],
    ["XᵇY", "is colour-blind", 1],
  ] as const;
  const [mg, md, m] = r.pick(mothers);
  const [fg, fd, f] = r.pick(fathers);
  const intro = `Red–green colour blindness is caused by a recessive allele (Xᵇ) on the X chromosome. A mother (${mg}) ${md}, and a father (${fg}) ${fd}.`;
  const working = `Sons get their X from the mother and their Y from the father; daughters get one X from each parent. The mother passes on Xᵇ with probability ${frac(m * 2, 2)}; the father passes his ${f ? "Xᵇ" : "Xᴮ"} to every daughter.`;
  const type = r.int(0, 3);
  const quarters = [
    ["If they have a son, what is the probability that he is colour-blind?", m * 4],
    ["If they have a daughter, what is the probability that she is colour-blind?", m * f * 4],
    [
      "If they have a daughter, what is the probability that she is a carrier (XᴮXᵇ)?",
      (m * (1 - f) + (1 - m) * f) * 4,
    ],
    ["What is the probability that their next child is a colour-blind boy?", (m / 2) * 4],
  ] as const;
  const [question, q4] = quarters[type];
  const mother = frac(m * 2, 2);
  const answer = frac(q4, 4);
  const reasons = [
    `A son's only X comes from his mother, so he is colour-blind with probability ${answer}.`,
    `A daughter is colour-blind only if both parents give her Xᵇ: ${mother} × ${f} = ${answer}.`,
    f
      ? `Every daughter gets Xᵇ from her father, so she is a carrier only if her mother gives her Xᴮ: probability ${answer}.`
      : `Every daughter gets Xᴮ from her father, so she is a carrier only if her mother gives her Xᵇ: probability ${answer}.`,
    `A child is a boy with probability 1/2, and a son is colour-blind with probability ${mother}, so the probability is 1/2 × ${mother} = ${answer}.`,
  ];
  return fracItem({
    q: `${intro} ${question}`,
    ans: [q4, 4],
    wrong: [
      [1, 4],
      [1, 2],
      [3, 4],
      [0, 1],
      [1, 1],
      [1, 8],
    ],
    why: `${working} ${reasons[type]}`,
  });
});

const CHROMOSOMES: ReadonlyArray<readonly [string, number]> = [
  ["a human", 46],
  ["a fruit fly", 8],
  ["a garden pea plant", 14],
  ["a maize plant", 20],
  ["a chimpanzee", 48],
  ["a dog", 78],
  ["a cat", 38],
  ["a house mouse", 40],
  ["a cow", 60],
  ["a horse", 64],
  ["an onion plant", 16],
  ["a rice plant", 24],
];

const chromosomeGen = gen("chromosome-count", (r) => {
  const [organism, diploid] = r.pick(CHROMOSOMES);
  const haploid = diploid / 2;
  const cases = [
    {
      q: `A body cell of ${organism} has ${diploid} chromosomes. How many chromosomes are in each of its gametes?`,
      ans: haploid,
      why: `Gametes are made by meiosis and are haploid, with half the diploid number: ${diploid} ÷ 2 = ${haploid}.`,
    },
    {
      q: `A body cell of ${organism} has ${diploid} chromosomes. How many chromosomes does each daughter cell have after mitosis?`,
      ans: diploid,
      why: `Mitosis produces two cells identical to the parent cell, each with ${diploid} chromosomes.`,
    },
    {
      q: `A gamete of ${organism} has ${haploid} chromosomes. How many chromosomes does the zygote formed at fertilisation have?`,
      ans: diploid,
      why: `Two haploid gametes fuse: ${haploid} + ${haploid} = ${diploid} chromosomes.`,
    },
    {
      q: `A body cell of ${organism} has ${diploid} chromosomes. How many chromatids does it have at metaphase of mitosis?`,
      ans: diploid * 2,
      why: `The DNA was copied before division, so each of the ${diploid} chromosomes is made of 2 sister chromatids: ${diploid * 2} chromatids.`,
    },
  ];
  const c = r.pick(cases);
  return numItem({ ...c, wrong: [haploid, diploid, diploid * 2, diploid + 2, haploid + 1] });
});

const childrenGen = gen("boy-or-girl", (r) => {
  const type = r.int(0, 2);
  if (type === 0) {
    const k = r.int(2, 5);
    return fracItem({
      q: `A couple plans to have ${k} children. What is the probability that all ${k} are girls?`,
      ans: [1, 2 ** k],
      wrong: [
        [1, 2],
        [1, k],
        [1, 2 * k],
        [k, 2 ** k],
      ],
      why: `Each birth is independent with a 1/2 chance of a girl, so the probability is (1/2)^${k} = 1/${2 ** k}.`,
    });
  }
  if (type === 1) {
    const k = r.int(2, 6);
    return fracItem({
      q: `A couple already has ${k} sons. What is the probability that their next child is a daughter?`,
      ans: [1, 2],
      wrong: [
        [1, k + 1],
        [k, k + 1],
        [1, 2 ** (k + 1)],
        [1, 4],
      ],
      why: "Each child's sex is decided independently (the father's sperm carries X or Y with equal chance), so the earlier children make no difference: 1/2.",
    });
  }
  return fracItem({
    q: "A couple has three children. What is the probability that exactly one of them is a boy?",
    ans: [3, 8],
    wrong: [
      [1, 3],
      [1, 8],
      [1, 2],
      [3, 4],
    ],
    why: "There are 8 equally likely orders of boys (B) and girls (G). Exactly one boy happens in 3 of them: BGG, GBG and GGB. So the probability is 3/8.",
  });
});

/* ───────────────────────── ch-5 DNA, RNA & Protein Synthesis ───────────────────────── */

const molecularFacts: FactRow[] = [
  [
    "DNA",
    "deoxyribonucleic acid, the double-stranded molecule that stores genetic information",
    undefined,
    "molecule",
  ],
  [
    "RNA",
    "ribonucleic acid, a usually single-stranded nucleic acid that contains ribose and uracil",
    undefined,
    "molecule",
  ],
  [
    "a nucleotide",
    "the building block of nucleic acids, made of a sugar, a phosphate group and a nitrogenous base",
    undefined,
    "molecule",
  ],
  [
    "the double helix",
    "the twisted-ladder shape of DNA, with two strands held together by base pairs",
    undefined,
    "molecule",
  ],
  [
    "complementary base pairing",
    "the rule that adenine pairs with thymine (uracil in RNA) and guanine pairs with cytosine",
    undefined,
    "rule",
  ],
  [
    "semi-conservative replication",
    "DNA copying in which each new molecule keeps one original strand and gains one new strand",
    undefined,
    "process",
  ],
  [
    "transcription",
    "copying the code of a gene from DNA into messenger RNA in the nucleus",
    undefined,
    "process",
  ],
  [
    "translation",
    "building a protein from the code carried by mRNA at a ribosome",
    undefined,
    "process",
  ],
  [
    "DNA polymerase",
    "the enzyme that adds nucleotides to build a new DNA strand during replication",
    undefined,
    "enzyme",
  ],
  [
    "helicase",
    "the enzyme that unwinds the DNA double helix and separates its strands",
    undefined,
    "enzyme",
  ],
  ["DNA ligase", "the enzyme that joins pieces of DNA together", undefined, "enzyme"],
  [
    "RNA polymerase",
    "the enzyme that builds an mRNA strand from a DNA template during transcription",
    undefined,
    "enzyme",
  ],
  [
    "messenger RNA (mRNA)",
    "RNA that carries the genetic code from DNA to the ribosomes",
    undefined,
    "rna",
  ],
  [
    "transfer RNA (tRNA)",
    "RNA that brings a specific amino acid to the ribosome and matches it to a codon",
    undefined,
    "rna",
  ],
  [
    "ribosomal RNA (rRNA)",
    "RNA that, together with proteins, makes up ribosomes",
    undefined,
    "rna",
  ],
  [
    "a codon",
    "a group of three bases in mRNA that codes for one amino acid or a stop signal",
    "AUG, which codes for methionine.",
    "code",
  ],
  [
    "an anticodon",
    "the group of three bases on a tRNA molecule that pairs with a codon",
    undefined,
    "code",
  ],
  ["a stop codon", "a codon such as UAA, UAG or UGA that ends translation", undefined, "code"],
  [
    "an intron",
    "a non-coding section of a gene that is removed from the RNA before translation",
    undefined,
    "code",
  ],
  ["an exon", "a coding section of a gene that remains in the mature mRNA", undefined, "code"],
  ["a point mutation", "a change in a single base of DNA", undefined, "mutation"],
  [
    "a frameshift mutation",
    "an insertion or deletion of bases that shifts the reading frame of every codon after it",
    undefined,
    "mutation",
  ],
  [
    "a silent mutation",
    "a base change that does not change the amino acid coded for",
    undefined,
    "mutation",
  ],
  [
    "a nonsense mutation",
    "a base change that turns a codon into a stop codon, so the protein is cut short",
    undefined,
    "mutation",
  ],
  [
    "a missense mutation",
    "a base change that results in a different amino acid",
    "Sickle-cell anaemia, in which one amino acid in haemoglobin is replaced.",
    "mutation",
  ],
  [
    "James Watson and Francis Crick",
    "the scientists who proposed the double-helix model of DNA in 1953",
    undefined,
    "person",
  ],
  [
    "Rosalind Franklin",
    "the scientist whose X-ray images of DNA helped reveal its helical structure",
    undefined,
    "person",
  ],
  [
    "Erwin Chargaff",
    "the biochemist who found that DNA contains equal amounts of adenine and thymine, and of guanine and cytosine",
    undefined,
    "person",
  ],
  [
    "Friedrich Miescher",
    "the Swiss scientist who first isolated DNA, which he called nuclein, in 1869",
    undefined,
    "person",
  ],
];

const DNA_PAIR: Readonly<Record<string, string>> = { A: "T", T: "A", G: "C", C: "G" };
const RNA_FROM_DNA: Readonly<Record<string, string>> = { A: "U", T: "A", G: "C", C: "G" };
const RNA_PAIR: Readonly<Record<string, string>> = { A: "U", U: "A", G: "C", C: "G" };

function dnaStrand(r: Rng, length: number): string[] | null {
  const seq = Array.from({ length }, () => r.pick(["A", "T", "G", "C"]));
  const has = (b: string) => seq.includes(b);
  return has("A") && has("T") && (has("G") || has("C")) ? seq : null;
}

const showSeq = (seq: readonly string[]) => seq.join("-");

const basePairingGen = gen("base-pairing", (r) => {
  const seq = dnaStrand(r, r.int(6, 9));
  if (!seq) return null;
  const type = r.int(0, 2);
  if (type === 0) {
    const answer = seq.map((b) => DNA_PAIR[b]);
    return textItem(
      `A DNA strand reads ${showSeq(seq)}. What is the base sequence of the complementary strand, read in the same direction?`,
      showSeq(answer),
      [
        showSeq(seq.map((b) => RNA_FROM_DNA[b])),
        showSeq(seq),
        showSeq([...answer].reverse()),
        showSeq(seq.map((b) => (b === "A" || b === "T" ? DNA_PAIR[b] : b))),
      ],
      "In DNA, A pairs with T and G pairs with C, so each base is replaced by its partner. Uracil (U) is found only in RNA.",
    );
  }
  if (type === 1) {
    const answer = seq.map((b) => RNA_FROM_DNA[b]);
    return textItem(
      `A template strand of DNA reads ${showSeq(seq)}. What is the sequence of the mRNA transcribed from it?`,
      showSeq(answer),
      [
        showSeq(seq.map((b) => DNA_PAIR[b])),
        showSeq(seq.map((b) => (b === "T" ? "U" : b))),
        showSeq([...answer].reverse()),
        showSeq(seq),
      ],
      "mRNA is complementary to the template strand, with uracil (U) in place of thymine: A → U, T → A, G → C, C → G.",
    );
  }
  const codon = seq.slice(0, 3).map((b) => RNA_FROM_DNA[b]);
  const anticodon = codon.map((b) => RNA_PAIR[b]);
  return textItem(
    `An mRNA codon reads ${showSeq(codon)}. What is the anticodon on the tRNA that pairs with it?`,
    showSeq(anticodon),
    [
      showSeq(codon.map((b) => (b === "U" ? "T" : b)).map((b) => DNA_PAIR[b])),
      showSeq(codon),
      showSeq([...anticodon].reverse()),
      showSeq(anticodon.map((b) => (b === "U" ? "T" : b))),
    ],
    "The anticodon pairs with the codon base by base. Both are RNA, so A pairs with U and G pairs with C; RNA never contains T.",
  );
});

const CODE: ReadonlyArray<readonly [string, string]> = [
  ["UUU", "Phe"],
  ["GGC", "Gly"],
  ["AAA", "Lys"],
  ["GAA", "Glu"],
  ["UGG", "Trp"],
  ["CAU", "His"],
  ["GCU", "Ala"],
  ["UCU", "Ser"],
  ["CCU", "Pro"],
  ["GUU", "Val"],
];
const STOPS = ["UAA", "UAG", "UGA"] as const;

const translationGen = gen("translation", (r) => {
  const body = r.sample(CODE, r.int(2, 4));
  const after = r.pick(CODE.filter((c) => !body.includes(c)));
  const stop = r.pick(STOPS);
  const mrna = ["AUG", ...body.map(([c]) => c), stop, after[0]];
  const entries: Array<readonly [string, string]> = [...body, after, [stop, "stop"]];
  const key = [["AUG", "Met (start)"] as const, ...r.shuffle(entries)]
    .map(([c, a]) => `${c} = ${a}`)
    .join(", ");
  const chain = ["Met", ...body.map(([, a]) => a)];
  const dash = (list: readonly string[]) => list.join("–");
  return textItem(
    `Use these codons: ${key}. Which chain of amino acids does the mRNA ${mrna.join("-")} code for?`,
    dash(chain),
    [
      dash([...chain, after[1]]),
      dash(chain.slice(1)),
      dash([...chain].reverse()),
      dash([...chain.slice(1), after[1]]),
    ],
    `Translation starts at AUG (Met) and reads one codon at a time until the stop codon ${stop}. The codon after the stop is never translated, so the chain is ${dash(chain)}.`,
  );
});

const chargaffGen = gen("chargaff", (r) => {
  const A = r.int(10, 40);
  const G = 50 - A;
  const asked = r.pick([
    ["thymine", A, `T pairs with A, so T = A = ${A}%.`],
    [
      "guanine",
      G,
      `A + T = ${2 * A}%, which leaves ${100 - 2 * A}% for G and C, shared equally: ${G}% each.`,
    ],
    [
      "cytosine",
      G,
      `A + T = ${2 * A}%, which leaves ${100 - 2 * A}% for G and C, shared equally: ${G}% each.`,
    ],
    [
      "guanine and cytosine together",
      2 * G,
      `A + T = ${2 * A}%, so G + C = 100 − ${2 * A} = ${2 * G}%.`,
    ],
  ] as const);
  const [base, ans, why] = asked;
  return numItem({
    q: `A DNA sample contains ${A}% adenine. What percentage of its bases are ${base}?`,
    ans,
    format: (x) => `${num(x)}%`,
    wrong: [A, 100 - A, 100 - 2 * A, G, 2 * G, (100 - A) / 3],
    why: `By Chargaff's rule, A = T and G = C. ${why}`,
  });
});

const codonCountGen = gen("codon-count", (r) => {
  const aa = r.int(40, 400);
  const type = r.int(0, 2);
  if (type === 0) {
    const bases = (aa + 1) * 3;
    return numItem({
      q: `The coding region of an mRNA is ${n(bases)} bases long, from the start codon up to and including the stop codon. How many amino acids does it code for?`,
      ans: aa,
      wrong: [aa + 1, bases, bases * 3, aa - 1],
      why: `${n(bases)} ÷ 3 = ${n(aa + 1)} codons. The stop codon does not code for an amino acid, so there are ${n(aa)} amino acids.`,
    });
  }
  if (type === 1) {
    return numItem({
      q: `A protein has ${n(aa)} amino acids. What is the smallest number of mRNA bases needed to code for them, not counting the stop codon?`,
      ans: aa * 3,
      wrong: [aa, aa * 2, aa * 3 + 3, aa / 3],
      why: `Each amino acid is coded by one codon of 3 bases: ${n(aa)} × 3 = ${n(aa * 3)} bases.`,
    });
  }
  return numItem({
    q: `A protein has ${n(aa)} amino acids. How many codons does its mRNA need, including the stop codon?`,
    ans: aa + 1,
    wrong: [aa, aa * 3, aa * 3 + 3, aa - 1],
    why: `One codon per amino acid plus one stop codon: ${n(aa)} + 1 = ${n(aa + 1)}.`,
  });
});

const MUTATION_TYPES = [
  "a substitution (point mutation)",
  "an insertion that causes a frameshift",
  "a deletion that causes a frameshift",
  "a deletion of one whole codon, with no frameshift",
] as const;

const mutationGen = gen("mutation-type", (r) => {
  const seq = dnaStrand(r, 9);
  if (!seq) return null;
  const type = r.int(0, 3);
  const mutated = [...seq];
  if (type === 0) {
    const i = r.int(0, 8);
    mutated[i] = r.pick(["A", "T", "G", "C"].filter((b) => b !== seq[i]));
  } else if (type === 1) {
    mutated.splice(r.int(1, 8), 0, r.pick(["A", "T", "G", "C"]));
  } else if (type === 2) {
    mutated.splice(r.int(0, 8), 1);
  } else {
    mutated.splice(3 * r.int(0, 2), 3);
  }
  const answer = MUTATION_TYPES[type];
  return textItem(
    `A DNA sequence changes from ${seq.join("")} to ${mutated.join("")}. What type of mutation has happened?`,
    cap(answer),
    MUTATION_TYPES.filter((m) => m !== answer).map(cap),
    `The original has ${seq.length} bases and the new sequence has ${mutated.length}. ${
      type === 0
        ? "The length is the same and one base is different, so this is a substitution."
        : type === 1
          ? "One base was added, which shifts every codon after it: a frameshift."
          : type === 2
            ? "One base was lost, which shifts every codon after it: a frameshift."
            : "Exactly three bases (one codon) were lost, so the codons after it are still read in the right frame."
    }`,
  );
});

/* ───────────────────────── ch-6 Evolution ───────────────────────── */

const evolutionFacts: FactRow[] = [
  ["evolution", "the change in the inherited characteristics of populations over many generations"],
  [
    "natural selection",
    "the process in which individuals with helpful inherited traits survive and reproduce more, so those traits become more common",
    "Bacteria that resist an antibiotic survive and multiply while the others die.",
    "mechanism",
  ],
  [
    "artificial selection",
    "humans choosing which plants or animals breed in order to get desired traits",
    "Farmers breeding only the cows that give the most milk.",
    "mechanism",
  ],
  [
    "genetic drift",
    "random changes in allele frequencies from one generation to the next, strongest in small populations",
    undefined,
    "mechanism",
  ],
  [
    "gene flow",
    "the movement of alleles between populations when individuals migrate and breed",
    undefined,
    "mechanism",
  ],
  [
    "the founder effect",
    "the loss of genetic variation when a few individuals start a new population",
    undefined,
    "mechanism",
  ],
  [
    "the bottleneck effect",
    "the loss of genetic variation when a population is sharply reduced, for example by a disaster",
    undefined,
    "mechanism",
  ],
  ["variation", "differences between individuals of the same species"],
  [
    "fitness",
    "in evolution, an organism's ability to survive and pass on its genes to the next generation",
  ],
  [
    "homologous structures",
    "body parts with the same basic structure, inherited from a common ancestor, even if they now do different jobs",
    "The arm of a human, the wing of a bat and the flipper of a whale.",
    "evidence",
  ],
  [
    "analogous structures",
    "body parts with similar functions but different evolutionary origins",
    "The wing of a bird and the wing of a butterfly.",
    "evidence",
  ],
  [
    "vestigial structures",
    "reduced body parts that have lost most or all of their original function",
    "The tiny hip bones inside the body of a whale.",
    "evidence",
  ],
  [
    "a fossil",
    "the preserved remains or traces of an organism that lived long ago",
    undefined,
    "evidence",
  ],
  ["speciation", "the formation of a new species", undefined, "species"],
  [
    "geographic isolation",
    "the separation of populations by a physical barrier such as a mountain range or river",
    undefined,
    "species",
  ],
  [
    "reproductive isolation",
    "a situation in which two populations can no longer interbreed to produce fertile offspring",
    undefined,
    "species",
  ],
  [
    "convergent evolution",
    "unrelated species evolving similar features because they live in similar environments",
    undefined,
    "pattern",
  ],
  [
    "adaptive radiation",
    "the evolution of many species from one ancestor, each suited to a different way of life",
    "The many finch species of the Galápagos Islands, each with a different beak.",
    "pattern",
  ],
  [
    "coevolution",
    "two species evolving in response to each other",
    "Flowers and the insects that pollinate them.",
    "pattern",
  ],
  [
    "Lamarckism",
    "the rejected idea that characteristics an organism acquires during its life are passed on to its offspring",
    "A giraffe stretches its neck and its young are born with longer necks.",
    "pattern",
  ],
  [
    "Lucy (Dinkinesh)",
    "a 3.2-million-year-old Australopithecus afarensis skeleton found at Hadar in Ethiopia's Afar region in 1974",
    undefined,
    "fossil find",
  ],
  [
    "Ardi",
    "a 4.4-million-year-old Ardipithecus ramidus skeleton found in the Middle Awash area of Ethiopia",
    undefined,
    "fossil find",
  ],
  [
    "Selam",
    "the fossil of a young Australopithecus afarensis child, about 3.3 million years old, found at Dikika in Ethiopia",
    undefined,
    "fossil find",
  ],
  [
    "the Herto skulls",
    "fossils of early Homo sapiens about 160,000 years old found in the Middle Awash area of Ethiopia",
    undefined,
    "fossil find",
  ],
  [
    "Charles Darwin",
    "the English naturalist who published On the Origin of Species in 1859, explaining evolution by natural selection",
    undefined,
    "person",
  ],
  [
    "Alfred Russel Wallace",
    "the naturalist who developed the idea of natural selection independently, at the same time as Darwin",
    undefined,
    "person",
  ],
  [
    "Jean-Baptiste Lamarck",
    "the French naturalist who proposed that acquired characteristics are inherited",
    undefined,
    "person",
  ],
  [
    "Donald Johanson",
    "the American palaeoanthropologist whose team found the Lucy skeleton in 1974",
    undefined,
    "person",
  ],
];

const evolutionGens: Generator[] = [
  gen("hardy-weinberg", (r) => {
    const k = r.int(1, 9);
    const q2 = k * k;
    const carriers = 2 * k * (10 - k);
    const p2 = (10 - k) ** 2;
    const intro = `In a population in Hardy–Weinberg equilibrium, ${q2}% of individuals show a recessive trait.`;
    const type = r.int(0, 2);
    if (type === 0) {
      return numItem({
        q: `${intro} What percentage of the population are heterozygous carriers?`,
        ans: carriers,
        format: (x) => `${num(x)}%`,
        wrong: [q2, 2 * q2, 100 - q2, p2, k * (10 - k)],
        why: `q² = ${q2}/100, so q = ${num(k / 10)} and p = 1 − q = ${num((10 - k) / 10)}. Carriers = 2pq = 2 × ${num((10 - k) / 10)} × ${num(k / 10)} = ${num(carriers / 100)}, that is ${carriers}%.`,
      });
    }
    if (type === 1) {
      return numItem({
        q: `${intro} What is the frequency of the recessive allele (q)?`,
        ans: k / 10,
        wrong: [q2 / 100, (10 - k) / 10, k / 100, q2 / 50],
        why: `Individuals showing the recessive trait are q² = ${num(q2 / 100)}, so q = √${num(q2 / 100)} = ${num(k / 10)}.`,
      });
    }
    return numItem({
      q: `${intro} What percentage of the population are homozygous dominant?`,
      ans: p2,
      format: (x) => `${num(x)}%`,
      wrong: [100 - q2, carriers, 100 - carriers, (10 - k) * 10],
      why: `q = ${num(k / 10)}, so p = ${num((10 - k) / 10)} and p² = ${num(p2 / 100)}, that is ${p2}%. Check: ${p2}% + ${carriers}% + ${q2}% = 100%.`,
    });
  }),
  groupGen(
    "structures",
    {
      "homologous structures": [
        "the arm of a human and the wing of a bat",
        "the flipper of a whale and the front leg of a horse",
        "the wing of a bird and the arm of a human",
        "the front leg of a cat and the arm of a human",
      ],
      "analogous structures": [
        "the wing of a bird and the wing of a butterfly",
        "the eye of an octopus and the eye of a human",
        "the fin of a shark and the flipper of a dolphin",
        "the wing of a bat and the wing of a fly",
      ],
      "vestigial structures": [
        "the wings of an ostrich, which cannot fly",
        "the human tailbone (coccyx)",
        "the small hip bones inside a whale's body",
        "the human appendix",
      ],
    },
    {
      ask: (label) => `Which of the following is an example of ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "mechanisms",
    [
      [
        "a storm kills most of a beetle population at random, leaving a few survivors with unusual colours",
        "the bottleneck effect",
      ],
      [
        "a few birds blown to a remote island start a new population with little genetic variety",
        "the founder effect",
      ],
      [
        "pollen from a field of one maize variety blows into a neighbouring population of another",
        "gene flow",
      ],
      [
        "insects that resist a pesticide survive spraying and pass on their resistance",
        "natural selection",
      ],
      [
        "breeders mate the heaviest chickens for many generations to get bigger birds",
        "artificial selection",
      ],
      [
        "a river changes course and splits a snail population into two groups that later become separate species",
        "speciation after geographic isolation",
      ],
    ],
    {
      ask: (event) => `Which process does this describe: ${event}?`,
      explain: (event, mechanism) => `${cap(event)}: this is ${mechanism}.`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-7 Ecology & Ecosystems ───────────────────────── */

const ecologyFacts: FactRow[] = [
  ["ecology", "the study of how organisms interact with each other and with their environment"],
  [
    "a habitat",
    "the place where an organism lives",
    "The Afroalpine moorland of the Bale Mountains for the Ethiopian wolf.",
  ],
  [
    "an ecological niche",
    "the role of a species in its ecosystem, including what it eats and how it uses resources",
  ],
  [
    "a producer",
    "an organism that makes its own food, usually by photosynthesis",
    "Grass in a grassland.",
    "role",
  ],
  [
    "a primary consumer",
    "an animal that feeds directly on producers",
    "A grasshopper eating grass.",
    "role",
  ],
  [
    "a secondary consumer",
    "an animal that feeds on primary consumers",
    "A frog eating grasshoppers.",
    "role",
  ],
  [
    "a decomposer",
    "an organism such as a fungus or bacterium that breaks down dead material and returns nutrients to the soil",
    undefined,
    "role",
  ],
  [
    "a detritivore",
    "an animal that feeds on dead organic matter",
    "An earthworm feeding on fallen leaves.",
    "role",
  ],
  [
    "a food chain",
    "a single sequence showing what eats what in an ecosystem",
    undefined,
    "structure",
  ],
  ["a food web", "a network of interlinked food chains in an ecosystem", undefined, "structure"],
  [
    "a trophic level",
    "the feeding position an organism occupies in a food chain",
    undefined,
    "structure",
  ],
  [
    "biomass",
    "the total mass of living material at a trophic level or in an area",
    undefined,
    "structure",
  ],
  [
    "a pyramid of energy",
    "a diagram showing the energy at each trophic level, which always gets smaller going up",
    undefined,
    "structure",
  ],
  [
    "carrying capacity",
    "the largest population that an environment can support for a long time",
    undefined,
    "population",
  ],
  [
    "a limiting factor",
    "an environmental factor, such as food or water, that restricts the growth of a population",
    undefined,
    "population",
  ],
  [
    "mutualism",
    "a relationship between two species in which both benefit",
    undefined,
    "relationship",
  ],
  [
    "commensalism",
    "a relationship in which one species benefits and the other is neither helped nor harmed",
    undefined,
    "relationship",
  ],
  [
    "parasitism",
    "a relationship in which one organism benefits by living on or in another and harming it",
    undefined,
    "relationship",
  ],
  [
    "predation",
    "a relationship in which one animal hunts, kills and eats another",
    undefined,
    "relationship",
  ],
  [
    "competition",
    "a struggle between organisms for the same limited resources",
    undefined,
    "relationship",
  ],
  [
    "primary succession",
    "the gradual development of a community on bare rock or new land where no soil exists",
    "Lichens and mosses slowly colonising a fresh lava flow.",
    "succession",
  ],
  [
    "secondary succession",
    "the regrowth of a community after a disturbance, on land that still has soil",
    "Grasses and shrubs returning to a field after a forest fire.",
    "succession",
  ],
  [
    "a pioneer species",
    "one of the first species to colonise bare ground, such as a lichen",
    undefined,
    "succession",
  ],
  ["biodiversity", "the variety of life in an area, including genes, species and ecosystems"],
  [
    "an endemic species",
    "a species found naturally in only one region of the world",
    "The walia ibex lives in the wild only in Ethiopia's Simien Mountains.",
  ],
  [
    "a keystone species",
    "a species that has a much larger effect on its ecosystem than its numbers would suggest",
  ],
  [
    "nitrogen fixation",
    "the conversion of nitrogen gas into ammonia, for example by bacteria in the root nodules of legumes",
    undefined,
    "cycle",
  ],
  [
    "denitrification",
    "the conversion of nitrates back into nitrogen gas by bacteria in waterlogged soil",
    undefined,
    "cycle",
  ],
  [
    "eutrophication",
    "the over-enrichment of water with nutrients, which causes algae to grow fast and oxygen levels to fall",
    "Fertilizer washing into a lake and turning it green with algae.",
    "cycle",
  ],
];

const FOOD_CHAINS: ReadonlyArray<readonly string[]> = [
  ["grass", "grasshopper", "frog", "snake", "eagle"],
  ["phytoplankton", "zooplankton", "small fish", "large fish", "fish eagle"],
  ["maize", "rat", "snake", "hawk"],
  ["leaves", "caterpillar", "small bird", "hawk"],
  ["algae", "mosquito larvae", "small fish", "heron"],
  ["grass", "rabbit", "fox", "eagle"],
  ["seeds", "mouse", "snake", "owl"],
];

const ROLE_NAMES = [
  "producer",
  "primary consumer",
  "secondary consumer",
  "tertiary consumer",
  "quaternary consumer",
] as const;

const ecologyGens: Generator[] = [
  gen("ten-percent", (r) => {
    const base = r.pick([10, 20, 25, 40, 50, 80, 100, 200]) * 1000;
    const level = r.int(1, 3);
    const names = ["primary consumers", "secondary consumers", "tertiary consumers"];
    const energy = base / 10 ** level;
    if (r.next() < 0.5) {
      return numItem({
        q: `The producers in an ecosystem store ${n(base)} kJ of energy. Assuming about 10% passes from one trophic level to the next, how much reaches the ${names[level - 1]}?`,
        ans: energy,
        unit: "kJ",
        wrong: [
          base / 10 ** (level + 1),
          base / 10 ** (level - 1),
          base * 0.9 ** level,
          base / (10 * level),
        ],
        why: `Multiply by 0.1 for each step up: ${n(base)} × 0.1${level > 1 ? ` × 0.1${level > 2 ? " × 0.1" : ""}` : ""} = ${n(energy)} kJ.`,
      });
    }
    return numItem({
      q: `The ${names[level - 1]} in an ecosystem receive ${n(energy)} kJ of energy. Assuming about 10% passes between trophic levels, how much energy did the producers store?`,
      ans: base,
      unit: "kJ",
      wrong: [
        energy * 10 ** (level - 1),
        energy * 10 ** (level + 1),
        energy / 10,
        energy * 10 * level,
      ],
      why: `Going down one level means dividing by 0.1 (multiplying by 10): ${n(energy)} × ${n(10 ** level)} = ${n(base)} kJ.`,
    });
  }),
  groupGen(
    "relationships",
    {
      mutualism: [
        "bees collecting nectar while pollinating flowers",
        "Rhizobium bacteria living in the root nodules of beans",
        "a fungus and an alga living together as a lichen",
        "cleaner fish eating parasites off larger fish",
      ],
      commensalism: [
        "barnacles attached to the skin of a whale",
        "orchids growing on the branches of tall trees",
        "cattle egrets feeding on insects disturbed by grazing cattle",
      ],
      parasitism: [
        "a tapeworm living in the human intestine",
        "ticks feeding on the blood of cattle",
        "Plasmodium living in human red blood cells",
        "dodder winding around and feeding on a host plant",
      ],
      predation: [
        "a lion hunting a zebra",
        "an owl catching a mouse",
        "a chameleon catching insects with its tongue",
      ],
      competition: [
        "two bird species feeding on the same seeds",
        "maize plants and weeds struggling for the same water and light",
        "hyenas and lions fighting over the same carcass",
      ],
    },
    {
      ask: (label) => `Which of the following is an example of ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  gen("food-chain", (r) => {
    const chain = r.pick(FOOD_CHAINS);
    const i = r.int(0, chain.length - 1);
    const text = chain.join(" → ");
    if (r.next() < 0.5) {
      return textItem(
        `In the food chain ${text}, which organism is the ${ROLE_NAMES[i]}?`,
        cap(chain[i]),
        chain.filter((_, k) => k !== i).map(cap),
        `Producers come first; each arrow points to the eater. ${cap(chain[i])} is at trophic level ${i + 1}, the ${ROLE_NAMES[i]}.`,
      );
    }
    return textItem(
      `In the food chain ${text}, what is the role of the ${chain[i]}?`,
      cap(ROLE_NAMES[i]),
      ROLE_NAMES.filter((_, k) => k !== i).map(cap),
      `Counting from the producer (${chain[0]}), the ${chain[i]} is at trophic level ${i + 1}, so it is the ${ROLE_NAMES[i]}.`,
    );
  }),
  gen("mark-recapture", (r) => {
    const R = r.int(2, 12);
    const C = R * r.int(3, 10);
    const M = r.int(15, 80);
    const N = (M * C) / R;
    const animal = r.pick(["grasshoppers", "snails", "lizards", "mice", "beetles"]);
    return numItem({
      q: `To estimate a population of ${animal}, ${M} are caught, marked and released. Later ${C} are caught, and ${R} of these are marked. What is the estimated population size?`,
      ans: N,
      wrong: [M + C, (M * R) / C, M * C, (C * R) / M],
      why: `Population ≈ (number marked × second catch) ÷ marked recaptures = (${M} × ${C}) ÷ ${R} = ${n(N)}.`,
    });
  }),
  gen("population-change", (r) => {
    const N = r.int(4, 20) * 50;
    const births = r.int(10, 120);
    const deaths = r.int(5, 100);
    const imm = r.int(0, 30);
    const emi = r.int(0, 30);
    if (r.next() < 0.5) {
      const next = N + births - deaths + imm - emi;
      return numItem({
        q: `A population of ${n(N)} animals has ${births} births, ${deaths} deaths, ${imm} immigrants and ${emi} emigrants in a year. What is its size at the end of the year?`,
        ans: next,
        wrong: [
          N + births - deaths,
          N + births + deaths + imm + emi,
          N + births - deaths - imm + emi,
          N - births + deaths,
        ],
        why: `New size = ${n(N)} + births − deaths + immigrants − emigrants = ${n(N)} + ${births} − ${deaths} + ${imm} − ${emi} = ${n(next)}.`,
      });
    }
    const area = r.pick([2, 4, 5, 8, 10, 20]);
    return numItem({
      q: `${n(N)} acacia trees grow on ${area} hectares of land. What is their population density?`,
      ans: N / area,
      unit: "trees per hectare",
      sig: 4,
      wrong: [N * area, area / N, N - area, N / (area * 10)],
      why: `Density = number ÷ area = ${n(N)} ÷ ${area} = ${num(N / area)} trees per hectare.`,
    });
  }),
  pairGen(
    "cycles",
    [
      ["nitrogen fixation", "bacteria such as Rhizobium in the root nodules of legumes"],
      ["decomposition of dead leaves", "fungi and bacteria in the soil"],
      ["denitrification", "bacteria in waterlogged soil with little oxygen"],
      ["photosynthesis", "plants and algae"],
      ["nitrification", "soil bacteria that turn ammonium into nitrates"],
    ],
    {
      ask: (process) => `In nutrient cycles, which organisms carry out ${process}?`,
      askReverse: (agent) => `Which part of a nutrient cycle is carried out by ${agent}?`,
      explain: (process, agent) => `${cap(process)} is carried out by ${agent}.`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-8 Plant Biology ───────────────────────── */

const plantFacts: FactRow[] = [
  ["xylem", "plant tissue that carries water and minerals up from the roots", undefined, "tissue"],
  [
    "phloem",
    "plant tissue that carries sugars from the leaves to other parts of the plant",
    undefined,
    "tissue",
  ],
  [
    "a meristem",
    "a region of actively dividing cells, such as a root or shoot tip, where a plant grows",
    undefined,
    "tissue",
  ],
  [
    "the cambium",
    "a layer of dividing cells between the xylem and phloem that makes stems and roots thicker",
    undefined,
    "tissue",
  ],
  [
    "the palisade mesophyll",
    "tall, tightly packed leaf cells full of chloroplasts where most photosynthesis happens",
    undefined,
    "leaf",
  ],
  [
    "the spongy mesophyll",
    "loosely packed leaf cells with air spaces that let gases move through the leaf",
    undefined,
    "leaf",
  ],
  [
    "stomata",
    "small pores, mostly on the underside of leaves, that let gases in and out",
    undefined,
    "leaf",
  ],
  ["guard cells", "the pair of cells that open and close each stoma", undefined, "leaf"],
  [
    "the cuticle",
    "the waxy layer on the surface of a leaf that reduces water loss",
    undefined,
    "leaf",
  ],
  [
    "root hairs",
    "thin extensions of root cells that increase the surface area for absorbing water and minerals",
    undefined,
    "tissue",
  ],
  [
    "transpiration",
    "the loss of water vapour from a plant, mainly through its stomata",
    undefined,
    "process",
  ],
  [
    "translocation",
    "the movement of sugars and other dissolved food through the phloem",
    undefined,
    "process",
  ],
  [
    "germination",
    "the start of growth of a seed into a seedling when it has water, oxygen and a suitable temperature",
    undefined,
    "process",
  ],
  ["pollination", "the transfer of pollen from an anther to a stigma", undefined, "process"],
  [
    "double fertilisation",
    "the process in flowering plants in which one male nucleus fertilises the egg and another forms the endosperm",
    undefined,
    "process",
  ],
  [
    "vegetative propagation",
    "asexual reproduction of a plant from a part such as a stem, root or leaf",
    "Growing new sugar cane plants from pieces of stem.",
    "process",
  ],
  [
    "a tuber",
    "a swollen underground stem or root that stores food and can grow into a new plant",
    "A potato, which can sprout new shoots from its eyes.",
    "organ",
  ],
  [
    "a rhizome",
    "a horizontal underground stem that spreads and produces new shoots",
    "The knobbly part of a ginger plant that farmers cut into pieces and plant.",
    "organ",
  ],
  [
    "a bulb",
    "a short underground stem surrounded by fleshy leaves that store food",
    "An onion, with its layers.",
    "organ",
  ],
  [
    "angiosperms",
    "flowering plants whose seeds develop inside a fruit",
    "Coffee plants and teff.",
    "group",
  ],
  [
    "gymnosperms",
    "seed plants whose seeds are not enclosed in a fruit, often carried in cones",
    "Pine trees and the African juniper (tsid).",
    "group",
  ],
  [
    "bryophytes",
    "small non-vascular plants, such as mosses, that need damp places",
    undefined,
    "group",
  ],
  ["ferns", "vascular plants that reproduce by spores instead of seeds", undefined, "group"],
];

const plantGens: Generator[] = [
  groupGen(
    "monocot-dicot-features",
    {
      "a feature of monocots": [
        "one cotyledon in the seed",
        "parallel veins in the leaves",
        "flower parts in multiples of three",
        "a fibrous root system",
        "vascular bundles scattered through the stem",
      ],
      "a feature of dicots": [
        "two cotyledons in the seed",
        "a net-like pattern of veins in the leaves",
        "flower parts in multiples of four or five",
        "a taproot system",
        "vascular bundles arranged in a ring in the stem",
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
    "monocot-dicot-crops",
    {
      "a monocot": [
        "maize",
        "teff",
        "wheat",
        "sorghum",
        "barley",
        "onion",
        "sugar cane",
        "enset (false banana)",
      ],
      "a dicot": [
        "haricot bean",
        "chickpea",
        "coffee",
        "sunflower",
        "mango",
        "tomato",
        "niger seed (noug)",
      ],
    },
    {
      ask: (label) => `Which of these crops is ${label}?`,
      askNot: (label) => `Which of these crops is NOT ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "hormones",
    [
      ["auxin", "cell elongation in shoots and bending towards light"],
      ["gibberellin", "stem elongation and breaking seed dormancy"],
      ["cytokinin", "cell division and delaying the ageing of leaves"],
      ["abscisic acid", "closing stomata during drought and keeping seeds dormant"],
      ["ethylene", "ripening fruit"],
    ],
    {
      ask: (hormone) => `Which effect is ${hormone} best known for?`,
      askReverse: (effect) => `Which plant hormone is best known for ${effect}?`,
      explain: (hormone, effect) => `${cap(hormone)} is best known for ${effect}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "tropisms",
    [
      ["phototropism", "light"],
      ["gravitropism (geotropism)", "gravity"],
      ["hydrotropism", "water"],
      ["thigmotropism", "touch"],
      ["chemotropism", "chemicals"],
    ],
    {
      ask: (tropism) => `${cap(tropism)} is a growth response to which stimulus?`,
      askReverse: (stimulus) => `What is a plant's growth response to ${stimulus} called?`,
      explain: (tropism, stimulus) => `${cap(tropism)} is growth in response to ${stimulus}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "flower-parts",
    [
      ["the anther", "produces pollen grains"],
      ["the stigma", "is the sticky surface that receives pollen"],
      ["the style", "connects the stigma to the ovary"],
      ["the ovary", "contains the ovules and develops into the fruit"],
      ["the petal", "is often brightly coloured to attract insects"],
      ["the sepal", "protects the flower while it is a bud"],
      ["the filament", "is the stalk that holds up the anther"],
    ],
    {
      ask: (part) => `What is the job of ${part} in a flower?`,
      askReverse: (job) => `Which part of a flower ${job}?`,
      explain: (part, job) => `${cap(part)} ${job}.`,
      capitalize: true,
    },
  ),
  gen("potometer", (r) => {
    const rate = r.pick([1.5, 2, 2.5, 3, 4, 5, 6]);
    const t = r.pick([5, 10, 15, 20, 30]);
    const d = rate * t;
    return numItem({
      q: `In a potometer, an air bubble moves ${num(d)} mm along the tube in ${t} minutes as a leafy shoot takes up water. What is the rate of water uptake?`,
      ans: rate,
      unit: "mm per minute",
      wrong: [d * t, t / d, d - t, rate * 2],
      why: `Rate = distance ÷ time = ${num(d)} ÷ ${t} = ${num(rate)} mm per minute.`,
    });
  }),
];

/* ───────────────────────── ch-9 Human Body Systems ───────────────────────── */

const bodyFacts: FactRow[] = [
  [
    "red blood cells",
    "biconcave cells without a nucleus that carry oxygen using haemoglobin",
    undefined,
    "blood",
  ],
  ["white blood cells", "blood cells that defend the body against infection", undefined, "blood"],
  ["platelets", "cell fragments in the blood that help it to clot", undefined, "blood"],
  [
    "plasma",
    "the yellowish liquid part of blood that carries dissolved nutrients, hormones and wastes",
    undefined,
    "blood",
  ],
  [
    "arteries",
    "thick-walled vessels that carry blood away from the heart at high pressure",
    undefined,
    "vessel",
  ],
  [
    "veins",
    "vessels with valves that carry blood back to the heart at low pressure",
    undefined,
    "vessel",
  ],
  [
    "capillaries",
    "tiny vessels with walls one cell thick, where substances are exchanged with the tissues",
    undefined,
    "vessel",
  ],
  [
    "the alveoli",
    "tiny air sacs in the lungs where oxygen and carbon dioxide are exchanged",
    undefined,
    "breathing",
  ],
  [
    "the diaphragm",
    "the sheet of muscle below the lungs that contracts and flattens to draw air in",
    undefined,
    "breathing",
  ],
  [
    "the trachea",
    "the windpipe, held open by rings of cartilage, that carries air towards the lungs",
    undefined,
    "breathing",
  ],
  [
    "villi",
    "finger-like projections lining the small intestine that increase the area for absorbing digested food",
    undefined,
    "digestion",
  ],
  [
    "bile",
    "a liquid made by the liver and stored in the gall bladder that breaks fat into small droplets",
    undefined,
    "digestion",
  ],
  [
    "peristalsis",
    "waves of muscle contraction that push food along the gut",
    undefined,
    "digestion",
  ],
  [
    "the liver",
    "the organ that makes bile, stores glycogen and breaks down toxins",
    undefined,
    "digestion",
  ],
  [
    "the pancreas",
    "a gland that releases digestive enzymes into the small intestine and the hormones insulin and glucagon into the blood",
    undefined,
    "digestion",
  ],
  ["the nephron", "the tiny filtering unit of the kidney", undefined, "excretion"],
  [
    "the ureter",
    "the tube that carries urine from a kidney to the bladder",
    undefined,
    "excretion",
  ],
  [
    "the urethra",
    "the tube that carries urine from the bladder out of the body",
    undefined,
    "excretion",
  ],
  ["a neuron", "a nerve cell that carries electrical impulses", undefined, "nervous"],
  [
    "a synapse",
    "the tiny gap between two neurons, across which chemicals carry the signal",
    undefined,
    "nervous",
  ],
  [
    "a reflex action",
    "a fast, automatic response to a stimulus that does not involve conscious thought",
    "Pulling your hand away from a hot pan before you even feel the pain.",
    "nervous",
  ],
  [
    "the cerebrum",
    "the largest part of the brain, responsible for thinking, memory and voluntary movement",
    undefined,
    "brain",
  ],
  [
    "the cerebellum",
    "the part of the brain that coordinates balance and smooth movement",
    undefined,
    "brain",
  ],
  [
    "the medulla oblongata",
    "the part of the brainstem that controls breathing rate and heart rate",
    undefined,
    "brain",
  ],
  [
    "the hypothalamus",
    "the part of the brain that controls body temperature and links the nervous and hormonal systems",
    undefined,
    "brain",
  ],
  [
    "a hormone",
    "a chemical messenger made by a gland and carried in the blood to target organs",
    undefined,
    "hormonal",
  ],
  [
    "the pituitary gland",
    "the small gland at the base of the brain that controls many other glands",
    undefined,
    "hormonal",
  ],
  [
    "an antibody",
    "a protein made by lymphocytes that binds to a specific antigen",
    undefined,
    "immune",
  ],
  [
    "an antigen",
    "a molecule on the surface of a cell or pathogen that triggers an immune response",
    undefined,
    "immune",
  ],
  ["a phagocyte", "a white blood cell that engulfs and digests pathogens", undefined, "immune"],
  ["a ligament", "tough tissue that connects bone to bone at a joint", undefined, "skeleton"],
  ["a tendon", "tough tissue that connects a muscle to a bone", undefined, "skeleton"],
  [
    "cartilage",
    "smooth, flexible tissue that covers the ends of bones at joints",
    undefined,
    "skeleton",
  ],
];

const bodyGens: Generator[] = [
  pairGen(
    "organ-system",
    [
      ["the heart", "the circulatory system"],
      ["the lungs", "the respiratory system"],
      ["the kidneys", "the urinary (excretory) system"],
      ["the stomach", "the digestive system"],
      ["the spinal cord", "the nervous system"],
      ["the thyroid gland", "the endocrine system"],
      ["the femur", "the skeletal system"],
      ["the biceps", "the muscular system"],
      ["the uterus", "the reproductive system"],
      ["the thymus", "the lymphatic (immune) system"],
    ],
    {
      ask: (organ) => `To which body system does ${organ} belong?`,
      askReverse: (system) => `Which of these organs belongs to ${system}?`,
      explain: (organ, system) => `${cap(organ)} is part of ${system}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "enzymes",
    [
      ["salivary amylase", "starch into maltose, starting in the mouth"],
      ["pepsin", "proteins into polypeptides in the stomach"],
      ["lipase", "fats into fatty acids and glycerol"],
      ["trypsin", "proteins into shorter peptides in the small intestine"],
      ["maltase", "maltose into glucose"],
      ["lactase", "lactose (milk sugar) into glucose and galactose"],
    ],
    {
      ask: (enzyme) => `What does ${enzyme} break down?`,
      askReverse: (job) => `Which digestive enzyme breaks down ${job}?`,
      explain: (enzyme, job) => `${cap(enzyme)} breaks down ${job}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "hormones",
    [
      ["insulin", "lowers blood glucose by helping cells take it up"],
      ["glucagon", "raises blood glucose by releasing it from stored glycogen"],
      [
        "adrenaline",
        "prepares the body for 'fight or flight', for example by raising the heart rate",
      ],
      ["thyroxine", "controls the body's metabolic rate"],
      ["antidiuretic hormone (ADH)", "makes the kidneys reabsorb more water"],
      ["growth hormone", "stimulates the growth of bones and muscles"],
      ["oestrogen", "controls female secondary sexual characteristics and the menstrual cycle"],
      ["testosterone", "controls male secondary sexual characteristics and sperm production"],
    ],
    {
      ask: (hormone) => `What does ${hormone} do?`,
      askReverse: (effect) => `Which hormone ${effect}?`,
      explain: (hormone, effect) => `${cap(hormone)} ${effect}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "blood-route",
    [
      ["the right atrium", "the right ventricle"],
      ["the right ventricle", "the pulmonary artery, towards the lungs"],
      ["the pulmonary veins", "the left atrium"],
      ["the left atrium", "the left ventricle"],
      ["the left ventricle", "the aorta, towards the rest of the body"],
      ["the vena cava", "the right atrium"],
    ],
    {
      ask: (from) => `Where does blood go immediately after leaving ${from}?`,
      explain: (from, to) => `Blood flows from ${from} into ${to}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "food-tests",
    [
      ["iodine solution", "starch, which turns it blue-black"],
      [
        "Benedict's solution (heated)",
        "reducing sugars such as glucose, which give a brick-red colour",
      ],
      ["biuret reagent", "protein, which turns it purple"],
      ["the ethanol emulsion test", "fats and oils, which give a cloudy white layer"],
    ],
    {
      ask: (test) => `What does ${test} test for?`,
      askReverse: (result) => `Which food test detects ${result}?`,
      explain: (test, result) => `${cap(test)} tests for ${result}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "deficiencies",
    [
      ["vitamin C", "scurvy"],
      ["vitamin D", "rickets"],
      ["vitamin A", "night blindness"],
      ["iron", "anaemia"],
      ["iodine", "goitre"],
      ["vitamin B1 (thiamine)", "beriberi"],
      ["vitamin K", "poor blood clotting"],
    ],
    {
      ask: (nutrient) => `A lack of ${nutrient} in the diet causes which condition?`,
      askReverse: (condition) => `A lack of which nutrient causes ${condition}?`,
      explain: (nutrient, condition) => `A lack of ${nutrient} causes ${condition}.`,
      capitalize: true,
    },
  ),
  gen("body-calculations", (r) => {
    const type = r.int(0, 2);
    if (type === 0) {
      const hr = r.int(55, 100);
      const sv = r.int(55, 95);
      return numItem({
        q: `A person's heart beats ${hr} times a minute and pumps ${sv} mL of blood with each beat. What is the cardiac output?`,
        ans: hr * sv,
        unit: "mL per minute",
        wrong: [hr + sv, (hr * sv) / 60, hr * sv * 60, (hr * sv) / 10],
        why: `Cardiac output = heart rate × stroke volume = ${hr} × ${sv} = ${n(hr * sv)} mL per minute.`,
      });
    }
    if (type === 1) {
      const tv = r.int(8, 12) * 50;
      const rate = r.int(12, 20);
      return numItem({
        q: `At rest, a person breathes ${rate} times a minute, taking in ${tv} mL of air with each breath. What volume of air is breathed in per minute?`,
        ans: tv * rate,
        unit: "mL",
        wrong: [tv + rate, (tv * rate) / 60, tv * rate * 2, tv / rate],
        why: `Minute ventilation = tidal volume × breathing rate = ${tv} × ${rate} = ${n(tv * rate)} mL per minute.`,
      });
    }
    const hr = r.int(60, 90);
    return numItem({
      q: `If a heart beats ${hr} times every minute, how many times does it beat in one day?`,
      ans: hr * 60 * 24,
      wrong: [hr * 60, hr * 24, hr * 60 * 60, hr * 3600 * 24],
      why: `A day has 24 × 60 = 1,440 minutes: ${hr} × 1,440 = ${n(hr * 1440)} beats.`,
    });
  }),
];

/* ───────────────────────── ch-10 Microbiology ───────────────────────── */

const microFacts: FactRow[] = [
  ["microbiology", "the study of microorganisms such as bacteria, viruses, fungi and protozoa"],
  ["a bacterium", "a single-celled prokaryotic organism with no nucleus", undefined, "microbe"],
  [
    "a virus",
    "a non-living particle of genetic material inside a protein coat that can multiply only inside a host cell",
    undefined,
    "microbe",
  ],
  [
    "a fungus",
    "a eukaryotic organism with cell walls of chitin that feeds by absorbing nutrients",
    "Yeast and bread mould.",
    "microbe",
  ],
  [
    "a protozoan",
    "a single-celled eukaryotic organism that is often able to move",
    "An amoeba moving through pond water.",
    "microbe",
  ],
  ["a pathogen", "a microorganism that causes disease", undefined, "health"],
  [
    "an antibiotic",
    "a medicine that kills bacteria or stops them growing but has no effect on viruses",
    "Penicillin, given to treat a bacterial throat infection.",
    "health",
  ],
  [
    "antibiotic resistance",
    "the ability of bacteria to survive a medicine that used to kill them, made more likely by misusing antibiotics",
    undefined,
    "health",
  ],
  [
    "a vaccine",
    "a preparation that stimulates immunity to a disease without causing the disease",
    undefined,
    "health",
  ],
  [
    "active immunity",
    "immunity produced when the body makes its own antibodies after an infection or a vaccination",
    undefined,
    "health",
  ],
  [
    "passive immunity",
    "short-term immunity from antibodies received from elsewhere, such as from a mother's milk",
    undefined,
    "health",
  ],
  [
    "binary fission",
    "the asexual reproduction of a bacterium by splitting into two identical cells",
    undefined,
    "growth",
  ],
  [
    "an endospore",
    "a tough, dormant structure that some bacteria form to survive harsh conditions",
    undefined,
    "growth",
  ],
  ["a capsid", "the protein coat that surrounds a virus's genetic material", undefined, "virus"],
  ["a bacteriophage", "a virus that infects bacteria", undefined, "virus"],
  [
    "the lytic cycle",
    "a viral cycle in which the virus multiplies quickly and bursts the host cell",
    undefined,
    "virus",
  ],
  [
    "the lysogenic cycle",
    "a viral cycle in which the viral DNA joins the host's DNA and stays inactive for a time",
    undefined,
    "virus",
  ],
  [
    "a retrovirus",
    "an RNA virus that uses the enzyme reverse transcriptase to make DNA from its RNA",
    "HIV, the virus that causes AIDS.",
    "virus",
  ],
  [
    "Gram-positive bacteria",
    "bacteria with a thick cell wall that stain purple in the Gram stain",
    undefined,
    "lab",
  ],
  [
    "Gram-negative bacteria",
    "bacteria with a thin cell wall and an outer membrane that stain pink in the Gram stain",
    undefined,
    "lab",
  ],
  [
    "a culture medium",
    "a nutrient material, such as agar, on which microorganisms are grown",
    undefined,
    "lab",
  ],
  [
    "aseptic technique",
    "lab methods that stop unwanted microbes contaminating a culture",
    undefined,
    "lab",
  ],
  [
    "pasteurisation",
    "heating milk or another drink to a set temperature for a short time to kill most harmful microbes",
    undefined,
    "lab",
  ],
  [
    "food fermentation",
    "using microorganisms to change food, often producing acids, alcohol or gas",
    "Injera batter turning sour over two or three days.",
    "lab",
  ],
  [
    "Louis Pasteur",
    "the French scientist who disproved spontaneous generation and developed pasteurisation",
    undefined,
    "person",
  ],
  [
    "Robert Koch",
    "the German doctor who identified the bacterium that causes tuberculosis and set out rules linking a microbe to a disease",
    undefined,
    "person",
  ],
  [
    "Alexander Fleming",
    "the Scottish scientist who discovered penicillin in 1928",
    undefined,
    "person",
  ],
  [
    "Edward Jenner",
    "the English doctor who developed the first smallpox vaccine in 1796",
    undefined,
    "person",
  ],
];

const microGens: Generator[] = [
  groupGen(
    "pathogen-types",
    {
      "a disease caused by bacteria": [
        "tuberculosis",
        "cholera",
        "typhoid fever",
        "tetanus",
        "anthrax",
      ],
      "a disease caused by a virus": [
        "measles",
        "influenza",
        "HIV/AIDS",
        "polio",
        "rabies",
        "COVID-19",
      ],
      "a disease caused by a protozoan": [
        "malaria",
        "amoebic dysentery",
        "sleeping sickness",
        "leishmaniasis (kala-azar)",
      ],
      "a disease caused by a fungus": ["ringworm", "athlete's foot", "thrush (candidiasis)"],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      askNot: (label) => `Which of the following is NOT ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "transmission",
    [
      ["malaria", "the bite of an infected female Anopheles mosquito"],
      ["cholera", "drinking water contaminated with faeces"],
      ["tuberculosis", "droplets in the air from an infected person's coughs"],
      ["rabies", "the bite of an infected animal such as a dog"],
      ["tetanus", "bacterial spores entering a deep wound"],
      ["leishmaniasis", "the bite of infected sandflies"],
      ["sleeping sickness", "the bite of the tsetse fly"],
      ["HIV", "infected blood, sexual contact, or from mother to baby"],
    ],
    {
      ask: (disease) => `How is ${disease} usually spread?`,
      askReverse: (route) => `Which disease is usually spread by ${route}?`,
      explain: (disease, route) => `${cap(disease)} is usually spread by ${route}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "shapes",
    [
      ["coccus", "spherical"],
      ["bacillus", "rod-shaped"],
      ["spirillum", "spiral"],
      ["vibrio", "comma-shaped"],
    ],
    {
      ask: (name) => `What shape is a bacterium described as a ${name}?`,
      askReverse: (shape) => `What is a ${shape} bacterium called?`,
      explain: (name, shape) =>
        `A ${name} is ${shape}${
          {
            coccus: " (from the Greek for 'berry'); Streptococcus is an example",
            bacillus: " (from the Latin for 'little rod'); Escherichia coli is an example",
            spirillum: ", a rigid spiral; Spirillum volutans is an example",
            vibrio: ", a short curved rod; Vibrio cholerae, which causes cholera, is an example",
          }[name] ?? ""
        }.`,
      capitalize: true,
    },
  ),
  gen("bacterial-growth", (r) => {
    const g = r.pick([15, 20, 30, 40, 60]);
    const k = r.int(2, 10);
    const N0 = r.pick([1, 10, 100, 500, 1000]);
    const total = g * k;
    const hours =
      total % 60 === 0 ? `${total / 60} hour${total === 60 ? "" : "s"}` : `${total} minutes`;
    const N = N0 * 2 ** k;
    return numItem({
      q: `A bacterium divides by binary fission every ${g} minutes. Starting with ${n(N0)} cell${N0 === 1 ? "" : "s"}, how many cells will there be after ${hours}, if nothing limits growth?`,
      ans: N,
      wrong: [N0 * 2 * k, N0 * k * k, N0 * 2 ** (k - 1), N0 * 2 ** (k + 1)],
      why: `${cap(hours)} is ${total} ÷ ${g} = ${k} generations, and the number doubles each time: ${n(N0)} × 2${sup(k)} = ${n(N)}.`,
    });
  }),
  gen("serial-dilution", (r) => {
    const colonies = r.int(30, 300);
    const d = r.int(2, 6);
    const volume = r.pick([0.1, 1]);
    const perMl = (colonies / volume) * 10 ** d;
    return numItem({
      q: `A sample is diluted by a factor of ${n(10 ** d)}, and ${num(volume)} mL of the diluted sample is spread on an agar plate. ${colonies} colonies grow. How many bacteria were there per mL of the original sample?`,
      ans: perMl,
      wrong: [
        colonies * 10 ** d,
        colonies / volume,
        (colonies / volume) * 10 ** (d - 1),
        colonies * volume * 10 ** d,
      ],
      why: `Each colony grew from one cell. Cells per mL of the diluted sample = ${colonies} ÷ ${num(volume)} = ${n(colonies / volume)}. Multiply by the dilution factor: ${n(colonies / volume)} × ${n(10 ** d)} = ${n(perMl)}.`,
    });
  }),
];

const spec: CourseSpec = {
  "ch-1": { facts: introFacts, gens: introGens, genShare: 0.5 },
  "ch-2": { facts: cellFacts, gens: cellGens, genShare: 0.45 },
  "ch-3": { facts: metabolismFacts, gens: metabolismGens, genShare: 0.45 },
  "ch-4": {
    facts: geneticsFacts,
    gens: [
      monohybridGen,
      testCrossGen,
      dihybridGen,
      bloodGen,
      sexLinkedGen,
      chromosomeGen,
      childrenGen,
    ],
    genShare: 0.65,
  },
  "ch-5": {
    facts: molecularFacts,
    gens: [basePairingGen, translationGen, chargaffGen, codonCountGen, mutationGen],
    genShare: 0.6,
  },
  "ch-6": { facts: evolutionFacts, gens: evolutionGens, genShare: 0.4 },
  "ch-7": { facts: ecologyFacts, gens: ecologyGens, genShare: 0.55 },
  "ch-8": { facts: plantFacts, gens: plantGens, genShare: 0.5 },
  "ch-9": { facts: bodyFacts, gens: bodyGens, genShare: 0.5 },
  "ch-10": { facts: microFacts, gens: microGens, genShare: 0.45 },
};

export default spec;
