/**
 * Global Affairs — globalization, international relations, technology and society, climate and
 * sustainability, and Africa in the world.
 *
 * Every trade, money, emission, energy and population figure in a calculation is invented
 * ("Suppose…", "Country A") and never presented as a real statistic. Dated facts are historical
 * (treaties, founding years, independence dates). Counts that change, such as current
 * memberships of the UN or of regional blocs, are deliberately left out.
 */

import { cap, fixed, listJoin, num, sup } from "../format";
import { definer, gen, groupGen, labelGen, numItem, pairGen, textItem } from "../helpers";
import type { Rng } from "../rng";
import type { CourseSpec, FactRow, Generator, GenItem } from "../types";

const n = (x: number) => num(x);
const f1 = (x: number) => fixed(x, 1);
const f2 = (x: number) => fixed(x, 2);
const pct1 = (x: number) => `${fixed(x, 1)}%`;
const birr = (x: number) => `${n(x)} birr`;
const bn = (x: number) => `${fixed(x, 1)} billion dollars`;
const plural = (x: number, one: string, many: string) => `${n(x)} ${x === 1 ? one : many}`;
/** "a" or "an" before a number written in figures: "an 8-watt bulb", "an 11-year-old", "a 75-watt bulb". */
const article = (x: number) => {
  const s = String(x);
  return s.startsWith("8") || s === "11" || s === "18" ? "an" : "a";
};
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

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

/** [event as a noun phrase, year, one sentence of context]. All years in one list differ. */
type Dated = readonly [event: string, year: number, note: string];

/** Dates, order and gaps between historical events. */
function timelineGen(id: string, events: readonly Dated[]): Generator {
  return gen(id, (r) => {
    const type = r.int(0, 2);
    if (type === 0) {
      const i = r.int(0, events.length - 1);
      const [event, year, note] = events[i];
      // Near misses: the years of the events closest in time.
      const near = events
        .filter((_, j) => j !== i)
        .map(([, y]) => y)
        .sort((a, b) => Math.abs(a - year) - Math.abs(b - year))
        .slice(0, 5);
      return textItem(
        `In which year did ${event} take place?`,
        String(year),
        r.sample(near, 3).map(String),
        `${cap(event)}: ${year}. ${note}`,
        [`${id}:${event}`],
      );
    }
    const picked = r.sample(events, 4);
    const sorted = [...picked].sort((a, b) => a[1] - b[1]);
    if (type === 1) {
      const earliest = r.next() < 0.5;
      const answer = earliest ? sorted[0] : sorted[3];
      return textItem(
        `Which of these happened ${earliest ? "first" : "most recently"}?`,
        cap(answer[0]),
        picked.filter((e) => e !== answer).map((e) => cap(e[0])),
        `In order: ${sorted.map(([e, y]) => `${e} (${y})`).join(", ")}.`,
        picked.map(([e]) => `${id}:${e}`),
      );
    }
    // Gaps between nearby events (up to four places apart in time), not 300-year spans.
    const byYear = [...events].sort((x, y) => x[1] - y[1]);
    const i = r.int(0, byYear.length - 2);
    const a = byYear[i];
    const b = byYear[r.int(i + 1, Math.min(i + 4, byYear.length - 1))];
    const gap = b[1] - a[1];
    return numItem({
      q: `How many years after ${a[0]} did ${b[0]} take place?`,
      ans: gap,
      format: (x) => plural(x, "year", "years"),
      wrong: [gap + 1, gap - 1, gap + 10, gap - 10].filter((x) => x > 0),
      why: `${cap(a[0])} was in ${a[1]} and ${b[0]} in ${b[1]}: ${b[1]} − ${a[1]} = ${gap} years.`,
      topics: [`${id}:${a[0]}`, `${id}:${b[0]}`],
    });
  });
}

/* ───────────────────────── ch-1 Globalization ───────────────────────── */

// Umbrella terms ("cultural globalization") are kept out of the facts: a pairing such as
// "Cultural globalization — the blending of cultures into new forms" would be defensible.
// The dimensions are asked about through examples instead (dimensionGen below).
const globalFacts: FactRow[] = [
  [
    "the hyperglobalist view",
    "the view that global markets are eroding the power of nation-states and creating a single borderless economy",
    undefined,
    "view",
  ],
  [
    "the sceptical view",
    "the view that today's economic integration is not new and that national governments and regional blocs still dominate the world economy",
    undefined,
    "view",
  ],
  [
    "the transformationalist view",
    "the view that globalization is a powerful but uneven force that reshapes the role of states without ending it",
    undefined,
    "view",
  ],
  [
    "world-systems theory",
    "the theory that divides the world economy into a core, a semi-periphery and a periphery, with wealth flowing towards the core",
    undefined,
    "view",
  ],
  [
    "glocalization",
    "a company's adaptation of a global product or brand to suit local tastes, customs or laws",
    "A global fast-food chain offers dishes without meat or dairy in Ethiopia during the fasting seasons.",
    "business",
  ],
  [
    "offshoring",
    "moving part of a firm's production or services to another country, usually to cut costs",
    undefined,
    "business",
  ],
  [
    "a multinational corporation",
    "a company that owns or controls production or services in more than one country",
    undefined,
    "business",
  ],
  [
    "a global value chain",
    "the series of stages, spread across several countries, through which a product is designed, made and sold",
    undefined,
    "business",
  ],
  [
    "time-space compression",
    "the shrinking of perceived distance as faster transport and communication speed up exchanges between distant places",
    undefined,
    "culture",
  ],
  [
    "deterritorialization",
    "the weakening link between social, economic or cultural activities and fixed physical places",
    undefined,
    "culture",
  ],
  [
    "cultural homogenization",
    "the process by which local cultures become more alike, often converging on Western or global models",
    "Young people in many countries wear the same global brands and watch the same films, while local dress and stories fade.",
    "culture",
  ],
  [
    "cultural hybridization",
    "the mixing of two or more cultural traditions, such as styles of music or language, into a new cultural form",
    "Ethio-jazz blends traditional Ethiopian scales with American jazz to create a new style of music.",
    "culture",
  ],
  [
    "interdependence",
    "a situation in which countries rely on one another, so that events in one affect the others",
    "A poor coffee harvest in one major producing country raises coffee prices for buyers around the world.",
    "flow",
  ],
  [
    "brain drain",
    "the emigration of highly skilled and educated people from their home country",
    "Many doctors trained at public expense in a low-income country leave to work in richer countries.",
    "flow",
  ],
  [
    "remittances",
    "money that migrants working abroad send to their families at home",
    "A construction worker in the Gulf sends part of his wages to his family in Ethiopia every month.",
    "flow",
  ],
  [
    "the World Trade Organization (WTO)",
    "the organisation, founded in 1995, that sets the rules of trade between countries and settles trade disputes",
    undefined,
    "institution",
  ],
  [
    "the International Monetary Fund (IMF)",
    "the Bretton Woods institution that lends to countries facing balance-of-payments crises and watches over the world monetary system",
    undefined,
    "institution",
  ],
  [
    "the World Bank",
    "the Bretton Woods institution that provides loans and grants for development projects such as roads, dams and schools",
    undefined,
    "institution",
  ],
  [
    "the General Agreement on Tariffs and Trade (GATT)",
    "the 1947 agreement to reduce tariffs, which the WTO replaced in 1995",
    undefined,
    "institution",
  ],
  [
    "the UN Conference on Trade and Development (UNCTAD)",
    "the UN body, set up in 1964, that helps developing countries benefit from trade and investment",
    undefined,
    "institution",
  ],
  [
    "free trade",
    "trade between countries without tariffs, quotas or other barriers",
    "Two neighbouring countries let all goods cross their shared border with no taxes or limits.",
    "trade",
  ],
  [
    "a tariff",
    "a tax on imported goods",
    "A country charges 30% of the value of every imported car.",
    "trade",
  ],
  [
    "an import quota",
    "a limit on the quantity of a good that may be imported",
    "A government allows only 50,000 tonnes of sugar to be brought in from abroad each year.",
    "trade",
  ],
  [
    "a subsidy",
    "a government payment that lowers producers' costs and helps them compete",
    "A government pays local wheat farmers 500 birr for every quintal they grow.",
    "trade",
  ],
  [
    "dumping",
    "selling goods abroad at a price below their cost or below the price charged at home",
    "A foreign steel maker sells steel abroad for less than it charges at home, to win market share.",
    "trade",
  ],
  [
    "David Harvey",
    "the geographer who coined the phrase time-space compression",
    undefined,
    "person",
  ],
  [
    "Marshall McLuhan",
    "the Canadian media thinker who coined the phrase global village",
    undefined,
    "person",
  ],
  [
    "Immanuel Wallerstein",
    "the sociologist whose world-systems theory divides the world economy into core, semi-periphery and periphery",
    undefined,
    "person",
  ],
  [
    "Anthony Giddens",
    "the sociologist who described globalization as the intensification of worldwide social relations linking distant places",
    undefined,
    "person",
  ],
  [
    "Roland Robertson",
    "the sociologist who popularised the term glocalization",
    undefined,
    "person",
  ],
  [
    "Thomas Friedman",
    "the journalist whose book The World Is Flat (2005) argued that technology had levelled the global playing field",
    undefined,
    "person",
  ],
  [
    "George Ritzer",
    "the sociologist who coined the term McDonaldization for the spread of fast-food principles such as efficiency and predictability",
    undefined,
    "person",
  ],
  [
    "Kenichi Ohmae",
    "the business strategist whose book The Borderless World (1990) argued that national borders were losing their importance",
    undefined,
    "person",
  ],
];

function opennessQuestion(r: Rng): GenItem | null {
  const gdp = r.int(10, 200) * 10;
  const x = Math.round((gdp * r.int(4, 45)) / 100);
  const m = Math.round((gdp * r.int(6, 55)) / 100);
  if (x === m || x === 0) return null;
  const ratio = ((x + m) / gdp) * 100;
  return numItem({
    q: `Suppose Country A has a GDP of ${n(gdp)} billion dollars, exports of ${n(x)} billion dollars and imports of ${n(m)} billion dollars. What is its trade-to-GDP (openness) ratio?`,
    ans: ratio,
    format: pct1,
    wrong: [
      (x / gdp) * 100,
      (Math.abs(x - m) / gdp) * 100,
      ((x + m) / 2 / gdp) * 100,
      (gdp / (x + m)) * 100,
    ],
    why: `Openness = (exports + imports) ÷ GDP × 100 = (${n(x)} + ${n(m)}) ÷ ${n(gdp)} × 100 ${eq(ratio, 1)} ${pct1(ratio)}. The higher the ratio, the more the economy is tied into world trade.`,
  });
}

function tradeBalanceQuestion(r: Rng): GenItem | null {
  if (r.next() < 0.6) {
    const x = r.int(3, 90);
    const m = r.int(3, 90);
    if (x === m) return null;
    const gap = Math.abs(x - m);
    const kind = x > m ? "surplus" : "deficit";
    const other = kind === "surplus" ? "deficit" : "surplus";
    return textItem(
      `Suppose Country A exports goods and services worth ${x} billion dollars in a year and imports ${m} billion dollars' worth. What is its trade balance?`,
      `A trade ${kind} of ${gap} billion dollars`,
      [
        `A trade ${other} of ${gap} billion dollars`,
        `A trade ${kind} of ${x + m} billion dollars`,
        `A trade ${other} of ${x + m} billion dollars`,
      ],
      `Trade balance = exports − imports = ${x} − ${m} = ${x > m ? "" : "−"}${gap} billion dollars: a ${kind}, because exports are ${x > m ? "greater" : "smaller"} than imports.`,
    );
  }
  const exports = r.int(5, 80);
  const deficit = r.int(2, 40);
  return numItem({
    q: `Suppose Country A exports ${exports} billion dollars of goods and services in a year and has a trade deficit of ${deficit} billion dollars. How much does it import?`,
    ans: exports + deficit,
    format: bn,
    wrong: [Math.abs(exports - deficit), deficit, exports, 2 * exports + deficit],
    why: `A deficit means imports are larger than exports: imports = ${exports} + ${deficit} = ${exports + deficit} billion dollars.`,
  });
}

const TARIFF_GOODS: ReadonlyArray<
  readonly [one: string, many: string, low: number, high: number, step: number]
> = [
  ["car", "cars", 4, 24, 50_000],
  ["laptop", "laptops", 20, 90, 1_000],
  ["tractor", "tractors", 5, 30, 100_000],
  ["solar panel", "solar panels", 8, 40, 500],
  ["bicycle", "bicycles", 10, 40, 500],
  ["mobile phone", "mobile phones", 6, 40, 1_000],
];

