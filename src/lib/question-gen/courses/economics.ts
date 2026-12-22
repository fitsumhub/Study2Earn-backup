/**
 * Introduction to Economics — scarcity and choice, supply and demand, market structures,
 * macroeconomic indicators, fiscal and monetary policy, and development economics.
 *
 * Every number in a calculation is invented for the question ("a farm", "Country A",
 * "suppose a country taxes…"); no question presents made-up figures as real statistics for
 * Ethiopia or any other country. Tax rates and brackets are hypothetical for the same reason.
 */

import { cap, fixed, listJoin, num, sup } from "../format";
import { definer, gen, groupGen, labelGen, numItem, textItem } from "../helpers";
import type { Rng } from "../rng";
import type { CourseSpec, FactRow, Generator, GenItem } from "../types";

const n = (x: number) => num(x);
const f1 = (x: number) => fixed(x, 1);
const f2 = (x: number) => fixed(x, 2);
const pct1 = (x: number) => `${fixed(x, 1)}%`;
const birr = (x: number) => `${n(x)} birr`;
const birr2 = (x: number) => `${fixed(x, 2)} birr`;
const billion = (x: number) => `${fixed(x, 1)} billion birr`;
const plural = (x: number, one: string, many: string) => `${n(x)} ${x === 1 ? one : many}`;
const sum = (values: readonly number[]) => values.reduce((s, v) => s + v, 0);
const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th", "6th"];

/** "=" when `x` shows exactly with `decimals` decimals, otherwise "≈". */
function eq(x: number, decimals: number): string {
  const scaled = x * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-9 ? "=" : "≈";
}

/* ───────────────────────── ch-1 Scarcity & Choice ───────────────────────── */

const scarcityFacts: FactRow[] = [
  [
    "scarcity",
    "the condition in which people's wants are greater than the resources available to satisfy them",
    undefined,
    "basic",
  ],
  [
    "opportunity cost",
    "the value of the next-best alternative given up when a choice is made",
    undefined,
    "basic",
  ],
  [
    "a trade-off",
    "a situation in which getting more of one thing means accepting less of another",
    undefined,
    "basic",
  ],
  [
    "marginal analysis",
    "comparing the extra benefit and the extra cost of a small change in an activity",
    undefined,
    "basic",
  ],
  [
    "an incentive",
    "a reward or penalty that motivates people to behave in a certain way",
    undefined,
    "basic",
  ],
  [
    "ceteris paribus",
    "the assumption that all other relevant factors are held constant",
    undefined,
    "basic",
  ],
  [
    "a sunk cost",
    "a cost that has already been paid and cannot be recovered, whatever is decided next",
    undefined,
    "basic",
  ],
  [
    "microeconomics",
    "the study of how individual households, firms and markets make decisions",
    undefined,
    "branch",
  ],
  [
    "macroeconomics",
    "the study of the economy as a whole, including total output, inflation and unemployment",
    undefined,
    "branch",
  ],
  [
    "positive economics",
    "economic statements about what is, which can be tested against evidence",
    undefined,
    "branch",
  ],
  [
    "normative economics",
    "economic statements about what ought to be, which rest on value judgements",
    undefined,
    "branch",
  ],
  [
    "land",
    "natural resources such as soil, minerals, forests and water, whose reward is rent",
    undefined,
    "factor",
  ],
  [
    "labour",
    "the physical and mental effort people put into production, whose reward is wages",
    undefined,
    "factor",
  ],
  [
    "capital",
    "man-made goods such as machines, tools and buildings used to produce other goods, whose reward is interest",
    undefined,
    "factor",
  ],
  [
    "entrepreneurship",
    "the ability to organise the other factors, innovate and bear business risk, whose reward is profit",
    undefined,
    "factor",
  ],
  [
    "a market economy",
    "an economic system in which private owners and market prices decide what, how and for whom to produce",
    undefined,
    "system",
  ],
  [
    "a command economy",
    "an economic system in which a central planning authority decides what, how and for whom to produce",
    undefined,
    "system",
  ],
  [
    "a traditional economy",
    "an economic system in which custom and inherited roles decide what, how and for whom to produce",
    undefined,
    "system",
  ],
  [
    "a mixed economy",
    "an economic system that combines private markets with government regulation and public services",
    undefined,
    "system",
  ],
  [
    "the production possibility frontier",
    "a curve showing the largest combinations of two goods an economy can produce with its resources and technology",
    undefined,
    "ppf",
  ],
  [
    "a point inside the frontier",
    "a combination of outputs at which some resources are unemployed or used inefficiently",
    undefined,
    "ppf",
  ],
  [
    "a point outside the frontier",
    "a combination of outputs that cannot be produced with the current resources and technology",
    undefined,
    "ppf",
  ],
  [
    "the law of increasing opportunity cost",
    "the idea that producing more of one good costs ever larger amounts of the other, because resources are not equally suited to both",
    undefined,
    "ppf",
  ],
  [
    "an outward shift of the frontier",
    "the result of economic growth, such as more resources or better technology",
    undefined,
    "ppf",
  ],
  [
    "absolute advantage",
    "the ability to produce more of a good than another producer with the same resources",
    undefined,
    "trade",
  ],
  [
    "comparative advantage",
    "the ability to produce a good at a lower opportunity cost than another producer",
    undefined,
    "trade",
  ],
  [
    "specialisation",
    "concentrating on producing the goods for which one has a comparative advantage",
    undefined,
    "trade",
  ],
  [
    "the division of labour",
    "splitting a production process into separate tasks, each done by different workers",
    undefined,
    "trade",
  ],
];

const scarcityDef = definer(scarcityFacts);

const CROP_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["maize", "coffee"],
  ["wheat", "sesame"],
  ["teff", "sorghum"],
  ["barley", "cotton"],
];

function ppfLineQuestion(r: Rng): GenItem | null {
  const [a, b] = r.shuffle(r.pick(CROP_PAIRS));
  const bMax = r.pick([10, 20, 25, 40, 50]);
  const aMax = r.int(2, 30) * 10;
  if (aMax === bMax) return null;
  const cost = aMax / bMax;
  return numItem({
    q: `Using all its land and labour, a farm can grow either ${aMax} tonnes of ${a} or ${bMax} tonnes of ${b}, and its production possibility frontier is a straight line. What is the opportunity cost of growing one more tonne of ${b}?`,
    ans: cost,
    format: (x) => `${f2(x)} tonnes of ${a}`,
    wrong: [bMax / aMax, aMax, cost + 1, cost * 2],
    why: `Moving all resources to ${b} gives up ${aMax} tonnes of ${a} to gain ${bMax} tonnes of ${b}, so each tonne of ${b} costs ${aMax} ÷ ${bMax} ${eq(cost, 2)} ${f2(cost)} tonnes of ${a}.`,
  });
}

/** [plural, singular, the other good, counted in tonnes] */
const PPF_GOODS: ReadonlyArray<readonly [string, string, string]> = [
  ["machines", "machine", "food"],
  ["tractors", "tractor", "maize"],
  ["houses", "house", "coffee"],
  ["buses", "bus", "wheat"],
];

function ppfTableQuestion(r: Rng): GenItem | null {
  const [many, one, food] = r.pick(PPF_GOODS);
  const step = r.pick([5, 10, 20]);
  const drops = [r.int(1, 3) * 5];
  for (let i = 1; i < 4; i++) drops.push(drops[i - 1] + r.int(1, 4) * 5);
  const labels = ["A", "B", "C", "D", "E"];
  const xs = labels.map((_, i) => i * step);
  const ys = [sum(drops)];
  for (const d of drops) ys.push(ys[ys.length - 1] - d);
  const combo = (x: number, y: number) => `${x} ${many} and ${y} tonnes of ${food}`;
  const table = labels.map((l, i) => `${l}: ${combo(xs[i], ys[i])}`).join("; ");
  const stem = `A country's production possibility frontier passes through these points: ${table}.`;
  const type = r.int(0, 3);

  if (type <= 1) {
    const i = r.int(0, 3);
    const move = `from point ${labels[i]} to point ${labels[i + 1]}`;
    const loss = `${cap(food)} output falls from ${ys[i]} to ${ys[i + 1]} tonnes, a loss of ${drops[i]} tonnes for ${step} more ${many}`;
    if (type === 0) {
      return numItem({
        q: `${stem} What is the opportunity cost of the ${step} extra ${many} gained by moving ${move}?`,
        ans: drops[i],
        format: (x) => `${n(x)} tonnes of ${food}`,
        wrong: [drops[(i + 1) % 4], drops[(i + 3) % 4], ys[i + 1], step],
        why: `${loss}.`,
      });
    }
    const each = drops[i] / step;
    return numItem({
      q: `${stem} Moving ${move}, what is the opportunity cost of each extra ${one}?`,
      ans: each,
      format: (x) => `${f2(x)} tonnes of ${food}`,
      wrong: [step / drops[i], drops[i], drops[(i + 1) % 4] / step, ys[i + 1] / step],
      why: `${loss}, so each ${one} costs ${drops[i]} ÷ ${step} = ${f2(each)} tonnes of ${food}.`,
    });
  }

  // Which combination lies outside (or inside) the frontier?
  const unattainable = type === 2;
  const insideIdx = r.sample([0, 1, 2, 3], unattainable ? 2 : 1);
  const rest = r.shuffle([0, 1, 2, 3, 4].filter((k) => !insideIdx.includes(k)));
  const outsideIdx = rest[0];
  const onIdx = rest.slice(1, unattainable ? 2 : 3);
  const insideY = insideIdx.map((k) => ys[k] - r.int(1, Math.min(3, ys[k] / 5)) * 5);
  const outsideY = ys[outsideIdx] + r.int(1, 3) * 5;
  const inside = insideIdx.map((k, j) => combo(xs[k], insideY[j]));
  const outside = combo(xs[outsideIdx], outsideY);
  const on = onIdx.map((k) => combo(xs[k], ys[k]));
  if (unattainable) {
    return textItem(
      `${stem} Which of these combinations can the country NOT produce with its current resources and technology?`,
      outside,
      [...inside, ...on],
      `At ${xs[outsideIdx]} ${many} the most the country can produce is ${ys[outsideIdx]} tonnes of ${food}, so ${outsideY} tonnes lies outside the frontier. The other combinations lie on or inside it.`,
    );
  }
  const k = insideIdx[0];
  return textItem(
    `${stem} Which of these combinations is attainable but inefficient?`,
    inside[0],
    [outside, ...on],
    `At ${xs[k]} ${many} the country could produce ${ys[k]} tonnes of ${food}; producing only ${insideY[0]} tonnes leaves resources idle, so the point lies inside the frontier. Points on the frontier are efficient, and ${outside} is unattainable.`,
  );
}

function comparativeQuestion(r: Rng): GenItem | null {
  const [a1, b1, a2, b2] = [r.int(2, 12), r.int(2, 12), r.int(2, 12), r.int(2, 12)];
  const costA = b1 / a1;
  const costB = b2 / a2;
  if (f2(costA) === f2(costB)) return null;
  const stem = `In one day, a worker in Country A can produce ${a1} kg of coffee or ${b1} metres of cloth, while a worker in Country B can produce ${a2} kg of coffee or ${b2} metres of cloth.`;
  const coffeeSide = costA < costB ? "Country A" : "Country B";
  const clothSide = coffeeSide === "Country A" ? "Country B" : "Country A";
  const costs = `One kg of coffee costs ${b1} ÷ ${a1} ${eq(costA, 2)} ${f2(costA)} metres of cloth in Country A and ${b2} ÷ ${a2} ${eq(costB, 2)} ${f2(costB)} metres in Country B`;
  const sides = ["Country A", "Country B", "Neither country", "Both countries equally"];
  const others = (answer: string) => sides.filter((s) => s !== answer);
  const type = r.int(0, 3);
  if (type === 0) {
    return textItem(
      `${stem} Which country has the comparative advantage in coffee?`,
      coffeeSide,
      others(coffeeSide),
      `${costs}, so ${coffeeSide} gives up less cloth for each kg of coffee.`,
    );
  }
  if (type === 1) {
    return textItem(
      `${stem} Which country has the comparative advantage in cloth?`,
      clothSide,
      others(clothSide),
      `${costs}. ${coffeeSide} has the comparative advantage in coffee, so ${clothSide} gives up less coffee for each metre of cloth and has the comparative advantage in cloth.`,
    );
  }
  if (type === 2) {
    return numItem({
      q: `${stem} What is Country A's opportunity cost of producing one kg of coffee?`,
      ans: costA,
      format: (x) => `${f2(x)} metres of cloth`,
      wrong: [a1 / b1, costB, a2 / b2, b1],
      why: `A worker in Country A gives up ${b1} metres of cloth to make ${a1} kg of coffee: ${b1} ÷ ${a1} ${eq(costA, 2)} ${f2(costA)} metres per kg.`,
    });
  }
  if (a1 === a2) return null;
  const absolute = a1 > a2 ? "Country A" : "Country B";
  return textItem(
    `${stem} Which country has the absolute advantage in coffee?`,
    absolute,
    others(absolute),
    `A worker in ${absolute} produces more coffee in a day (${Math.max(a1, a2)} kg against ${Math.min(a1, a2)} kg). Absolute advantage compares output, not opportunity cost.`,
  );
}

function marginalQuestion(r: Rng): GenItem | null {
  const benefits: number[] = [];
  let value = r.int(8, 16) * 10;
  for (let i = 0; i < 6; i++) {
    benefits.push(value);
    value -= r.int(1, 3) * 10;
  }
  if (benefits[5] <= 0) return null;
  const cost = r.int(1, 12) * 10 + 5;
  const best = benefits.filter((b) => b > cost).length;
  if (best === 0 || best === 6) return null;
  const list = benefits.map((b, i) => `hour ${i + 1}: ${b} birr`).join(", ");
  const kept = best === 1 ? "hour 1 adds" : `hours 1–${best} each add`;
  return numItem({
    q: `A farmer pays ${cost} birr in fuel for each hour a water pump runs. The extra crop value from each hour of pumping is ${list}. To get the greatest net benefit, for how many hours should the pump run?`,
    ans: best,
    format: (x) => plural(x, "hour", "hours"),
    wrong: [best + 1, best - 1, 6, best + 2].filter((x) => x >= 1 && x <= 6),
    why: `Keep pumping while the marginal benefit is above the marginal cost of ${cost} birr: ${kept} more than ${cost} birr, but hour ${best + 1} adds only ${benefits[best]} birr.`,
  });
}

