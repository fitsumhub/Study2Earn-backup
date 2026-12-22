/** Introduction to Emerging Technologies — key terms per chapter, plus computing calculations. */

import { cap, exact, fixed, listJoin, num, sup } from "../format";
import { gen, groupGen, labelGen, numItem, pairGen, textItem } from "../helpers";
import type { Rng } from "../rng";
import type { CourseSpec, FactRow, Generator } from "../types";

const n = (x: number) => num(x);
const pct1 = (x: number) => `${fixed(x, 1)}%`;
const bin = (x: number) => x.toString(2);
const hex = (x: number) => x.toString(16).toUpperCase();

/* ───────────────────────── ch-1 Digital Transformation Basics ───────────────────────── */

const digitalFacts: FactRow[] = [
  [
    "digital transformation",
    "using digital technology to change how an organisation works and delivers value to people",
  ],
  [
    "digitization",
    "converting analogue information into a digital form",
    "Scanning paper land-registration records into PDF files.",
    "change",
  ],
  [
    "digitalization",
    "using digital information and tools to improve an existing process",
    "A bank letting customers apply for loans through a mobile app instead of on paper forms.",
    "change",
  ],
  [
    "an emerging technology",
    "a new technology that is still developing and whose impact is expected to grow",
    undefined,
    "change",
  ],
  [
    "the First Industrial Revolution",
    "the shift to machine production powered by water and steam, beginning in Britain in the late 1700s",
    undefined,
    "revolution",
  ],
  [
    "the Second Industrial Revolution",
    "mass production using electricity and assembly lines, from the late 1800s",
    undefined,
    "revolution",
  ],
  [
    "the Third Industrial Revolution",
    "the digital revolution of electronics, computers and automation from the mid-1900s",
    undefined,
    "revolution",
  ],
  [
    "the Fourth Industrial Revolution",
    "the current era in which digital, physical and biological technologies merge through AI, the Internet of Things and robotics",
    undefined,
    "revolution",
  ],
  ["data", "raw facts, figures or symbols that have not yet been processed", undefined, "data"],
  [
    "information",
    "data that has been processed into a meaningful and useful form",
    "A report showing each region's average exam mark, worked out from thousands of raw scores.",
    "data",
  ],
  [
    "the data processing cycle",
    "the repeated sequence of input, processing and output that turns data into information",
    undefined,
    "data",
  ],
  [
    "binary",
    "the base-2 number system that computers use, with only the digits 0 and 1",
    undefined,
    "number",
  ],
  [
    "hexadecimal",
    "the base-16 number system, which uses the digits 0–9 and the letters A–F",
    undefined,
    "number",
  ],
  ["a bit", "the smallest unit of data: a single binary digit, 0 or 1", undefined, "number"],
  ["a byte", "a group of 8 bits", undefined, "number"],
  [
    "ASCII",
    "a character code that stores each English letter, digit and symbol as a number, such as 65 for capital A",
    undefined,
    "number",
  ],
  [
    "Unicode",
    "a character standard that covers the scripts of the world's languages, including the Ethiopic (Ge'ez) script",
    undefined,
    "number",
  ],
  [
    "an algorithm",
    "a finite set of step-by-step instructions for solving a problem",
    "A recipe that says exactly what to do, in order, to bake bread.",
    "computing",
  ],
  [
    "hardware",
    "the physical parts of a computer system",
    "The keyboard, the processor and the screen.",
    "computing",
  ],
  ["software", "the programs and data that tell a computer what to do", undefined, "computing"],
  [
    "an operating system",
    "the software that manages a computer's hardware and runs other programs",
    "Windows, Android or Linux.",
    "computing",
  ],
  [
    "human–computer interaction (HCI)",
    "the study of how people use computers and how to design systems that are easy and pleasant to use",
    undefined,
    "computing",
  ],
  ["the internet", "a worldwide network of interconnected computer networks", undefined, "network"],
  [
    "the World Wide Web",
    "a system of linked web pages that people reach over the internet using a browser",
    undefined,
    "network",
  ],
  [
    "bandwidth",
    "the maximum amount of data a connection can carry per second",
    undefined,
    "network",
  ],
  ["latency", "the delay before data starts to arrive after a request", undefined, "network"],
  [
    "e-commerce",
    "buying and selling goods and services online",
    "Ordering a book from an online shop and paying with mobile money.",
    "service",
  ],
  [
    "e-government",
    "using digital technology to deliver government services to citizens",
    "Applying for a passport online instead of queuing at an office.",
    "service",
  ],
  [
    "mobile money",
    "storing, sending and receiving money through a mobile phone account",
    "Paying an electricity bill from a phone wallet such as telebirr.",
    "service",
  ],
  [
    "the digital divide",
    "the gap between people who have access to digital technology and the internet and those who do not",
  ],
  [
    "digital literacy",
    "the ability to find, judge and create information using digital technology",
  ],
  [
    "Moore's law",
    "the observation that the number of transistors on a chip roughly doubles every two years",
  ],
];

function binaryWorking(x: number): string {
  const parts: number[] = [];
  for (let p = 128; p >= 1; p /= 2) if (x & p) parts.push(p);
  return parts.join(" + ");
}

const DATA_UNITS = [
  "bit",
  "byte",
  "kilobyte (KB)",
  "megabyte (MB)",
  "gigabyte (GB)",
  "terabyte (TB)",
  "petabyte (PB)",
];