function tariffQuestion(r: Rng): GenItem {
  const [one, many, low, high, step] = r.pick(TARIFF_GOODS);
  const value = step * r.int(low, high);
  const rate = r.pick([5, 10, 15, 20, 25, 30, 35, 40, 50]);
  const duty = (value * rate) / 100;
  const intro = `Suppose a country charges a ${rate}% tariff on the value of imported ${many}.`;
  const type = r.int(0, 2);
  if (type === 0) {
    return numItem({
      q: `${intro} An imported ${one} is valued at ${birr(value)} at the border. What does it cost once the tariff is added (ignoring other taxes and costs)?`,
      ans: value + duty,
      format: birr,
      wrong: [duty, value - duty, value + rate, value + duty * 10],
      why: `Tariff = ${rate}% × ${n(value)} = ${birr(duty)}, so the cost is ${n(value)} + ${n(duty)} = ${birr(value + duty)}.`,
    });
  }
  if (type === 1) {
    const qty = r.int(2, 60) * 10;
    return numItem({
      q: `${intro} In one month, ${n(qty)} ${many} valued at ${birr(value)} each are imported. How much tariff revenue does the government collect?`,
      ans: qty * duty,
      format: birr,
      wrong: [qty * value, duty, qty * (value + duty), qty * duty * 10],
      why: `Each ${one} pays ${rate}% × ${n(value)} = ${birr(duty)}, so revenue = ${n(qty)} × ${n(duty)} = ${birr(qty * duty)}.`,
    });
  }
  return numItem({
    q: `An imported ${one} valued at ${birr(value)} at the border costs ${birr(value + duty)} once the tariff is added. What is the tariff rate?`,
    ans: rate,
    format: (x) => `${n(x)}%`,
    wrong: [(duty / (value + duty)) * 100, ((value + duty) / value) * 100, rate * 2, rate / 2],
    why: `Tariff = ${n(value + duty)} − ${n(value)} = ${birr(duty)}; rate = ${n(duty)} ÷ ${n(value)} × 100 = ${rate}%.`,
  });
}

function exchangeQuestion(r: Rng): GenItem {
  const type = r.int(0, 3);
  if (type === 0) {
    const rate = r.int(30, 160);
    const usd = r.pick([15, 20, 25, 40, 50, 75, 120, 150, 200, 250, 400, 500, 800, 1200]);
    return numItem({
      q: `Suppose the exchange rate is ${rate} birr per US dollar. A textbook ordered from abroad costs ${usd} dollars. What is that in birr?`,
      ans: usd * rate,
      format: birr,
      wrong: [usd / rate, usd + rate, (usd * rate) / 10, usd * (rate + 10)],
      why: `Dollars × birr per dollar = ${usd} × ${rate} = ${birr(usd * rate)}.`,
    });
  }
  if (type === 1) {
    const rate = r.int(30, 160);
    const usd = r.int(4, 400) * 5;
    const amount = usd * rate;
    return numItem({
      q: `Suppose the exchange rate is ${rate} birr per US dollar. A traveller changes ${birr(amount)} into dollars. How many dollars does the traveller receive (ignoring fees)?`,
      ans: usd,
      format: (x) => `${f2(x)} dollars`,
      wrong: [amount / (rate - 10), amount / (rate + 10), usd * 10, usd / 10],
      why: `Birr ÷ birr per dollar = ${n(amount)} ÷ ${rate} = ${n(usd)} dollars.`,
    });
  }
  const r1 = r.int(30, 140);
  const change = r.int(3, 25);
  if (type === 2) {
    const weaker = r.next() < 0.5;
    const r2 = weaker ? r1 + change : r1 - change;
    const options = [
      "Its imports cost more in birr, because the birr has weakened",
      "Its imports cost less in birr, because the birr has strengthened",
      "Its imports cost more in birr, because the birr has strengthened",
      "Its imports cost less in birr, because the birr has weakened",
      "Its imports cost the same, because only the exchange rate has changed",
    ];
    const answer = weaker ? options[0] : options[1];
    return textItem(
      `Suppose the exchange rate moves from ${r1} to ${r2} birr per US dollar. What does this mean for a shop in Ethiopia that imports goods priced in dollars?`,
      answer,
      r.shuffle(options.filter((o) => o !== answer)),
      weaker
        ? `Each dollar now costs ${r2} birr instead of ${r1}: the birr has weakened (depreciated), so goods priced in dollars cost more birr.`
        : `Each dollar now costs only ${r2} birr instead of ${r1}: the birr has strengthened (appreciated), so goods priced in dollars cost fewer birr.`,
    );
  }
  const r2 = r1 + change;
  const usd = r.pick([200, 500, 800, 1000, 1500, 2000, 2500, 4000, 5000]);
  return numItem({
    q: `A machine costs ${n(usd)} US dollars. If the exchange rate moves from ${r1} to ${r2} birr per dollar, by how much does its price in birr rise?`,
    ans: usd * change,
    format: birr,
    wrong: [usd * r2, usd * r1, change, (usd * change) / 10],
    why: `Price in birr: ${n(usd)} × ${r1} = ${birr(usd * r1)} before and ${n(usd)} × ${r2} = ${birr(usd * r2)} after, a rise of ${n(usd)} × ${change} = ${birr(usd * change)}.`,
  });
}

/** Cities without daylight-saving time, so their UTC offsets hold all year. */
const CITIES: ReadonlyArray<readonly [city: string, offset: number]> = [
  ["Addis Ababa", 3],
  ["Nairobi", 3],
  ["Riyadh", 3],
  ["Dubai", 4],
  ["New Delhi", 5.5],
  ["Bangkok", 7],
  ["Beijing", 8],
  ["Singapore", 8],
  ["Tokyo", 9],
  ["Lagos", 1],
  ["Kinshasa", 1],
  ["Johannesburg", 2],
  ["Accra", 0],
  ["Dakar", 0],
  ["Brasília", -3],
  ["Lima", -5],
];

const utc = (h: number) =>
  `UTC${h < 0 ? "−" : "+"}${Math.floor(Math.abs(h))}${Math.abs(h) % 1 ? ":30" : ""}`;