function trainingCostQuestion(r: Rng): GenItem {
  const wage = r.int(2, 12) * 50;
  const days = r.int(2, 10);
  const fee = r.int(4, 40) * 100;
  const total = fee + days * wage;
  return numItem({
    q: `Hana earns ${wage} birr a day as a tailor. She closes her shop for ${days} days to attend a training course with a fee of ${n(fee)} birr. What is the total opportunity cost of the course?`,
    ans: total,
    format: birr,
    wrong: [fee, days * wage, fee + wage, fee * days],
    why: `The fee (${n(fee)} birr) plus the earnings given up (${days} × ${wage} = ${n(days * wage)} birr) = ${n(total)} birr.`,
  });
}

const scarcityGens: Generator[] = [
  gen("ppf-line", ppfLineQuestion),
  gen("ppf-table", ppfTableQuestion),
  gen("comparative-advantage", comparativeQuestion),
  gen("marginal-decision", marginalQuestion),
  gen("opportunity-cost", trainingCostQuestion),
  labelGen(
    "factors",
    {
      land: [
        "a gold deposit under a hillside",
        "a river used to irrigate farms",
        "fertile soil in the highlands",
        "a forest that supplies timber",
      ],
      labour: [
        "the work of a nurse caring for patients",
        "a mechanic's time spent repairing engines",
        "the lessons a teacher gives",
        "the effort of a driver delivering goods",
      ],
      capital: [
        "a tractor used on a farm",
        "a sewing machine in a garment factory",
        "a delivery truck owned by a bakery",
        "a factory building",
      ],
      entrepreneurship: [
        "a founder who risks her savings to start a new business",
        "a person who brings together land, workers and machines to launch a juice factory",
        "an innovator who brings a new product to market and bears the risk",
      ],
    },
    {
      ask: (item) => `Which factor of production is this: ${item}?`,
      explain: (item, label) => `${item} is ${label}${scarcityDef(label)}`,
      capitalize: true,
    },
  ),
  labelGen(
    "economic-systems",
    {
      "a market economy": [
        "Prices set by buyers and sellers decide what is produced and who gets it.",
        "Private firms decide what to make, guided by profit and consumer demand.",
      ],
      "a command economy": [
        "A national planning office sets output targets for every factory.",
        "Under the Derg (1974–1991), the state nationalised land and large firms, and planners directed production.",
      ],
      "a traditional economy": [
        "Children do the same work as their parents, and goods are made as in past generations.",
        "Custom decides who herds, who farms and how the harvest is shared.",
      ],
      "a mixed economy": [
        "Private firms compete, but the state runs schools and regulates banks.",
        "Most shops are privately owned, while the government provides roads and health care.",
      ],
    },
    {
      ask: (text) => `Which economic system does this describe? "${text}"`,
      explain: (_text, label) => `This describes ${label}${scarcityDef(label)}`,
      capitalize: true,
    },
  ),
  groupGen(
    "positive-normative",
    {
      "a positive statement": [
        "A rise in the price of fuel reduces the number of taxi trips people take.",
        "If the minimum wage is raised, some employers will hire fewer workers.",
        "Unemployment usually rises during a recession.",
        "A tax on cigarettes reduces the quantity of cigarettes sold.",
      ],
      "a normative statement": [
        "The government should make university education free.",
        "Income inequality is unfair and ought to be reduced.",
        "Coffee farmers deserve a higher share of export earnings.",
        "It is wrong to tax basic foods such as teff.",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      explain: (item, label) => `"${item}" is ${label}`,
    },
  ),
  groupGen(
    "micro-macro",
    {
      "a microeconomic question": [
        "how a bakery sets the price of its bread",
        "why the price of teff rose in one market",
        "how a household divides its income between food and rent",
        "how many workers a factory should hire",
      ],
      "a macroeconomic question": [
        "what causes the national inflation rate to rise",
        "why the country's unemployment rate fell",
        "how fast the economy's total output is growing",
        "how the central bank's interest rate affects total spending",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "sunk-costs",
    {
      "a sunk cost that should be ignored": [
        "a non-refundable deposit already paid for a wedding hall",
        "money already spent on an advertising campaign that failed",
        "the price already paid for a concert ticket that cannot be refunded",
        "research costs already spent on a product that was abandoned",
      ],
      "a cost that should affect the decision": [
        "the extra fuel needed to drive to the event",
        "the wages you would give up by leaving work early",
        "the cost of ingredients for the next batch of bread",
        "the rent you would save by closing a shop next month",
      ],
    },
    {
      ask: (label) => `When deciding what to do next, which of these is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-2 Supply & Demand ───────────────────────── */

const marketFacts: FactRow[] = [
  [
    "the law of demand",
    "the rule that, other things equal, quantity demanded falls when price rises",
    undefined,
    "law",
  ],
  [
    "the law of supply",
    "the rule that, other things equal, quantity supplied rises when price rises",
    undefined,
    "law",
  ],
  [
    "market equilibrium",
    "the price and quantity at which quantity demanded equals quantity supplied",
    undefined,
    "law",
  ],
  [
    "a shortage",
    "a situation in which quantity demanded is greater than quantity supplied at the current price",
    undefined,
    "law",
  ],
  [
    "a surplus",
    "a situation in which quantity supplied is greater than quantity demanded at the current price",
    undefined,
    "law",
  ],
  ["a normal good", "a good whose demand rises when consumers' incomes rise", undefined, "good"],
  ["an inferior good", "a good whose demand falls when consumers' incomes rise", undefined, "good"],
  [
    "substitutes",
    "goods used in place of each other, so a rise in the price of one raises demand for the other",
    undefined,
    "good",
  ],
  [
    "complements",
    "goods used together, so a rise in the price of one lowers demand for the other",
    undefined,
    "good",
  ],
  ["a price ceiling", "a legal maximum price that sellers may charge", undefined, "control"],
  ["a price floor", "a legal minimum price, such as a minimum wage", undefined, "control"],
  [
    "a subsidy",
    "a government payment that lowers the cost of producing or buying a good",
    undefined,
    "control",
  ],
  [
    "a per-unit tax",
    "a tax of a fixed amount on each unit sold, which shifts the supply curve up",
    undefined,
    "control",
  ],
  [
    "price elasticity of demand",
    "the percentage change in quantity demanded divided by the percentage change in price",
    undefined,
    "elasticity",
  ],
  [
    "income elasticity of demand",
    "the percentage change in quantity demanded divided by the percentage change in income",
    undefined,
    "elasticity",
  ],
  [
    "cross-price elasticity of demand",
    "the percentage change in quantity demanded of one good divided by the percentage change in the price of another",
    undefined,
    "elasticity",
  ],
  [
    "price elasticity of supply",
    "the percentage change in quantity supplied divided by the percentage change in price",
    undefined,
    "elasticity",
  ],
  [
    "consumer surplus",
    "the difference between what buyers are willing to pay and what they actually pay",
    undefined,
    "welfare",
  ],
  [
    "producer surplus",
    "the difference between the price sellers receive and the lowest price they would accept",
    undefined,
    "welfare",
  ],
  [
    "deadweight loss",
    "the fall in total surplus when a market produces more or less than the efficient quantity",
    undefined,
    "welfare",
  ],
  ["total surplus", "consumer surplus plus producer surplus", undefined, "welfare"],
];

/** Qd = a − bP and Qs = c + dP, with equilibrium price p and quantity q. */
type LinearMarket = { a: number; b: number; c: number; d: number; p: number; q: number };

function marketWith(p: number, q: number, b: number, d: number): LinearMarket {
  return { a: q + b * p, b, c: q - d * p, d, p, q };
}

const pTerm = (k: number) => (k === 1 ? "P" : `${k}P`);
const supplyRight = (m: LinearMarket) =>
  m.c === 0 ? pTerm(m.d) : m.c > 0 ? `${m.c} + ${pTerm(m.d)}` : `${pTerm(m.d)} − ${-m.c}`;
const marketStem = (m: LinearMarket) =>
  `In a market, demand is Qd = ${m.a} − ${pTerm(m.b)} and supply is Qs = ${supplyRight(m)}, where P is the price in birr.`;

function equilibriumQuestion(r: Rng): GenItem {
  const m = marketWith(r.int(4, 40), r.int(10, 200), r.int(1, 6), r.int(1, 6));
  const solve = `Set Qd = Qs: ${m.a} − ${pTerm(m.b)} = ${supplyRight(m)}, so ${m.b + m.d}P = ${m.a - m.c} and P = ${m.p} birr`;
  if (r.next() < 0.5) {
    return numItem({
      q: `${marketStem(m)} What is the equilibrium price?`,
      ans: m.p,
      format: birr2,
      // A negative "price" would be a give-away, so only positive slips are kept.
      wrong: [m.a / m.b, (m.a + m.c) / (m.b + m.d), m.p + 1, m.p * 2].filter((x) => x > 0),
      why: `${solve}.`,
    });
  }
  return numItem({
    q: `${marketStem(m)} What is the equilibrium quantity?`,
    ans: m.q,
    format: (x) => `${n(x)} units`,
    wrong: [m.a, m.q + m.b, m.a - m.b * (m.p + 1), m.p],
    why: `${solve}; then Q = ${m.a} − ${m.b} × ${m.p} = ${m.q} units.`,
  });
}

function controlQuestion(r: Rng): GenItem | null {
  const m = marketWith(r.int(6, 40), r.int(20, 200), r.int(1, 6), r.int(1, 6));
  const p0 = m.p + r.pick([-1, 1]) * r.int(1, 5);
  if (p0 <= 0) return null;
  const qd = m.a - m.b * p0;
  const qs = m.c + m.d * p0;
  if (qd <= 0 || qs <= 0) return null;
  const gap = Math.abs(qd - qs);
  const result = qd > qs ? "shortage" : "surplus";
  const opposite = result === "shortage" ? "surplus" : "shortage";
  const altGap = Math.abs(qd - m.q) !== gap ? Math.abs(qd - m.q) : gap + m.b;
  const at = `At ${p0} birr, Qd = ${m.a} − ${m.b} × ${p0} = ${qd} and Qs = ${qs}`;
  const type = r.int(0, 2);
  if (type === 0) {
    return textItem(
      `${marketStem(m)} If the price is held at ${p0} birr, what is the result?`,
      `A ${result} of ${n(gap)} units`,
      [
        `A ${opposite} of ${n(gap)} units`,
        `A ${result} of ${n(altGap)} units`,
        "Neither: the market clears at this price",
      ],
      `${at}, so there is a ${result} of ${n(gap)} units. (The equilibrium price is ${m.p} birr.)`,
    );
  }
  const ceiling = type === 1;
  const control = ceiling ? "maximum price (price ceiling)" : "minimum price (price floor)";
  const binding = ceiling ? p0 < m.p : p0 > m.p;
  const noEffect = ceiling
    ? "No shortage or surplus, because the ceiling is above the equilibrium price"
    : "No shortage or surplus, because the floor is below the equilibrium price";
  const options = [
    `A shortage of ${n(gap)} units`,
    `A surplus of ${n(gap)} units`,
    `A ${result} of ${n(altGap)} units`,
  ];
  if (binding) {
    return textItem(
      `${marketStem(m)} The government sets a ${control} of ${p0} birr. What is the result?`,
      `A ${result} of ${n(gap)} units`,
      [...options.filter((o) => o !== `A ${result} of ${n(gap)} units`), noEffect],
      `The equilibrium price is ${m.p} birr, so a ${ceiling ? "ceiling below" : "floor above"} it binds. ${at}: a ${result} of ${n(gap)} units.`,
    );
  }
  return textItem(
    `${marketStem(m)} The government sets a ${control} of ${p0} birr. What is the result?`,
    noEffect,
    options,
    `The equilibrium price is ${m.p} birr. A ${ceiling ? "ceiling above" : "floor below"} it does not bind, so the market stays at its equilibrium.`,
  );
}

// The good follows the elasticity, so a stated value never clashes with what students know
// (no "sugar" with an elasticity of 3).
const ELASTIC_GOODS = [
  "cinema tickets",
  "restaurant meals",
  "one brand of soft drink",
  "holiday trips",
  "fashion clothing",
];
const INELASTIC_GOODS = ["salt", "bread", "sugar", "cooking oil", "medicine", "kerosene"];
const NEUTRAL_GOODS = ["mobile data", "taxi rides", "bananas", "school bags"];
const goodFor = (r: Rng, e: number) =>
  r.pick(e > 1 ? ELASTIC_GOODS : e < 1 ? INELASTIC_GOODS : NEUTRAL_GOODS);

function elasticityQuestion(r: Rng): GenItem | null {
  const type = r.int(0, 2);
  if (type === 0) {
    const dp = r.pick([2, 4, 5, 8, 10, 12, 15, 20, 25]);
    const e = r.pick([0.2, 0.25, 0.4, 0.5, 0.6, 0.75, 0.8, 1, 1.2, 1.25, 1.5, 2, 2.5, 3]);
    const dq = dp * e;
    if (eq(dq, 1) !== "=") return null;
    const good = goodFor(r, e);
    return numItem({
      q: `When the price of ${good} rises by ${dp}%, the quantity demanded falls by ${f1(dq)}%. What is the price elasticity of demand (as an absolute value)?`,
      ans: e,
      format: f2,
      wrong: [1 / e, dq - dp, (dp * dq) / 100, e * 2],
      why: `Price elasticity of demand = % change in quantity ÷ % change in price = ${f1(dq)} ÷ ${dp} = ${f2(e)}${
        e > 1 ? " (elastic)" : e < 1 ? " (inelastic)" : " (unit elastic)"
      }.`,
    });
  }
  if (type === 1) {
    const e = r.pick([0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 2.5, 4]);
    const answers = [
      "Total revenue falls, because demand is elastic",
      "Total revenue rises, because demand is inelastic",
      "Total revenue stays the same, because demand is unit elastic",
      "Total revenue rises, because demand is elastic",
    ];
    const correct = e > 1 ? answers[0] : e < 1 ? answers[1] : answers[2];
    const good = goodFor(r, e);
    return textItem(
      `The price elasticity of demand for ${good} is ${n(e)} (as an absolute value). If sellers raise the price slightly, what happens to their total revenue?`,
      correct,
      answers.filter((a) => a !== correct),
      e > 1
        ? `An elasticity above 1 means quantity falls by a larger percentage than price rises, so revenue falls.`
        : e < 1
          ? `An elasticity below 1 means quantity falls by a smaller percentage than price rises, so revenue rises.`
          : `With an elasticity of exactly 1, the percentage fall in quantity matches the percentage rise in price, so revenue is unchanged.`,
    );
  }
  const [p1, p2] = r.pick([
    [8, 12],
    [9, 11],
    [15, 25],
    [18, 22],
    [40, 60],
    [45, 55],
    [90, 110],
    [80, 120],
    [4, 6],
    [3, 5],
  ]);
  const [q1, q2] = r.pick([
    [120, 80],
    [110, 90],
    [150, 50],
    [60, 40],
    [220, 180],
    [300, 100],
    [130, 70],
    [55, 45],
  ]);
  const pm = (p1 + p2) / 2;
  const qm = (q1 + q2) / 2;
  const e = (q1 - q2) / qm / ((p2 - p1) / pm);
  const good = goodFor(r, e);
  return numItem({
    q: `When the price of ${good} rises from ${p1} to ${p2} birr, the quantity demanded falls from ${q1} to ${q2} units. Using the midpoint method, what is the price elasticity of demand (as an absolute value)?`,
    ans: e,
    format: f2,
    wrong: [1 / e, (q1 - q2) / q1 / ((p2 - p1) / p1), (q1 - q2) / (p2 - p1), e * 2],
    why: `% change in quantity = ${q1 - q2} ÷ ${n(qm)} = ${f2((q1 - q2) / qm)}; % change in price = ${p2 - p1} ÷ ${n(pm)} = ${f2((p2 - p1) / pm)}; elasticity = ${f2((q1 - q2) / qm)} ÷ ${f2((p2 - p1) / pm)} ${eq(e, 2)} ${f2(e)}.`,
  });
}

function incomeCrossQuestion(r: Rng): GenItem {
  if (r.next() < 0.5) {
    const dy = r.pick([5, 10, 20]);
    const yed = r.pick([-1.5, -0.8, -0.5, -0.2, 0.3, 0.5, 0.8, 1.5, 2, 2.5]);
    const dq = dy * yed;
    const kinds = [
      "An inferior good",
      "A normal good that is a necessity",
      "A normal good that is a luxury",
      "A good whose demand does not depend on income",
    ];
    const correct = yed < 0 ? kinds[0] : yed < 1 ? kinds[1] : kinds[2];
    const meaning =
      yed < 0
        ? "A negative value means demand falls as income rises: an inferior good."
        : yed < 1
          ? "A value between 0 and 1 means demand rises with income, but more slowly: a necessity."
          : "A value above 1 means demand rises faster than income: a luxury.";
    return textItem(
      `When consumers' incomes rise by ${dy}%, the quantity demanded of good X ${dq > 0 ? "rises" : "falls"} by ${f1(Math.abs(dq))}%. What kind of good is X?`,
      correct,
      kinds.filter((k) => k !== correct),
      `Income elasticity of demand = ${f1(dq)} ÷ ${dy} = ${n(yed)}. ${meaning}`,
    );
  }
  const dp = r.pick([5, 10, 20]);
  const xed = r.pick([-1.2, -0.8, -0.5, -0.3, 0.4, 0.6, 1, 1.5]);
  const dq = dp * xed;
  const correct = xed > 0 ? "Substitutes" : "Complements";
  return textItem(
    `When the price of good Y rises by ${dp}%, the quantity demanded of good X ${dq > 0 ? "rises" : "falls"} by ${f1(Math.abs(dq))}%. How are the two goods related?`,
    correct,
    ["Substitutes", "Complements", "Unrelated goods", "Inferior goods"].filter(
      (k) => k !== correct,
    ),
    `Cross-price elasticity = ${f1(dq)} ÷ ${dp} = ${n(xed)}. ${
      xed > 0
        ? "A positive value means buyers switch to X when Y gets dearer: substitutes."
        : "A negative value means buyers want less X when Y gets dearer: complements, used together."
    }`,
  );
}

function surplusQuestion(r: Rng): GenItem {
  const p = r.int(5, 40);
  const b = r.int(1, 5);
  const d = r.int(1, 5);
  if (r.next() < 0.5) {
    const q = b * r.int(5, 30);
    const m = marketWith(p, q, b, d);
    const choke = m.a / m.b;
    const cs = (q * q) / (2 * b);
    return numItem({
      q: `${marketStem(m)} What is the consumer surplus at the market equilibrium?`,
      ans: cs,
      format: (x) => `${f1(x)} birr`,
      wrong: [cs * 2, (choke * q) / 2, p * q, (p * q) / 2],
      why: `Equilibrium: P = ${p} birr, Q = ${q}. Demand reaches zero at P = ${m.a} ÷ ${m.b} = ${n(choke)} birr, so consumer surplus = ½ × (${n(choke)} − ${p}) × ${q} = ${f1(cs)} birr.`,
    });
  }
  const k = r.int(2, p);
  const q = d * k;
  const m = marketWith(p, q, b, d);
  const lowest = p - k;
  const ps = (q * k) / 2;
  return numItem({
    q: `${marketStem(m)} What is the producer surplus at the market equilibrium?`,
    ans: ps,
    format: (x) => `${f1(x)} birr`,
    wrong: [ps * 2, (p * q) / 2, p * q, (lowest * q) / 2],
    why: `Equilibrium: P = ${p} birr, Q = ${q}. Supply starts at P = ${lowest} birr (where Qs = 0), so producer surplus = ½ × (${p} − ${lowest}) × ${q} = ${f1(ps)} birr.`,
  });
}

function taxIncidenceQuestion(r: Rng): GenItem | null {
  const p = r.int(10, 50);
  const b = r.int(1, 5);
  const d = r.int(1, 5);
  const k = r.int(1, 3);
  const t = k * (b + d);
  const q = b * d * k + r.int(5, 100);
  const m = marketWith(p, q, b, d);
  const buyerPrice = p + d * k;
  const sellerPrice = p - b * k;
  const newQ = q - b * d * k;
  if (sellerPrice <= 0) return null;
  const stem = `${marketStem(m)} The government then charges sellers a tax of ${t} birr on every unit sold.`;
  const taxed = `${m.d === 1 ? "" : m.d}(P − ${t})`;
  const taxedSupply = m.c === 0 ? taxed : m.c > 0 ? `${m.c} + ${taxed}` : `${taxed} − ${-m.c}`;
  const working = `With the tax, Qs = ${taxedSupply}. Setting Qd = Qs gives a buyers' price of ${buyerPrice} birr; sellers keep ${buyerPrice} − ${t} = ${sellerPrice} birr, and ${newQ} units are sold`;
  const type = r.int(0, 2);
  if (type === 0) {
    return numItem({
      q: `${stem} What price do buyers now pay?`,
      ans: buyerPrice,
      format: birr,
      wrong: [p + t, p, sellerPrice, p + b * k],
      why: `${working}. Buyers bear ${buyerPrice - p} birr of the ${t}-birr tax.`,
    });
  }
  if (type === 1) {
    return numItem({
      q: `${stem} After paying the tax, what price per unit do sellers keep?`,
      ans: sellerPrice,
      format: birr,
      wrong: [p - t, p, buyerPrice, p - d * k],
      why: `${working}. Sellers bear ${p - sellerPrice} birr of the ${t}-birr tax.`,
    });
  }
  return numItem({
    q: `${stem} How much tax revenue does the government collect?`,
    ans: t * newQ,
    format: birr,
    wrong: [t * q, t * (newQ + b * d), buyerPrice * newQ, t * newQ * 2],
    why: `${working}. Revenue = ${t} × ${newQ} = ${n(t * newQ)} birr.`,
  });
}

const DEMAND_UP = [
  "consumers' incomes rise (teff is a normal good)",
  "the price of wheat flour, a substitute, rises",
  "a popular health campaign praises teff",
  "the city's population grows quickly",
];
const DEMAND_DOWN = [
  "consumers' incomes fall (teff is a normal good)",
  "the price of wheat flour, a substitute, falls",
  "buyers expect teff to be much cheaper next month",
  "tastes shift away from injera towards rice",
];
const SUPPLY_UP = [
  "farmers adopt improved seeds that raise yields",
  "the price of fertiliser falls",
  "the government pays teff farmers a subsidy for each quintal",
  "more farmers start growing teff",
];
const SUPPLY_DOWN = [
  "a drought destroys part of the harvest",
  "the price of fertiliser rises",
  "a new tax is charged on each quintal of teff sold",
  "farmers switch land to coffee because coffee prices have risen",
];

function combinedShiftQuestion(r: Rng): GenItem {
  const demandUp = r.next() < 0.5;
  const supplyUp = r.next() < 0.5;
  const outcomes: Record<string, string> = {
    "++": "Quantity rises; the change in price is uncertain",
    "+-": "Price rises; the change in quantity is uncertain",
    "-+": "Price falls; the change in quantity is uncertain",
    "--": "Quantity falls; the change in price is uncertain",
  };
  const key = `${demandUp ? "+" : "-"}${supplyUp ? "+" : "-"}`;
  const e1 = r.pick(demandUp ? DEMAND_UP : DEMAND_DOWN);
  const e2 = r.pick(supplyUp ? SUPPLY_UP : SUPPLY_DOWN);
  const demandMove = demandUp ? "right" : "left";
  const supplyMove = supplyUp ? "right" : "left";
  const sure =
    demandUp === supplyUp
      ? `both shifts push quantity ${demandUp ? "up" : "down"}, but they push price in opposite directions`
      : `both shifts push price ${demandUp ? "up" : "down"}, but they push quantity in opposite directions`;
  return textItem(
    `In the market for teff, ${e1}, and at the same time ${e2}. What happens to the equilibrium?`,
    outcomes[key],
    Object.values(outcomes).filter((o) => o !== outcomes[key]),
    `Demand shifts ${demandMove} and supply shifts ${supplyMove}: ${sure}, so that change depends on which shift is larger.`,
  );
}

const marketGens: Generator[] = [
  gen("equilibrium", equilibriumQuestion),
  gen("price-controls", controlQuestion),
  gen("price-elasticity", elasticityQuestion),
  gen("income-cross-elasticity", incomeCrossQuestion),
  gen("surplus", surplusQuestion),
  gen("tax-incidence", taxIncidenceQuestion),
  gen("combined-shifts", combinedShiftQuestion),
  labelGen(
    "teff-market",
    {
      "the demand curve shifts right": DEMAND_UP,
      "the demand curve shifts left": DEMAND_DOWN,
      "the supply curve shifts right": SUPPLY_UP,
      "the supply curve shifts left": SUPPLY_DOWN,
      "neither curve shifts; the market moves along both curves": [
        "the price of teff itself rises",
        "the price of teff itself falls",
      ],
    },
    {
      ask: (event) => `In the market for teff, what is the effect when ${event}?`,
      explain: (event, label) => `When ${event}, ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-3 Market Structures ───────────────────────── */

const firmFacts: FactRow[] = [
  [
    "perfect competition",
    "a market with many firms selling identical products, free entry and exit, and no control over price",
    undefined,
    "structure",
  ],
  [
    "monopoly",
    "a market with a single seller of a product that has no close substitutes, protected by barriers to entry",
    undefined,
    "structure",
  ],
  [
    "oligopoly",
    "a market dominated by a few large firms that each react to the others' decisions",
    undefined,
    "structure",
  ],
  [
    "monopolistic competition",
    "a market with many firms selling differentiated products and free entry",
    undefined,
    "structure",
  ],
  [
    "a price taker",
    "a firm that must accept the market price because it is too small to affect it",
    undefined,
    "concept",
  ],
  [
    "a barrier to entry",
    "something, such as a patent or very high start-up costs, that keeps new firms out of a market",
    undefined,
    "concept",
  ],
  [
    "product differentiation",
    "making a product seem different from rivals' products through branding, quality or design",
    undefined,
    "concept",
  ],
  [
    "a cartel",
    "a group of firms that agree to fix prices or limit output together",
    undefined,
    "concept",
  ],
  [
    "a natural monopoly",
    "a market where one firm can supply the whole market more cheaply than two or more firms could, as with water pipes",
    undefined,
    "concept",
  ],
  [
    "price discrimination",
    "charging different customers different prices for the same good, for reasons not related to cost",
    undefined,
    "concept",
  ],
  [
    "fixed cost",
    "a cost that does not change with the quantity produced, such as rent",
    undefined,
    "cost",
  ],
  [
    "variable cost",
    "a cost that rises and falls with the quantity produced, such as raw materials",
    undefined,
    "cost",
  ],
  ["marginal cost", "the extra cost of producing one more unit", undefined, "cost"],
  ["average total cost", "total cost divided by the quantity produced", undefined, "cost"],
  ["marginal revenue", "the extra revenue from selling one more unit", undefined, "cost"],
  [
    "economic profit",
    "total revenue minus all costs, including the opportunity cost of the owner's time and money",
    undefined,
    "cost",
  ],
  ["accounting profit", "total revenue minus explicit (money) costs only", undefined, "cost"],
  [
    "the short run",
    "a period in which at least one input, such as the size of the factory, cannot be changed",
    undefined,
    "run",
  ],
  ["the long run", "a period long enough for a firm to change all of its inputs", undefined, "run"],
  [
    "economies of scale",
    "the fall in long-run average cost as a firm's output grows",
    undefined,
    "run",
  ],
  [
    "diseconomies of scale",
    "the rise in long-run average cost when a firm grows too large",
    undefined,
    "run",
  ],
  [
    "the law of diminishing marginal returns",
    "the idea that adding more of a variable input to a fixed input eventually raises output by smaller and smaller amounts",
    undefined,
    "run",
  ],
];

/** Total cost for 0–5 units, with a U-shaped marginal cost. */
function costTable(r: Rng): { fc: number; mc: number[]; tc: number[] } {
  const fc = r.int(5, 30) * 10;
  const m0 = r.int(6, 10) * 5;
  const m1 = m0 - r.int(1, 3) * 5;
  const m2 = m1 + r.int(0, 2) * 5;
  const m3 = m2 + r.int(2, 4) * 5;
  const m4 = m3 + r.int(3, 6) * 5;
  const mc = [m0, m1, m2, m3, m4];
  const tc = [fc];
  for (const m of mc) tc.push(tc[tc.length - 1] + m);
  return { fc, mc, tc };
}

const costTableText = (tc: readonly number[]) =>
  `A firm's total cost (in birr) for 0, 1, 2, 3, 4 and 5 units of output is ${tc.map(n).join(", ")}.`;

function costTableQuestion(r: Rng): GenItem {
  const { fc, tc } = costTable(r);
  const k = r.int(2, 5);
  const stem = costTableText(tc);
  const type = r.int(0, 3);
  if (type === 0) {
    const mc = tc[k] - tc[k - 1];
    return numItem({
      q: `${stem} What is the marginal cost of the ${ORDINALS[k - 1]} unit?`,
      ans: mc,
      format: birr,
      wrong: [tc[k], tc[k] / k, tc[k] - fc, k < 5 ? tc[k + 1] - tc[k] : tc[k - 1] - tc[k - 2]],
      why: `Marginal cost = TC(${k}) − TC(${k - 1}) = ${tc[k]} − ${tc[k - 1]} = ${mc} birr.`,
    });
  }
  if (type === 1) {
    const atc = tc[k] / k;
    return numItem({
      q: `${stem} What is the average total cost when ${k} units are produced?`,
      ans: atc,
      format: birr2,
      wrong: [(tc[k] - fc) / k, fc / k, tc[k] - tc[k - 1], tc[k] / (k + 1)],
      why: `Average total cost = TC ÷ Q = ${tc[k]} ÷ ${k} ${eq(atc, 2)} ${birr2(atc)}.`,
    });
  }
  if (type === 2) {
    const avc = (tc[k] - fc) / k;
    return numItem({
      q: `${stem} What is the average variable cost when ${k} units are produced?`,
      ans: avc,
      format: birr2,
      wrong: [tc[k] / k, fc / k, tc[k] - fc, tc[k] - tc[k - 1]],
      why: `Fixed cost is the cost at zero output, ${fc} birr. Variable cost at ${k} units = ${tc[k]} − ${fc} = ${tc[k] - fc} birr, so AVC = ${tc[k] - fc} ÷ ${k} ${eq(avc, 2)} ${birr2(avc)}.`,
    });
  }
  const afc = fc / k;
  return numItem({
    q: `${stem} What is the average fixed cost when ${k} units are produced?`,
    ans: afc,
    format: birr2,
    wrong: [fc, tc[k] / k, (tc[k] - fc) / k, fc / (k - 1)],
    why: `Fixed cost is the cost at zero output, ${fc} birr, so AFC = ${fc} ÷ ${k} ${eq(afc, 2)} ${birr2(afc)}.`,
  });
}

function profitMaxQuestion(r: Rng): GenItem | null {
  const { tc, mc } = costTable(r);
  const price = r.int(Math.min(...mc) + 1, Math.max(...mc) + 10);
  if (mc.includes(price)) return null;
  const profits = tc.map((c, q) => price * q - c);
  const best = Math.max(...profits);
  const winners = profits.flatMap((v, q) => (v === best ? [q] : []));
  if (winners.length !== 1) return null;
  const qStar = winners[0];
  const stem = `${costTableText(tc)} It sells in a perfectly competitive market at ${price} birr per unit.`;
  const table = profits.map((v, q) => `${plural(q, "unit", "units")}: ${n(v)}`).join("; ");
  if (r.next() < 0.5) {
    return numItem({
      q: `${stem} How many units should it produce to maximise profit?`,
      ans: qStar,
      format: (x) => plural(x, "unit", "units"),
      wrong: [qStar + 1, qStar - 1, 5, qStar + 2, 0].filter((x) => x >= 0 && x <= 5),
      why: `Profit (TR − TC) at each output is ${table} birr. The highest is ${n(best)} birr at ${plural(qStar, "unit", "units")}, where the last unit's marginal cost is still below the price.`,
    });
  }
  return numItem({
    q: `${stem} What is the largest profit it can make? (A negative answer is a loss.)`,
    ans: best,
    format: birr,
    wrong: [
      price * qStar,
      price * 5 - tc[5],
      best + tc[0],
      qStar > 0 ? profits[qStar - 1] : profits[1],
    ],
    why: `Profit (TR − TC) at each output is ${table} birr. The best is ${n(best)} birr, at ${plural(qStar, "unit", "units")}.`,
  });
}

function shutdownQuestion(r: Rng): GenItem {
  const avcMin = r.int(10, 40);
  const atcMin = avcMin + r.int(5, 20);
  const options = [
    "It earns an economic profit and keeps producing",
    "It makes a loss but keeps producing in the short run",
    "It shuts down in the short run",
    "It breaks even, earning only normal profit",
  ];
  const type = r.int(0, 3);
  const price =
    type === 0
      ? atcMin + r.int(1, 15)
      : type === 1
        ? r.int(avcMin + 1, atcMin - 1)
        : type === 2
          ? r.int(Math.max(1, avcMin - 10), avcMin - 1)
          : atcMin;
  const reason = [
    `The price (${price} birr) is above the lowest average total cost (${atcMin} birr), so the firm makes an economic profit.`,
    `The price (${price} birr) is below the lowest average total cost (${atcMin} birr) but above the lowest average variable cost (${avcMin} birr). Producing covers all variable costs and part of the fixed costs, so the firm loses less than by shutting down.`,
    `The price (${price} birr) is below the lowest average variable cost (${avcMin} birr): producing would not even cover variable costs, so the firm shuts down and loses only its fixed costs.`,
    `The price equals the lowest average total cost (${atcMin} birr), so revenue just covers all costs, including the normal return to the owner.`,
  ][type];
  return textItem(
    `A firm in a perfectly competitive market has a minimum average variable cost of ${avcMin} birr and a minimum average total cost of ${atcMin} birr. The market price is ${price} birr. What should the firm do in the short run?`,
    options[type],
    options.filter((_, i) => i !== type),
    reason,
  );
}

function concentrationQuestion(r: Rng): GenItem | null {
  const k = r.int(5, 7);
  const shares: number[] = [];
  let remaining = 100;
  for (let i = 0; i < k - 1; i++) {
    const room = (remaining - 5 * (k - 1 - i)) / 5;
    const s = 5 * r.int(1, Math.min(8, room));
    shares.push(s);
    remaining -= s;
  }
  shares.push(remaining);
  if (remaining < 5 || remaining > 50) return null;
  const listed = r.shuffle(shares);
  const sorted = [...shares].sort((a, b) => b - a);
  const names = "ABCDEFG".split("").slice(0, k);
  const stem = `A market has ${k} firms with these market shares: ${listJoin(listed.map((s, i) => `Firm ${names[i]} ${s}%`))}.`;
  const cr4 = sum(sorted.slice(0, 4));
  const hhi = sum(shares.map((s) => s * s));
  if (r.next() < 0.5) {
    return numItem({
      q: `${stem} What is the four-firm concentration ratio (CR4)?`,
      ans: cr4,
      format: (x) => `${n(x)}%`,
      wrong: [sum(sorted.slice(0, 3)), sum(listed.slice(0, 4)), 100 - cr4, sum(sorted.slice(0, 5))],
      why: `CR4 adds the four largest shares: ${sorted.slice(0, 4).join(" + ")} = ${cr4}%.`,
    });
  }
  return numItem({
    q: `${stem} What is the Herfindahl–Hirschman Index (HHI) of this market?`,
    ans: hhi,
    format: n,
    wrong: [sum(sorted.slice(0, 4).map((s) => s * s)), cr4 * cr4, 100 * k, hhi / 100],
    why: `HHI is the sum of the squared shares: ${listed.map((s) => `${s}²`).join(" + ")} = ${n(hhi)}.`,
  });
}

function monopolyQuestion(r: Rng): GenItem {
  const b = r.pick([1, 2, 4, 5]);
  const qm = r.int(5, 40);
  const c = r.int(2, 30) * 5;
  const a = c + 2 * b * qm;
  const pm = c + b * qm;
  const qc = 2 * qm;
  const bQ = b === 1 ? "Q" : `${b}Q`;
  const stem = `A monopolist faces the demand curve P = ${a} − ${bQ} and has a constant marginal cost of ${c} birr, with no fixed costs.`;
  const solve = `Marginal revenue is MR = ${a} − ${2 * b}Q. Setting MR = MC: ${a} − ${2 * b}Q = ${c}, so Q = ${qm}; the price from the demand curve is ${a} − ${b === 1 ? "" : `${b} × `}${qm} = ${pm} birr`;
  const type = r.int(0, 3);
  if (type === 0) {
    return numItem({
      q: `${stem} What quantity maximises its profit?`,
      ans: qm,
      format: (x) => `${n(x)} units`,
      wrong: [qc, (a - c) / (4 * b), a / (2 * b), qm + b],
      why: `${solve}.`,
    });
  }
  if (type === 1) {
    return numItem({
      q: `${stem} What price maximises its profit?`,
      ans: pm,
      format: birr,
      wrong: [c, a - (b * qc) / 4, a / 2, pm + c],
      why: `${solve}.`,
    });
  }
  if (type === 2) {
    return numItem({
      q: `${stem} What is its maximum profit?`,
      ans: b * qm * qm,
      format: birr,
      wrong: [pm * qm, (b * qm * qm) / 2, (pm - c) * qc, c * qm],
      why: `${solve}. Profit = (${pm} − ${c}) × ${qm} = ${n(b * qm * qm)} birr.`,
    });
  }
  const dwl = (b * qm * qm) / 2;
  return numItem({
    q: `${stem} Compared with a competitive market (where P = MC), what is the deadweight loss of monopoly?`,
    ans: dwl,
    format: (x) => `${f1(x)} birr`,
    wrong: [dwl * 2, (pm - c) * qm, ((pm - c) * qc) / 2, dwl / 2],
    why: `${solve}. A competitive market would produce where P = MC: ${a} − ${bQ} = ${c}, so Q = ${qc}. Deadweight loss = ½ × (${pm} − ${c}) × (${qc} − ${qm}) = ${f1(dwl)} birr.`,
  });
}

function gameQuestion(r: Rng): GenItem {
  const dilemma = r.next() < 0.7;
  // Payoffs to one firm, in millions of birr: [both high, high vs low, low vs high, both low]
  let hh: number;
  let hl: number;
  let lh: number;
  let ll: number;
  if (dilemma) {
    hl = r.int(1, 4) * 5;
    ll = hl + r.int(1, 4) * 5;
    hh = ll + r.int(1, 4) * 5;
    lh = hh + r.int(1, 4) * 5;
  } else {
    ll = r.int(1, 4) * 5;
    lh = ll + r.int(1, 3) * 5;
    hl = ll + r.int(1, 3) * 5;
    hh = Math.max(lh, hl) + r.int(1, 4) * 5;
    if (hl <= ll || hh <= lh) hh += 5;
  }
  const options = [
    "Both firms charge a low price",
    "Both firms charge a high price",
    "Firm A charges a high price and Firm B a low price",
    "Firm A charges a low price and Firm B a high price",
  ];
  const correct = dilemma ? options[0] : options[1];
  const why = dilemma
    ? `Whatever the rival does, a low price pays more (${lh} > ${hh} if the rival charges high, ${ll} > ${hl} if it charges low), so both charge low and each earns ${ll} million — less than the ${hh} million each would earn if both charged high.`
    : `Whatever the rival does, a high price pays more (${hh} > ${lh} if the rival charges high, ${hl} > ${ll} if it charges low), so both charge high and each earns ${hh} million.`;
  return textItem(
    `Two firms each choose a high or a low price. If both charge high, each earns ${hh} million birr; if both charge low, each earns ${ll} million birr. If one charges low while the other charges high, the low-price firm earns ${lh} million birr and the high-price firm earns ${hl} million birr. What is the Nash equilibrium?`,
    correct,
    options.filter((o) => o !== correct),
    why,
  );
}

function economicProfitQuestion(r: Rng): GenItem {
  const revenue = r.int(30, 150) * 10_000;
  const explicit = Math.round((revenue * r.int(40, 85)) / 100 / 1000) * 1000;
  const salary = r.int(5, 30) * 10_000;
  const accounting = revenue - explicit;
  const economic = accounting - salary;
  const stem = `Meron left a job paying ${n(salary)} birr a year to run her own café. In its first year the café took in ${n(revenue)} birr and paid ${n(explicit)} birr for rent, wages and supplies.`;
  if (r.next() < 0.5) {
    return numItem({
      q: `${stem} What was the café's economic profit? (A negative answer is an economic loss.)`,
      ans: economic,
      format: birr,
      wrong: [accounting, revenue - salary, accounting + salary, explicit - salary],
      why: `Accounting profit = ${n(revenue)} − ${n(explicit)} = ${n(accounting)} birr. Economic profit also subtracts the ${n(salary)} birr salary she gave up: ${n(economic)} birr.`,
    });
  }
  return numItem({
    q: `${stem} What was the café's accounting profit?`,
    ans: accounting,
    format: birr,
    wrong: [economic, revenue - salary, revenue, accounting + salary],
    why: `Accounting profit counts only money costs: ${n(revenue)} − ${n(explicit)} = ${n(accounting)} birr. (Subtracting the forgone salary too would give the economic profit, ${n(economic)} birr.)`,
  });
}

function diminishingReturnsQuestion(r: Rng): GenItem | null {
  const peak = r.int(2, 4);
  const mp = [r.int(4, 10)];
  for (let w = 2; w <= 6; w++) {
    const prev = mp[mp.length - 1];
    mp.push(w <= peak ? prev + r.int(2, 6) : prev - r.int(2, 6));
  }
  if (mp[5] <= 0) return null;
  const tp: number[] = [];
  for (const m of mp) tp.push((tp[tp.length - 1] ?? 0) + m);
  const stem = `A farm adds workers to a fixed plot of land. Total output (in quintals) with 1, 2, 3, 4, 5 and 6 workers is ${tp.join(", ")}.`;
  const type = r.int(0, 2);
  if (type === 0) {
    const k = r.int(2, 6);
    return numItem({
      q: `${stem} What is the marginal product of the ${ORDINALS[k - 1]} worker?`,
      ans: mp[k - 1],
      format: (x) => `${n(x)} quintals`,
      wrong: [tp[k - 1], tp[k - 1] / k, k < 6 ? mp[k] : mp[k - 2], tp[k - 2]],
      why: `Marginal product = TP(${k}) − TP(${k - 1}) = ${tp[k - 1]} − ${tp[k - 2]} = ${mp[k - 1]} quintals.`,
    });
  }
  if (type === 1) {
    const k = r.int(2, 6);
    const ap = tp[k - 1] / k;
    return numItem({
      q: `${stem} What is the average product per worker when ${k} workers are employed?`,
      ans: ap,
      format: (x) => `${f2(x)} quintals`,
      wrong: [mp[k - 1], tp[k - 1], tp[k - 1] / (k + 1), tp[k - 2] / k],
      why: `Average product = TP ÷ workers = ${tp[k - 1]} ÷ ${k} ${eq(ap, 2)} ${f2(ap)} quintals.`,
    });
  }
  const first = peak + 1;
  const choices = [first, peak, Math.min(6, first + 1) === first ? 1 : first + 1, 1].filter(
    (w, i, all) => w >= 1 && w <= 6 && all.indexOf(w) === i,
  );
  if (choices.length < 4)
    choices.push(
      ...[2, 3, 4, 5, 6].filter((w) => !choices.includes(w)).slice(0, 4 - choices.length),
    );
  return textItem(
    `${stem} Which worker is the first whose marginal product is smaller than the one before, so that diminishing marginal returns set in?`,
    `The ${ORDINALS[first - 1]} worker`,
    choices.filter((w) => w !== first).map((w) => `The ${ORDINALS[w - 1]} worker`),
    `Marginal products are ${mp.join(", ")}. They rise up to the ${ORDINALS[peak - 1]} worker (${mp[peak - 1]}) and first fall with the ${ORDINALS[first - 1]} worker (${mp[first - 1]}).`,
  );
}

const firmGens: Generator[] = [
  gen("cost-table", costTableQuestion),
  gen("profit-maximisation", profitMaxQuestion),
  gen("shutdown-rule", shutdownQuestion),
  gen("concentration", concentrationQuestion),
  gen("monopoly", monopolyQuestion),
  gen("game-theory", gameQuestion),
  gen("economic-profit", economicProfitQuestion),
  gen("diminishing-returns", diminishingReturnsQuestion),
  labelGen(
    "market-structures",
    {
      "perfect competition": [
        "Thousands of farmers sell identical maize at a large market, and none of them can change the price.",
        "Many small producers sell an identical crop, and anyone can start or stop growing it.",
      ],
      monopoly: [
        "A single company holds the only licence to supply electricity, and buyers have no alternative.",
        "A firm owns the patent on a medicine for which there is no substitute.",
      ],
      oligopoly: [
        "Three large firms supply almost all of a country's cement, and each watches the others' prices closely.",
        "A few large mobile network operators compete, and each reacts when a rival changes its prices.",
      ],
      "monopolistic competition": [
        "Many cafés in a city each sell slightly different coffee and snacks, and new cafés open easily.",
        "Hundreds of hair salons compete on style, location and service.",
      ],
    },
    {
      ask: (text) => `Which market structure does this describe? "${text}"`,
      explain: (_text, label) => `This describes ${label}${definer(firmFacts)(label)}`,
      capitalize: true,
    },
  ),
  groupGen(
    "fixed-variable",
    {
      "a fixed cost": [
        "the monthly rent for the bakery",
        "the manager's fixed monthly salary",
        "insurance on the building",
        "interest on the loan used to buy the oven",
      ],
      "a variable cost": [
        "flour for each batch of bread",
        "packaging for each loaf",
        "fuel for the delivery van, which rises with the number of deliveries",
        "pay for extra bakers hired on busy days",
      ],
    },
    {
      ask: (label) => `For a bakery, which of these is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-4 Macroeconomic Indicators ───────────────────────── */

const macroFacts: FactRow[] = [
  [
    "gross domestic product (GDP)",
    "the market value of all final goods and services produced within a country in a given period",
    undefined,
    "output",
  ],
  [
    "gross national income (GNI)",
    "the total income earned by a country's residents, including net income from abroad",
    undefined,
    "output",
  ],
  [
    "nominal GDP",
    "GDP measured at the prices of the year in which the output was produced",
    undefined,
    "output",
  ],
  [
    "real GDP",
    "GDP measured at the constant prices of a base year, so it changes only when output changes",
    undefined,
    "output",
  ],
  ["GDP per capita", "GDP divided by the population", undefined, "output"],
  [
    "the GDP deflator",
    "nominal GDP divided by real GDP, times 100, a measure of the overall price level",
    undefined,
    "output",
  ],
  [
    "the expenditure approach",
    "measuring GDP by adding consumption, investment, government purchases and net exports",
    undefined,
    "measure",
  ],
  [
    "the income approach",
    "measuring GDP by adding the wages, rent, interest and profits earned in production",
    undefined,
    "measure",
  ],
  [
    "the value-added approach",
    "measuring GDP by adding the value each producer adds at every stage of production",
    undefined,
    "measure",
  ],
  [
    "intermediate goods",
    "goods used up in making other goods, which are left out of GDP to avoid double counting",
    undefined,
    "measure",
  ],
  [
    "transfer payments",
    "payments such as pensions that are not made in exchange for current production, so they are left out of GDP",
    undefined,
    "measure",
  ],
  [
    "net exports",
    "the value of a country's exports minus the value of its imports",
    undefined,
    "measure",
  ],
  ["inflation", "a sustained rise in the general price level", undefined, "price"],
  ["deflation", "a sustained fall in the general price level", undefined, "price"],
  [
    "disinflation",
    "a fall in the rate of inflation while prices are still rising",
    undefined,
    "price",
  ],
  [
    "the Consumer Price Index",
    "an index of the cost of a fixed basket of goods and services bought by a typical household",
    undefined,
    "price",
  ],
  [
    "hyperinflation",
    "extremely rapid inflation, often defined as prices rising by more than 50% a month",
    undefined,
    "price",
  ],
  [
    "stagflation",
    "high inflation combined with high unemployment and slow growth",
    undefined,
    "price",
  ],
  [
    "frictional unemployment",
    "short-term unemployment while people search for a first job or move between jobs",
    undefined,
    "unemployment",
  ],
  [
    "structural unemployment",
    "unemployment caused by a mismatch between workers' skills or location and the jobs available",
    undefined,
    "unemployment",
  ],
  [
    "cyclical unemployment",
    "unemployment caused by a fall in total spending during a recession",
    undefined,
    "unemployment",
  ],
  [
    "seasonal unemployment",
    "unemployment that occurs at certain times of year, such as after the harvest",
    undefined,
    "unemployment",
  ],
  [
    "the labour force",
    "everyone of working age who either has a job or is actively looking for one",
    undefined,
    "unemployment",
  ],
  [
    "a recession",
    "a period of falling real GDP, often defined as two quarters of decline in a row",
    undefined,
    "cycle",
  ],
  ["an expansion", "a period in which real GDP is growing", undefined, "cycle"],
  [
    "a peak",
    "the highest point of the business cycle, just before output starts to fall",
    undefined,
    "cycle",
  ],
  [
    "a trough",
    "the lowest point of the business cycle, just before output starts to recover",
    undefined,
    "cycle",
  ],
];

const macroDef = definer(macroFacts);

function gdpExpenditureQuestion(r: Rng): GenItem {
  const c = r.int(40, 180) * 5;
  const i = r.int(10, 60) * 5;
  const g = r.int(10, 60) * 5;
  const x = r.int(4, 40) * 5;
  const m = r.int(6, 60) * 5;
  const gdp = c + i + g + x - m;
  return numItem({
    q: `Suppose an economy's spending in one year, in billions of birr, is: household consumption ${c}, investment ${i}, government purchases ${g}, exports ${x} and imports ${m}. What is its GDP?`,
    ans: gdp,
    format: billion,
    wrong: [c + i + g + x + m, c + i + g + x, c + i + g, c + i + g - x + m],
    why: `GDP = C + I + G + (X − M) = ${c} + ${i} + ${g} + (${x} − ${m}) = ${n(gdp)} billion birr.`,
  });
}

function valueAddedQuestion(r: Rng): GenItem {
  const s1 = r.int(4, 20) * 50;
  const s2 = s1 + r.int(2, 10) * 50;
  const s3 = s2 + r.int(2, 12) * 50;
  const chain = `A farmer grows wheat (using no bought-in inputs) and sells it to a miller for ${n(s1)} birr; the miller sells the flour to a baker for ${n(s2)} birr; the baker sells the bread to consumers for ${n(s3)} birr.`;
  const type = r.int(0, 2);
  if (type === 0) {
    return numItem({
      q: `${chain} How much do these activities add to GDP?`,
      ans: s3,
      format: birr,
      wrong: [s1 + s2 + s3, s2 + s3, s3 - s1, s1 + s2],
      why: `Only the final good counts: ${n(s3)} birr. It equals the sum of the value added at each stage: ${n(s1)} + ${n(s2 - s1)} + ${n(s3 - s2)} = ${n(s3)} birr.`,
    });
  }
  const miller = type === 1;
  const added = miller ? s2 - s1 : s3 - s2;
  return numItem({
    q: `${chain} What value does the ${miller ? "miller" : "baker"} add?`,
    ans: added,
    format: birr,
    wrong: miller ? [s2, s1, s3 - s1, s3 - s2] : [s3, s3 - s1, s2 - s1, s2],
    why: miller
      ? `Value added = sales − purchases from other firms = ${n(s2)} − ${n(s1)} = ${n(added)} birr.`
      : `Value added = sales − purchases from other firms = ${n(s3)} − ${n(s2)} = ${n(added)} birr.`,
  });
}

function deflatorQuestion(r: Rng): GenItem {
  const real = r.int(5, 100) * 20;
  const deflator = r.pick([80, 110, 120, 125, 150, 160, 200, 250]);
  const nominal = (real * deflator) / 100;
  if (r.next() < 0.5) {
    return numItem({
      q: `A country's nominal GDP is ${n(nominal)} billion birr and its GDP deflator is ${deflator} (base year = 100). What is its real GDP?`,
      ans: real,
      format: billion,
      // nominal ÷ deflator is the slip of forgetting "× 100".
      wrong: [(nominal * deflator) / 100, nominal / deflator, nominal, nominal + (nominal - real)],
      why: `Real GDP = nominal GDP ÷ deflator × 100 = ${n(nominal)} ÷ ${deflator} × 100 = ${n(real)} billion birr.`,
    });
  }
  return numItem({
    q: `A country's nominal GDP is ${n(nominal)} billion birr and its real GDP, at base-year prices, is ${n(real)} billion birr. What is the GDP deflator?`,
    ans: deflator,
    format: f1,
    wrong: [(real / nominal) * 100, nominal - real, deflator - 100, deflator + 10],
    why: `GDP deflator = nominal ÷ real × 100 = ${n(nominal)} ÷ ${n(real)} × 100 = ${deflator}.`,
  });
}

function growthRateQuestion(r: Rng): GenItem | null {
  const y1 = r.int(100, 900) * 10;
  const y2 = Math.round(y1 * (1 + r.int(-30, 120) / 1000));
  if (y2 === y1) return null;
  const rate = ((y2 - y1) / y1) * 100;
  return numItem({
    q: `A country's real GDP was ${n(y1)} billion birr last year and is ${n(y2)} billion birr this year. What was the growth rate of real GDP?`,
    ans: rate,
    format: pct1,
    wrong: [((y2 - y1) / y2) * 100, (y2 / y1) * 100, rate * 10, -rate],
    why: `Growth = (${n(y2)} − ${n(y1)}) ÷ ${n(y1)} × 100 ${eq(rate, 1)} ${pct1(rate)}.`,
  });
}

const BASKET: ReadonlyArray<readonly [string, string]> = [
  ["teff", "kg"],
  ["cooking oil", "litre"],
  ["sugar", "kg"],
  ["onions", "kg"],
  ["coffee", "kg"],
];

function cpiQuestion(r: Rng): GenItem | null {
  if (r.next() < 0.4) {
    const before = r.int(100, 300);
    const after = before + r.int(-5, 60);
    if (after === before) return null;
    const rate = ((after - before) / before) * 100;
    return numItem({
      q: `A country's Consumer Price Index rose from ${before} last year to ${after} this year. What was the inflation rate?`,
      ans: rate,
      format: pct1,
      wrong: [after - before, ((after - before) / after) * 100, after - 100, rate * 2],
      why: `Inflation = (${after} − ${before}) ÷ ${before} × 100 ${eq(rate, 1)} ${pct1(rate)}.`,
    });
  }
  const items = r.sample(BASKET, 3).map(([name, unit]) => {
    const qty = r.int(2, 12);
    const p0 = r.int(4, 30) * 5;
    const p1 = p0 + r.int(0, 8) * 5;
    return { name, unit, qty, p0, p1 };
  });
  const cost0 = sum(items.map((it) => it.qty * it.p0));
  const cost1 = sum(items.map((it) => it.qty * it.p1));
  if (cost0 === cost1) return null;
  const cpi = (cost1 / cost0) * 100;
  const average = (sum(items.map((it) => it.p1 / it.p0)) / items.length) * 100;
  const basket = listJoin(
    items.map((it) => `${it.qty} ${it.unit === "kg" ? "kg" : "litres"} of ${it.name}`),
  );
  const prices = (key: "p0" | "p1") =>
    listJoin(items.map((it) => `${it[key]} birr per ${it.unit} of ${it.name}`));
  return numItem({
    q: `Suppose a price index uses a basket of ${basket}. In the base year prices were ${prices("p0")}; this year they are ${prices("p1")}. With the base year = 100, what is this year's index?`,
    ans: cpi,
    format: f1,
    wrong: [average, cost1 - cost0, (cost0 / cost1) * 100, cpi - 100],
    why: `Basket cost: base year ${n(cost0)} birr, this year ${n(cost1)} birr. Index = ${n(cost1)} ÷ ${n(cost0)} × 100 ${eq(cpi, 1)} ${f1(cpi)}.`,
  });
}

function labourQuestion(r: Rng): GenItem {
  const working = r.int(40, 200) * 100;
  const labourForce = Math.round((working * r.int(55, 85)) / 100);
  const unemployed = Math.round((labourForce * r.int(3, 25)) / 100);
  const employed = labourForce - unemployed;
  const stem = `In a town, ${n(working)} people are of working age. ${n(employed)} of them have jobs, ${n(unemployed)} are actively looking for work, and the rest are not looking for work.`;
  if (r.next() < 0.55) {
    const rate = (unemployed / labourForce) * 100;
    return numItem({
      q: `${stem} What is the unemployment rate?`,
      ans: rate,
      format: pct1,
      wrong: [
        (unemployed / working) * 100,
        (unemployed / employed) * 100,
        ((working - employed) / working) * 100,
        rate * 2,
      ],
      why: `Labour force = ${n(employed)} + ${n(unemployed)} = ${n(labourForce)}. Unemployment rate = ${n(unemployed)} ÷ ${n(labourForce)} × 100 ${eq(rate, 1)} ${pct1(rate)}.`,
    });
  }
  const rate = (labourForce / working) * 100;
  return numItem({
    q: `${stem} What is the labour force participation rate?`,
    ans: rate,
    format: pct1,
    wrong: [
      (employed / working) * 100,
      100 - rate,
      (unemployed / working) * 100,
      (employed / labourForce) * 100,
    ],
    why: `Labour force = ${n(employed)} + ${n(unemployed)} = ${n(labourForce)}. Participation rate = ${n(labourForce)} ÷ ${n(working)} × 100 ${eq(rate, 1)} ${pct1(rate)}.`,
  });
}

function perCapitaQuestion(r: Rng): GenItem {
  const population = r.int(2, 150);
  const perHead = r.int(2, 80) * 1000;
  const gdp = (population * perHead) / 1000;
  return numItem({
    q: `A country's GDP is ${n(gdp)} billion birr and its population is ${population} million. What is its GDP per person?`,
    ans: perHead,
    format: birr,
    wrong: [perHead * 1000, perHead / 1000, perHead / 10, population * 1000],
    why: `${n(gdp)} billion ÷ ${population} million = ${n(gdp)} × 1,000 ÷ ${population} = ${n(perHead)} birr per person.`,
  });
}

const macroGens: Generator[] = [
  gen("gdp-expenditure", gdpExpenditureQuestion),
  gen("value-added", valueAddedQuestion),
  gen("gdp-deflator", deflatorQuestion),
  gen("growth-rate", growthRateQuestion),
  gen("price-index", cpiQuestion),
  gen("labour-market", labourQuestion),
  gen("gdp-per-capita", perCapitaQuestion),
  labelGen(
    "unemployment-types",
    {
      "frictional unemployment": [
        "A graduate spends two months searching for her first job.",
        "An accountant quits to look for a better-paid job and is between jobs.",
      ],
      "structural unemployment": [
        "Typists lose their jobs when offices switch to computers, and they lack computer skills.",
        "Workers from a closed textile mill lack the skills that the new factories need.",
      ],
      "cyclical unemployment": [
        "Factories lay off workers because spending falls during a recession.",
        "Builders lose their jobs as demand for new houses collapses in an economic downturn.",
      ],
      "seasonal unemployment": [
        "Farm workers have no work in the months after the harvest.",
        "Tour guides are out of work in the rainy season when few tourists come.",
      ],
    },
    {
      ask: (text) => `Which type of unemployment is this? "${text}"`,
      explain: (_text, label) => `This is ${label}${macroDef(label)}`,
      capitalize: true,
    },
  ),
  groupGen(
    "in-gdp",
    {
      "counted in this year's GDP": [
        "a new house built this year",
        "a haircut at a barber's shop",
        "a new tractor bought by a farmer this year",
        "a meal served in a restaurant",
        "a new bridge built by the government",
      ],
      "left out of this year's GDP": [
        "a second-hand car sold this year",
        "a pension paid to a retired teacher",
        "buying shares in a company",
        "flour bought by a bakery to make bread",
        "unpaid cooking and cleaning at home",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  labelGen(
    "business-cycle",
    {
      "a recession": [
        "Real GDP falls for two quarters in a row and unemployment rises.",
        "Firms cut output and lay off workers as spending falls for months.",
      ],
      "an expansion": [
        "Output and employment grow steadily for several years.",
        "Factories hire more workers as sales keep rising year after year.",
      ],
      "a peak": [
        "Growth reaches its highest point, and the economy is about to slow down.",
        "After years of growth, output is at its highest and is about to turn down.",
      ],
      "a trough": [
        "Output has stopped falling and is about to start recovering.",
        "The economy reaches its lowest point before growth returns.",
      ],
    },
    {
      ask: (text) => `Which phase of the business cycle does this describe? "${text}"`,
      explain: (_text, label) => `This describes ${label}${macroDef(label)}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-5 Fiscal & Monetary Policy ───────────────────────── */

// No umbrella terms ("fiscal policy", "monetary policy") next to their own subtypes: a pairing such as
// "Expansionary fiscal policy — the government's use of spending and taxation" would be defensible.
const policyFacts: FactRow[] = [
  [
    "expansionary fiscal policy",
    "a deliberate decision by the government to raise its spending or cut taxes in order to increase total demand",
    undefined,
    "stance",
  ],
  [
    "contractionary fiscal policy",
    "a deliberate decision by the government to cut its spending or raise taxes in order to reduce total demand",
    undefined,
    "stance",
  ],
  [
    "expansionary monetary policy",
    "central bank action, such as cutting interest rates, that makes money cheaper and more plentiful in order to increase total demand",
    undefined,
    "stance",
  ],
  [
    "contractionary monetary policy",
    "central bank action, such as raising interest rates, that makes money dearer and scarcer in order to reduce total demand",
    undefined,
    "stance",
  ],
  [
    "automatic stabilisers",
    "taxes and transfers that change by themselves with the business cycle, softening booms and slumps without new decisions",
    undefined,
    "budget",
  ],
  [
    "crowding out",
    "the fall in private investment that happens when government borrowing pushes up interest rates",
    undefined,
    "budget",
  ],
  [
    "a budget deficit",
    "a year in which government spending is greater than government revenue",
    undefined,
    "budget",
  ],
  [
    "a budget surplus",
    "a year in which government revenue is greater than government spending",
    undefined,
    "budget",
  ],
  [
    "a balanced budget",
    "a year in which government spending equals government revenue",
    undefined,
    "budget",
  ],
  [
    "public debt",
    "the total amount the government owes, built up from past borrowing",
    undefined,
    "budget",
  ],
  [
    "a progressive tax",
    "a tax that takes a larger share of income as income rises",
    undefined,
    "tax",
  ],
  [
    "a regressive tax",
    "a tax that takes a larger share of income from people with lower incomes",
    undefined,
    "tax",
  ],
  [
    "a proportional tax",
    "a tax that takes the same share of income at every income level",
    undefined,
    "tax",
  ],
  [
    "a direct tax",
    "a tax paid straight to the government by the person or firm it falls on, such as income tax",
    undefined,
    "tax",
  ],
  [
    "an indirect tax",
    "a tax on goods and services that sellers collect from buyers and pass on to the government",
    undefined,
    "tax",
  ],
  [
    "the central bank",
    "the institution that issues a country's currency and conducts monetary policy, such as the National Bank of Ethiopia",
    undefined,
    "monetary",
  ],
  [
    "open market operations",
    "the central bank's buying and selling of government securities to change the money supply",
    undefined,
    "monetary",
  ],
  [
    "the reserve requirement",
    "the minimum share of deposits that commercial banks must keep as reserves",
    undefined,
    "monetary",
  ],
  [
    "the money multiplier",
    "the largest amount of deposits the banking system can create from each birr of reserves, equal to 1 ÷ the reserve ratio",
    undefined,
    "monetary",
  ],
  [
    "a medium of exchange",
    "the role of money as something accepted in payment for goods and services",
    undefined,
    "money",
  ],
  [
    "a unit of account",
    "the role of money as a common measure of the value of goods and services",
    undefined,
    "money",
  ],
  [
    "a store of value",
    "the role of money as a way to keep purchasing power for the future",
    undefined,
    "money",
  ],
  [
    "a standard of deferred payment",
    "the role of money as the unit in which future payments and debts are agreed",
    undefined,
    "money",
  ],
];

const policyDef = definer(policyFacts);

function multiplierQuestion(r: Rng): GenItem {
  const mpc = r.pick([0.5, 0.6, 0.75, 0.8, 0.9]);
  const k = 1 / (1 - mpc);
  const taxK = mpc / (1 - mpc);
  const change = r.int(2, 40) * 5;
  const stem = `In a simple closed economy, the marginal propensity to consume (MPC) is ${n(mpc)}.`;
  const kText = `The spending multiplier is 1 ÷ (1 − ${n(mpc)}) = ${n(k)}`;
  // Two decimals, so the working shows exactly the figure in the right option (172.5, not 172).
  const bn = (x: number) => `${f2(x)} billion birr`;
  const type = r.int(0, 4);
  if (type === 0) {
    return numItem({
      q: `${stem} What is the government spending multiplier?`,
      ans: k,
      format: f2,
      wrong: [1 / mpc, taxK, 1 - mpc, mpc],
      why: `${kText}.`,
    });
  }
  if (type === 1) {
    return numItem({
      q: `${stem} If government purchases rise by ${change} billion birr, by how much does equilibrium output rise?`,
      ans: k * change,
      format: bn,
      wrong: [change, taxK * change, mpc * change, change / mpc],
      why: `${kText}, so output rises by ${n(k)} × ${change} = ${bn(k * change)}.`,
    });
  }
  if (type === 2) {
    return numItem({
      q: `${stem} If taxes are cut by ${change} billion birr, by how much does equilibrium output rise?`,
      ans: taxK * change,
      format: bn,
      wrong: [k * change, change, mpc * change, (1 - mpc) * change],
      why: `The tax multiplier is MPC ÷ (1 − MPC) = ${n(mpc)} ÷ ${n(1 - mpc)} = ${n(taxK)}: part of a tax cut is saved, so output rises by ${n(taxK)} × ${change} = ${bn(taxK * change)}.`,
    });
  }
  if (type === 3) {
    return numItem({
      q: `${stem} If government purchases and taxes both rise by ${change} billion birr, by how much does equilibrium output change?`,
      ans: change,
      format: bn,
      wrong: [k * change, taxK * change, 0, 2 * k * change],
      why: `Spending adds ${n(k)} × ${change} = ${f2(k * change)} and the tax rise removes ${n(taxK)} × ${change} = ${f2(taxK * change)}, a net rise of ${change} billion birr: the balanced-budget multiplier is 1.`,
    });
  }
  return numItem({
    q: `${stem} Output is ${change} billion birr below its full-employment level. How much extra government spending would close the gap?`,
    ans: change / k,
    format: bn,
    wrong: [change, change * k, change * mpc, change / taxK],
    why: `${kText}, so spending must rise by ${change} ÷ ${n(k)} = ${bn(change / k)}.`,
  });
}

function moneyMultiplierQuestion(r: Rng): GenItem {
  const reserve = r.pick([5, 10, 12.5, 20, 25]);
  const m = 100 / reserve;
  const deposit = r.int(2, 100) * 1000;
  const stem = `Commercial banks must keep ${n(reserve)}% of deposits as reserves and lend out the rest. A customer deposits ${n(deposit)} birr of new cash.`;
  const type = r.int(0, 2);
  if (type === 0) {
    return numItem({
      q: `${stem} What is the money multiplier?`,
      ans: m,
      format: f2,
      wrong: [reserve, reserve / 100, 1 - reserve / 100, m - 1],
      why: `Money multiplier = 1 ÷ reserve ratio = 1 ÷ ${n(reserve / 100)} = ${n(m)}.`,
    });
  }
  if (type === 1) {
    return numItem({
      q: `${stem} If banks lend out all excess reserves and every loan is redeposited, what is the largest total amount of deposits that can result, including the original deposit?`,
      ans: deposit * m,
      format: birr,
      wrong: [deposit * (m - 1), (deposit * reserve) / 100, deposit, deposit * (1 - reserve / 100)],
      why: `Total deposits = deposit × money multiplier = ${n(deposit)} × ${n(m)} = ${n(deposit * m)} birr.`,
    });
  }
  return numItem({
    q: `${stem} How much can the first bank lend out from this deposit?`,
    ans: deposit * (1 - reserve / 100),
    format: birr,
    wrong: [(deposit * reserve) / 100, deposit * m, deposit, deposit * (m - 1)],
    why: `The bank must keep ${n(reserve)}% (${n((deposit * reserve) / 100)} birr) and may lend the rest: ${n(deposit)} − ${n((deposit * reserve) / 100)} = ${n(deposit * (1 - reserve / 100))} birr.`,
  });
}

function vatQuestion(r: Rng): GenItem {
  const rate = r.pick([10, 15, 20]);
  const type = r.int(0, 2);
  if (type <= 1) {
    const base = r.int(2, 250) * 20;
    const tax = (base * rate) / 100;
    const total = base + tax;
    if (type === 0) {
      return numItem({
        q: `Suppose VAT is charged at ${rate}%. A shirt costs ${n(base)} birr before VAT. How much does the buyer pay including VAT?`,
        ans: total,
        format: birr,
        wrong: [tax, base + rate, base - tax, total + tax],
        why: `VAT = ${rate}% × ${n(base)} = ${n(tax)} birr, so the buyer pays ${n(base)} + ${n(tax)} = ${n(total)} birr.`,
      });
    }
    return numItem({
      q: `Suppose VAT is charged at ${rate}%. A receipt shows a total of ${n(total)} birr including VAT. How much of that total is VAT?`,
      ans: tax,
      format: (x) => birr2(x),
      wrong: [(total * rate) / 100, base, total - base * (1 - rate / 100), tax * 2],
      why: `The total is ${100 + rate}% of the pre-VAT price: ${n(total)} ÷ ${n(1 + rate / 100)} = ${n(base)} birr. VAT = ${n(total)} − ${n(base)} = ${n(tax)} birr. (Taking ${rate}% of the total would overstate it.)`,
    });
  }
  const s1 = r.int(4, 20) * 100;
  const s2 = s1 + r.int(2, 10) * 100;
  const s3 = s2 + r.int(2, 10) * 100;
  const due = ((s2 - s1) * rate) / 100;
  return numItem({
    q: `Suppose VAT is charged at ${rate}% on every sale, and each business deducts the VAT it paid on its own purchases. A farmer sells wheat to a miller for ${n(s1)} birr, the miller sells flour to a baker for ${n(s2)} birr, and the baker sells bread to consumers for ${n(s3)} birr (all before VAT). How much VAT does the miller pay over to the tax authority?`,
    ans: due,
    format: birr,
    wrong: [(s2 * rate) / 100, (s3 * rate) / 100, (s1 * rate) / 100, ((s3 - s2) * rate) / 100],
    why: `The miller charges ${rate}% × ${n(s2)} = ${n((s2 * rate) / 100)} birr and deducts the ${n((s1 * rate) / 100)} birr paid on the wheat: ${n(due)} birr, which is ${rate}% of the miller's value added (${n(s2 - s1)} birr).`,
  });
}

function incomeTaxQuestion(r: Rng): GenItem | null {
  const free = r.pick([1000, 2000, 3000]);
  const band = r.pick([4000, 5000, 6000]);
  const low = r.pick([10, 15]);
  const high = r.pick([25, 30, 35]);
  const income = r.int(Math.ceil((free + 500) / 100), 400) * 100;
  const inBand = Math.min(Math.max(income - free, 0), band);
  const above = Math.max(income - free - band, 0);
  const tax = (inBand * low + above * high) / 100;
  const schedule = `Suppose a country taxes monthly income at 0% on the first ${n(free)} birr, ${low}% on the next ${n(band)} birr, and ${high}% on everything above ${n(free + band)} birr.`;
  const working = `${low}% × ${n(inBand)}${above > 0 ? ` + ${high}% × ${n(above)}` : ""} = ${n(tax)} birr`;
  const type = r.int(0, 2);
  if (type === 0) {
    return numItem({
      q: `${schedule} How much tax does someone earning ${n(income)} birr a month pay?`,
      ans: tax,
      format: birr,
      wrong: [
        (income * (above > 0 ? high : low)) / 100,
        ((income - free) * (above > 0 ? high : low)) / 100,
        (income * low) / 100,
        tax + (free * low) / 100,
      ],
      why: `Only the income in each band is taxed at that band's rate: ${working}.`,
    });
  }
  if (type === 1) {
    const average = (tax / income) * 100;
    return numItem({
      q: `${schedule} What is the average tax rate of someone earning ${n(income)} birr a month?`,
      ans: average,
      format: pct1,
      wrong: [above > 0 ? high : low, (tax / (income - free)) * 100, average * 2, 100 - average],
      why: `Tax = ${working}; average rate = ${n(tax)} ÷ ${n(income)} × 100 ${eq(average, 1)} ${pct1(average)}.`,
    });
  }
  const marginal = above > 0 ? high : low;
  const average = (tax / income) * 100;
  const options = [`${marginal}%`, `${above > 0 ? low : high}%`, "0%", pct1(average)];
  if (new Set(options).size < 4) return null;
  return textItem(
    `${schedule} What is the marginal tax rate of someone earning ${n(income)} birr a month?`,
    options[0],
    options.slice(1),
    `The marginal rate is the rate on the next birr earned: ${n(income)} birr falls in the ${marginal}% band. (The average rate is only ${pct1(average)}.)`,
  );
}

function budgetQuestion(r: Rng): GenItem | null {
  const revenue = r.int(40, 400) * 5;
  const spending = revenue + r.int(-20, 60) * 5;
  if (spending === revenue) return null;
  const gdp = r.int(10, 60) * 100;
  const gap = Math.abs(spending - revenue);
  const type = r.int(0, 2);
  if (type === 0) {
    const correct =
      spending > revenue
        ? `A deficit of ${n(gap)} billion birr`
        : `A surplus of ${n(gap)} billion birr`;
    return textItem(
      `A government collects ${n(revenue)} billion birr in revenue and spends ${n(spending)} billion birr in a year. What is its budget balance?`,
      correct,
      [
        spending > revenue
          ? `A surplus of ${n(gap)} billion birr`
          : `A deficit of ${n(gap)} billion birr`,
        `A deficit of ${n(spending + revenue)} billion birr`,
        "A balanced budget",
      ],
      `Revenue − spending = ${n(revenue)} − ${n(spending)} = ${n(revenue - spending)} billion birr: ${spending > revenue ? "spending exceeds revenue, a deficit" : "revenue exceeds spending, a surplus"}.`,
    );
  }
  if (type === 1) {
    if (spending < revenue) return null;
    const share = (gap / gdp) * 100;
    return numItem({
      q: `A government collects ${n(revenue)} billion birr and spends ${n(spending)} billion birr in a year, and GDP is ${n(gdp)} billion birr. What is the budget deficit as a share of GDP?`,
      ans: share,
      format: pct1,
      wrong: [
        (spending / gdp) * 100,
        (gap / spending) * 100,
        (gap / revenue) * 100,
        (revenue / gdp) * 100,
      ],
      why: `Deficit = ${n(spending)} − ${n(revenue)} = ${n(gap)} billion birr; ${n(gap)} ÷ ${n(gdp)} × 100 ${eq(share, 1)} ${pct1(share)} of GDP.`,
    });
  }
  const debt = r.int(10, 120) * 50;
  const ratio = (debt / gdp) * 100;
  return numItem({
    q: `A government owes ${n(debt)} billion birr in total, and GDP is ${n(gdp)} billion birr. What is the debt-to-GDP ratio?`,
    ans: ratio,
    format: pct1,
    wrong: [(gdp / debt) * 100, ratio / 10, ratio * 10, 100 - ratio],
    why: `${n(debt)} ÷ ${n(gdp)} × 100 ${eq(ratio, 1)} ${pct1(ratio)}.`,
  });
}

function realInterestQuestion(r: Rng): GenItem {
  const nominal = r.int(2, 30) / 2;
  const inflation = r.int(0, 50) / 2;
  const real = nominal - inflation;
  return numItem({
    q: `A bank pays a nominal interest rate of ${f1(nominal)}% a year on savings, and inflation is ${f1(inflation)}% a year. Approximately what is the real interest rate?`,
    ans: real,
    format: pct1,
    wrong: [nominal + inflation, inflation - nominal, nominal, nominal * 2],
    why: `Real interest rate ≈ nominal rate − inflation = ${f1(nominal)}% − ${f1(inflation)}% = ${pct1(real)}${
      real < 0 ? ": savings lose purchasing power" : ""
    }.`,
  });
}

function bondQuestion(r: Rng): GenItem {
  const coupon = r.pick([50, 60, 80, 100, 120, 150, 200]);
  const [i1, i2] = r.sample([2, 4, 5, 8, 10], 2);
  const p1 = (coupon * 100) / i1;
  const p2 = (coupon * 100) / i2;
  const stem = `A bond pays ${coupon} birr a year for ever and is never repaid.`;
  if (r.next() < 0.5) {
    return numItem({
      q: `${stem} If the market interest rate is ${i1}%, what is the bond worth?`,
      ans: p1,
      format: birr,
      wrong: [coupon * i1, coupon * (1 + i1 / 100), (coupon * 100) / (i1 * 2), p1 / 10],
      why: `A bond paying the same amount for ever is worth payment ÷ interest rate = ${coupon} ÷ ${n(i1 / 100)} = ${n(p1)} birr.`,
    });
  }
  const direction = p2 > p1 ? "rises" : "falls";
  const opposite = p2 > p1 ? "falls" : "rises";
  return textItem(
    `${stem} The market interest rate changes from ${i1}% to ${i2}%. What happens to the bond's price?`,
    `It ${direction} from ${n(p1)} to ${n(p2)} birr`,
    [
      `It ${opposite} from ${n(p1)} to ${n(p2)} birr`,
      `It ${opposite} from ${n(p1)} to ${n((coupon * 100) / (i1 + i2))} birr`,
      `It stays at ${n(p1)} birr, because the payment does not change`,
    ],
    `Price = ${coupon} ÷ interest rate: ${coupon} ÷ ${n(i1 / 100)} = ${n(p1)} and ${coupon} ÷ ${n(i2 / 100)} = ${n(p2)} birr. Bond prices move opposite to interest rates.`,
  );
}

function quantityTheoryQuestion(r: Rng): GenItem | null {
  const money = r.int(4, 30);
  const output = r.int(0, 12);
  const velocity = r.next() < 0.5 ? 0 : r.int(-3, 3);
  const inflation = money + velocity - output;
  if (inflation < 0) return null;
  const vTerm = velocity === 0 ? "+ 0" : velocity > 0 ? `+ ${velocity}` : `− ${-velocity}`;
  const vText =
    velocity === 0
      ? "the velocity of money stays constant"
      : `the velocity of money ${velocity > 0 ? "rises" : "falls"} by ${Math.abs(velocity)}%`;
  return numItem({
    q: `In one year the money supply grows by ${money}%, real output grows by ${output}%, and ${vText}. According to the quantity theory of money (MV = PY), approximately what is the inflation rate?`,
    ans: inflation,
    format: (x) => `${n(x)}%`,
    wrong: [money, money + output + velocity, money - velocity - output, output - money],
    why: `% change in M + % change in V ≈ % change in P + % change in Y, so inflation ≈ ${money} ${vTerm} − ${output} = ${n(inflation)}%.`,
  });
}

const policyGens: Generator[] = [
  gen("multipliers", multiplierQuestion),
  gen("money-multiplier", moneyMultiplierQuestion),
  gen("vat", vatQuestion),
  gen("income-tax", incomeTaxQuestion),
  gen("budget", budgetQuestion),
  gen("real-interest", realInterestQuestion),
  gen("bond-prices", bondQuestion),
  gen("quantity-theory", quantityTheoryQuestion),
  labelGen(
    "policy-moves",
    {
      "expansionary fiscal policy": [
        "The government builds new roads and schools to create jobs during a slump.",
        "Income tax rates are cut to boost household spending.",
      ],
      "contractionary fiscal policy": [
        "The government cuts its own spending to cool an overheating economy.",
        "VAT is raised to reduce total spending.",
      ],
      "expansionary monetary policy": [
        "The central bank lowers its policy interest rate.",
        "The central bank buys government bonds from commercial banks.",
        "The central bank lowers the reserve requirement.",
      ],
      "contractionary monetary policy": [
        "The central bank raises its policy interest rate to fight inflation.",
        "The central bank sells government bonds to commercial banks.",
        "The central bank raises the reserve requirement.",
      ],
    },
    {
      ask: (move) => `Which kind of policy is this? "${move}"`,
      explain: (_move, label) => `This is ${label}${policyDef(label)}`,
      capitalize: true,
    },
  ),
  labelGen(
    "money-functions",
    {
      "a medium of exchange": [
        "paying 50 birr for a minibus taxi ride",
        "selling teff for birr and using the birr to buy a radio",
      ],
      "a unit of account": [
        "a shop pricing a shirt at 800 birr so customers can compare prices",
        "a business recording all its sales in birr to compare this year with last year",
      ],
      "a store of value": [
        "saving birr in a bank account to spend next year",
        "keeping some birr at home for an emergency months from now",
      ],
      "a standard of deferred payment": [
        "agreeing to repay a 10,000-birr loan in a year's time",
        "signing a contract to pay 2,000 birr rent at the end of each month for a year",
      ],
    },
    {
      ask: (use) => `Which function of money does this show: ${use}?`,
      explain: (use, label) => `${use} uses money as ${label}${policyDef(label)}`,
      capitalize: true,
    },
  ),
  groupGen(
    "tax-types",
    {
      "a progressive tax": [
        "an income tax whose rate rises from 10% to 35% as income rises",
        "a tax that charges 0% on the first 2,000 birr of income and 20% on the rest",
      ],
      "a regressive tax": [
        "a fixed charge of 500 birr on every adult, whatever their income",
        "a tax on basic food, on which poorer families spend a larger share of their income",
      ],
      "a proportional tax": [
        "a flat 15% tax on all income",
        "a tax that takes 10% of every household's income, rich or poor",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-6 Development Economics ───────────────────────── */

const developmentFacts: FactRow[] = [
  ["economic growth", "an increase in a country's real output over time", undefined, "idea"],
  [
    "economic development",
    "a broad improvement in living standards, including health, education and freedom, not just income",
    undefined,
    "idea",
  ],
  [
    "sustainable development",
    "development that meets present needs without harming the ability of future generations to meet theirs",
    undefined,
    "idea",
  ],
  [
    "absolute poverty",
    "lacking the income needed for basic needs such as food, shelter and clothing",
    undefined,
    "idea",
  ],
  [
    "relative poverty",
    "having much less income than most people in one's own society",
    undefined,
    "idea",
  ],
  [
    "human capital",
    "the knowledge, skills and health that make workers productive",
    undefined,
    "idea",
  ],
  [
    "the vicious circle of poverty",
    "the cycle in which low income leads to low saving and investment, which keeps income low",
    undefined,
    "idea",
  ],
  [
    "the informal sector",
    "economic activity that is not registered, taxed or regulated by the government",
    undefined,
    "idea",
  ],
  [
    "the Human Development Index",
    "a UNDP index that combines life expectancy, education and income per person",
    undefined,
    "measure",
  ],
  [
    "GNI per capita at purchasing power parity",
    "national income per person, adjusted for differences in price levels between countries",
    undefined,
    "measure",
  ],
  [
    "the Gini coefficient",
    "a measure of income inequality from 0 (complete equality) to 1 (one person has all the income)",
    undefined,
    "measure",
  ],
  [
    "the Lorenz curve",
    "a graph of the cumulative share of income received by the cumulative share of the population",
    undefined,
    "measure",
  ],
  [
    "the poverty headcount ratio",
    "the share of the population living below the poverty line",
    undefined,
    "measure",
  ],
  [
    "the Multidimensional Poverty Index",
    "an index of poverty based on deprivations in health, education and living standards",
    undefined,
    "measure",
  ],
  [
    "Rostow's stages of growth",
    "the theory that countries pass through five stages, from traditional society to the age of high mass consumption",
    undefined,
    "theory",
  ],
  [
    "the Lewis dual-sector model",
    "the model in which surplus labour moves from low-productivity farming to a higher-productivity modern sector",
    undefined,
    "theory",
  ],
  [
    "the Harrod–Domar model",
    "the model in which growth equals the saving rate divided by the capital–output ratio",
    undefined,
    "theory",
  ],
  [
    "dependency theory",
    "the view that poor countries stay poor because they are tied to rich countries as suppliers of raw materials",
    undefined,
    "theory",
  ],
  ["remittances", "money sent home by people working abroad", undefined, "flow"],
  [
    "foreign direct investment",
    "investment in which a foreign firm sets up, or buys a lasting stake in, a business in the country",
    undefined,
    "flow",
  ],
  [
    "official development assistance",
    "grants and low-interest loans from donor governments to promote development",
    undefined,
    "flow",
  ],
  [
    "portfolio investment",
    "foreign purchases of shares and bonds without a controlling stake in the business",
    undefined,
    "flow",
  ],
  [
    "ADLI",
    "Agricultural Development-Led Industrialisation, Ethiopia's strategy from the 1990s of using farm growth to drive industry",
    undefined,
    "plan",
  ],
  [
    "PASDEP",
    "Ethiopia's Plan for Accelerated and Sustained Development to End Poverty, for 2005/06–2009/10",
    undefined,
    "plan",
  ],
  [
    "GTP I",
    "Ethiopia's first Growth and Transformation Plan, for 2010/11–2014/15",
    undefined,
    "plan",
  ],
  [
    "GTP II",
    "Ethiopia's second Growth and Transformation Plan, for 2015/16–2019/20",
    undefined,
    "plan",
  ],
  [
    "the Homegrown Economic Reform Agenda",
    "the reform programme launched in 2019 to correct macroeconomic imbalances and remove structural and sectoral bottlenecks",
    undefined,
    "plan",
  ],
  [
    "the Ten-Year Development Plan",
    "Ethiopia's development plan for 2020/21–2029/30, which followed the Growth and Transformation Plans",
    undefined,
    "plan",
  ],
];

const developmentDef = definer(developmentFacts);

function ruleOf70Question(r: Rng): GenItem {
  const [g, years] = r.pick([
    [1, 70],
    [1.4, 50],
    [2, 35],
    [2.5, 28],
    [3.5, 20],
    [5, 14],
    [7, 10],
    [10, 7],
    [14, 5],
  ]);
  if (r.next() < 0.6) {
    return numItem({
      q: `Real GDP per person grows at a steady ${n(g)}% a year. Using the rule of 70, about how many years will it take to double?`,
      ans: years,
      format: (x) => plural(x, "year", "years"),
      wrong: [100 / g, years * 2, years / 2, 70 * g],
      why: `Doubling time ≈ 70 ÷ growth rate = 70 ÷ ${n(g)} = ${years} years.`,
    });
  }
  return numItem({
    q: `Using the rule of 70, what steady annual growth rate would double a country's real GDP in ${years} years?`,
    ans: g,
    format: pct1,
    wrong: [100 / years, 140 / years, 35 / years, years / 10],
    why: `Growth rate ≈ 70 ÷ doubling time = 70 ÷ ${years} = ${n(g)}% a year.`,
  });
}

function compoundGrowthQuestion(r: Rng): GenItem {
  const start = r.int(4, 60) * 1000;
  const g = r.int(2, 10);
  const t = r.pick([5, 10, 15, 20]);
  const factor = (1 + g / 100) ** t;
  const end = Math.round(start * factor);
  return numItem({
    q: `Real income per person is ${n(start)} birr and grows by ${g}% a year. What will it be after ${t} years, to the nearest birr?`,
    ans: end,
    format: (x) => birr(Math.round(x)),
    wrong: [
      start * (1 + (g * t) / 100),
      start * (1 + g / 100) ** (t - 1),
      start * (1 + g / 100) ** (t + 1),
      start * 2,
    ],
    why: `${n(start)} × ${n(1 + g / 100)}${sup(t)} = ${n(start)} × ${fixed(factor, 4)} ≈ ${n(end)} birr. Growth compounds: each year's ${g}% is added to a larger base.`,
  });
}

function perCapitaGrowthQuestion(r: Rng): GenItem {
  const gdpGrowth = r.int(0, 24) / 2;
  const popGrowth = r.int(2, 8) / 2;
  const perHead = gdpGrowth - popGrowth;
  return numItem({
    q: `A country's real GDP grows by ${f1(gdpGrowth)}% a year while its population grows by ${f1(popGrowth)}% a year. Approximately how fast does real GDP per person grow?`,
    ans: perHead,
    format: pct1,
    wrong: [gdpGrowth + popGrowth, gdpGrowth, popGrowth - gdpGrowth, gdpGrowth * popGrowth],
    why: `Growth per person ≈ GDP growth − population growth = ${f1(gdpGrowth)}% − ${f1(popGrowth)}% = ${pct1(perHead)}.`,
  });
}

function harrodDomarQuestion(r: Rng): GenItem {
  const k = r.pick([2, 2.5, 3, 4, 5]);
  const g = r.pick([2, 3, 4, 5, 6, 7, 8]);
  const s = g * k;
  if (r.next() < 0.5) {
    return numItem({
      q: `In the Harrod–Domar model, a country saves ${n(s)}% of its income and its capital–output ratio is ${n(k)}. What growth rate does the model predict?`,
      ans: g,
      format: pct1,
      wrong: [s * k, s - k, (k / s) * 100, s],
      why: `Growth = saving rate ÷ capital–output ratio = ${n(s)}% ÷ ${n(k)} = ${n(g)}%.`,
    });
  }
  return numItem({
    q: `In the Harrod–Domar model, a country wants its economy to grow by ${g}% a year, and its capital–output ratio is ${n(k)}. What saving rate does it need?`,
    ans: s,
    format: pct1,
    wrong: [g / k, g + k, g, s * 2],
    why: `Saving rate = growth rate × capital–output ratio = ${g}% × ${n(k)} = ${n(s)}%.`,
  });
}

function hdiQuestion(r: Rng): GenItem {
  const type = r.int(0, 2);
  if (type === 0) {
    const life = r.int(90, 168) / 2;
    const index = (life - 20) / 65;
    return numItem({
      q: `The UNDP's health index uses a minimum life expectancy of 20 years and a maximum of 85. What is the health index of a country with a life expectancy of ${f1(life)} years?`,
      ans: index,
      format: (x) => fixed(x, 3),
      wrong: [life / 85, (life - 20) / 85, life / 65, 1 - index],
      why: `Health index = (life expectancy − 20) ÷ (85 − 20) = ${f1(life - 20)} ÷ 65 ${eq(index, 3)} ${fixed(index, 3)}.`,
    });
  }
  if (type === 1) {
    const mean = r.int(10, 140) / 10;
    const expected = r.int(60, 180) / 10;
    const index = (mean / 15 + expected / 18) / 2;
    return numItem({
      q: `The UNDP's education index averages two parts: mean years of schooling divided by 15, and expected years of schooling divided by 18. What is the education index of a country with ${f1(mean)} mean and ${f1(expected)} expected years of schooling?`,
      ans: index,
      format: (x) => fixed(x, 3),
      wrong: [
        (mean + expected) / 33,
        mean / 15 + expected / 18,
        (mean / 18 + expected / 15) / 2,
        expected / 18,
      ],
      why: `${f1(mean)} ÷ 15 = ${fixed(mean / 15, 3)} and ${f1(expected)} ÷ 18 = ${fixed(expected / 18, 3)}; their average is ${fixed(index, 3)}.`,
    });
  }
  const [h, e, inc] = [r.int(40, 95) / 100, r.int(25, 90) / 100, r.int(30, 95) / 100];
  const hdi = Math.cbrt(h * e * inc);
  return numItem({
    q: `A country's health index is ${f2(h)}, its education index is ${f2(e)} and its income index is ${f2(inc)}. The HDI is the geometric mean of the three. What is its HDI?`,
    ans: hdi,
    format: (x) => fixed(x, 3),
    wrong: [(h + e + inc) / 3, h * e * inc, Math.sqrt(h * e * inc), Math.min(h, e, inc)],
    why: `HDI = ∛(${f2(h)} × ${f2(e)} × ${f2(inc)}) = ∛${fixed(h * e * inc, 4)} ${eq(hdi, 3)} ${fixed(hdi, 3)}.`,
  });
}

function incomeSharesQuestion(r: Rng): GenItem | null {
  const q1 = r.int(3, 9);
  const q2 = q1 + r.int(2, 5);
  const q3 = q2 + r.int(2, 6);
  const q4 = q3 + r.int(3, 8);
  const q5 = 100 - q1 - q2 - q3 - q4;
  if (q5 <= q4) return null;
  const stem = `In a country, the poorest 20% of households receive ${q1}% of total income, the next 20% receive ${q2}%, the middle 20% ${q3}%, the next 20% ${q4}% and the richest 20% ${q5}%.`;
  const type = r.int(0, 2);
  if (type === 0) {
    return numItem({
      q: `${stem} What share of income goes to the poorest 40% of households?`,
      ans: q1 + q2,
      format: (x) => `${n(x)}%`,
      wrong: [q1, q1 + q2 + q3, 40, q4 + q5],
      why: `The poorest 40% are the first two groups: ${q1}% + ${q2}% = ${q1 + q2}%.`,
    });
  }
  if (type === 1) {
    return numItem({
      q: `${stem} What share of income goes to the richest 40% of households?`,
      ans: q4 + q5,
      format: (x) => `${n(x)}%`,
      wrong: [q5, q3 + q4 + q5, 40, q1 + q2],
      why: `The richest 40% are the top two groups: ${q4}% + ${q5}% = ${q4 + q5}%.`,
    });
  }
  const ratio = q5 / q1;
  return numItem({
    q: `${stem} How many times the income share of the poorest 20% does the richest 20% receive?`,
    ans: ratio,
    format: (x) => `${f1(x)} times`,
    wrong: [q1 / q5, q5 - q1, (q4 + q5) / (q1 + q2), q5 / q2],
    why: `${q5}% ÷ ${q1}% ${eq(ratio, 1)} ${f1(ratio)} times.`,
  });
}

function povertyQuestion(r: Rng): GenItem | null {
  const line = r.pick([1000, 1200, 1500, 2000]);
  const incomes = Array.from({ length: 10 }, () => r.int(4, 40) * 100);
  if (incomes.includes(line)) return null;
  const poor = incomes.filter((y) => y < line);
  if (poor.length === 0 || poor.length === 10) return null;
  const stem = `Ten households in a village have monthly incomes (in birr) of ${incomes.map(n).join(", ")}. The poverty line is ${n(line)} birr a month.`;
  if (r.next() < 0.6) {
    const headcount = poor.length * 10;
    return numItem({
      q: `${stem} What is the poverty headcount ratio?`,
      ans: headcount,
      format: (x) => `${n(x)}%`,
      wrong: [100 - headcount, poor.length, headcount / 2, headcount + 10],
      why: `${poor.length} of the 10 households are below ${n(line)} birr (${poor.map(n).join(", ")}), so the headcount ratio is ${poor.length} ÷ 10 = ${headcount}%.`,
    });
  }
  const shortfalls = poor.map((y) => (line - y) / line);
  const gapIndex = (sum(shortfalls) / 10) * 100;
  const poorOnly = (sum(shortfalls) / poor.length) * 100;
  return numItem({
    q: `${stem} The poverty gap index is the average shortfall below the line, as a share of the line, across all ten households (counting 0 for households above the line). What is it?`,
    ans: gapIndex,
    format: pct1,
    wrong: [poorOnly, poor.length * 10, (sum(poor.map((y) => line - y)) / line) * 10, gapIndex * 2],
    why: `Shortfalls of the poor households: ${poor.map((y) => `(${n(line)} − ${n(y)}) ÷ ${n(line)}`).join(", ")}. Their sum is ${f2(sum(shortfalls))}; divided by all 10 households ${eq(gapIndex, 1)} ${pct1(gapIndex)}.`,
  });
}

function sectorShareQuestion(r: Rng): GenItem {
  const values: Record<string, number> = {
    agriculture: r.int(20, 120) * 5,
    industry: r.int(10, 100) * 5,
    services: r.int(20, 150) * 5,
  };
  const total = sum(Object.values(values));
  const sector = r.pick(Object.keys(values));
  const share = (values[sector] / total) * 100;
  const others = Object.keys(values).filter((s) => s !== sector);
  return numItem({
    q: `Suppose a country's output, in billions of birr, is: agriculture ${values.agriculture}, industry ${values.industry} and services ${values.services}. What share of GDP comes from ${sector}?`,
    ans: share,
    format: pct1,
    wrong: [
      (values[sector] / (total - values[sector])) * 100,
      (values[others[0]] / total) * 100,
      100 / 3,
      values[sector] / 10,
    ],
    why: `Total output = ${total} billion birr; ${sector}: ${values[sector]} ÷ ${total} × 100 ${eq(share, 1)} ${pct1(share)}.`,
  });
}

const developmentGens: Generator[] = [
  gen("rule-of-70", ruleOf70Question),
  gen("compound-growth", compoundGrowthQuestion),
  gen("per-capita-growth", perCapitaGrowthQuestion),
  gen("harrod-domar", harrodDomarQuestion),
  gen("hdi", hdiQuestion),
  gen("income-shares", incomeSharesQuestion),
  gen("poverty-measures", povertyQuestion),
  gen("sector-shares", sectorShareQuestion),
  labelGen(
    "capital-flows",
    {
      remittances: [
        "A nurse working in Dubai sends money to her parents in Dessie every month.",
        "Ethiopians living abroad send money home to pay for their siblings' school fees.",
      ],
      "foreign direct investment": [
        "A foreign company builds a textile factory in an industrial park.",
        "An overseas firm buys a majority stake in a local brewery.",
      ],
      "official development assistance": [
        "A donor government gives a grant to build rural health posts.",
        "A foreign government lends money at a very low interest rate to build schools.",
      ],
      "portfolio investment": [
        "A foreign fund buys government bonds without running any business.",
        "Foreign investors buy a small number of shares in a listed company.",
      ],
    },
    {
      ask: (text) => `Which kind of flow is this? "${text}"`,
      explain: (_text, label) => `This is ${label}${developmentDef(label)}`,
      capitalize: true,
    },
  ),
  groupGen(
    "sectors",
    {
      "the primary sector": [
        "growing coffee",
        "mining gold",
        "fishing on Lake Tana",
        "cutting timber in a forest",
      ],
      "the secondary sector": [
        "making shoes in a factory",
        "building a dam",
        "brewing beer",
        "assembling mobile phones",
      ],
      "the tertiary sector": [
        "teaching at a school",
        "running a hotel",
        "lending money as a bank",
        "selling clothes in a shop",
      ],
    },
    {
      ask: (label) => `Which of these activities belongs to ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  labelGen(
    "development-theories",
    {
      "Rostow's stages of growth": [
        "Every country passes through the same stages, from traditional society through take-off to high mass consumption.",
        "An economy needs preconditions such as rising investment before its take-off into rapid growth.",
      ],
      "the Lewis dual-sector model": [
        "Surplus workers move from low-productivity farms to factories, raising output without cutting farm production.",
        "Development means moving labour from a traditional rural sector to a modern industrial sector.",
      ],
      "the Harrod–Domar model": [
        "Growth depends on the saving rate and on how much capital is needed to produce each unit of output.",
        "To grow faster, a poor country must save and invest more, or use its capital more efficiently.",
      ],
      "dependency theory": [
        "Poor countries are kept poor by their role as suppliers of cheap raw materials to rich countries.",
        "Trade with the rich 'core' drains wealth from the poor 'periphery'.",
      ],
    },
    {
      ask: (text) => `Which theory does this statement reflect? "${text}"`,
      explain: (_text, label) => `This reflects ${label}${developmentDef(label)}`,
      capitalize: true,
    },
  ),
];

const spec: CourseSpec = {
  "ch-1": { facts: scarcityFacts, gens: scarcityGens, genShare: 0.55 },
  "ch-2": { facts: marketFacts, gens: marketGens, genShare: 0.65 },
  "ch-3": { facts: firmFacts, gens: firmGens, genShare: 0.65 },
  "ch-4": { facts: macroFacts, gens: macroGens, genShare: 0.6 },
  "ch-5": { facts: policyFacts, gens: policyGens, genShare: 0.6 },
  "ch-6": { facts: developmentFacts, gens: developmentGens, genShare: 0.55 },
};

export default spec;