const digitalGens: Generator[] = [
  gen("number-systems", (r) => {
    const type = r.int(0, 4);
    if (type === 0) {
      const x = r.int(5, 255);
      const flip = 1 << r.int(0, bin(x).length - 1);
      return textItem(
        `What is the decimal number ${x} written in binary?`,
        bin(x),
        [bin(x + 1), bin(x - 1), [...bin(x)].reverse().join(""), bin(x ^ flip)],
        `${x} = ${binaryWorking(x)}. Writing 1 for each power of two used and 0 for the others gives ${bin(x)}.`,
      );
    }
    if (type === 1) {
      const x = r.int(5, 255);
      const reversed = parseInt([...bin(x)].reverse().join(""), 2);
      return numItem({
        q: `What is the binary number ${bin(x)} in decimal?`,
        ans: x,
        wrong: [x + 1, x - 1, reversed, x * 2, Math.floor(x / 2)],
        why: `Add the place values of the 1s: ${binaryWorking(x)} = ${x}.`,
      });
    }
    if (type === 2) {
      const x = r.int(26, 255);
      const h = hex(x);
      const hi = parseInt(h[0], 16);
      const lo = parseInt(h[1], 16);
      return numItem({
        q: `What is the hexadecimal number ${h} in decimal?`,
        ans: x,
        wrong: [hi * 10 + lo, x + 16, x - 16, lo * 16 + hi],
        why: `${h} = ${hi} × 16 + ${lo} = ${hi * 16} + ${lo} = ${x}. (A = 10, B = 11, … F = 15.)`,
      });
    }
    if (type === 3) {
      const x = r.int(26, 255);
      const h = hex(x);
      return textItem(
        `What is the decimal number ${x} in hexadecimal?`,
        h,
        [hex(x + 1), hex(x - 1), hex(x + 16), [...h].reverse().join(""), hex(x - 16)],
        `${x} ÷ 16 = ${Math.floor(x / 16)} remainder ${x % 16}, so the digits are ${hex(Math.floor(x / 16))} and ${hex(x % 16)}: ${h}.`,
      );
    }
    const a = r.int(5, 31);
    const b = r.int(5, 31);
    return textItem(
      `What is ${bin(a)} + ${bin(b)} in binary?`,
      bin(a + b),
      [bin(a | b), bin(a ^ b), bin(a + b + 1), bin(a + b - 1)],
      `${bin(a)} = ${a} and ${bin(b)} = ${b}. ${a} + ${b} = ${a + b}, which is ${bin(a + b)} in binary. (In binary, 1 + 1 = 10: write 0 and carry 1.)`,
    );
  }),
  gen("ascii", (r) => {
    const lower = r.next() < 0.4;
    const base = lower ? 97 : 65;
    const first = lower ? "a" : "A";
    const i = r.int(2, 25);
    const letter = String.fromCharCode(base + i);
    const code = base + i;
    const intro = `In ASCII, "${first}" has code ${base}, and the ${lower ? "small" : "capital"} letters follow in alphabetical order.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${intro} What is the code for "${letter}"?`,
        ans: code,
        wrong: [code - 1, code + 1, lower ? code - 32 : code + 32, code + 2],
        why: `"${letter}" is ${i} letters after "${first}", so its code is ${base} + ${i} = ${code}.`,
      });
    }
    const near = (k: number) => `"${String.fromCharCode(base + i + k)}"`;
    // Neighbouring letters only: past "z" the codes are punctuation.
    const offsets = i === 25 ? [-1, -2, -3] : i === 24 ? [-1, 1, -2] : [-1, 1, 2];
    return textItem(
      `${intro} Which letter has code ${code}?`,
      `"${letter}"`,
      offsets.map(near),
      `${code} − ${base} = ${i}, and the letter ${i} places after "${first}" is "${letter}".`,
    );
  }),
  gen("data-units", (r) => {
    const type = r.int(0, 4);
    if (type === 0) {
      const bytes = r.int(2, 512);
      return numItem({
        q: `How many bits are there in ${n(bytes)} bytes?`,
        ans: bytes * 8,
        wrong: [bytes / 8, bytes * 1024, bytes * 10, bytes * 4],
        why: `1 byte = 8 bits, so ${n(bytes)} × 8 = ${n(bytes * 8)} bits.`,
      });
    }
    if (type === 1) {
      const kb = r.int(2, 64);
      return numItem({
        q: `Taking 1 KB = 1,024 bytes, how many bytes are there in ${kb} KB?`,
        ans: kb * 1024,
        wrong: [kb * 1000, kb * 8, kb * 1024 * 8, kb * 100],
        why: `${kb} × 1,024 = ${n(kb * 1024)} bytes.`,
      });
    }
    if (type === 2) {
      const gb = r.pick([2, 4, 8, 16, 32, 64, 128]);
      return numItem({
        q: `Taking 1 GB = 1,024 MB, how many megabytes are there in ${gb} GB?`,
        ans: gb * 1024,
        wrong: [gb * 1000, gb * 8, gb * 1024 * 1024, gb / 1024],
        why: `${gb} × 1,024 = ${n(gb * 1024)} MB.`,
      });
    }
    if (type === 3) {
      const gb = r.pick([4, 8, 16, 32, 64]);
      const photo = r.pick([2, 3, 4, 5, 6, 8]);
      const fit = Math.floor((gb * 1024) / photo);
      return numItem({
        q: `Taking 1 GB = 1,024 MB, how many ${photo} MB photos can be stored on an empty ${gb} GB flash drive?`,
        ans: fit,
        wrong: [Math.floor((gb * 1000) / photo), gb * photo, Math.floor(gb / photo), fit * 2],
        why: `${gb} GB = ${n(gb * 1024)} MB, and ${n(gb * 1024)} ÷ ${photo} = ${num((gb * 1024) / photo, 6)}, so ${n(fit)} whole photos fit.`,
      });
    }
    const speed = r.pick([8, 16, 20, 40, 80, 100]);
    const t = 2 * r.int(5, 300);
    const size = (t * speed) / 8;
    return numItem({
      q: `A ${n(size)} MB file is downloaded at ${speed} Mbps (megabits per second). Ignoring overheads, how long does it take?`,
      ans: t,
      unit: "seconds",
      wrong: [size / speed, (size * speed) / 8, t * 8, t / 8],
      why: `${n(size)} MB = ${n(size)} × 8 = ${n(size * 8)} megabits, and ${n(size * 8)} ÷ ${speed} = ${n(t)} seconds.`,
    });
  }),
  gen("unit-order", (r) => {
    const picked = r.sample([0, 1, 2, 3, 4, 5, 6], 4).sort((a, b) => a - b);
    const up = r.next() < 0.5;
    const order = up ? picked : [...picked].reverse();
    const show = (list: readonly number[]) => cap(list.map((i) => DATA_UNITS[i]).join(", "));
    const wrong = [show([...order].reverse())];
    for (let tries = 0; tries < 12 && wrong.length < 5; tries++) wrong.push(show(r.shuffle(order)));
    return {
      ...textItem(
        `Which list is in order from ${up ? "smallest to largest" : "largest to smallest"}?`,
        show(order),
        wrong,
        "From smallest to largest: bit, byte, KB, MB, GB, TB, PB. A byte is 8 bits, and each later unit is about 1,000 (or exactly 1,024) times the one before.",
      ),
      // Every list tests the same fact (the order of the units), so only a few are kept: one per
      // direction and smallest unit, not one per subset.
      concept: `unit-order:${up ? "up" : "down"}:${picked[0]}`,
    };
  }),
  pairGen(
    "revolutions",
    [
      ["the steam engine and mechanised textile mills", "the First Industrial Revolution"],
      ["electric power and the moving assembly line", "the Second Industrial Revolution"],
      ["computers, electronics and automated production", "the Third Industrial Revolution"],
      [
        "artificial intelligence, the Internet of Things and cyber-physical systems",
        "the Fourth Industrial Revolution",
      ],
    ],
    {
      ask: (tech) => `Which period is best known for ${tech}?`,
      askReverse: (period) => `Which technologies are most closely linked to ${period}?`,
      explain: (tech, period) => `${cap(period)} is best known for ${tech}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "file-types",
    [
      [".pdf", "a document that looks the same on any device"],
      [".jpg", "a compressed photograph"],
      [".mp3", "compressed audio"],
      [".mp4", "video"],
      [".xlsx", "a spreadsheet"],
      [".exe", "a program that runs on Windows"],
      [".zip", "an archive of files packed together"],
      [".html", "a web page"],
    ],
    {
      ask: (ext) => `A file ending in ${ext} usually contains what?`,
      askReverse: (content) => `Which file extension usually means ${content}?`,
      explain: (ext, content) => `Files ending in ${ext} usually hold ${content}.`,
      capitalize: true,
    },
  ),
  groupGen(
    "hardware-software",
    {
      hardware: [
        "a keyboard",
        "the processor (CPU)",
        "RAM",
        "a hard disk",
        "a monitor",
        "a router",
      ],
      software: [
        "a web browser",
        "an operating system",
        "a word processor",
        "an antivirus program",
        "a mobile app",
        "a compiler",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "devices",
    {
      "an input device": ["a keyboard", "a mouse", "a scanner", "a microphone", "a webcam"],
      "an output device": ["a monitor", "a printer", "a speaker", "a projector"],
      "a storage device": [
        "a hard disk drive",
        "a USB flash drive",
        "a solid-state drive",
        "a memory card",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      askNot: (label) => `Which of the following is NOT ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-2 Artificial Intelligence Fundamentals ───────────────────────── */

const aiFacts: FactRow[] = [
  [
    "artificial intelligence",
    "the ability of machines to perform tasks that normally need human intelligence, such as reasoning and learning",
    undefined,
    "field",
  ],
  [
    "machine learning",
    "a branch of AI in which systems learn patterns from data instead of following only hand-written rules",
    undefined,
    "field",
  ],
  [
    "deep learning",
    "machine learning that uses neural networks with many layers",
    undefined,
    "field",
  ],
  [
    "a neural network",
    "a model made of layers of connected nodes, loosely inspired by the brain",
    undefined,
    "field",
  ],
  [
    "natural language processing",
    "AI that understands and produces human language",
    "A chatbot that answers customers' questions in Amharic.",
    "field",
  ],
  [
    "computer vision",
    "AI that interprets images and video",
    "A phone app that spots crop diseases from photos of leaves.",
    "field",
  ],
  [
    "speech recognition",
    "converting spoken words into text",
    "A phone typing out a message as you dictate it.",
    "field",
  ],
  [
    "an expert system",
    "an AI program that uses a knowledge base of rules from human experts to give advice",
    "A program that suggests a likely diagnosis from a patient's symptoms.",
    "field",
  ],
  [
    "robotics",
    "the design and use of machines that sense and act in the physical world",
    undefined,
    "field",
  ],
  [
    "supervised learning",
    "learning from examples that are labelled with the correct answers",
    "Training a model on thousands of emails already marked 'spam' or 'not spam'.",
    "learning",
  ],
  [
    "unsupervised learning",
    "finding patterns or groups in data that has no labels",
    "Grouping customers into segments by their shopping habits.",
    "learning",
  ],
  [
    "reinforcement learning",
    "learning by trial and error, guided by rewards and penalties",
    "A program that learns to play a game by being rewarded each time it wins.",
    "learning",
  ],
  [
    "narrow AI",
    "AI designed to do one specific task",
    "A program that can only play chess.",
    "scope",
  ],
  [
    "general AI",
    "a hypothetical AI able to learn and perform any intellectual task a human can",
    undefined,
    "scope",
  ],
  [
    "artificial superintelligence",
    "hypothetical AI that would be more capable than humans in every field",
    undefined,
    "scope",
  ],
  [
    "the Turing test",
    "a test of whether a machine's conversation can be told apart from a human's",
    undefined,
    "scope",
  ],
  [
    "reactive machines",
    "the most basic type of AI, which responds to the current situation and keeps no memory of the past",
    "IBM's Deep Blue chess computer.",
    "type",
  ],
  [
    "limited memory AI",
    "AI that uses data from the recent past to make its decisions",
    "A self-driving car that keeps track of the speed and position of nearby cars.",
    "type",
  ],
  [
    "theory of mind AI",
    "a type of AI, not yet built, that would understand people's emotions, beliefs and intentions",
    undefined,
    "type",
  ],
  [
    "self-aware AI",
    "a hypothetical type of AI that would have consciousness and a sense of self",
    undefined,
    "type",
  ],
  ["training data", "the examples used to teach a machine learning model", undefined, "data"],
  [
    "test data",
    "examples held back from training and used to measure how well a model works on new data",
    undefined,
    "data",
  ],
  [
    "overfitting",
    "a model learning its training data so closely, noise included, that it does badly on new data",
    undefined,
    "data",
  ],
  [
    "a feature",
    "a measurable property of the data that is used as an input to a model",
    undefined,
    "data",
  ],
  ["a label", "the correct answer attached to a training example", undefined, "data"],
  [
    "classification",
    "predicting which category an input belongs to",
    "Deciding whether a photo shows a cat or a dog.",
    "task",
  ],
  [
    "regression",
    "predicting a continuous number",
    "Estimating the price of a house from its size and location.",
    "task",
  ],
  ["clustering", "grouping similar data points together without using labels", undefined, "task"],
  [
    "algorithmic bias",
    "unfair results from an AI system, often because its training data was unbalanced",
    "A face-recognition system that makes more mistakes on darker-skinned faces.",
  ],
  [
    "generative AI",
    "AI that creates new content such as text, images or music",
    "A tool that writes a poem from a one-line prompt.",
  ],
  [
    "the Dartmouth workshop",
    "the 1956 summer meeting at which artificial intelligence was founded as a field of research",
    undefined,
    "history",
  ],
  [
    "an AI winter",
    "a period when interest in and funding for AI research fell sharply",
    undefined,
    "history",
  ],
  [
    "Deep Blue",
    "the IBM chess computer that beat world champion Garry Kasparov in 1997",
    undefined,
    "history",
  ],
  [
    "Alan Turing",
    "the British mathematician who proposed a test for machine intelligence in 1950",
    undefined,
    "person",
  ],
  [
    "John McCarthy",
    "the computer scientist who coined the term 'artificial intelligence' for the 1956 Dartmouth workshop",
    undefined,
    "person",
  ],
  [
    "Marvin Minsky",
    "a co-founder of the Artificial Intelligence Laboratory at MIT",
    undefined,
    "person",
  ],
  [
    "Geoffrey Hinton",
    "a pioneer of neural networks and deep learning who shared the 2018 Turing Award",
    undefined,
    "person",
  ],
];

const aiGens: Generator[] = [
  gen("confusion-matrix", (r) => {
    const tp = r.int(20, 90);
    const fn = r.int(5, 30);
    const fp = r.int(5, 30);
    const tn = r.int(20, 120);
    const total = tp + fn + fp + tn;
    const accuracy = ((tp + tn) / total) * 100;
    const precision = (tp / (tp + fp)) * 100;
    const recall = (tp / (tp + fn)) * 100;
    const setup = `A spam filter is tested on ${total} emails. It correctly marks ${tp} spam emails as spam and ${tn} normal emails as normal. It wrongly marks ${fp} normal emails as spam and misses ${fn} spam emails.`;
    const [name, value, formula] = r.pick([
      ["accuracy", accuracy, `Accuracy = correct ÷ total = (${tp} + ${tn}) ÷ ${total}`],
      [
        "precision",
        precision,
        `Precision = true positives ÷ everything marked spam = ${tp} ÷ (${tp} + ${fp})`,
      ],
      ["recall", recall, `Recall = true positives ÷ all the real spam = ${tp} ÷ (${tp} + ${fn})`],
    ] as const);
    return numItem({
      q: `${setup} What is its ${name}, to one decimal place?`,
      ans: value,
      format: pct1,
      wrong: [accuracy, precision, recall, (tp / total) * 100, ((tp + fp) / total) * 100],
      why: `${formula} = ${pct1(value)}.`,
    });
  }),
  gen("train-test-split", (r) => {
    const total = r.int(5, 200) * 100;
    const [train, test] = r.pick([
      [80, 20],
      [70, 30],
      [75, 25],
      [90, 10],
    ] as const);
    const askTest = r.next() < 0.5;
    const share = askTest ? test : train;
    const ans = (total * share) / 100;
    return numItem({
      q: `A dataset of ${n(total)} labelled images is split ${train}/${test} into training and test sets. How many images are in the ${askTest ? "test" : "training"} set?`,
      ans,
      wrong: [(total * (askTest ? train : test)) / 100, total, total / 2, (total * share) / 10],
      why: `${share}% of ${n(total)} = ${n(ans)} images.`,
    });
  }),
  groupGen(
    "learning-types",
    {
      "supervised learning": [
        "predicting house prices from past sales whose prices are known",
        "training a spam filter on emails labelled spam or not spam",
        "recognising handwritten digits from labelled images",
        "detecting pneumonia from X-rays already labelled by doctors",
      ],
      "unsupervised learning": [
        "grouping customers by buying habits when no groups are given",
        "finding unusual transactions in unlabelled bank data",
        "discovering topics in a large collection of news articles",
      ],
      "reinforcement learning": [
        "a robot learning to walk by being rewarded for staying upright",
        "a program learning chess by playing millions of games against itself",
        "a delivery drone learning routes by receiving penalties for crashes",
      ],
    },
    {
      ask: (label) => `Which of the following is an example of ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "task-types",
    {
      "a classification task": [
        "deciding whether an email is spam",
        "identifying a plant's species from a photo",
        "predicting whether a loan will be repaid, yes or no",
      ],
      "a regression task": [
        "predicting tomorrow's temperature",
        "estimating the selling price of a house",
        "forecasting next month's sales in birr",
      ],
      "a clustering task": [
        "grouping news articles by topic with no labels given",
        "dividing customers into groups with similar habits",
        "grouping similar songs without any genre labels",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "ai-fields",
    {
      "natural language processing": [
        "translating text from English to Amharic",
        "summarising a long news article",
        "judging whether a product review is positive or negative",
        "a chatbot answering customers' questions in writing",
      ],
      "computer vision": [
        "recognising faces in photos",
        "spotting plant disease in pictures of leaves",
        "reading car number plates from traffic-camera images",
        "counting cattle in drone footage",
      ],
    },
    {
      ask: (label) => `Which of these applications uses ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-3 Internet of Things (IoT) ───────────────────────── */

const iotFacts: FactRow[] = [
  [
    "the Internet of Things (IoT)",
    "a network of physical objects fitted with sensors and software that collect and exchange data over the internet",
  ],
  [
    "a sensor",
    "a device that detects a physical quantity, such as temperature or light, and turns it into a signal",
    undefined,
    "device",
  ],
  [
    "an actuator",
    "a device that carries out a physical action, such as opening a valve, when it receives a signal",
    "A motor that opens an irrigation valve when told to.",
    "device",
  ],
  [
    "a microcontroller",
    "a small computer on a single chip that controls a device",
    "An Arduino board reading a sensor and switching a pump.",
    "device",
  ],
  [
    "an IoT gateway",
    "a device that connects local IoT devices to the internet and translates between their protocols",
    undefined,
    "device",
  ],
  [
    "edge computing",
    "processing data close to where it is produced instead of sending all of it to a distant data centre",
    "A camera that detects movement itself and only uploads the clips that matter.",
    "computing",
  ],
  [
    "a digital twin",
    "a virtual model of a physical object or system that is kept up to date with live data",
    undefined,
    "computing",
  ],
  [
    "telemetry",
    "the automatic measurement and sending of data from distant places",
    undefined,
    "computing",
  ],
  [
    "RFID",
    "radio-frequency identification, which reads data stored on tags using radio waves",
    "Ear tags that let cattle be identified wirelessly as they pass a reader.",
    "link",
  ],
  [
    "NFC",
    "near-field communication, which exchanges data over a few centimetres",
    "Paying by tapping a phone on a card reader.",
    "link",
  ],
  [
    "Bluetooth",
    "a short-range wireless technology for connecting nearby personal devices",
    "Wireless earphones connected to a phone.",
    "link",
  ],
  ["Wi-Fi", "wireless local networking that connects devices to a router", undefined, "link"],
  [
    "LoRaWAN",
    "a low-power, long-range wireless network for IoT devices that send small amounts of data",
    undefined,
    "link",
  ],
  [
    "MQTT",
    "a lightweight publish–subscribe messaging protocol widely used by IoT devices",
    undefined,
    "link",
  ],
  ["an IP address", "a number that identifies a device on a network", undefined, "addressing"],
  [
    "IPv6",
    "the newer internet addressing system with 128-bit addresses, enough for billions of IoT devices",
    undefined,
    "addressing",
  ],
  [
    "the perception layer",
    "the IoT layer of sensors and devices that collect data from the physical world",
    undefined,
    "layer",
  ],
  [
    "the network layer",
    "the IoT layer that carries data from devices to the systems that process it",
    undefined,
    "layer",
  ],
  [
    "the application layer",
    "the IoT layer that delivers services to users, such as a dashboard or an app",
    undefined,
    "layer",
  ],
  [
    "a smart home",
    "a home whose lights, locks or appliances can be monitored and controlled remotely",
    undefined,
    "use",
  ],
  [
    "smart agriculture",
    "using sensors and data to manage farming, such as watering only when the soil is dry",
    undefined,
    "use",
  ],
  [
    "a smart city",
    "a city that uses connected sensors and data to manage services such as traffic and street lighting",
    undefined,
    "use",
  ],
  [
    "wearable technology",
    "electronic devices worn on the body",
    "A fitness band that counts steps and measures heart rate.",
    "use",
  ],
  [
    "the Industrial Internet of Things (IIoT)",
    "connected machines and sensors used in factories and industry",
    undefined,
    "use",
  ],
  ["interoperability", "the ability of devices from different makers to work together"],
];

const iotGens: Generator[] = [
  groupGen(
    "sensor-actuator",
    {
      "a sensor": [
        "a soil-moisture probe",
        "a motion detector",
        "a thermometer chip measuring room temperature",
        "a GPS receiver",
        "the accelerometer in a phone",
        "a smoke sensor",
      ],
      "an actuator": [
        "a motor that opens a gate",
        "a relay that switches on a water pump",
        "a buzzer that sounds an alarm",
        "a valve that releases irrigation water",
        "a servo that turns a camera",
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
    "iot-layers",
    {
      "the perception layer": [
        "a soil-moisture sensor in a field",
        "a camera on a traffic light",
        "an RFID tag on a parcel",
      ],
      "the network layer": [
        "a Wi-Fi router forwarding sensor readings",
        "a LoRaWAN gateway",
        "a 4G connection carrying data to a server",
      ],
      "the application layer": [
        "a dashboard showing live air quality",
        "a phone app that switches home lights on and off",
        "an alert text sent when a freezer warms up",
      ],
    },
    {
      ask: (label) => `Which of these belongs to ${label} of an IoT system?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "wireless",
    [
      ["NFC", "tap-to-pay and access cards, over a few centimetres"],
      ["Bluetooth", "connecting earphones or a smartwatch to a phone, over about 10 metres"],
      ["Wi-Fi", "fast internet access across a home or office"],
      ["LoRaWAN", "sending small sensor readings over several kilometres on very little power"],
      ["cellular 4G/5G", "mobile data across a whole country through operators' towers"],
      ["Zigbee", "low-power mesh networks of home sensors and light switches"],
    ],
    {
      ask: (tech) => `Which use best fits ${tech}?`,
      askReverse: (use) => `Which wireless technology is best suited to ${use}?`,
      explain: (tech, use) => `${cap(tech)} is best suited to ${use}.`,
      capitalize: true,
    },
  ),
  gen("sensor-data", (r) => {
    const interval = r.pick([1, 5, 10, 15, 30, 60, 300, 600]);
    const size = r.pick([4, 8, 16, 20, 32, 50, 100]);
    const readings = 86400 / interval;
    const every =
      interval < 60
        ? `${interval} second${interval === 1 ? "" : "s"}`
        : `${interval / 60} minute${interval === 60 ? "" : "s"}`;
    if (r.next() < 0.5) {
      return numItem({
        q: `A weather sensor takes a reading every ${every}. How many readings does it take in one day?`,
        ans: readings,
        wrong: [1440 / interval, 86400 * interval, 3600 / interval, readings / 2],
        why: `A day has 24 × 60 × 60 = 86,400 seconds, and 86,400 ÷ ${interval} = ${n(readings)} readings.`,
      });
    }
    return numItem({
      q: `A sensor sends a ${size}-byte reading every ${every}. How many bytes does it send in one day?`,
      ans: readings * size,
      unit: "bytes",
      wrong: [readings, readings * size * 8, (1440 / interval) * size, readings * size * 2],
      why: `86,400 ÷ ${interval} = ${n(readings)} readings a day, and ${n(readings)} × ${size} = ${n(readings * size)} bytes.`,
    });
  }),
  gen("battery-life", (r) => {
    const capacity = r.pick([1000, 1200, 2000, 2400, 3000, 5000]);
    const current = r.pick([2, 4, 5, 8, 10, 20, 25, 50]);
    const hours = capacity / current;
    return numItem({
      q: `A ${n(capacity)} mAh battery powers an IoT sensor that draws an average current of ${current} mA. About how many hours will it last?`,
      ans: hours,
      unit: "hours",
      sig: 4,
      wrong: [capacity * current, current / capacity, hours / 24, hours * 2],
      why: `Battery life ≈ capacity ÷ current = ${n(capacity)} mAh ÷ ${current} mA = ${num(hours, 4)} hours.`,
    });
  }),
];

/* ───────────────────────── ch-4 Cloud Computing & Big Data ───────────────────────── */

const cloudFacts: FactRow[] = [
  [
    "cloud computing",
    "delivering computing services such as storage, servers and software over the internet on demand",
  ],
  [
    "Infrastructure as a Service (IaaS)",
    "renting virtual servers, storage and networks from a cloud provider",
    "Renting a virtual machine by the hour to host a website.",
    "model",
  ],
  [
    "Platform as a Service (PaaS)",
    "a ready platform for building and running applications without managing the servers underneath",
    undefined,
    "model",
  ],
  [
    "Software as a Service (SaaS)",
    "complete applications used over the internet, usually in a web browser",
    "Using web-based email.",
    "model",
  ],
  [
    "a public cloud",
    "cloud services offered over the internet to many customers by a provider",
    undefined,
    "deployment",
  ],
  [
    "a private cloud",
    "cloud infrastructure used by a single organisation",
    undefined,
    "deployment",
  ],
  [
    "a hybrid cloud",
    "a mix of public and private cloud, with data and applications moving between them",
    undefined,
    "deployment",
  ],
  [
    "virtualization",
    "running several virtual machines on one physical computer",
    undefined,
    "feature",
  ],
  ["scalability", "the ability to handle more work by adding resources", undefined, "feature"],
  [
    "elasticity",
    "automatically adding or removing resources as demand rises and falls",
    "An online shop gets extra servers during a holiday sale and gives them back afterwards.",
    "feature",
  ],
  [
    "pay-as-you-go pricing",
    "paying only for the computing resources actually used",
    undefined,
    "feature",
  ],
  [
    "multi-tenancy",
    "many customers sharing the same cloud infrastructure while their data stays separate",
    undefined,
    "feature",
  ],
  [
    "a data centre",
    "a building full of servers, storage and network equipment",
    undefined,
    "feature",
  ],
  [
    "clustered computing",
    "pooling the resources of many computers so that they work together as a single system",
    undefined,
    "feature",
  ],
  ["big data", "data sets so large, fast-moving or varied that ordinary tools cannot handle them"],
  [
    "the data value chain",
    "the series of steps that turn raw data into value: acquisition, analysis, curation, storage and usage",
  ],
  [
    "structured data",
    "data organised in a fixed format such as rows and columns",
    "A spreadsheet of students' marks.",
    "data",
  ],
  [
    "unstructured data",
    "data with no predefined format",
    "Photos, voice notes and social media posts.",
    "data",
  ],
  [
    "semi-structured data",
    "data with some organisation, such as tags, but no fixed table format",
    "A JSON file returned by a web service.",
    "data",
  ],
  [
    "metadata",
    "data that describes other data",
    "The date, camera model and location stored with a photo.",
    "data",
  ],
  ["data mining", "discovering useful patterns in large data sets", undefined, "tool"],
  [
    "Hadoop",
    "an open-source framework for storing and processing big data across clusters of computers",
    undefined,
    "tool",
  ],
  [
    "HDFS",
    "the Hadoop Distributed File System, which stores very large files across many machines in a cluster",
    undefined,
    "tool",
  ],
  [
    "MapReduce",
    "a programming model that processes big data in parallel by splitting a job into map and reduce steps",
    undefined,
    "tool",
  ],
  [
    "a data warehouse",
    "a central store of cleaned, structured data used for reporting and analysis",
    undefined,
    "tool",
  ],
  [
    "a data lake",
    "a store that holds large amounts of raw data in its original format",
    undefined,
    "tool",
  ],
  [
    "data visualization",
    "presenting data as charts, maps or graphs to reveal patterns",
    undefined,
    "tool",
  ],
];

const cloudGens: Generator[] = [
  groupGen(
    "service-models",
    {
      "Software as a Service (SaaS)": [
        "web-based email",
        "an online word processor used in a browser",
        "a cloud accounting app for small businesses",
      ],
      "Platform as a Service (PaaS)": [
        "a platform where developers upload code without managing servers",
        "an app-hosting service that handles scaling automatically",
        "a managed environment for building and testing web apps",
      ],
      "Infrastructure as a Service (IaaS)": [
        "renting a virtual machine and installing your own operating system",
        "renting raw cloud storage and virtual networks",
        "renting servers by the hour to run your own software stack",
      ],
    },
    {
      ask: (label) => `Which of the following is an example of ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "data-kinds",
    {
      "structured data": [
        "a table of bank transactions",
        "a spreadsheet of exam marks",
        "a database of customer names and phone numbers",
      ],
      "unstructured data": [
        "video from a security camera",
        "recorded voice notes",
        "photos posted online",
        "scanned handwritten letters",
      ],
      "semi-structured data": [
        "a JSON file from a web service",
        "an XML document",
        "email messages with their headers",
      ],
    },
    {
      ask: (label) => `Which of the following is an example of ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "big-data-vs",
    [
      ["volume", "the sheer amount of data being generated and stored"],
      ["velocity", "the speed at which data arrives and must be processed"],
      ["variety", "the many different types and formats of data"],
      ["veracity", "how accurate and trustworthy the data is"],
      ["value", "the useful insight that can be gained from the data"],
    ],
    {
      ask: (v) => `Among the "Vs" of big data, what does ${v} refer to?`,
      askReverse: (meaning) => `Which of the "Vs" of big data refers to ${meaning}?`,
      explain: (v, meaning) => `In big data, ${v} refers to ${meaning}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "value-chain",
    [
      ["data acquisition", "gathering, filtering and cleaning data before it is stored"],
      ["data analysis", "exploring and modelling raw data so that it can support decisions"],
      [
        "data curation",
        "actively managing data over its life so that it stays accurate and usable",
      ],
      ["data storage", "keeping data in a way that allows fast, reliable and scalable access"],
      ["data usage", "using the data in real activities, such as business decisions"],
    ],
    {
      ask: (stage) => `In the data value chain, what happens during ${stage}?`,
      askReverse: (activity) => `Which stage of the data value chain involves ${activity}?`,
      explain: (stage, activity) => `${cap(stage)} means ${activity}.`,
      capitalize: true,
    },
  ),
  gen("cloud-cost", (r) => {
    const rate = r.pick([2, 3, 4.5, 6, 8, 12]);
    const days = r.pick([7, 10, 15, 30]);
    const hours = 24 * days;
    return numItem({
      q: `A cloud virtual machine costs ${num(rate)} birr per hour. How much does it cost to run it all day, every day, for ${days} days?`,
      ans: rate * hours,
      unit: "birr",
      wrong: [rate * days, rate * 24, rate * hours * 2, rate * days * 60],
      why: `${days} days × 24 hours = ${hours} hours, and ${hours} × ${num(rate)} = ${n(rate * hours)} birr.`,
    });
  }),
  gen("uptime", (r) => {
    const uptime = r.pick([99, 99.5, 99.9, 99.95, 99.99]);
    const [period, days] = r.pick([
      ["a 30-day month", 30],
      ["a 7-day week", 7],
      ["a 365-day year", 365],
    ] as const);
    const total = days * 24 * 60;
    const minutes = ((100 - uptime) / 100) * total;
    return numItem({
      q: `A cloud provider promises ${num(uptime, 4)}% uptime. About how many minutes of downtime does that allow in ${period}?`,
      ans: minutes,
      unit: "minutes",
      sig: 4,
      wrong: [minutes * 60, minutes / 60, minutes * 10, minutes / 10],
      why: `${cap(period)} has ${days} × 24 × 60 = ${n(total)} minutes, and ${num(100 - uptime, 4)}% of ${n(total)} = ${num(minutes, 4)} minutes.`,
    });
  }),
  gen("data-growth", (r) => {
    const start = r.pick([5, 10, 20, 40, 50, 80]);
    const years = r.int(2, 5);
    const end = start * 2 ** years;
    return numItem({
      q: `A company stores ${start} TB of data, and the amount doubles every year. How much will it store after ${years} years?`,
      ans: end,
      unit: "TB",
      wrong: [
        start * 2 * years,
        start + 2 * years,
        start * 2 ** (years - 1),
        start * years * years,
      ],
      why: `Doubling ${years} times multiplies by 2${sup(years)} = ${2 ** years}, and ${start} × ${2 ** years} = ${n(end)} TB.`,
    });
  }),
];

/* ───────────────────────── ch-5 Cybersecurity Essentials ───────────────────────── */

const securityFacts: FactRow[] = [
  [
    "cybersecurity",
    "protecting computers, networks and data from attack, damage or unauthorised access",
  ],
  [
    "the CIA triad",
    "confidentiality, integrity and availability, the three core goals of information security",
    undefined,
    "goal",
  ],
  [
    "confidentiality",
    "making sure information is seen only by the people allowed to see it",
    undefined,
    "goal",
  ],
  [
    "integrity",
    "making sure data is accurate and has not been changed without permission",
    undefined,
    "goal",
  ],
  [
    "availability",
    "making sure systems and data can be reached when authorised users need them",
    undefined,
    "goal",
  ],
  ["malware", "software designed to harm or exploit a computer system", undefined, "malware"],
  [
    "a computer virus",
    "malware that attaches itself to a file or program and spreads when that file is run",
    undefined,
    "malware",
  ],
  [
    "a worm",
    "malware that copies itself across networks without needing a host file or any user action",
    undefined,
    "malware",
  ],
  [
    "a Trojan horse",
    "malware disguised as a useful or harmless program",
    "A 'free game' download that secretly lets an attacker control the computer.",
    "malware",
  ],
  [
    "ransomware",
    "malware that encrypts a victim's files and demands payment to unlock them",
    undefined,
    "malware",
  ],
  ["spyware", "malware that secretly collects information about a user", undefined, "malware"],
  [
    "a keylogger",
    "software or hardware that secretly records the keys a user presses",
    undefined,
    "malware",
  ],
  [
    "phishing",
    "tricking people into revealing information or clicking harmful links with fake messages",
    "An email pretending to be from your bank asks you to 'confirm' your PIN on a website.",
    "attack",
  ],
  [
    "social engineering",
    "manipulating people, rather than machines, into breaking security",
    "A caller pretends to be from the IT department and asks for your password.",
    "attack",
  ],
  [
    "a denial-of-service attack",
    "flooding a system with traffic so that genuine users cannot reach it",
    undefined,
    "attack",
  ],
  ["a botnet", "a network of infected computers controlled by an attacker", undefined, "attack"],
  [
    "a brute-force attack",
    "trying every possible password until the right one is found",
    undefined,
    "attack",
  ],
  [
    "a firewall",
    "a system that monitors and filters network traffic according to security rules",
    undefined,
    "defence",
  ],
  [
    "encryption",
    "scrambling data so that only someone with the right key can read it",
    undefined,
    "defence",
  ],
  [
    "symmetric encryption",
    "encryption that uses the same key to encrypt and to decrypt",
    undefined,
    "defence",
  ],
  [
    "public-key encryption",
    "encryption that uses a public key to encrypt and a matching private key to decrypt",
    undefined,
    "defence",
  ],
  [
    "hashing",
    "turning data into a fixed-length value that cannot be reversed, used to store passwords safely",
    undefined,
    "defence",
  ],
  [
    "two-factor authentication",
    "logging in with two different kinds of proof, such as a password and a code sent to your phone",
    undefined,
    "defence",
  ],
  ["a patch", "a software update that fixes a security weakness", undefined, "defence"],
  [
    "a VPN",
    "a virtual private network, which sends traffic through an encrypted tunnel over the internet",
    undefined,
    "defence",
  ],
  [
    "HTTPS",
    "the secure version of HTTP, which encrypts data sent between a browser and a website",
    undefined,
    "defence",
  ],
  ["a vulnerability", "a weakness that an attacker could exploit", undefined, "risk"],
  [
    "a zero-day vulnerability",
    "a flaw unknown to the software maker, so no fix exists yet",
    undefined,
    "risk",
  ],
  [
    "the principle of least privilege",
    "giving each user only the access they need to do their job",
    undefined,
    "risk",
  ],
];

const CHARSETS = [
  ["digits only (0–9)", 10],
  ["lowercase letters only", 26],
  ["upper- and lowercase letters", 52],
  ["upper- and lowercase letters and digits", 62],
] as const;

/** Words for Caesar-cipher questions, grouped by length so that wrong answers are the same length. */
const CAESAR_WORDS: readonly (readonly string[])[] = [
  ["TEFF", "DATA", "SAFE", "CODE", "LOCK", "KEYS", "BYTE", "FILE", "LINK", "HASH", "USER"],
  ["HELLO", "ADDIS", "LOGIN", "CLOUD", "ROBOT", "VIRUS", "EMAIL", "MOUSE", "PIXEL", "TOKEN"],
  [
    "SECRET",
    "ROUTER",
    "BINARY",
    "SERVER",
    "BACKUP",
    "ATTACK",
    "CIPHER",
    "LAPTOP",
    "SCREEN",
    "SIGNAL",
  ],
];

function caesar(word: string, shift: number): string {
  return [...word]
    .map((ch) => String.fromCharCode(((ch.charCodeAt(0) - 65 + shift + 26 * 4) % 26) + 65))
    .join("");
}

const WEAK_PASSWORDS = [
  "password1",
  "123456",
  "abebe1990",
  "qwerty",
  "addis2024",
  "iloveyou",
  "11111111",
  "selam123",
  "letmein",
  "admin123",
  "football",
  "tsehay2000",
];
const PASSWORD_CHARS = [
  "ABCDEFGHJKLMNPQRSTUVWXYZ",
  "abcdefghijkmnopqrstuvwxyz",
  "23456789",
  "!#$%&*?@",
];

function strongPassword(r: Rng, length: number): string {
  const pickFrom = (chars: string) => chars[r.int(0, chars.length - 1)];
  const out = PASSWORD_CHARS.map(pickFrom);
  while (out.length < length) out.push(pickFrom(r.pick(PASSWORD_CHARS)));
  return r.shuffle(out).join("");
}

const securityGens: Generator[] = [
  gen("password-space", (r) => {
    const [set, size] = r.pick(CHARSETS);
    const length = r.int(4, 8);
    const total = size ** length;
    if (r.next() < 0.7) {
      const q = `A password is exactly ${length} characters long and uses ${set}, with repeats allowed. How many different passwords are possible?`;
      const why = `Each of the ${length} positions can be any of the ${size} characters, so the count is ${size} multiplied by itself ${length} times: ${size}${sup(length)}${total < 1e9 ? ` = ${n(total)}` : ""}.`;
      if (total < 1e9) {
        return numItem({
          q,
          ans: total,
          wrong: [
            size * length,
            size ** (length - 1),
            size ** (length + 1),
            length ** size,
            2 * total,
          ].filter((x) => x < 1e9),
          why,
        });
      }
      return textItem(
        q,
        `${size}${sup(length)}`,
        [
          `${length}${sup(size)}`,
          `${size} × ${length}`,
          `${size}${sup(length - 1)}`,
          `${size}${sup(length + 1)}`,
        ],
        why,
      );
    }
    const pin = r.int(4, 6);
    const rate = r.pick([10, 100, 1000]);
    const seconds = 10 ** pin / rate;
    return numItem({
      q: `An attacker can try ${n(rate)} guesses per second. In the worst case, how long would it take to try every possible ${pin}-digit PIN?`,
      ans: seconds,
      unit: "seconds",
      wrong: [10 ** pin, 10 ** pin / (rate * 60), pin * rate, 10 ** (pin - 1) / rate],
      why: `There are 10${sup(pin)} = ${n(10 ** pin)} possible PINs, and ${n(10 ** pin)} ÷ ${n(rate)} = ${n(seconds)} seconds.`,
    });
  }),
  gen("strongest-password", (r) => {
    const length = r.int(12, 16);
    const strong = strongPassword(r, length);
    const weak = r.sample(WEAK_PASSWORDS, 3);
    return {
      ...textItem(
        "Which of these passwords is the strongest?",
        strong,
        weak,
        `${strong} is long (${length} characters) and mixes capital letters, small letters, digits and symbols, with no words, names or dates. The others (${listJoin(weak)}) are short or common, or built from words, names and dates, which attackers try first.`,
      ),
      // New random passwords do not make a new question: the judgement is always the same.
      concept: `strongest-password:${length}`,
    };
  }),
  gen("caesar", (r) => {
    const words = r.pick(CAESAR_WORDS);
    const word = r.pick(words);
    const shift = r.int(1, 5);
    const coded = caesar(word, shift);
    const places = `${shift} place${shift === 1 ? "" : "s"}`;
    if (r.next() < 0.5) {
      return textItem(
        `Using a Caesar cipher that shifts each letter ${places} forward in the alphabet, how is "${word}" encrypted?`,
        coded,
        [
          caesar(word, -shift),
          caesar(word, shift + 1),
          caesar(word, shift + 2),
          caesar(word, shift + 3),
        ],
        `Move each letter ${places} forward, wrapping from Z back to A: ${word} becomes ${coded}.`,
      );
    }
    return textItem(
      `A message was encrypted with a Caesar cipher that shifts each letter ${places} forward. What does "${coded}" decrypt to?`,
      word,
      r.sample(
        words.filter((w) => w !== word),
        3,
      ),
      `Decrypt by moving each letter ${places} back: ${coded} becomes ${word}.`,
    );
  }),
  pairGen(
    "malware-scenarios",
    [
      ["it spreads when someone opens an infected program that was shared with them", "a virus"],
      ["it spreads by itself from computer to computer across a network", "a worm"],
      [
        "a 'free game' download secretly gives an attacker access to the computer",
        "a Trojan horse",
      ],
      ["it encrypts all the files on a laptop and demands payment for the key", "ransomware"],
      [
        "it secretly records which websites a user visits and sends the list to someone else",
        "spyware",
      ],
      ["it records every key pressed, capturing passwords as they are typed", "a keylogger"],
    ],
    {
      ask: (behaviour) => `What type of malware is described here: ${behaviour}?`,
      explain: (behaviour, type) => `${cap(type)}: ${behaviour}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "defences",
    [
      ["phishing emails", "training users to check senders and links before clicking"],
      ["losing files to ransomware", "keeping regular backups stored offline"],
      [
        "a flood of traffic in a denial-of-service attack",
        "traffic filtering and extra network capacity",
      ],
      [
        "attackers exploiting a known flaw in old software",
        "installing security updates (patches) promptly",
      ],
      ["someone logging in with a stolen password", "two-factor authentication"],
      ["an eavesdropper reading data sent over public Wi-Fi", "encryption, such as HTTPS or a VPN"],
      ["unwanted connections from the internet reaching office computers", "a firewall"],
    ],
    {
      ask: (threat) => `Which measure best protects against ${threat}?`,
      explain: (threat, defence) => `The best protection against ${threat} is ${defence}.`,
      capitalize: true,
    },
  ),
  groupGen(
    "cia",
    {
      confidentiality: [
        "a stranger reads a patient's medical records",
        "a laptop holding unencrypted customer data is stolen",
        "an employee shares colleagues' salaries without permission",
      ],
      integrity: [
        "a hacker changes students' marks in a school database",
        "a virus corrupts a company's accounting files",
        "an attacker alters the amount in a money transfer",
      ],
      availability: [
        "a bank's website is knocked offline by a flood of traffic",
        "a power cut takes the only server down for a day",
        "a hospital's booking system crashes and nobody can use it",
      ],
    },
    {
      ask: (label) => `Which of these incidents is mainly a breach of ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-6 Ethics in Technology ───────────────────────── */

const ethicsFacts: FactRow[] = [
  ["ethics", "the study of what is morally right and wrong", undefined, "basic"],
  [
    "technology ethics",
    "the moral principles that guide how people design and use technology",
    undefined,
    "basic",
  ],
  [
    "a code of ethics",
    "a written set of principles that guides the conduct of members of a profession or organisation",
    undefined,
    "basic",
  ],
  ["privacy", "a person's right to control information about themselves", undefined, "value"],
  [
    "informed consent",
    "agreeing to something after being told clearly what it involves",
    "An app explains exactly what data it collects before asking you to agree.",
    "value",
  ],
  [
    "transparency",
    "being open about how a system works and how it makes decisions",
    undefined,
    "value",
  ],
  [
    "accountability",
    "being answerable for the results of a system or decision",
    undefined,
    "value",
  ],
  [
    "surveillance",
    "monitoring people's activities, for example with cameras or data collection",
    undefined,
    "value",
  ],
  [
    "whistleblowing",
    "reporting wrongdoing inside an organisation to people who can act on it",
    undefined,
    "value",
  ],
  ["netiquette", "polite and respectful behaviour online", undefined, "value"],
  [
    "intellectual property",
    "creations of the mind, such as inventions, writing and designs, that the law protects",
    undefined,
    "ip",
  ],
  [
    "copyright",
    "the legal right of a creator to control the copying of an original work",
    "A novelist's right to stop others printing their book without permission.",
    "ip",
  ],
  ["a patent", "a legal right that protects an invention for a limited time", undefined, "ip"],
  ["a trademark", "a protected name, logo or symbol that identifies a brand", undefined, "ip"],
  [
    "open-source software",
    "software whose source code anyone may use, study, change and share",
    "Linux and the Firefox browser.",
    "ip",
  ],
  [
    "plagiarism",
    "presenting someone else's work or ideas as your own",
    "Copying paragraphs from a website into an assignment without citing them.",
    "misuse",
  ],
  [
    "software piracy",
    "copying or distributing software without permission",
    "Selling cracked copies of paid software in a market.",
    "misuse",
  ],
  [
    "cyberbullying",
    "using digital technology to harass, threaten or humiliate someone",
    "Posting repeated insulting messages about a classmate online.",
    "misuse",
  ],
  [
    "misinformation",
    "false or inaccurate information that is spread without the intention to deceive",
    undefined,
    "information",
  ],
  [
    "disinformation",
    "false information that is spread deliberately to deceive",
    undefined,
    "information",
  ],
  [
    "a deepfake",
    "a fake video, image or audio clip made with AI to look or sound real",
    "A video that shows a politician saying words they never said.",
    "information",
  ],
  [
    "hate speech",
    "speech that attacks people because of who they are, such as their ethnicity or religion",
    undefined,
    "information",
  ],
  [
    "a digital footprint",
    "the trail of data a person leaves behind when using the internet",
    undefined,
    "information",
  ],
  [
    "utilitarianism",
    "the ethical view that the right action is the one that produces the greatest good for the greatest number",
    undefined,
    "theory",
  ],
  [
    "deontology",
    "the ethical view that some actions are right or wrong in themselves, whatever their consequences",
    undefined,
    "theory",
  ],
  [
    "virtue ethics",
    "the ethical view that focuses on developing good character traits such as honesty and courage",
    undefined,
    "theory",
  ],
  [
    "e-waste",
    "discarded electronic devices, which can release toxic substances if they are handled badly",
    undefined,
    "environment",
  ],
  [
    "green computing",
    "designing and using technology in ways that reduce energy use and environmental harm",
    undefined,
    "environment",
  ],
];

/** Cases that each show one issue; none repeats a situation from the "ethics-scenarios" pairs. */
const ETHICS_CASES: Readonly<Record<string, readonly string[]>> = {
  "a breach of privacy": [
    "A fitness app sells its users' health data to advertisers without asking them.",
    "A website publishes a student's home address and phone number without her permission.",
    "A shop's loyalty app quietly reads customers' contact lists.",
  ],
  plagiarism: [
    "A student hands in an essay written by a classmate under his own name.",
    "A researcher copies figures from another paper into her report without saying where they came from.",
    "A blogger republishes a journalist's article word for word under her own byline.",
  ],
  "algorithmic bias": [
    "A face-recognition system makes far more mistakes with darker-skinned faces because it was trained mostly on lighter-skinned faces.",
    "A loan-scoring model gives lower scores to applicants from certain neighbourhoods because its past data reflected old discrimination.",
    "A speech-recognition app understands some accents much worse than others because its training recordings came mostly from one group of speakers.",
  ],
  cyberbullying: [
    "Classmates set up a group chat to share edited, embarrassing photos of one student.",
    "A student receives anonymous threatening messages on social media every night.",
  ],
  "software piracy": [
    "A computer shop installs unlicensed copies of a paid office suite on every machine it sells.",
    "A user downloads a paid game from a site that has removed its licence check.",
  ],
  disinformation: [
    "A group deliberately makes up news stories before an election to turn voters against a candidate.",
    "A company knowingly posts false reviews of a rival's product to damage its sales.",
  ],
  misinformation: [
    "A grandmother forwards a false health tip to her family because she believes it is true.",
    "A student shares an old photo, thinking it shows yesterday's flood, without checking where it came from.",
  ],
  "the digital divide": [
    "Students in a rural area cannot join online classes because they have no internet connection or device.",
    "Older people who never learned to use smartphones cannot use a bank's new app-only service.",
  ],
  "harmful e-waste handling": [
    "Workers burn cables from old computers in the open to recover the copper, breathing in toxic smoke.",
    "Broken phones and batteries are thrown into a river beside a town.",
  ],
};

const ETHICS_MEANINGS: Readonly<Record<string, string>> = {
  "a breach of privacy":
    "personal information is collected, used or shared without the person's knowledge or consent",
  plagiarism: "someone else's work or ideas are presented as one's own",
  "algorithmic bias":
    "an automated system gives systematically worse results for some groups, often because of unbalanced or biased data",
  cyberbullying: "digital technology is used to harass, threaten or humiliate someone",
  "software piracy": "software is copied or distributed without permission",
  disinformation: "false information is spread deliberately to deceive",
  misinformation: "false information is spread by someone who believes it is true",
  "the digital divide":
    "some people lack the access to, or the skills for, digital technology that others have",
  "harmful e-waste handling":
    "discarded electronics are handled in ways that release toxic substances into people and the environment",
};

const ethicsGens: Generator[] = [
  groupGen(
    "ip-types",
    {
      copyright: [
        "a novel",
        "a recorded song",
        "the source code of a computer program",
        "a photograph",
      ],
      "a patent": [
        "a new design of water filter",
        "a new method of preserving food",
        "a new type of solar cell",
      ],
      "a trademark": [
        "a company's logo",
        "the brand name printed on a coffee package",
        "a football club's badge",
      ],
    },
    {
      ask: (label) => `Which of these is usually protected by ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "ethical-theories",
    {
      utilitarianism: [
        "choosing the policy that helps the most people overall",
        "accepting a small harm if it prevents a much bigger one",
      ],
      deontology: [
        "refusing to lie even when a lie would lead to a better result",
        "keeping a promise simply because promises must be kept",
      ],
      "virtue ethics": [
        "asking what an honest and caring person would do",
        "building habits such as fairness, courage and patience",
      ],
    },
    {
      ask: (label) => `Which way of reasoning reflects ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "ethics-scenarios",
    [
      [
        "an app collects users' locations without telling them",
        "a breach of privacy and informed consent",
      ],
      ["a student copies paragraphs from a website without citing them", "plagiarism"],
      [
        "a hiring algorithm rejects most women because past hires were mostly men",
        "algorithmic bias",
      ],
      ["someone keeps posting insulting messages about a classmate", "cyberbullying"],
      ["a trader sells cracked copies of paid software", "software piracy"],
      ["a made-up video shows a leader saying words they never said", "a deepfake"],
      ["old phones are dumped and burned in an open field", "harmful e-waste disposal"],
    ],
    {
      ask: (situation) => `Which ethical issue does this situation raise: ${situation}?`,
      explain: (situation, issue) => `${cap(situation)}: this is ${issue}.`,
      capitalize: true,
    },
  ),
  labelGen("ethics-cases", ETHICS_CASES, {
    ask: (case_) => `Which ethical issue does this case show? ${case_}`,
    explain: (_case, label) => `This is ${label}`,
    define: (label) => ETHICS_MEANINGS[label],
    capitalize: true,
  }),
  gen("lab-energy", (r) => {
    const pcs = r.int(4, 12) * 5;
    const watts = r.pick([60, 80, 100, 120, 150]);
    const hours = r.int(8, 14);
    const days = r.pick([20, 22, 24, 26]);
    const kwh = (pcs * watts * hours * days) / 1000;
    const setting = `A computer lab has ${pcs} desktop computers that each draw ${watts} W when left on. They are left running for ${hours} hours every night for ${days} nights a month.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${setting} How much energy is wasted each month?`,
        ans: kwh,
        unit: "kWh",
        format: exact,
        wrong: [kwh * 1000, (pcs * watts * hours) / 1000, kwh / days, kwh * 24],
        why: `Energy = number × power × time = ${pcs} × ${watts} W × ${hours} h × ${days} = ${n(pcs * watts * hours * days)} Wh = ${exact(kwh)} kWh (÷ 1,000). Shutting the computers down is the simplest green-computing step.`,
      });
    }
    const tariff = r.pick([0.5, 1, 1.5, 2, 2.5]);
    const cost = kwh * tariff;
    return numItem({
      q: `${setting} If electricity costs a hypothetical ${exact(tariff)} birr per kWh, how much does the waste cost each month?`,
      ans: cost,
      unit: "birr",
      format: exact,
      wrong: [cost * 1000, kwh, (pcs * watts * hours * tariff) / 1000, cost / days],
      why: `Energy = ${pcs} × ${watts} W × ${hours} h × ${days} ÷ 1,000 = ${exact(kwh)} kWh, and ${exact(kwh)} kWh × ${exact(tariff)} birr = ${exact(cost)} birr.`,
    });
  }),
  gen("similarity-check", (r) => {
    const words = r.int(4, 20) * 500;
    const share = r.pick([12, 16, 20, 24, 28, 32, 36, 40]);
    const matched = (words * share) / 100;
    const limit = r.pick([10, 15, 20].filter((x) => x < share));
    const setting = `A plagiarism checker finds that ${n(matched)} words of a ${n(words)}-word assignment match other sources without citation.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${setting} What percentage of the assignment matches?`,
        ans: share,
        format: (x) => `${fixed(x, 1)}%`,
        wrong: [100 - share, (100 * matched) / (words - matched), share / 10, share * 2],
        why: `${n(matched)} ÷ ${n(words)} × 100 = ${share}%.`,
      });
    }
    const allowed = (words * limit) / 100;
    return numItem({
      q: `${setting} The department accepts at most ${limit}% uncited matching text. How many of the matching words must be rewritten in the student's own words or properly cited?`,
      ans: matched - allowed,
      format: n,
      wrong: [allowed, matched, share - limit, matched - limit],
      why: `Allowed = ${limit}% of ${n(words)} = ${n(allowed)} words, so ${n(matched)} − ${n(allowed)} = ${n(matched - allowed)} words must be fixed.`,
    });
  }),
  gen("error-rate-gap", (r) => {
    const testedA = r.int(8, 40) * 100;
    const rateA = r.pick([0.5, 1, 1.5, 2, 2.5]);
    const factor = r.int(2, 8);
    const rateB = rateA * factor;
    const testedB = r.int(2, 10) * 100;
    const errorsA = (testedA * rateA) / 100;
    const errorsB = (testedB * rateB) / 100;
    if (!Number.isInteger(errorsA) || !Number.isInteger(errorsB)) return null;
    const setting = `A face-recognition system is tested on ${n(testedA)} faces from group A and makes ${errorsA} errors, and on ${n(testedB)} faces from group B and makes ${errorsB} errors.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${setting} What is the error rate for group B?`,
        ans: rateB,
        format: (x) => `${fixed(x, 2)}%`,
        wrong: [
          rateA,
          (100 * errorsB) / (testedA + testedB),
          (100 * errorsB) / testedA,
          rateB * 10,
        ],
        why: `Error rate = errors ÷ faces tested × 100 = ${errorsB} ÷ ${n(testedB)} × 100 = ${exact(rateB)}%.`,
      });
    }
    return numItem({
      q: `${setting} How many times higher is the error rate for group B than for group A?`,
      ans: factor,
      format: (x) => `${fixed(x, 2)} times`,
      wrong: [errorsB / errorsA, testedA / testedB, factor + 1, factor * 2],
      why: `Group A: ${errorsA} ÷ ${n(testedA)} = ${exact(rateA)}%. Group B: ${errorsB} ÷ ${n(testedB)} = ${exact(rateB)}%. ${exact(rateB)} ÷ ${exact(rateA)} = ${factor}. Comparing raw error counts would mislead, because the groups were not tested equally; a gap like this is a sign of algorithmic bias, often from unbalanced training data.`,
    });
  }),
];

const spec: CourseSpec = {
  "ch-1": { facts: digitalFacts, gens: digitalGens, genShare: 0.6 },
  "ch-2": { facts: aiFacts, gens: aiGens, genShare: 0.4 },
  "ch-3": { facts: iotFacts, gens: iotGens, genShare: 0.45 },
  "ch-4": { facts: cloudFacts, gens: cloudGens, genShare: 0.5 },
  "ch-5": { facts: securityFacts, gens: securityGens, genShare: 0.55 },
  "ch-6": { facts: ethicsFacts, gens: ethicsGens, genShare: 0.35 },
};

export default spec;