function timeZoneQuestion(r: Rng): GenItem | null {
  const [[a, oa], [b, ob]] = r.sample(CITIES, 2);
  if (oa === ob) return null;
  const day = r.int(0, 6);
  const start = r.int(0, 47) * 30;
  const diff = (ob - oa) * 60;
  const show = (t: number) => {
    const weekday = WEEKDAYS[(((day + Math.floor(t / 1440)) % 7) + 7) % 7];
    const m = ((t % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")} on ${weekday}`;
  };
  const answer = show(start + diff);
  const hours = plural(Math.abs(ob - oa), "hour", "hours");
  return textItem(
    `${a} is at ${utc(oa)} and ${b} is at ${utc(ob)}. Using the international 24-hour clock, when it is ${show(start)} in ${a}, what time is it in ${b}?`,
    answer,
    [
      show(start - diff),
      show(start + diff + (diff > 0 ? -60 : 60)),
      show(start + ob * 60),
      show(start + diff + 1440),
      show(start + diff - 1440),
    ],
    `${b} is ${hours} ${ob > oa ? "ahead of" : "behind"} ${a}, so ${ob > oa ? "add" : "subtract"} ${hours}: ${answer}.`,
  );
}

function remittanceQuestion(r: Rng): GenItem | null {
  const type = r.int(0, 2);
  if (type === 0) {
    const gdp = r.int(20, 400);
    const rem = r.int(1, 40);
    if (rem * 4 > gdp) return null;
    const share = (rem / gdp) * 100;
    return numItem({
      q: `Suppose migrants from Country A send home ${rem} billion dollars a year, and Country A's GDP is ${gdp} billion dollars. What share of GDP do these remittances equal?`,
      ans: share,
      format: pct1,
      wrong: [(gdp / rem) * 100, share * 10, (rem / (gdp + rem)) * 100, share / 10],
      why: `${rem} ÷ ${gdp} × 100 ${eq(share, 1)} ${pct1(share)} of GDP.`,
    });
  }
  if (type === 1) {
    const migrants = r.int(5, 80) * 10_000;
    const each = r.int(6, 60) * 100;
    const total = migrants * each;
    return numItem({
      q: `Suppose ${n(migrants)} workers from a country are employed abroad and together send home ${n(total / 1e6)} million dollars a year. On average, how much does each worker send home in a year?`,
      ans: each,
      format: (x) => `${n(x)} dollars`,
      wrong: [each * 10, each / 10, total / 1e6, (total / migrants) * 12],
      why: `${n(total)} dollars ÷ ${n(migrants)} workers = ${n(each)} dollars each.`,
    });
  }
  const last = r.int(20, 120) / 10;
  const now = Math.round(last * (1 + r.int(-20, 40) / 100) * 10) / 10;
  if (now === last) return null;
  const growth = ((now - last) / last) * 100;
  return numItem({
    q: `Suppose remittances to Country A were ${f1(last)} billion dollars last year and ${f1(now)} billion dollars this year. By what percentage did they change?`,
    ans: growth,
    format: pct1,
    wrong: [((now - last) / now) * 100, (now / last) * 100, now - last, -growth],
    why: `(${f1(now)} − ${f1(last)}) ÷ ${f1(last)} × 100 ${eq(growth, 1)} ${pct1(growth)}.`,
  });
}

const DIMENSIONS: Readonly<Record<string, string>> = {
  "economic globalization":
    "the growing integration of national economies through trade, investment, finance and production",
  "political globalization":
    "the growing role of international organisations, treaties and shared rules in decisions once made by states alone",
  "cultural globalization":
    "the worldwide spread of ideas, values, music, food, fashion and ways of life",
  "environmental globalization":
    "the spread of environmental problems, and of the efforts to solve them, across national borders",
};

const STAGES: Readonly<Record<string, string>> = {
  "a free trade area":
    "tariffs are removed between members, but each keeps its own tariffs on outsiders",
  "a customs union": "a free trade area plus a common external tariff",
  "a common market": "a customs union plus free movement of labour and capital",
  "an economic and monetary union":
    "a common market plus a single currency and closely coordinated economic policy",
};

const globalGens: Generator[] = [
  gen("openness", opennessQuestion),
  gen("trade-balance", tradeBalanceQuestion),
  gen("tariffs", tariffQuestion),
  gen("exchange-rates", exchangeQuestion),
  gen("time-zones", timeZoneQuestion),
  gen("remittances", remittanceQuestion),
  groupGen(
    "globalization-views",
    {
      "the hyperglobalist view": [
        "National borders are becoming meaningless as global markets take over.",
        "Governments have lost control of their economies to global markets and multinational firms.",
        "A single global market is replacing separate national economies.",
      ],
      "the sceptical view": [
        "Trade was just as open before the First World War, so today's globalization is nothing new.",
        "The world economy is splitting into regional blocs rather than becoming truly global.",
        "Most trade and investment still happens within a few rich regions, not across the whole world.",
      ],
      "the transformationalist view": [
        "Globalization is changing what states do, but it is not making them disappear.",
        "Globalization is an uneven process that creates new winners and losers and reshapes state power.",
        "States, firms and international bodies now share power in new and changing ways.",
      ],
    },
    {
      ask: (label) => `Which statement reflects ${label} of globalization?`,
      askNot: (label) => `Which statement does NOT reflect ${label} of globalization?`,
      explain: (item, label) => `"${item}" reflects ${label}`,
      explainMembers: (_items, label) => `The other three statements all reflect ${label}`,
    },
  ),
  labelGen(
    "dimensions",
    {
      "economic globalization": [
        "A smartphone is designed in one country, assembled in a second and sold in a hundred others.",
        "Investors in Asia buy shares in an African bank within seconds over the internet.",
        "A foreign company opens a textile factory in an Ethiopian industrial park to export clothes to Europe.",
      ],
      "political globalization": [
        "Member states agree to let an international court try war crimes committed on their territory.",
        "Governments meet at the United Nations to agree on rules for peacekeeping missions.",
        "African leaders meet at African Union summits to coordinate their response to conflicts.",
      ],
      "cultural globalization": [
        "Teenagers in Addis Ababa, Lagos and Seoul follow the same pop stars online.",
        "Ethiopian music and food become familiar to people in many other countries.",
        "Football fans across Africa follow European club leagues every weekend.",
      ],
      "environmental globalization": [
        "Greenhouse gases released in one part of the world add to droughts in another.",
        "Plastic waste from many countries collects in the same ocean currents.",
        "Smoke from large forest fires crosses national borders and harms air quality far away.",
      ],
    },
    {
      ask: (item) => `Which dimension of globalization does this example show? ${item}`,
      explain: (_item, label) => `This is an example of ${label}: ${DIMENSIONS[label]}`,
      capitalize: true,
    },
  ),
  labelGen(
    "integration-stages",
    {
      "a free trade area": [
        "Members remove tariffs on trade among themselves, but each sets its own tariffs on goods from outside.",
        "Goods move between members without tariffs, while each member keeps its own trade policy towards the rest of the world.",
      ],
      "a customs union": [
        "Members trade freely with each other and charge the same tariff on imports from outside, but workers cannot move freely between them.",
        "Members share one external tariff and one trade policy towards outsiders, but labour and capital stay within national borders.",
      ],
      "a common market": [
        "Goods, workers and capital all move freely between members, but each member keeps its own currency.",
        "Members have free trade, a common external tariff and free movement of labour and capital, without a shared currency.",
      ],
      "an economic and monetary union": [
        "Members trade freely, allow free movement of people and capital, and share a single currency and central bank.",
        "Members have a single market and also use one currency managed by a common central bank.",
      ],
    },
    {
      ask: (item) => `Which stage of economic integration does this describe? ${item}`,
      explain: (_item, label) => `This describes ${label}: ${STAGES[label]}`,
      capitalize: true,
    },
  ),
  groupGen(
    "trade-measures",
    {
      "a protectionist measure": [
        "raising the tariff on imported shoes",
        "setting a quota on imported sugar",
        "paying subsidies so that local farmers can undercut imports",
        "banning imports of used clothing",
      ],
      "a trade-liberalising measure": [
        "cutting tariffs on imports from neighbouring countries",
        "removing a quota on imported wheat",
        "joining a free trade area",
        "simplifying customs paperwork at the border",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      askNot: (label) => `Which of these is NOT ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      explainMembers: (_items, label) => `The other three are each ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-2 International Relations ───────────────────────── */

const irFacts: FactRow[] = [
  [
    "classical realism",
    "the theory that states pursue power because human nature is selfish, so conflict is a permanent feature of politics",
    undefined,
    "theory",
  ],
  [
    "neorealism",
    "the theory that the anarchic structure of the international system, rather than human nature, forces states to compete for security",
    undefined,
    "theory",
  ],
  [
    "liberalism",
    "the theory that trade, democracy and international institutions can promote cooperation and peace between states",
    undefined,
    "theory",
  ],
  [
    "constructivism",
    "the theory that states' interests and identities are shaped by shared ideas, norms and social interaction",
    undefined,
    "theory",
  ],
  [
    "Marxism",
    "the approach that explains world politics through class struggle and the exploitation built into global capitalism",
    undefined,
    "theory",
  ],
  [
    "feminism",
    "the approach that examines how gender shapes, and is shaped by, international politics",
    undefined,
    "theory",
  ],
  [
    "sovereignty",
    "a state's supreme authority over its territory and people, free from outside interference",
    undefined,
    "concept",
  ],
  [
    "the national interest",
    "the goals a state pursues to secure its survival, security and prosperity",
    undefined,
    "concept",
  ],
  [
    "hard power",
    "influence gained through military force or economic pressure",
    undefined,
    "concept",
  ],
  [
    "soft power",
    "influence gained through attraction, such as a country's culture, values and policies",
    "Young people around the world learn a country's language because they love its films and music.",
    "concept",
  ],
  [
    "the balance of power",
    "a situation in which power is spread among states so that no single state can dominate the others",
    undefined,
    "concept",
  ],
  [
    "the security dilemma",
    "a situation in which one state's efforts to make itself safer make other states feel less safe, often leading to an arms race",
    "One state buys new fighter jets for its defence; its neighbour feels threatened and buys even more.",
    "concept",
  ],
  [
    "collective security",
    "an arrangement in which states agree that a breach of the peace by any state will be met by the joint response of all",
    undefined,
    "concept",
  ],
  [
    "deterrence",
    "preventing an attack by threatening a response so costly that the attacker gives up the idea",
    undefined,
    "concept",
  ],
  [
    "diplomacy",
    "the conduct of relations between states through negotiation and dialogue",
    "Two neighbouring countries send envoys to agree on how to share a river's water.",
    "concept",
  ],
  [
    "international anarchy",
    "the absence of any world government with authority over sovereign states",
    undefined,
    "concept",
  ],
  [
    "a non-state actor",
    "a group, such as a multinational company, an NGO or an armed movement, that acts in world politics but is not a state",
    undefined,
    "concept",
  ],
  [
    "unipolarity",
    "an international system dominated by a single great power",
    undefined,
    "polarity",
  ],
  [
    "bipolarity",
    "an international system dominated by two great powers, as during the Cold War",
    undefined,
    "polarity",
  ],
  [
    "multipolarity",
    "an international system in which power is shared among several great powers",
    undefined,
    "polarity",
  ],
  [
    "Thucydides",
    "the ancient Greek historian whose account of the Peloponnesian War is often read as the first work of realism",
    undefined,
    "person",
  ],
  [
    "Niccolò Machiavelli",
    "the Italian thinker whose book The Prince advised rulers to put the survival of the state above conventional morality",
    undefined,
    "person",
  ],
  [
    "Thomas Hobbes",
    "the English philosopher who described life without a common power as a war of all against all",
    undefined,
    "person",
  ],
  [
    "Immanuel Kant",
    "the German philosopher whose essay Perpetual Peace (1795) argued that republics bound by law and trade could end war",
    undefined,
    "person",
  ],
  [
    "Woodrow Wilson",
    "the US president whose Fourteen Points of 1918 called for a League of Nations",
    undefined,
    "person",
  ],
  [
    "Hans Morgenthau",
    "the author of Politics Among Nations (1948), who saw international politics as a struggle for power",
    undefined,
    "person",
  ],
  [
    "Kenneth Waltz",
    "the author of Theory of International Politics (1979), the founding work of neorealism",
    undefined,
    "person",
  ],
  ["Joseph Nye", "the American scholar who coined the term soft power", undefined, "person"],
  [
    "Alexander Wendt",
    "the constructivist scholar who argued that anarchy is what states make of it",
    undefined,
    "person",
  ],
  [
    "the General Assembly",
    "the main UN body, in which every member state has one vote",
    undefined,
    "body",
  ],
  [
    "the Security Council",
    "the UN body of 15 members, five of them permanent with a veto, that is responsible for international peace and security",
    undefined,
    "body",
  ],
  [
    "the International Court of Justice",
    "the UN's main court, based in The Hague, which settles legal disputes between states",
    undefined,
    "body",
  ],
  [
    "the Secretariat",
    "the UN body that runs the organisation's daily work, headed by the Secretary-General",
    undefined,
    "body",
  ],
  [
    "the Economic and Social Council",
    "the UN body that coordinates the UN's economic, social and environmental work",
    undefined,
    "body",
  ],
  [
    "the Trusteeship Council",
    "the UN body that supervised trust territories and suspended its work in 1994",
    undefined,
    "body",
  ],
  [
    "the International Criminal Court",
    "the permanent court, set up by the Rome Statute, that tries individuals for genocide, war crimes and crimes against humanity",
    undefined,
    "body",
  ],
];

function securityCouncilQuestion(r: Rng): GenItem | null {
  const yes = r.int(6, 14);
  const no = r.int(0, 15 - yes);
  const abstain = 15 - yes - no;
  const vetoed = no > 0 && r.next() < 0.5;
  const permanentAbstains = !vetoed && abstain > 0 && r.next() < 0.4;
  const enough = yes >= 9;
  if (!enough && vetoed) return null; // two reasons at once would make two options right
  const options = [
    "Yes: it has at least nine votes in favour and no permanent member voted against it",
    "No: a permanent member voted against it, which is a veto",
    "No: it needs at least nine votes in favour",
    "No: all fifteen members must vote in favour",
  ];
  const detail = vetoed
    ? "One of the votes against is cast by a permanent member."
    : permanentAbstains
      ? "No permanent member votes against it, but one permanent member abstains."
      : "No permanent member votes against it.";
  const answer = vetoed ? options[1] : enough ? options[0] : options[2];
  const why = vetoed
    ? `A negative vote by any of the five permanent members is a veto, so the resolution fails even with ${yes} votes in favour.`
    : enough
      ? `It has ${yes} votes in favour (at least nine are needed) and no veto.${
          permanentAbstains
            ? " By long-standing practice, a permanent member's abstention does not count as a veto."
            : ""
        }`
      : `There is no veto, but a substantive resolution needs at least nine of the fifteen votes; it has only ${yes}.`;
  return textItem(
    `A draft resolution on a substantive question in the UN Security Council gets ${yes} votes in favour, ${no} against and ${abstain} abstentions. ${detail} Is it adopted?`,
    answer,
    options.filter((o) => o !== answer),
    why,
  );
}

function generalAssemblyQuestion(r: Rng): GenItem {
  const present = r.int(150, 190);
  const abstain = r.int(0, 30);
  const voting = present - abstain;
  const twoThirds = Math.ceil((2 * voting) / 3);
  const rule =
    "In the UN General Assembly, decisions on important questions need a two-thirds majority of the members present and voting, and other decisions need a simple majority; members that abstain count as not voting.";
  const type = r.int(0, 2);
  if (type === 0) {
    return numItem({
      q: `${rule} If ${present} members are present and ${abstain} of them abstain, what is the smallest number of votes in favour needed to pass a decision on an important question?`,
      ans: twoThirds,
      format: n,
      wrong: [
        Math.ceil((2 * present) / 3),
        Math.floor(voting / 2) + 1,
        twoThirds - 1,
        twoThirds + 1,
      ],
      why: `Members voting = ${present} − ${abstain} = ${voting}. Two-thirds of ${voting} ${eq((2 * voting) / 3, 0)} ${f2((2 * voting) / 3)}, so at least ${twoThirds} votes in favour are needed.`,
    });
  }
  if (type === 1) {
    const half = Math.floor(voting / 2) + 1;
    return numItem({
      q: `${rule} If ${present} members are present and ${abstain} of them abstain, what is the smallest number of votes in favour needed to pass a decision on an ordinary question?`,
      ans: half,
      format: n,
      wrong: [twoThirds, Math.floor(present / 2) + 1, half - 1, half + 1],
      why: `Members voting = ${present} − ${abstain} = ${voting}. A simple majority means more than half of them: ${half} votes in favour.`,
    });
  }
  const yes = r.int(Math.floor(voting * 0.5), voting);
  const no = voting - yes;
  const passes = yes >= twoThirds;
  const options = [
    "Yes, because at least two-thirds of the members voting are in favour",
    "No, because fewer than two-thirds of the members voting are in favour",
    "No, because abstentions count as votes against",
    "Yes, because a simple majority is enough for any question",
  ];
  const answer = passes ? options[0] : options[1];
  return textItem(
    `${rule} On an important question, ${yes} members vote in favour, ${no} vote against and ${abstain} abstain. Is the decision adopted?`,
    answer,
    options.filter((o) => o !== answer),
    `Only the ${voting} members voting count. Two-thirds of ${voting} needs at least ${twoThirds} votes in favour, and there are ${yes}.`,
  );
}

function armsRaceQuestion(r: Rng): GenItem {
  const dilemma = r.next() < 0.7;
  // Payoffs to one state: both unarmed (R), it arms alone (T), it stays unarmed alone (S), both arm (P).
  let R: number;
  let T: number;
  let S: number;
  let P: number;
  if (dilemma) {
    P = r.int(1, 3);
    R = P + r.int(1, 3);
    T = R + r.int(1, 3);
    S = r.int(0, P - 1);
  } else {
    P = r.int(0, 2);
    S = P + r.int(1, 2);
    T = S + r.int(0, 2);
    R = T + r.int(1, 3);
  }
  const stem = `Two neighbouring states each decide whether to arm or to stay unarmed. The payoff to each state (higher is better) is ${R} if both stay unarmed and ${P} if both arm; if one arms while the other stays unarmed, the armed state gets ${T} and the unarmed state gets ${S}.`;
  const why = dilemma
    ? `Whatever the other state does, arming pays more (${T} > ${R} if it stays unarmed, ${P} > ${S} if it arms), so both arm and each gets ${P}, less than the ${R} each would get if both stayed unarmed. This is the security dilemma.`
    : `Whatever the other state does, staying unarmed pays more (${R} > ${T} if it stays unarmed, ${S} > ${P} if it arms), so both stay unarmed.`;
  if (r.next() < 0.5) {
    const options = [
      "Both states arm",
      "Both states stay unarmed",
      "One state arms and the other stays unarmed",
      "Only the state that decides first arms",
    ];
    const answer = dilemma ? options[0] : options[1];
    return textItem(
      `${stem} If each state acts only in its own interest, what is the likely outcome?`,
      answer,
      options.filter((o) => o !== answer),
      why,
    );
  }
  const options = [
    "Arming",
    "Staying unarmed",
    "Neither: the best choice depends on what the other state does",
    "Both choices give the same payoff",
  ];
  const answer = dilemma ? options[0] : options[1];
  return textItem(
    `${stem} Which choice is the better one for each state, whatever the other does (its dominant strategy)?`,
    answer,
    options.filter((o) => o !== answer),
    why,
  );
}

const irEvents: Dated[] = [
  [
    "the Peace of Westphalia",
    1648,
    "It ended the Thirty Years' War and is often taken as the start of the modern system of sovereign states.",
  ],
  [
    "the end of the Congress of Vienna",
    1815,
    "It redrew the map of Europe after the Napoleonic Wars and began the Concert of Europe.",
  ],
  ["the outbreak of the First World War", 1914, "The war lasted until 1918."],
  [
    "the signing of the Treaty of Versailles",
    1919,
    "It ended the First World War with Germany and contained the Covenant of the League of Nations.",
  ],
  [
    "the founding of the League of Nations",
    1920,
    "The League was the first worldwide organisation set up to keep the peace.",
  ],
  [
    "Emperor Haile Selassie's appeal to the League of Nations",
    1936,
    "He spoke in Geneva against Italy's invasion of Ethiopia.",
  ],
  ["the outbreak of the Second World War", 1939, "The war lasted until 1945."],
  [
    "the founding of the United Nations",
    1945,
    "The UN Charter came into force on 24 October 1945.",
  ],
  [
    "the founding of NATO",
    1949,
    "NATO is a Western military alliance whose members promise to defend one another.",
  ],
  [
    "the start of the Korean War",
    1950,
    "Ethiopia's Kagnew Battalion later fought there under the UN Command.",
  ],
  [
    "the formation of the Warsaw Pact",
    1955,
    "It was the Soviet-led military alliance of the Cold War.",
  ],
  [
    "the founding of the Non-Aligned Movement",
    1961,
    "It was founded in Belgrade by states that wanted to stay out of the Cold War blocs.",
  ],
  [
    "the Cuban Missile Crisis",
    1962,
    "It brought the United States and the Soviet Union close to nuclear war.",
  ],
  [
    "the fall of the Berlin Wall",
    1989,
    "It symbolised the end of the Cold War division of Europe.",
  ],
  ["the break-up of the Soviet Union", 1991, "It ended the bipolar Cold War system."],
  ["the September 11 attacks", 2001, "They led to the US-led 'war on terror'."],
  [
    "the founding of the International Criminal Court",
    2002,
    "The Rome Statute, which created the court, came into force in 2002.",
  ],
];

const irGens: Generator[] = [
  gen("security-council", securityCouncilQuestion),
  gen("general-assembly", generalAssemblyQuestion),
  gen("arms-race", armsRaceQuestion),
  timelineGen("ir-timeline", irEvents),
  labelGen(
    "theories",
    {
      "classical realism": [
        "Wars will never end, because human beings are selfish and hungry for power.",
        "Leaders seek power for its own sake, because human nature drives people to dominate others.",
      ],
      neorealism: [
        "Because no world government exists, even peaceful states must arm to guarantee their own survival.",
        "The structure of the international system, not the character of leaders, explains why great powers compete.",
      ],
      liberalism: [
        "Countries that trade heavily with each other and belong to the same international organisations rarely go to war.",
        "Democracies seldom fight one another, so spreading democracy promotes peace.",
      ],
      constructivism: [
        "Whether two states see each other as friends or rivals depends on shared ideas and history, not on weapons alone.",
        "International norms, such as the taboo on chemical weapons, change how states define their interests.",
      ],
      Marxism: [
        "Wars and colonialism serve the interests of capitalist classes seeking markets and raw materials.",
        "Global politics is driven by the struggle between those who own capital and those who sell their labour.",
      ],
      feminism: [
        "The experiences of women in war and peace are left out of most accounts of world politics.",
        "Ideas about masculinity shape how states think about security and the use of force.",
      ],
    },
    {
      ask: (statement) =>
        `Which theory of international relations does this statement reflect? "${statement}"`,
      explain: (_statement, label) => `This reflects ${label}${definer(irFacts)(label)}`,
      capitalize: true,
    },
  ),
  labelGen(
    "un-tasks",
    {
      "the General Assembly": [
        "approves the UN's budget and decides how much each member pays",
        "elects the ten non-permanent members of the Security Council",
      ],
      "the Security Council": [
        "can impose sanctions that all UN members must apply",
        "authorises peacekeeping missions and the use of force to restore peace",
      ],
      "the International Court of Justice": [
        "settles a border dispute between two states that accept its jurisdiction",
        "gives advisory opinions on legal questions asked by UN bodies",
      ],
      "the Secretariat": [
        "runs the UN's day-to-day work under the Secretary-General",
        "prepares reports and carries out the decisions of the other UN bodies",
      ],
      "the Economic and Social Council": [
        "coordinates the work of UN agencies on economic and social questions",
        "consults non-governmental organisations on development issues",
      ],
    },
    {
      ask: (task) => `Which UN body ${task}?`,
      explain: (task, label) => `${label} ${task}`,
      capitalize: true,
    },
  ),
  groupGen(
    "polarity",
    {
      "a unipolar system": [
        "the years just after the Cold War, when the United States had no rival superpower",
        "a world in which one superpower faces no serious challenger",
      ],
      "a bipolar system": [
        "the Cold War rivalry between the United States and the Soviet Union",
        "a world divided into two blocs, each led by a superpower",
      ],
      "a multipolar system": [
        "Europe in the 19th century, when several great powers of similar strength balanced one another",
        "a world in which five or six great powers compete and form shifting alliances",
      ],
    },
    {
      ask: (label) => `Which of these describes ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  listGen("un-facts", [
    [
      "How many members does the UN Security Council have?",
      "15",
      ["5", "10", "20"],
      "The Security Council has 15 members: 5 permanent members and 10 elected by the General Assembly.",
    ],
    [
      "How many permanent members does the UN Security Council have?",
      "5",
      ["3", "10", "15"],
      "China, France, Russia, the United Kingdom and the United States are the five permanent members.",
    ],
    [
      "For how long are the non-permanent members of the UN Security Council elected?",
      "Two years",
      ["One year", "Four years", "Five years"],
      "The General Assembly elects the ten non-permanent members for two-year terms.",
    ],
    [
      "If no permanent member votes against it, what is the smallest number of votes a Security Council resolution needs to pass?",
      "9",
      ["8", "10", "15"],
      "A substantive resolution needs at least 9 of the 15 votes and no veto from a permanent member.",
    ],
    [
      "Which of these countries is NOT a permanent member of the UN Security Council?",
      "Germany",
      ["China", "France", "Russia"],
      "The permanent members are China, France, Russia, the United Kingdom and the United States.",
    ],
    [
      "Which of these countries is a permanent member of the UN Security Council?",
      "The United Kingdom",
      ["India", "Japan", "Brazil"],
      "The permanent members are China, France, Russia, the United Kingdom and the United States.",
    ],
    [
      "Where is the International Court of Justice based?",
      "The Hague",
      ["Geneva", "New York", "Nairobi"],
      "The ICJ sits in the Peace Palace in The Hague, in the Netherlands.",
    ],
    [
      "Where are the headquarters of the United Nations?",
      "New York",
      ["Geneva", "Paris", "Vienna"],
      "The UN's headquarters are in New York; it also has major offices in Geneva, Vienna and Nairobi.",
    ],
    [
      "How many judges sit on the International Court of Justice?",
      "15",
      ["9", "12", "21"],
      "The ICJ has 15 judges, elected for nine-year terms by the General Assembly and the Security Council.",
    ],
    [
      "How many states were original members of the United Nations in 1945?",
      "51",
      ["29", "45", "75"],
      "Fifty-one states were the UN's original members; Ethiopia was one of them.",
    ],
    [
      "In which city was the UN Charter signed in 1945?",
      "San Francisco",
      ["New York", "Geneva", "London"],
      "Delegates signed the Charter at the San Francisco Conference on 26 June 1945.",
    ],
    [
      "Which organisation was the forerunner of the United Nations?",
      "The League of Nations",
      ["NATO", "The Warsaw Pact", "The Non-Aligned Movement"],
      "The League of Nations, set up in 1920, was replaced by the UN after the Second World War.",
    ],
    [
      "Which Ethiopian ruler appealed to the League of Nations in 1936 against Italy's invasion?",
      "Emperor Haile Selassie I",
      ["Emperor Menelik II", "Emperor Tewodros II", "Empress Zewditu"],
      "Haile Selassie addressed the League in Geneva in June 1936, warning that collective security was failing.",
    ],
    [
      "In which war did Ethiopia's Kagnew Battalion fight under the UN Command?",
      "The Korean War",
      ["The Vietnam War", "The Gulf War", "The Second World War"],
      "Ethiopia sent the Kagnew Battalion to Korea between 1951 and 1953 as part of the UN Command.",
    ],
    [
      "Which article of the UN Charter recognises a state's right to defend itself if attacked, until the Security Council acts?",
      "Article 51",
      ["Article 1", "Article 2", "Article 99"],
      "Article 51 recognises the right of individual or collective self-defence.",
    ],
    [
      "Which chapter of the UN Charter lets the Security Council take enforcement action, such as sanctions or the use of force?",
      "Chapter VII",
      ["Chapter I", "Chapter VI", "Chapter XIV"],
      "Chapter VII deals with threats to the peace and acts of aggression; Chapter VI deals with the peaceful settlement of disputes.",
    ],
    [
      "Under Article 2(4) of the UN Charter, what must member states refrain from in their international relations?",
      "The threat or use of force against other states",
      [
        "Trading with non-member states",
        "Forming regional alliances",
        "Criticising other governments",
      ],
      "Article 2(4) prohibits the threat or use of force against the territorial integrity or political independence of any state.",
    ],
  ]),
];

/* ───────────────────────── ch-3 Technology & Society ───────────────────────── */

const techFacts: FactRow[] = [
  [
    "the First Industrial Revolution",
    "the shift, beginning in Britain in the late 18th century, to machine production powered by water and steam",
    undefined,
    "revolution",
  ],
  [
    "the Second Industrial Revolution",
    "the wave of change from the late 19th century built on electricity, steel, oil and mass production",
    undefined,
    "revolution",
  ],
  [
    "the Third Industrial Revolution",
    "the digital revolution from the mid-20th century built on electronics, computers and the internet",
    undefined,
    "revolution",
  ],
  [
    "the Fourth Industrial Revolution",
    "the present fusion of digital, physical and biological technologies such as artificial intelligence, robotics and the Internet of Things",
    undefined,
    "revolution",
  ],
  [
    "the digital divide",
    "the gap between people who have access to digital technology and the skills to use it and those who do not",
    "In one country most city homes have fast internet, while many rural villages have no mobile signal at all.",
    "digital",
  ],
  [
    "digital literacy",
    "the ability to find, judge, create and share information using digital tools",
    undefined,
    "digital",
  ],
  [
    "e-government",
    "the use of digital technology to deliver public services and information to citizens",
    "Citizens apply for a passport and pay the fee online instead of queuing at a government office.",
    "digital",
  ],
  [
    "e-commerce",
    "buying and selling goods and services over the internet",
    "A weaver in Addis Ababa sells scarves to buyers abroad through an online shop.",
    "digital",
  ],
  [
    "the Internet of Things",
    "a network of everyday objects fitted with sensors and software that collect and exchange data",
    "Moisture sensors in a field send readings to the farmer's phone and switch the irrigation pump on automatically.",
    "digital",
  ],
  [
    "cloud computing",
    "storing and processing data on remote servers reached over the internet instead of on a local computer",
    "A school keeps its records on servers run by another company and opens them from any computer with a browser.",
    "digital",
  ],
  [
    "big data",
    "extremely large and fast-growing sets of data that need special tools to store and analyse",
    undefined,
    "digital",
  ],
  [
    "artificial intelligence",
    "computer systems that perform tasks normally needing human intelligence, such as recognising speech or making decisions",
    "A phone app listens to a spoken question in Amharic and answers it out loud.",
    "digital",
  ],
  [
    "leapfrogging",
    "skipping an older stage of technology and moving straight to a newer one",
    "Villages that never had landline telephones go straight to using mobile phones.",
    "digital",
  ],
  [
    "phishing",
    "tricking people into revealing passwords or bank details through fake messages or websites",
    undefined,
    "cyber",
  ],
  [
    "ransomware",
    "malicious software that locks a victim's files and demands payment to unlock them",
    undefined,
    "cyber",
  ],
  [
    "identity theft",
    "using someone else's personal details, such as their name or ID number, to commit fraud",
    undefined,
    "cyber",
  ],
  [
    "cyberbullying",
    "using digital messages or posts to harass, threaten or humiliate someone",
    undefined,
    "cyber",
  ],
  [
    "a denial-of-service attack",
    "flooding a website or network with so much traffic that real users cannot reach it",
    undefined,
    "cyber",
  ],
  [
    "misinformation",
    "false or misleading information shared by people who believe it is true",
    undefined,
    "information",
  ],
  [
    "disinformation",
    "false information created and spread deliberately to deceive",
    undefined,
    "information",
  ],
  [
    "an echo chamber",
    "an online space where people mostly meet opinions that repeat and reinforce their own",
    undefined,
    "information",
  ],
  [
    "fact-checking",
    "verifying claims against reliable evidence before accepting or sharing them",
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
    "technological determinism",
    "the view that technology develops by its own logic and drives social change",
    undefined,
    "theory",
  ],
  [
    "the social construction of technology",
    "the view that social groups and their choices shape how technologies are designed and used",
    undefined,
    "theory",
  ],
  [
    "the information society",
    "a society in which creating, sharing and using information is the main economic and cultural activity",
    undefined,
    "theory",
  ],
  [
    "Tim Berners-Lee",
    "the British scientist who invented the World Wide Web in 1989",
    undefined,
    "person",
  ],
  [
    "Alan Turing",
    "the British mathematician who proposed a test of whether a machine can imitate human conversation",
    undefined,
    "person",
  ],
  [
    "Gordon Moore",
    "the co-founder of Intel who predicted that the number of transistors on a chip would double about every two years",
    undefined,
    "person",
  ],
  [
    "Klaus Schwab",
    "the founder of the World Economic Forum, who popularised the term Fourth Industrial Revolution",
    undefined,
    "person",
  ],
  [
    "Ada Lovelace",
    "the 19th-century mathematician often called the first computer programmer for her notes on the Analytical Engine",
    undefined,
    "person",
  ],
  [
    "Charles Babbage",
    "the English inventor who designed the Analytical Engine, an early general-purpose mechanical computer",
    undefined,
    "person",
  ],
  [
    "the Luddites",
    "early 19th-century English textile workers who smashed machines they blamed for taking their jobs",
    undefined,
    "person",
  ],
];

function downloadQuestion(r: Rng): GenItem {
  const sizeMB = r.pick([50, 100, 200, 250, 400, 500, 750, 1000, 1500, 2000, 3000, 4000]);
  const speed = r.pick([2, 4, 5, 8, 10, 16, 20, 25, 40, 50, 100]);
  const seconds = (sizeMB * 8) / speed;
  const sizeText = sizeMB >= 1000 && sizeMB % 1000 === 0 ? `${sizeMB / 1000} GB` : `${sizeMB} MB`;
  const stem = `A student downloads a ${sizeText} lecture video over a connection that runs at a steady ${speed} megabits per second (Mbps). Taking 1 byte = 8 bits and 1 GB = 1,000 MB, how long does the download take?`;
  const working = `${n(sizeMB)} MB × 8 = ${n(sizeMB * 8)} megabits, and ${n(sizeMB * 8)} ÷ ${speed} = ${f2(seconds)} seconds`;
  if (seconds < 300) {
    return numItem({
      q: stem,
      ans: seconds,
      format: (x) => `${f2(x)} seconds`,
      wrong: [sizeMB / speed, (sizeMB * 8 * 1.024) / speed, seconds * 8, seconds / 60],
      why: `${working}.`,
    });
  }
  const minutes = seconds / 60;
  return numItem({
    q: stem,
    ans: minutes,
    format: (x) => `${f2(x)} minutes`,
    wrong: [sizeMB / speed / 60, minutes * 8, seconds / 100, minutes / 8],
    why: `${working}; ÷ 60 ${eq(minutes, 2)} ${f2(minutes)} minutes.`,
  });
}

function mooreQuestion(r: Rng): GenItem {
  const start = r.pick([1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20]);
  const intro = `Suppose the number of transistors on a chip doubles every two years, as Moore's law predicts.`;
  if (r.next() < 0.6) {
    const years = r.pick([4, 6, 8, 10, 12, 14, 16, 20]);
    const doublings = years / 2;
    const end = start * 2 ** doublings;
    return numItem({
      q: `${intro} A chip made today has ${start} million transistors. How many would a chip made ${years} years later have?`,
      ans: end,
      format: (x) => `${n(x)} million`,
      wrong: [start * 2 ** years, start * (1 + doublings), start * 2 * doublings, end / 2],
      why: `${years} years is ${doublings} doublings: ${start} × 2${sup(doublings)} = ${start} × ${n(2 ** doublings)} = ${n(end)} million.`,
    });
  }
  const doublings = r.int(2, 8);
  const factor = 2 ** doublings;
  return numItem({
    q: `${intro} How many years does it take for the number of transistors on a chip to grow ${n(factor)} times?`,
    ans: doublings * 2,
    format: (x) => plural(x, "year", "years"),
    wrong: [doublings, factor / 2, factor, doublings * 2 + 2],
    why: `${n(factor)} = 2${sup(doublings)}, so it takes ${doublings} doublings of two years each: ${doublings * 2} years.`,
  });
}

function penetrationQuestion(r: Rng): GenItem | null {
  const type = r.int(0, 2);
  if (type === 0) {
    const pop = r.int(10, 130);
    // pop × (10–85)%, to one decimal place.
    const users = Math.round((pop * r.int(10, 85)) / 10) / 10;
    const rate = (users / pop) * 100;
    return numItem({
      q: `Suppose Country A has ${n(pop)} million people, of whom ${f1(users)} million use the internet. What share of the population uses the internet?`,
      ans: rate,
      format: pct1,
      wrong: [(pop / users) * 100, rate / 10, 100 - rate, users],
      why: `${f1(users)} ÷ ${n(pop)} × 100 ${eq(rate, 1)} ${pct1(rate)}.`,
    });
  }
  if (type === 1) {
    const rural = r.int(8, 45);
    const urban = rural + r.int(10, 50);
    if (urban > 95) return null;
    const gap = urban - rural;
    return numItem({
      q: `Suppose ${urban}% of a country's city dwellers use the internet, but only ${rural}% of its rural people do. How big is the gap?`,
      ans: gap,
      format: (x) => `${f1(x)} percentage points`,
      wrong: [(gap / rural) * 100, (gap / urban) * 100, urban + rural, (urban + rural) / 2],
      why: `${urban}% − ${rural}% = ${gap} percentage points. (Measured relative to the rural rate, city dwellers are ${f1((gap / rural) * 100)}% more likely to be online: percentage points and percentages are different things.)`,
    });
  }
  const urbanShare = r.pick([20, 25, 30, 35, 40]);
  const urban = r.int(40, 90);
  const rural = r.int(5, 35);
  const overall = (urbanShare * urban + (100 - urbanShare) * rural) / 100;
  return numItem({
    q: `Suppose ${urbanShare}% of a country's people live in cities. ${urban}% of city dwellers and ${rural}% of rural people use the internet. What share of the whole population uses the internet?`,
    ans: overall,
    format: pct1,
    wrong: [(urban + rural) / 2, urban, rural, (urbanShare * urban) / 100],
    why: `${urbanShare}% × ${urban}% + ${100 - urbanShare}% × ${rural}% = ${f2((urbanShare * urban) / 100)} + ${f2(((100 - urbanShare) * rural) / 100)} ${eq(overall, 1)} ${pct1(overall)}.`,
  });
}

function networkQuestion(r: Rng): GenItem {
  if (r.next() < 0.5) {
    const users = r.int(5, 60);
    const links = (users * (users - 1)) / 2;
    return numItem({
      q: `How many different one-to-one connections are possible between ${users} phones, if every phone can call every other phone?`,
      ans: links,
      format: n,
      wrong: [users * (users - 1), (users * users) / 2, (users * (users + 1)) / 2, users - 1],
      why: `Each of the ${users} phones can connect to ${users - 1} others, and each connection is counted twice: ${users} × ${users - 1} ÷ 2 = ${n(links)}.`,
    });
  }
  const before = r.int(2, 30) * 100;
  const k = r.pick([2, 3, 4, 5, 10]);
  return numItem({
    q: `Metcalfe's law says a network's value grows with the square of its number of users. If a messaging app grows from ${n(before)} to ${n(before * k)} users, by what factor does its value grow?`,
    ans: k * k,
    format: (x) => `${n(x)} times`,
    wrong: [k, 2 * k, k ** 3, k * k + 1],
    why: `The number of users grows ${k} times, so the value grows ${k}² = ${k * k} times.`,
  });
}

const CHARSETS: ReadonlyArray<readonly [label: string, size: number]> = [
  ["digits from 0 to 9", 10],
  ["lowercase letters from a to z", 26],
  ["lowercase letters or digits", 36],
  ["upper-case letters, lowercase letters or digits", 62],
];

function passwordQuestion(r: Rng): GenItem {
  const type = r.int(0, 2);
  if (type === 0) {
    const [label, size] = r.pick(CHARSETS);
    const length = r.int(4, 10);
    const combos = size ** length;
    return numItem({
      q: `A password is ${length} characters long, and each character can be any of the ${size} ${label}. How many different passwords are possible?`,
      ans: combos,
      format: n,
      wrong: [size * length, length ** size, size ** (length - 1), length * size * size],
      why: `Each of the ${length} positions has ${size} choices: ${size}${sup(length)} = ${n(combos)}.`,
    });
  }
  if (type === 1) {
    const [label, size] = r.pick(CHARSETS);
    const length = r.int(4, 10);
    const extra = r.int(1, 3);
    return numItem({
      q: `A password uses only ${label}. How many times more passwords are possible if the length rises from ${length} to ${length + extra} characters?`,
      ans: size ** extra,
      format: (x) => `${n(x)} times`,
      wrong: [extra + 1, size * extra, 2 ** extra, size + extra],
      why: `${size}${sup(length + extra)} ÷ ${size}${sup(length)} = ${size}${sup(extra)} = ${n(size ** extra)}: each extra character multiplies the possibilities by ${size}.`,
    });
  }
  const [label, size] = r.pick(CHARSETS.slice(0, 2));
  const length = r.int(4, 7);
  const rate = r.pick([100, 1000, 10_000]);
  const seconds = size ** length / rate;
  const [unit, value] =
    seconds < 120
      ? ["seconds", seconds]
      : seconds < 7200
        ? ["minutes", seconds / 60]
        : ["hours", seconds / 3600];
  return numItem({
    q: `A ${length}-character code uses only ${label}. An attacker's program tries ${n(rate)} codes per second. At most, how long does it take to try every possible code?`,
    ans: value,
    format: (x) => `${f2(x)} ${unit}`,
    wrong: [value * 10, value / 10, value * size, value / 2],
    why: `There are ${size}${sup(length)} = ${n(size ** length)} codes; ${n(size ** length)} ÷ ${n(rate)} = ${n(seconds)} seconds${
      unit === "seconds" ? "" : ` ${eq(value, 2)} ${f2(value)} ${unit}`
    }.`,
  });
}

function storageQuestion(r: Rng): GenItem {
  const capacity = r.pick([8, 16, 32, 64, 128, 256]);
  const [item, sizes] = r.pick([
    ["photos", [2, 3, 4, 5, 8]],
    ["songs", [4, 5, 8, 10]],
    ["short videos", [20, 25, 40, 50, 100, 200]],
  ] as const);
  const each = r.pick(sizes);
  const count = Math.floor((capacity * 1000) / each);
  return numItem({
    q: `Taking 1 GB = 1,000 MB, how many ${each} MB ${item} fit on an empty ${capacity} GB memory card?`,
    ans: count,
    format: n,
    wrong: [
      Math.floor((capacity * 1024) / each),
      Math.floor(capacity / each),
      capacity * each,
      Math.floor((capacity * 100) / each),
    ],
    why: `${capacity} GB = ${n(capacity * 1000)} MB, and ${n(capacity * 1000)} ÷ ${each} ${eq((capacity * 1000) / each, 0)} ${n(count)}${
      (capacity * 1000) % each === 0 ? "" : " (whole files only)"
    }.`,
  });
}

const techDef = definer(techFacts);

const techGens: Generator[] = [
  gen("download-time", downloadQuestion),
  gen("moores-law", mooreQuestion),
  gen("internet-use", penetrationQuestion),
  gen("networks", networkQuestion),
  gen("passwords", passwordQuestion),
  gen("storage", storageQuestion),
  labelGen(
    "revolutions",
    {
      "the First Industrial Revolution": [
        "the steam engine",
        "the spinning jenny",
        "the water-powered textile mill",
      ],
      "the Second Industrial Revolution": [
        "electric power stations",
        "the moving assembly line",
        "the internal combustion engine",
      ],
      "the Third Industrial Revolution": ["the personal computer", "the internet", "the microchip"],
      "the Fourth Industrial Revolution": [
        "self-driving vehicles",
        "smart sensors linked through the Internet of Things",
        "generative artificial intelligence",
      ],
    },
    {
      ask: (item) => `Which industrial revolution is most closely linked with ${item}?`,
      explain: (item, label) => `${item} — ${label}${techDef(label)}`,
      capitalize: true,
    },
  ),
  labelGen(
    "cyber-threats",
    {
      phishing: [
        "An email that looks as if it comes from your bank asks you to 'confirm' your password through a link.",
        "A text message says you have won a prize and asks for your card number to release it.",
      ],
      ransomware: [
        "A hospital's computers show a message demanding payment before patient files can be opened again.",
        "A company's files are suddenly scrambled, and a note offers the key in exchange for money.",
      ],
      "identity theft": [
        "Someone uses your stolen ID number to take out a loan in your name.",
        "A criminal opens a mobile money account using another person's name and photo.",
      ],
      cyberbullying: [
        "A student is mocked again and again in a class group chat with edited photos.",
        "Anonymous accounts keep posting threats on a classmate's social media page.",
      ],
      "a denial-of-service attack": [
        "A government website crashes after millions of fake requests hit it at the same moment.",
        "An online exam portal becomes unreachable because attackers flood it with junk traffic.",
      ],
    },
    {
      ask: (item) => `Which kind of online threat is this? ${item}`,
      explain: (_item, label) => `This is ${label}${techDef(label)}`,
      capitalize: true,
    },
  ),
  labelGen(
    "information",
    {
      misinformation: [
        "A grandmother forwards a fake cure for malaria to her family, believing it is true.",
        "A student shares an old flood photo, thinking it shows yesterday's storm.",
      ],
      disinformation: [
        "A group invents a story about a candidate and pays accounts to spread it before an election.",
        "A company secretly runs fake news pages to damage a rival's reputation.",
      ],
      "an echo chamber": [
        "A user follows only people who agree with them, so every post they see repeats their own views.",
        "A discussion group removes anyone who disagrees, until all its members hold the same opinion.",
      ],
      "fact-checking": [
        "Before sharing a viral photo, a student searches for where and when it was first published.",
        "A journalist compares a minister's statistic with the official statistics report before quoting it.",
      ],
      "a digital footprint": [
        "An employer finds a job applicant's old public posts and photos online.",
        "A website remembers the pages a user visited months ago and shows related adverts.",
      ],
    },
    {
      ask: (item) => `Which idea does this situation illustrate? ${item}`,
      explain: (_item, label) => `This illustrates ${label}${techDef(label)}`,
      capitalize: true,
    },
  ),
  groupGen(
    "online-safety",
    {
      "a safe online practice": [
        "turning on two-step verification for an email account",
        "installing software updates when they are released",
        "checking the sender's address before opening a link",
        "using a different password for each account",
      ],
      "a risky online practice": [
        "using the same password for every account",
        "telling a friend your mobile money PIN",
        "clicking a link in an unexpected message about a prize",
        "posting a photo of your ID card publicly",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      askNot: (label) => `Which of these is NOT ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      explainMembers: (_items, label) => `The other three are each ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-4 Climate & Sustainability ───────────────────────── */

const climateFacts: FactRow[] = [
  [
    "the greenhouse effect",
    "the warming of the Earth's surface because gases in the atmosphere trap heat given off by the ground",
    undefined,
    "science",
  ],
  [
    "climate change",
    "long-term shifts in temperatures and weather patterns, now driven mainly by human activities",
    undefined,
    "science",
  ],
  [
    "climate",
    "the average weather conditions of a place over a long period, usually 30 years or more",
    undefined,
    "science",
  ],
  ["weather", "the state of the atmosphere at a particular place and time", undefined, "science"],
  [
    "El Niño",
    "the periodic warming of the eastern tropical Pacific Ocean that disrupts weather worldwide and often weakens Ethiopia's main summer rains",
    undefined,
    "science",
  ],
  [
    "a carbon sink",
    "a natural or artificial store, such as a forest or the ocean, that absorbs more carbon than it releases",
    undefined,
    "science",
  ],
  [
    "mitigation",
    "action to reduce greenhouse gas emissions or to remove these gases from the atmosphere",
    "A town captures the methane from its landfill instead of letting it escape into the air.",
    "response",
  ],
  [
    "adaptation",
    "adjusting to actual or expected climate change to reduce the harm it causes",
    "Farmers switch to drought-tolerant sorghum varieties as the rains become less reliable.",
    "response",
  ],
  [
    "net zero",
    "a state in which the greenhouse gases added to the atmosphere are balanced by those removed from it",
    undefined,
    "response",
  ],
  [
    "renewable energy",
    "energy from sources that are naturally replenished, such as sunlight, wind, flowing water and geothermal heat",
    undefined,
    "response",
  ],
  [
    "a circular economy",
    "an economic model that keeps materials in use through reuse, repair and recycling instead of throwing them away",
    "A company collects old plastic bottles and turns them into new bottles and clothing fibres.",
    "response",
  ],
  [
    "sustainable development",
    "development that meets the needs of the present without compromising the ability of future generations to meet their own needs",
    undefined,
    "response",
  ],
  [
    "a carbon footprint",
    "the total greenhouse gases caused directly and indirectly by a person, product or organisation",
    undefined,
    "response",
  ],
  [
    "desertification",
    "the degradation of land in dry areas into desert-like conditions, through drought and human activities such as overgrazing",
    undefined,
    "land",
  ],
  [
    "deforestation",
    "the permanent clearing of forests for farming, fuelwood, timber or settlement",
    undefined,
    "land",
  ],
  [
    "biodiversity",
    "the variety of life, from genes to species to whole ecosystems",
    undefined,
    "land",
  ],
  [
    "soil erosion",
    "the removal of fertile topsoil by water and wind, often speeded up by farming steep slopes without terraces",
    undefined,
    "land",
  ],
  [
    "carbon dioxide",
    "the main greenhouse gas from human activity, released mostly by burning fossil fuels and clearing forests",
    undefined,
    "gas",
  ],
  [
    "methane",
    "a powerful greenhouse gas released by livestock digestion, rice paddies, landfills and leaks from gas wells",
    undefined,
    "gas",
  ],
  [
    "nitrous oxide",
    "a greenhouse gas released mainly by nitrogen fertilisers and manure",
    undefined,
    "gas",
  ],
  [
    "chlorofluorocarbons (CFCs)",
    "man-made chemicals once used in fridges and sprays that destroy the ozone layer and also trap heat",
    undefined,
    "gas",
  ],
  [
    "water vapour",
    "the most abundant greenhouse gas, whose amount in the air rises as the air warms",
    undefined,
    "gas",
  ],
  [
    "the Stockholm Conference",
    "the first major UN conference on the human environment, held in 1972, which led to the creation of UNEP",
    undefined,
    "agreement",
  ],
  [
    "the Brundtland Report",
    "the 1987 report Our Common Future, which made the idea of sustainable development widely known",
    undefined,
    "agreement",
  ],
  [
    "the Montreal Protocol",
    "the 1987 treaty that phases out chemicals that damage the ozone layer",
    undefined,
    "agreement",
  ],
  [
    "the UN Framework Convention on Climate Change (UNFCCC)",
    "the treaty opened for signature at the 1992 Rio Earth Summit that set up yearly climate negotiations among its parties",
    undefined,
    "agreement",
  ],
  [
    "the Kyoto Protocol",
    "the 1997 agreement that set binding emission targets for developed countries only",
    undefined,
    "agreement",
  ],
  [
    "the Paris Agreement",
    "the 2015 agreement under which every party sets its own emission pledges, aiming to keep warming well below 2 °C",
    undefined,
    "agreement",
  ],
  [
    "the 2030 Agenda",
    "the plan adopted by the UN in 2015 that set 17 Sustainable Development Goals",
    undefined,
    "agreement",
  ],
  [
    "the Millennium Development Goals",
    "eight goals adopted in 2000 to cut extreme poverty, hunger and disease by 2015",
    undefined,
    "agreement",
  ],
  [
    "the Climate Resilient Green Economy (CRGE) strategy",
    "Ethiopia's 2011 strategy to reach middle-income status by 2025 without increasing its net greenhouse gas emissions",
    undefined,
    "policy",
  ],
  [
    "the Green Legacy Initiative",
    "Ethiopia's national tree-planting campaign launched in 2019",
    undefined,
    "policy",
  ],
  [
    "the Great Green Wall",
    "the African-led initiative to restore a belt of degraded land across the Sahel to hold back desertification",
    undefined,
    "policy",
  ],
];

function temperatureQuestion(r: Rng): GenItem {
  const type = r.int(0, 2);
  if (type === 0) {
    const c = r.int(-10, 45);
    const f = 1.8 * c + 32;
    return numItem({
      q: `Convert ${n(c)} °C to degrees Fahrenheit, using °F = 1.8 × °C + 32.`,
      ans: f,
      format: (x) => `${f1(x)} °F`,
      wrong: [1.8 * c, (c - 32) / 1.8, (c + 32) * 1.8, c + 32],
      why: `1.8 × ${n(c)} + 32 = ${f1(1.8 * c)} + 32 = ${f1(f)} °F.`,
    });
  }
  if (type === 1) {
    const c = r.int(-2, 9) * 5;
    const f = 1.8 * c + 32;
    return numItem({
      q: `Convert ${n(f)} °F to degrees Celsius, using °C = (°F − 32) ÷ 1.8.`,
      ans: c,
      format: (x) => `${f1(x)} °C`,
      wrong: [(f + 32) / 1.8, f / 1.8, 1.8 * f + 32, f - 32],
      why: `(${n(f)} − 32) ÷ 1.8 = ${n(f - 32)} ÷ 1.8 = ${n(c)} °C.`,
    });
  }
  const dc = r.pick([0.5, 1, 1.1, 1.2, 1.5, 2, 2.5, 3, 4]);
  return numItem({
    q: `The world's average temperature rises by ${n(dc)} °C. How large is this rise in degrees Fahrenheit?`,
    ans: 1.8 * dc,
    format: (x) => `${f2(x)} °F`,
    wrong: [1.8 * dc + 32, dc + 32, dc / 1.8, dc * 2],
    why: `A temperature change only uses the scale factor: 1.8 × ${n(dc)} = ${f2(1.8 * dc)} °F. Adding 32 is only for converting a temperature reading, not a difference.`,
  });
}

function fuelEmissionQuestion(r: Rng): GenItem {
  const [fuel, factor] = r.pick([
    ["petrol", 2.3],
    ["diesel", 2.7],
  ] as const);
  const litres = r.int(4, 40);
  const intro = `Suppose burning one litre of ${fuel} releases about ${factor} kg of carbon dioxide.`;
  if (r.next() < 0.6) {
    const days = r.pick([7, 30]);
    const kg = litres * factor * days;
    return numItem({
      q: `${intro} A minibus burns ${litres} litres of ${fuel} a day. How much carbon dioxide does it release in ${days} days?`,
      ans: kg,
      format: (x) => `${f1(x)} kg`,
      wrong: [litres * factor, litres * days, kg / 1000, kg * 10],
      why: `${litres} × ${factor} × ${days} = ${f1(kg)} kg.`,
    });
  }
  const tonnes = (litres * factor * 365) / 1000;
  return numItem({
    q: `${intro} A truck burns ${litres} litres of ${fuel} every day of the year (365 days). How many tonnes of carbon dioxide is that?`,
    ans: tonnes,
    format: (x) => `${f2(x)} tonnes`,
    wrong: [tonnes * 1000, tonnes * 10, (litres * factor * 30) / 1000, (litres * 365) / 1000],
    why: `${litres} × ${factor} × 365 = ${f1(litres * factor * 365)} kg ÷ 1,000 ${eq(tonnes, 2)} ${f2(tonnes)} tonnes.`,
  });
}

function emissionsQuestion(r: Rng): GenItem | null {
  const type = r.int(0, 2);
  if (type === 0) {
    const pop = r.int(10, 150);
    const perHead = r.int(1, 60) / 10;
    const total = Math.round(pop * perHead * 10) / 10;
    const value = total / pop;
    return numItem({
      q: `Suppose Country A emits ${f1(total)} million tonnes of greenhouse gases a year and has ${pop} million people. How much is that per person?`,
      ans: value,
      format: (x) => `${f2(x)} tonnes`,
      wrong: [pop / total, total * pop, value * 1000, value / 10],
      why: `${f1(total)} million ÷ ${pop} million ${eq(value, 2)} ${f2(value)} tonnes per person.`,
    });
  }
  const base = r.int(20, 400);
  const cut = r.pick([10, 15, 20, 25, 30, 40, 45, 50, 60]);
  if (type === 1) {
    const target = (base * (100 - cut)) / 100;
    return numItem({
      q: `Suppose Country A emitted ${base} million tonnes in its base year and pledges to cut emissions by ${cut}% from that level. What is its target?`,
      ans: target,
      format: (x) => `${f1(x)} million tonnes`,
      wrong: [(base * cut) / 100, base - cut, base * (1 + cut / 100), base / cut],
      why: `${base} × (1 − ${cut / 100}) = ${base} − ${f1((base * cut) / 100)} = ${f1(target)} million tonnes.`,
    });
  }
  const now = Math.round((base * (100 - r.int(5, 60))) / 100);
  if (now === base) return null;
  const achieved = ((base - now) / base) * 100;
  return numItem({
    q: `Suppose Country A's emissions fell from ${base} million tonnes to ${now} million tonnes. By what percentage did they fall?`,
    ans: achieved,
    format: pct1,
    wrong: [((base - now) / now) * 100, base - now, (now / base) * 100, achieved / 10],
    why: `(${base} − ${now}) ÷ ${base} × 100 ${eq(achieved, 1)} ${pct1(achieved)}.`,
  });
}

function treeQuestion(r: Rng): GenItem {
  const perTree = r.pick([10, 15, 20, 22, 25]);
  const tonnes = r.int(1, 40);
  const trees = Math.ceil((tonnes * 1000) / perTree);
  return numItem({
    q: `Suppose a growing tree absorbs about ${perTree} kg of carbon dioxide a year. How many such trees would be needed to absorb ${tonnes} tonnes of carbon dioxide a year?`,
    ans: trees,
    format: (x) => plural(x, "tree", "trees"),
    wrong: [
      Math.ceil(tonnes / perTree),
      tonnes * perTree,
      Math.ceil((tonnes * 100) / perTree),
      trees * 2,
    ],
    why: `${tonnes} tonnes = ${n(tonnes * 1000)} kg, and ${n(tonnes * 1000)} ÷ ${perTree} ${eq((tonnes * 1000) / perTree, 2)} ${f2((tonnes * 1000) / perTree)}${
      (tonnes * 1000) % perTree === 0
        ? ""
        : `, so ${n(trees)} trees are needed (a part of a tree is not enough)`
    }.`,
  });
}

function solarQuestion(r: Rng): GenItem {
  const watts = r.pick([100, 150, 200, 250, 300, 400, 500]);
  const hours = r.pick([4, 5, 6]);
  if (r.next() < 0.6) {
    const days = r.pick([7, 30, 365]);
    const kwh = (watts * hours * days) / 1000;
    return numItem({
      q: `A ${watts}-watt solar panel gets the equivalent of ${hours} hours of full sunshine a day. How much electrical energy does it produce in ${days} days?`,
      ans: kwh,
      format: (x) => `${f1(x)} kWh`,
      wrong: [watts * hours * days, (watts * hours) / 1000, kwh * 10, (watts * days) / 1000],
      why: `${watts} W × ${hours} h × ${days} = ${n(watts * hours * days)} Wh = ${f1(kwh)} kWh.`,
    });
  }
  const need = r.pick([2, 3, 4, 5, 6, 8, 10]);
  const perPanel = (watts * hours) / 1000;
  const panels = Math.ceil(need / perPanel);
  return numItem({
    q: `A clinic needs ${need} kWh of electricity a day. Each ${watts}-watt solar panel gets the equivalent of ${hours} hours of full sunshine a day. What is the smallest number of panels that covers the need?`,
    ans: panels,
    format: (x) => plural(x, "panel", "panels"),
    wrong: [
      Math.floor(need / perPanel),
      Math.ceil((need * 1000) / watts),
      Math.ceil(need / hours),
      panels + 2,
    ],
    why: `Each panel gives ${watts} × ${hours} = ${n(watts * hours)} Wh = ${f2(perPanel)} kWh a day; ${need} ÷ ${f2(perPanel)} ${eq(need / perPanel, 2)} ${f2(need / perPanel)}, so ${plural(panels, "panel", "panels")}.`,
  });
}

function bulbQuestion(r: Rng): GenItem {
  const old = r.pick([40, 60, 75, 100]);
  const led = r.pick([6, 8, 9, 10, 12]);
  const hours = r.int(3, 8);
  const days = r.pick([30, 365]);
  const saved = ((old - led) * hours * days) / 1000;
  if (r.next() < 0.5) {
    return numItem({
      q: `A household replaces ${article(old)} ${old}-watt bulb with ${article(led)} ${led}-watt LED bulb that gives the same light. The lamp is on ${hours} hours a day. How much energy is saved in ${days} days?`,
      ans: saved,
      format: (x) => `${f2(x)} kWh`,
      wrong: [
        (old * hours * days) / 1000,
        (led * hours * days) / 1000,
        saved * 1000,
        ((old - led) * hours) / 1000,
      ],
      why: `The saving is ${old} − ${led} = ${old - led} W; ${old - led} × ${hours} × ${days} = ${n((old - led) * hours * days)} Wh ${eq(saved, 2)} ${f2(saved)} kWh.`,
    });
  }
  const price = r.pick([1, 1.5, 2, 2.5, 3]);
  return numItem({
    q: `Suppose electricity costs ${n(price)} birr per kWh. Replacing ${article(old)} ${old}-watt bulb with ${article(led)} ${led}-watt LED bulb saves ${f2(saved)} kWh over ${days} days. How much money does that save?`,
    ans: saved * price,
    format: (x) => `${f2(x)} birr`,
    wrong: [saved / price, saved, saved * price * 10, (old - led) * price],
    why: `${f2(saved)} kWh × ${n(price)} birr ${eq(saved * price, 2)} ${f2(saved * price)} birr.`,
  });
}

function renewableShareQuestion(r: Rng): GenItem {
  const hydro = r.int(5, 120) * 100;
  const wind = r.int(0, 20) * 100;
  const solar = r.int(0, 10) * 100;
  const fossil = r.int(1, 60) * 100;
  const total = hydro + wind + solar + fossil;
  const share = ((hydro + wind + solar) / total) * 100;
  return numItem({
    q: `Suppose Country A generates electricity in one year as follows (in gigawatt-hours): hydropower ${n(hydro)}, wind ${n(wind)}, solar ${n(solar)} and fossil fuels ${n(fossil)}. What share comes from renewable sources?`,
    ans: share,
    format: pct1,
    wrong: [
      (hydro / total) * 100,
      ((wind + solar) / total) * 100,
      100 - share,
      ((hydro + wind + solar) / fossil) * 100,
    ],
    why: `Renewables = ${n(hydro)} + ${n(wind)} + ${n(solar)} = ${n(hydro + wind + solar)} of ${n(total)} GWh ${eq(share, 1)} ${pct1(share)}.`,
  });
}

const SDGS: ReadonlyArray<readonly [string, string]> = [
  ["SDG 1", "No Poverty"],
  ["SDG 2", "Zero Hunger"],
  ["SDG 3", "Good Health and Well-being"],
  ["SDG 4", "Quality Education"],
  ["SDG 5", "Gender Equality"],
  ["SDG 6", "Clean Water and Sanitation"],
  ["SDG 7", "Affordable and Clean Energy"],
  ["SDG 8", "Decent Work and Economic Growth"],
  ["SDG 9", "Industry, Innovation and Infrastructure"],
  ["SDG 10", "Reduced Inequalities"],
  ["SDG 11", "Sustainable Cities and Communities"],
  ["SDG 12", "Responsible Consumption and Production"],
  ["SDG 13", "Climate Action"],
  ["SDG 14", "Life Below Water"],
  ["SDG 15", "Life on Land"],
  ["SDG 16", "Peace, Justice and Strong Institutions"],
  ["SDG 17", "Partnerships for the Goals"],
];

/** What each goal sets out to do, from the wording of the 2030 Agenda (adopted in 2015). */
const SDG_AIMS: Readonly<Record<string, string>> = {
  "SDG 1": "end poverty in all its forms everywhere",
  "SDG 2":
    "end hunger, achieve food security and improved nutrition, and promote sustainable agriculture",
  "SDG 3": "ensure healthy lives and promote well-being for all at all ages",
  "SDG 4": "ensure inclusive and equitable quality education and promote lifelong learning for all",
  "SDG 5": "achieve gender equality and empower all women and girls",
  "SDG 6": "ensure the availability and sustainable management of water and sanitation for all",
  "SDG 7": "ensure access to affordable, reliable, sustainable and modern energy for all",
  "SDG 8": "promote sustained, inclusive and sustainable economic growth and decent work for all",
  "SDG 9":
    "build resilient infrastructure, promote sustainable industrialisation and foster innovation",
  "SDG 10": "reduce inequality within and among countries",
  "SDG 11": "make cities and human settlements inclusive, safe, resilient and sustainable",
  "SDG 12": "ensure sustainable consumption and production patterns",
  "SDG 13": "take urgent action to combat climate change and its impacts",
  "SDG 14": "conserve and sustainably use the oceans, seas and marine resources",
  "SDG 15":
    "protect, restore and promote the sustainable use of land ecosystems and forests, and halt biodiversity loss",
  "SDG 16":
    "promote peaceful and inclusive societies, justice for all, and accountable institutions",
  "SDG 17": "strengthen the means of carrying out the goals and the global partnership behind them",
};

const climateGens: Generator[] = [
  gen("temperature", temperatureQuestion),
  gen("fuel-emissions", fuelEmissionQuestion),
  gen("emission-targets", emissionsQuestion),
  gen("tree-offsets", treeQuestion),
  gen("solar-energy", solarQuestion),
  gen("energy-saving", bulbQuestion),
  gen("renewable-share", renewableShareQuestion),
  pairGen("sdgs", SDGS, {
    ask: (goal) => `Which goal is ${goal} of the UN Sustainable Development Goals?`,
    askReverse: (title) => `Which number is the Sustainable Development Goal "${title}"?`,
    explain: (goal, title) =>
      SDG_AIMS[goal]
        ? `${goal} is "${title}": its aim is to ${SDG_AIMS[goal]}.`
        : `${goal} is "${title}".`,
  }),
  groupGen(
    "gas-sources",
    {
      "carbon dioxide": [
        "burning petrol in cars",
        "burning coal in power stations",
        "burning cleared forest land",
      ],
      methane: ["cattle digesting grass", "rotting rubbish in landfills", "flooded rice paddies"],
      "nitrous oxide": ["spreading nitrogen fertiliser on fields"],
      CFCs: ["leaks from old refrigerators and aerosol sprays"],
    },
    {
      ask: (gas) => `Which of these sources mainly releases ${gas}?`,
      askNot: (gas) => `Which of these sources does NOT mainly release ${gas}?`,
      explain: (item, gas) => `${item}: mainly ${gas}`,
      explainMembers: (items, gas) => `${listJoin(items)} all mainly release ${gas}`,
      capitalize: true,
    },
  ),
  groupGen(
    "mitigation-adaptation",
    {
      "climate mitigation": [
        "installing solar panels to replace a diesel generator",
        "switching city buses from diesel to electricity from hydropower",
        "protecting forests so that they keep absorbing carbon dioxide",
        "cutting fertiliser overuse to reduce nitrous oxide emissions",
      ],
      "climate adaptation": [
        "building terraces so that heavy rain does not wash soil away",
        "planting drought-tolerant crop varieties",
        "digging ponds to store rainwater for the dry season",
        "raising houses above expected flood levels",
      ],
    },
    {
      ask: (label) => `Which of these is an example of ${label}?`,
      askNot: (label) => `Which of these is NOT an example of ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      explainMembers: (_items, label) => `The other three are each examples of ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "energy-sources",
    {
      "a renewable energy source": [
        "sunlight",
        "wind",
        "flowing water in rivers",
        "geothermal heat from inside the Earth",
      ],
      "a non-renewable energy source": ["coal", "crude oil", "natural gas", "uranium"],
    },
    {
      // No "NOT" form: "Which of these is NOT a non-renewable energy source?" is a double negative.
      ask: (label) => `Which of these is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-5 Africa in the World ───────────────────────── */

const africaFacts: FactRow[] = [
  [
    "the Organisation of African Unity (OAU)",
    "the body founded in Addis Ababa in 1963 to end colonialism in Africa and defend the independence of its states",
    undefined,
    "organisation",
  ],
  [
    "the African Union (AU)",
    "the continental body launched in 2002 to replace the OAU, with its headquarters in Addis Ababa",
    undefined,
    "organisation",
  ],
  [
    "the UN Economic Commission for Africa (UNECA)",
    "the UN regional commission, set up in 1958 and based in Addis Ababa, that promotes Africa's economic and social development",
    undefined,
    "organisation",
  ],
  [
    "the Intergovernmental Authority on Development (IGAD)",
    "the regional body of the Horn of Africa and East Africa, founded in 1996 and based in Djibouti",
    undefined,
    "organisation",
  ],
  [
    "the Economic Community of West African States (ECOWAS)",
    "the West African regional community founded by the Treaty of Lagos in 1975",
    undefined,
    "organisation",
  ],
  [
    "the Southern African Development Community (SADC)",
    "the southern African regional community founded in 1992 and based in Gaborone",
    undefined,
    "organisation",
  ],
  [
    "the East African Community (EAC)",
    "the East African regional community re-established in 2000 and based in Arusha",
    undefined,
    "organisation",
  ],
  [
    "the Common Market for Eastern and Southern Africa (COMESA)",
    "the trading bloc founded in 1994 and based in Lusaka",
    undefined,
    "organisation",
  ],
  [
    "the African Continental Free Trade Area (AfCFTA)",
    "the agreement signed in Kigali in 2018 to create a single market for goods and services across Africa",
    undefined,
    "organisation",
  ],
  [
    "the New Partnership for Africa's Development (NEPAD)",
    "the African development programme adopted in 2001 to promote African-led growth and good governance",
    undefined,
    "organisation",
  ],
  [
    "the African Peer Review Mechanism (APRM)",
    "the voluntary system, set up in 2003, in which African states review one another's governance",
    undefined,
    "organisation",
  ],
  [
    "the Forum on China–Africa Cooperation (FOCAC)",
    "the forum, founded in 2000, through which China and African states meet regularly to agree on aid, trade and investment",
    undefined,
    "organisation",
  ],
  [
    "Pan-Africanism",
    "the movement for the unity and solidarity of African peoples, both in Africa and in the diaspora",
    undefined,
    "concept",
  ],
  [
    "decolonisation",
    "the process by which colonies won independence from the colonial powers",
    undefined,
    "concept",
  ],
  [
    "neo-colonialism",
    "continued control of former colonies by outside powers through economic, political or cultural pressure rather than direct rule",
    undefined,
    "concept",
  ],
  [
    "the Scramble for Africa",
    "the rapid division and colonisation of Africa by European powers between about 1880 and 1914",
    undefined,
    "concept",
  ],
  [
    "the Berlin Conference",
    "the 1884–85 meeting at which European powers agreed rules for claiming African territory",
    undefined,
    "concept",
  ],
  [
    "non-alignment",
    "the Cold War policy of refusing to join either the Western or the Soviet bloc",
    undefined,
    "concept",
  ],
  [
    "uti possidetis",
    "the principle, adopted by the OAU in 1964, that newly independent states keep the borders they inherited from colonial rule",
    undefined,
    "concept",
  ],
  [
    "Agenda 2063",
    "the African Union's 50-year development plan, adopted in 2015, for 'the Africa we want'",
    undefined,
    "concept",
  ],
  [
    "Négritude",
    "the literary and cultural movement, led by Léopold Senghor and Aimé Césaire, that celebrated Black African identity",
    undefined,
    "concept",
  ],
  [
    "Kwame Nkrumah",
    "the first leader of independent Ghana and a leading champion of a united Africa",
    undefined,
    "person",
  ],
  [
    "Emperor Haile Selassie I",
    "the Ethiopian emperor who hosted the founding summit of the OAU in Addis Ababa in 1963",
    undefined,
    "person",
  ],
  [
    "Julius Nyerere",
    "Tanzania's first president, known for the Ujamaa policy of African socialism",
    undefined,
    "person",
  ],
  [
    "Nelson Mandela",
    "the anti-apartheid leader who became South Africa's first democratically elected president in 1994",
    undefined,
    "person",
  ],
  [
    "Patrice Lumumba",
    "the first prime minister of independent Congo, who was killed in 1961",
    undefined,
    "person",
  ],
  [
    "Léopold Sédar Senghor",
    "the poet who became Senegal's first president and helped found the Négritude movement",
    undefined,
    "person",
  ],
  [
    "Marcus Garvey",
    "the Jamaican-born activist who led a mass 'Back to Africa' movement in the 1920s",
    undefined,
    "person",
  ],
  [
    "W. E. B. Du Bois",
    "the African American scholar who organised several Pan-African Congresses after the First World War",
    undefined,
    "person",
  ],
  [
    "Emperor Menelik II",
    "the Ethiopian emperor whose army defeated Italy at the Battle of Adwa in 1896",
    undefined,
    "person",
  ],
  [
    "Thomas Sankara",
    "the revolutionary leader of Burkina Faso from 1983 to 1987, who renamed the country and promoted self-reliance",
    undefined,
    "person",
  ],
  [
    "Gamal Abdel Nasser",
    "the Egyptian leader who nationalised the Suez Canal in 1956",
    undefined,
    "person",
  ],
];

function intraTradeQuestion(r: Rng): GenItem {
  const total = r.int(10, 120) / 10;
  // total × (5–45)%, to one decimal place.
  const africa = Math.round((total * r.int(5, 45)) / 10) / 10;
  const share = (africa / total) * 100;
  return numItem({
    q: `Suppose a country exports goods worth ${f1(total)} billion dollars in a year, of which ${f1(africa)} billion dollars' worth go to other African countries. What share of its exports stays within Africa?`,
    ans: share,
    format: pct1,
    wrong: [(total / africa) * 100, 100 - share, (africa / (total + africa)) * 100, share / 10],
    why: `${f1(africa)} ÷ ${f1(total)} × 100 ${eq(share, 1)} ${pct1(share)}.`,
  });
}

function tariffPhaseQuestion(r: Rng): GenItem {
  const start = r.pick([10, 12, 15, 20, 25, 30]);
  const step = r.pick([1, 2, 2.5, 3, 5]);
  const years = start / step;
  if (r.next() < 0.5 && years > 2) {
    const after = r.int(1, Math.floor(years) - 1);
    const left = start - step * after;
    return numItem({
      q: `Suppose a trade agreement cuts a ${start}% tariff by ${n(step)} percentage points every year. What is the tariff after ${after} years?`,
      ans: left,
      format: (x) => `${f1(x)}%`,
      wrong: [step * after, start - after, start * (1 - step / 100) ** after, left + step],
      why: `${start}% − ${n(step)} × ${after} = ${f1(left)}%.`,
    });
  }
  return numItem({
    q: `Suppose a trade agreement cuts a ${start}% tariff by ${n(step)} percentage points every year. After how many years does the tariff reach zero?`,
    ans: Math.ceil(years),
    format: (x) => plural(x, "year", "years"),
    wrong: [start, Math.ceil(years) + 1, Math.ceil(years) - 1, step],
    why: `${start} ÷ ${n(step)} ${eq(years, 0)} ${f1(years)}, so the tariff reaches zero after ${plural(Math.ceil(years), "year", "years")}.`,
  });
}

function populationQuestion(r: Rng): GenItem {
  const growth = r.pick([1, 1.4, 2, 2.5, 2.8, 3, 3.5]);
  const pop = r.int(10, 150);
  const doubling = 70 / growth;
  if (r.next() < 0.5) {
    return numItem({
      q: `Suppose a country's population grows by a steady ${n(growth)}% a year. Using the rule of 70, about how many years will it take to double?`,
      ans: doubling,
      format: (x) => `${f1(x)} years`,
      wrong: [100 / growth, growth * 70, 70 / (growth * 2), doubling * 2],
      why: `Doubling time ≈ 70 ÷ growth rate = 70 ÷ ${n(growth)} ${eq(doubling, 1)} ${f1(doubling)} years.`,
    });
  }
  const span = r.pick([1, 2, 3]);
  return numItem({
    q: `Suppose a country of ${pop} million people grows by a steady ${n(growth)}% a year. Using the rule of 70, about how many people will it have after ${f1(doubling * span)} years?`,
    ans: pop * 2 ** span,
    format: (x) => `${n(x)} million`,
    wrong: [pop * 2 * span, pop * (1 + span), pop * 2 ** (span + 1), pop + doubling * span],
    why: `At ${n(growth)}% a year the population doubles about every 70 ÷ ${n(growth)} ${eq(doubling, 1)} ${f1(doubling)} years, so ${f1(doubling * span)} years is ${span} doubling${span === 1 ? "" : "s"}: ${pop} × 2${sup(span)} = ${n(pop * 2 ** span)} million.`,
  });
}

const africaEvents: Dated[] = [
  [
    "the opening of the Berlin Conference",
    1884,
    "European powers met there in 1884–85 to agree rules for claiming African territory.",
  ],
  [
    "the Battle of Adwa",
    1896,
    "Emperor Menelik II's army defeated Italy, keeping Ethiopia independent.",
  ],
  [
    "the first Pan-African Congress organised by W. E. B. Du Bois",
    1919,
    "It met in Paris during the peace conference after the First World War.",
  ],
  ["the start of Italy's occupation of Ethiopia", 1936, "The occupation ended in 1941."],
  [
    "the Manchester Pan-African Congress",
    1945,
    "Future leaders such as Kwame Nkrumah and Jomo Kenyatta attended and demanded independence.",
  ],
  ["the founding of the UN Economic Commission for Africa", 1958, "It is based in Addis Ababa."],
  ["the founding of the OAU", 1963, "Thirty-two independent states founded it in Addis Ababa."],
  [
    "the adoption of the Lagos Plan of Action",
    1980,
    "It set out an OAU strategy for collective economic self-reliance.",
  ],
  [
    "the signing of the Abuja Treaty",
    1991,
    "It planned an African Economic Community built on the regional economic communities.",
  ],
  [
    "Nelson Mandela's election as president of South Africa",
    1994,
    "It marked the end of apartheid.",
  ],
  ["the adoption of the AU's Constitutive Act", 2000, "OAU leaders adopted it in Lomé, Togo."],
  ["the launch of the African Union", 2002, "The AU replaced the OAU at a summit in Durban."],
  [
    "the launch of the African Peer Review Mechanism",
    2003,
    "In it, African states volunteer to have their governance reviewed by their peers.",
  ],
  ["the adoption of Agenda 2063", 2015, "It is the AU's 50-year plan for 'the Africa we want'."],
  ["the signing of the AfCFTA agreement", 2018, "Leaders signed it in Kigali, Rwanda."],
  ["the start of trading under the AfCFTA", 2021, "Trading officially began on 1 January 2021."],
];

const africaGens: Generator[] = [
  gen("intra-african-trade", intraTradeQuestion),
  gen("tariff-phase-down", tariffPhaseQuestion),
  gen("population-doubling", populationQuestion),
  timelineGen("africa-timeline", africaEvents),
  pairGen(
    "independence",
    [
      ["Libya", "1951"],
      ["Sudan", "1956"],
      ["Ghana", "1957"],
      ["Guinea", "1958"],
      ["Nigeria", "1960"],
      ["Tanganyika (now mainland Tanzania)", "1961"],
      ["Algeria", "1962"],
      ["Kenya", "1963"],
      ["Zambia", "1964"],
      ["Botswana", "1966"],
      ["Mozambique", "1975"],
      ["Djibouti", "1977"],
      ["Zimbabwe", "1980"],
      ["Namibia", "1990"],
      ["Eritrea", "1993"],
      ["South Sudan", "2011"],
    ],
    {
      ask: (country) => `In which year did ${country} become independent?`,
      askReverse: (year) => `Which of these countries became independent in ${year}?`,
      explain: (country, year) => `${country} became independent in ${year}.`,
    },
  ),
  pairGen(
    "headquarters",
    [
      ["the African Union Commission", "Addis Ababa"],
      ["the ECOWAS Commission", "Abuja"],
      ["the SADC Secretariat", "Gaborone"],
      ["the East African Community Secretariat", "Arusha"],
      ["the COMESA Secretariat", "Lusaka"],
      ["the IGAD Secretariat", "Djibouti"],
      ["the AfCFTA Secretariat", "Accra"],
      ["the African Development Bank", "Abidjan"],
      ["the Arab Maghreb Union's secretariat", "Rabat"],
      ["the ECCAS Commission", "Libreville"],
    ],
    {
      ask: (body) => `In which city is ${body} based?`,
      askReverse: (city) => `Which of these is based in ${city}?`,
      explain: (body, city) => `${cap(body)} is based in ${city}.`,
      capitalize: true,
    },
  ),
  groupGen(
    "colonial-rule",
    {
      British: ["Kenya", "Nigeria", "Ghana", "Uganda", "Zambia", "Malawi"],
      French: ["Senegal", "Mali", "Côte d'Ivoire", "Algeria", "Niger", "Chad"],
      Portuguese: ["Angola", "Mozambique", "Guinea-Bissau", "Cabo Verde"],
      Belgian: ["the Democratic Republic of the Congo"],
      Italian: ["Libya", "Eritrea"],
      Spanish: ["Equatorial Guinea"],
    },
    {
      ask: (label) => `Which of these countries was under ${label} colonial rule?`,
      askNot: (label) => `Which of these countries was NOT under ${label} colonial rule?`,
      explain: (item, label) => `${item} was under ${label} colonial rule`,
      explainMembers: (items, label) => `${listJoin(items)} were all under ${label} colonial rule`,
      capitalize: true,
    },
  ),
  listGen("africa-facts", [
    [
      "How many independent African states founded the OAU in 1963?",
      "32",
      ["17", "25", "54"],
      "Thirty-two independent states founded the OAU in Addis Ababa on 25 May 1963.",
    ],
    [
      "In which city was the African Union launched in 2002?",
      "Durban",
      ["Addis Ababa", "Lomé", "Sirte"],
      "The AU was launched at a summit in Durban, South Africa, in July 2002; its headquarters are in Addis Ababa.",
    ],
    [
      "In which city was the Constitutive Act of the African Union adopted in 2000?",
      "Lomé",
      ["Durban", "Accra", "Sirte"],
      "OAU leaders adopted the Constitutive Act of the African Union in Lomé, Togo, in July 2000.",
    ],
    [
      "Where was the African Continental Free Trade Area agreement signed in 2018?",
      "Kigali",
      ["Accra", "Addis Ababa", "Nairobi"],
      "Leaders signed the AfCFTA agreement in Kigali, Rwanda, in March 2018; its secretariat is in Accra.",
    ],
    [
      "When did trading under the African Continental Free Trade Area officially begin?",
      "1 January 2021",
      ["1 January 2019", "1 July 2002", "25 May 2013"],
      "Trading under the AfCFTA officially started on 1 January 2021.",
    ],
    [
      "Where does the Pan-African Parliament sit?",
      "Midrand, South Africa",
      ["Addis Ababa, Ethiopia", "Arusha, Tanzania", "Abuja, Nigeria"],
      "The Pan-African Parliament, an organ of the AU, sits in Midrand, South Africa.",
    ],
    [
      "Where is the African Court on Human and Peoples' Rights based?",
      "Arusha, Tanzania",
      ["Midrand, South Africa", "Banjul, The Gambia", "Addis Ababa, Ethiopia"],
      "The African Court sits in Arusha; the African Commission on Human and Peoples' Rights is based in Banjul.",
    ],
    [
      "Which battle, fought in 1896, is celebrated as an African victory over a European colonial army?",
      "The Battle of Adwa",
      ["The Battle of Omdurman", "The Battle of Maychew", "The Battle of Tel el-Kebir"],
      "At Adwa on 1 March 1896, Emperor Menelik II's forces defeated the Italian army and kept Ethiopia independent.",
    ],
    [
      "Which European country occupied Ethiopia from 1936 to 1941?",
      "Italy",
      ["Britain", "France", "Germany"],
      "Fascist Italy occupied Ethiopia from 1936 until it was driven out in 1941.",
    ],
    [
      "Which 1980 plan of the OAU called for African economic self-reliance?",
      "The Lagos Plan of Action",
      ["Agenda 2063", "The Abuja Treaty", "NEPAD"],
      "The Lagos Plan of Action (1980) set out a strategy for collective self-reliance.",
    ],
    [
      "Which 1991 treaty set the goal of an African Economic Community built on the regional economic communities?",
      "The Abuja Treaty",
      ["The Lagos Plan of Action", "The Lomé Convention", "The Treaty of Lagos"],
      "The Abuja Treaty (1991) planned an African Economic Community in stages, using the regional economic communities as building blocks.",
    ],
    [
      "Which of these African countries was never colonised, apart from Italy's occupation of 1936–1941?",
      "Ethiopia",
      ["Ghana", "Kenya", "Senegal"],
      "Ethiopia kept its independence throughout the colonial era, apart from the Italian occupation of 1936–1941.",
    ],
    [
      "In 1960, often called the 'Year of Africa', how many African countries became independent?",
      "17",
      ["5", "32", "54"],
      "Seventeen African countries, most of them former French colonies, became independent in 1960.",
    ],
    [
      "Which country did Kwame Nkrumah lead to independence in 1957?",
      "Ghana",
      ["Nigeria", "Kenya", "Guinea"],
      "Nkrumah led the Gold Coast to independence as Ghana in March 1957.",
    ],
  ]),
];

const spec: CourseSpec = {
  "ch-1": { facts: globalFacts, gens: globalGens, genShare: 0.5 },
  "ch-2": { facts: irFacts, gens: irGens, genShare: 0.5 },
  "ch-3": { facts: techFacts, gens: techGens, genShare: 0.5 },
  "ch-4": { facts: climateFacts, gens: climateGens, genShare: 0.55 },
  "ch-5": { facts: africaFacts, gens: africaGens, genShare: 0.5 },
};

export default spec;
