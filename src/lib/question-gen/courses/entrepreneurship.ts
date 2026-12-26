/**
 * Entrepreneurship — the entrepreneurial mindset, opportunity recognition, business models,
 * market research, funding and finance, and marketing and scaling.
 *
 * Every price, cost, sales figure, survey result, market size and valuation in a calculation is
 * invented ("Suppose…", "a hypothetical survey…") and never presented as a real statistic.
 * Frameworks are attributed only to the authors widely credited with them.
 */

import { cap, fixed, listJoin, num, sup } from "../format";
import { gen, groupGen, labelGen, numItem, pairGen, textItem } from "../helpers";
import type { CourseSpec, FactRow, GenItem, Generator } from "../types";

const n = (x: number) => num(x);
const f1 = (x: number) => fixed(x, 1);
const f2 = (x: number) => fixed(x, 2);
const pct1 = (x: number) => `${fixed(x, 1)}%`;
/** Whole birr with thousands separators: 12500 → "12,500 birr". */
const birr = (x: number) => `${fixed(x, 0)} birr`;
const MONEY2 = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
/** Birr to the cent: 1866.666 → "1,866.67 birr". */
const birr2 = (x: number) => `${x < 0 ? "−" : ""}${MONEY2.format(Math.abs(x))} birr`;
/** Millions of birr: 8.5 → "8.5 million birr". */
const mbirr = (x: number) => `${fixed(x, 2)} million birr`;

/** "=" when x is exact at this many decimals, otherwise "≈". */
function eq(x: number, decimals: number): string {
  const scaled = x * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-9 ? "=" : "≈";
}

/** 1 → "1st", 2 → "2nd", 12 → "12th", 23 → "23rd". */
function ordinal(k: number): string {
  const lastTwo = k % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${k}th`;
  const last = k % 10;
  const suffix = last === 1 ? "st" : last === 2 ? "nd" : last === 3 ? "rd" : "th";
  return `${k}${suffix}`;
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

const NAMES = [
  "Hana",
  "Dawit",
  "Meron",
  "Samuel",
  "Tigist",
  "Yonas",
  "Bethel",
  "Kidus",
  "Liya",
  "Natnael",
  "Ruth",
  "Eyob",
];

/** [one, several] */
const UNIT_GOODS: ReadonlyArray<readonly [string, string]> = [
  ["cake", "cakes"],
  ["loaf of bread", "loaves"],
  ["pair of sandals", "pairs of sandals"],
  ["T-shirt", "T-shirts"],
  ["bottle of juice", "bottles of juice"],
  ["woven basket", "baskets"],
  ["school bag", "school bags"],
  ["jar of honey", "jars of honey"],
  ["meal", "meals"],
  ["haircut", "haircuts"],
];

// ─── ch-1 Entrepreneurial Mindset ───────────────────────────────────────────────────────────

const mindsetFacts: FactRow[] = [
  [
    "Richard Cantillon",
    "the 18th-century economist who first described the entrepreneur as someone who buys at a known price and sells at an uncertain one, bearing the risk in between",
    "A trader buys a cart of coffee at today's known price, hoping to sell it next month at a price no one can know yet.",
    "person",
  ],
  [
    "Jean-Baptiste Say",
    "the French economist who described the entrepreneur as someone who shifts economic resources out of an area of lower productivity into an area of higher productivity and greater yield",
    undefined,
    "person",
  ],
  [
    "Joseph Schumpeter",
    "the Austrian-born economist who saw the entrepreneur as an innovator whose new combinations cause creative destruction",
    "New digital cameras destroyed much of the old film-camera industry while creating a new one.",
    "person",
  ],
  [
    "Frank Knight",
    "the American economist who separated measurable risk from unmeasurable uncertainty and saw profit as the reward for bearing uncertainty",
    "A founder enters a market so new that no one can calculate the odds of success from past data.",
    "person",
  ],
  [
    "Israel Kirzner",
    "the economist who described entrepreneurship as alertness to profit opportunities that others have overlooked",
    "A trader is the first to notice that maize sells for far less in one town than in a nearby city, and profits by moving it between them before anyone else does.",
    "person",
  ],
  [
    "Peter Drucker",
    "the management writer who called innovation the specific tool of entrepreneurs and said that they search for change, respond to it and exploit it as an opportunity",
    undefined,
    "person",
  ],
  [
    "David McClelland",
    "the psychologist who linked entrepreneurial behaviour to a high need for achievement",
    undefined,
    "person",
  ],
  [
    "Saras Sarasvathy",
    "the researcher who described effectuation, in which expert entrepreneurs start from the means they already have rather than from a fixed goal",
    "A founder starts with who she is, what she knows and whom she knows, and lets the business goal take shape as partners join.",
    "person",
  ],
  [
    "Carol Dweck",
    "the psychologist who contrasted a growth mindset, which sees ability as something developed through effort, with a fixed mindset",
    undefined,
    "person",
  ],
  [
    "Albert Bandura",
    "the psychologist who developed the idea of self-efficacy, a person's belief in their own ability to succeed at a task",
    undefined,
    "person",
  ],
  [
    "Julian Rotter",
    "the psychologist who introduced locus of control: whether people see outcomes as caused by their own actions or by outside forces",
    undefined,
    "person",
  ],
  [
    "Clarence Danhof",
    "the economist who classified entrepreneurs by how readily they adopt innovations, from innovating to drone entrepreneurs",
    undefined,
    "person",
  ],

  [
    "an innovating entrepreneur",
    "in Danhof's classification, one who is first to introduce new products, methods or markets",
    "A firm is the first in its region to sell solar-powered irrigation pumps on a pay-as-you-go plan.",
    "danhof",
  ],
  [
    "an imitative entrepreneur",
    "in Danhof's classification, one who quickly copies innovations that others have already proven, often adapting them to local conditions",
    "Soon after seeing a food-delivery app succeed abroad, a founder launches a similar app adapted to local streets and payment habits.",
    "danhof",
  ],
  [
    "a Fabian entrepreneur",
    "in Danhof's classification, a very cautious one who adopts a change only when it is clear that not doing so would cause losses",
    "A flour mill owner switches to new packaging only after rival mills that adopted it start taking away his customers.",
    "danhof",
  ],
  [
    "a drone entrepreneur",
    "in Danhof's classification, one who refuses to adopt new methods even when this means falling profits or losses",
    "A shoe workshop keeps using its old hand tools even as cheaper machine-made shoes drive its sales down year after year.",
    "danhof",
  ],

  [
    "a social entrepreneur",
    "someone who builds a venture mainly to solve a social or environmental problem, measuring success by impact as well as profit",
    "A founder sells low-cost water filters to rural households and reinvests most of the profit in reaching more villages.",
    "type",
  ],
  [
    "an intrapreneur",
    "an employee who acts like an entrepreneur inside an existing organisation, developing new products or ventures for it",
    "A bank employee persuades her managers to let her build a new mobile savings product, then leads its launch within the bank.",
    "type",
  ],
  [
    "a serial entrepreneur",
    "someone who starts one business after another, often selling or leaving one before founding the next",
    "After selling her catering company, a founder starts a delivery app, and later a cleaning service.",
    "type",
  ],
  [
    "a necessity entrepreneur",
    "someone who starts a business because no other way of earning a living is available",
    "After months without finding a job, a graduate starts selling phone cards from a kiosk to support his family.",
    "type",
  ],
  [
    "an opportunity entrepreneur",
    "someone who starts a business to pursue a promising gap in the market, even though other work is available",
    "An engineer leaves a well-paid job because she sees fast-growing demand for affordable home solar systems.",
    "type",
  ],
  [
    "a lifestyle entrepreneur",
    "someone who builds a business mainly around personal interests and a preferred way of living rather than maximum growth",
    "A guide runs a small hiking-tour business in the mountains because it lets him live where he loves and set his own hours, with no plans to expand.",
    "type",
  ],

  [
    "a growth mindset",
    "the belief that abilities can be developed through effort, learning and practice",
    "After failing an accounting course, a founder says she can master the subject with practice and signs up for evening classes.",
    "trait",
  ],
  [
    "an internal locus of control",
    "the belief that one's own actions, rather than luck or outside forces, largely decide outcomes",
    "When sales fall, an owner looks at what she can change in her prices and service instead of blaming bad luck.",
    "trait",
  ],
  [
    "a high need for achievement",
    "a strong drive to excel, shown by a preference for challenging but reachable goals and for regular feedback on performance",
    undefined,
    "trait",
  ],
  [
    "self-efficacy",
    "a person's belief in their own ability to succeed at a particular task",
    "A first-time founder feels sure she can negotiate well with suppliers because she has handled similar talks successfully before.",
    "trait",
  ],
  [
    "tolerance for ambiguity",
    "the ability to stay calm and keep making decisions when the situation is uncertain and information is incomplete",
    "In her first months, a founder keeps making decisions calmly even though she cannot yet know which product customers will prefer.",
    "trait",
  ],
  [
    "grit",
    "long-term passion and perseverance towards a demanding goal, kept up over years despite setbacks",
    "For eight years, a founder keeps working towards the same goal of building a regional dairy business, through slow growth and repeated setbacks.",
    "trait",
  ],

  [
    "overconfidence bias",
    "the tendency to overestimate one's own abilities and chances of success",
    "A founder rates his new restaurant's chance of success at 95%, far above the record of similar restaurants in his area.",
    "bias",
  ],
  [
    "the planning fallacy",
    "the tendency to underestimate how long a project will take and how much it will cost",
    "A founder plans to open her shop in two months, but it takes seven months and twice the budget, as it had for similar shops nearby.",
    "bias",
  ],
  [
    "escalation of commitment",
    "continuing to put money and effort into a failing course of action because of what has already been spent on it",
    "Although his kiosk has lost money every month for two years, an owner keeps adding savings to it because he has already invested so much.",
    "bias",
  ],
  [
    "confirmation bias",
    "the tendency to seek out and trust only the information that supports what one already believes",
    "A founder reads only the positive comments about her product idea and dismisses every negative review as coming from people who do not understand it.",
    "bias",
  ],

  [
    "invention",
    "creating a new product or process that did not exist before",
    "An engineer builds the first working model of a new type of water pump in her workshop.",
    "idea",
  ],
  [
    "innovation",
    "turning a new idea into a product, service or process that people actually adopt or buy",
    "A company takes a laboratory design for a cheap water filter and turns it into a product that thousands of households buy.",
    "idea",
  ],
  [
    "divergent thinking",
    "generating many different possible ideas or solutions without judging them",
    "A team lists forty possible uses for discarded plastic bottles, judging none of them yet.",
    "idea",
  ],
  [
    "convergent thinking",
    "narrowing many possible ideas down to the single best one by evaluating them",
    "After a long brainstorm, a team scores each idea on cost and demand and picks the strongest one.",
    "idea",
  ],
];

/** The ten Personal Entrepreneurial Competencies (PECs) and behaviours that show each. */
const PEC_BEHAVIOURS: Record<string, readonly string[]> = {
  "opportunity seeking and initiative": [
    "Noticing that new students struggle to find rooms, a student starts a room-listing service before anyone else thinks of it.",
    "A shop owner begins stocking a product as soon as customers ask for it, without waiting to see what rivals do.",
  ],
  persistence: [
    "After two failed attempts to win a big hotel as a customer, a supplier tries a third and then a fourth approach.",
    "When her loan application is refused, an owner revises her plan and applies to two other lenders.",
  ],
  "commitment to the work contract": [
    "A tailor works through the night alongside her staff so that a customer's order is ready on the promised day.",
    "When a delivery van breaks down, the owner pays for a taxi so that the client still receives the goods on time.",
  ],
  "demand for quality and efficiency": [
    "A furniture maker rejects a batch of chairs that meets the client's minimum standard but not her own higher one.",
    "A café owner times each step of making coffee to find ways to serve customers faster without lowering quality.",
  ],
  "taking calculated risks": [
    "Before opening a second shop, an owner studies the location, estimates the possible loss and prepares a fallback plan.",
    "A farmer plants a new crop on a quarter of her land only, accepting a possible loss she has worked out she can absorb.",
  ],
  "goal setting": [
    "A founder writes down a clear target: 200 regular customers within twelve months.",
    "A shop owner sets a specific aim of cutting food waste by a tenth this year.",
  ],
  "information seeking": [
    "Before choosing a supplier, an owner visits five suppliers in person and asks other business owners about their experience.",
    "A founder consults an expert and reads market reports before deciding which product to launch.",
  ],
  "systematic planning and monitoring": [
    "An owner breaks a big order into weekly tasks and checks progress against the plan every Friday.",
    "A manager keeps daily sales records and changes the plan as soon as the figures fall behind.",
  ],
  "persuasion and networking": [
    "A founder uses contacts in a trade association to meet a large buyer, then convinces the buyer to try her product.",
    "An owner persuades three neighbouring businesses to share the cost of a joint advertising campaign.",
  ],
  "independence and self-confidence": [
    "Despite her family's doubts, a founder sticks to her decision to open a business, confident that she can make it work.",
    "An owner keeps to his own judgement about a new product when advisers disagree, and takes full responsibility for the result.",
  ],
};

const PEC_CLUSTERS: Record<string, readonly string[]> = {
  "the achievement cluster": [
    "opportunity seeking and initiative",
    "persistence",
    "commitment to the work contract",
    "demand for quality and efficiency",
    "taking calculated risks",
  ],
  "the planning cluster": [
    "goal setting",
    "information seeking",
    "systematic planning and monitoring",
  ],
  "the power cluster": ["persuasion and networking", "independence and self-confidence"],
};

const SCHUMPETER_TYPES: Record<string, readonly string[]> = {
  "a new product": [
    "A drinks company launches a flavour of bottled water that no one has sold before.",
    "A firm brings out a phone charger that runs on the motion of a bicycle wheel.",
  ],
  "a new method of production": [
    "A bakery replaces hand kneading with an automated mixing line that halves the cost of each loaf.",
    "A garment factory adopts a new cutting process that wastes far less fabric.",
  ],
  "a new market": [
    "A honey producer starts selling its existing honey to buyers in a country it has never sold to before.",
    "A shoemaker who sold only in the capital begins selling the same shoes in regional towns.",
  ],
  "a new source of supply": [
    "A leather maker begins buying hides from a newly opened, cheaper source in another region.",
    "A furniture firm switches to bamboo from a new supplier as its main raw material.",
  ],
  "a new organisation of an industry": [
    "Dozens of small dairy farmers combine into one company that reorganises how milk is collected and sold across the region.",
    "A new firm breaks a long-standing monopoly in a region's cement trade.",
  ],
};

const EFFECTUATION: Record<string, readonly string[]> = {
  "bird-in-hand": [
    "A founder starts by listing her skills, her savings and the people she knows, and builds a business from those.",
    "Instead of choosing a goal first, a baker asks what he can make with the oven, recipes and contacts he already has.",
  ],
  "affordable loss": [
    "Rather than forecasting returns, a founder decides she can risk at most 20,000 birr and a year of evenings on the idea.",
    "A founder limits a trial to what he could lose without hurting his family, not to what he hopes to gain.",
  ],
  "crazy quilt": [
    "A founder gets early customers and a supplier to commit before launch, and lets their input shape the product.",
    "A designer brings in a printer as a partner who invests in the venture and helps decide its direction.",
  ],
  lemonade: [
    "When a shipment of the wrong fabric arrives, a tailor turns it into a new product line that sells well.",
    "After a road closure cuts off her shop, an owner starts a delivery service that becomes her main business.",
  ],
  "pilot in the plane": [
    "A founder focuses on the things she can control and shape herself rather than trying to predict market trends.",
    "Instead of waiting for forecasts, a team acts on what it can influence directly and adjusts as it learns.",
  ],
};

const EFFECTUATION_MEANING: Record<string, string> = {
  "bird-in-hand": "start with your means: who you are, what you know and whom you know",
  "affordable loss": "decide by what you can afford to lose rather than by expected returns",
  "crazy quilt": "build partnerships with people who commit early and help shape the venture",
  lemonade: "use surprises and setbacks as new opportunities",
  "pilot in the plane": "focus on what you can control rather than trying to predict the future",
};

const REASONING: Record<string, readonly string[]> = {
  "causal reasoning": [
    "starting from a fixed goal and choosing the best means to reach it",
    "relying on market forecasts to plan the venture",
    "judging an investment by its expected return",
    "studying competitors in detail in order to beat them",
  ],
  "effectual reasoning": [
    "starting from the means at hand and letting goals emerge",
    "deciding by how much one can afford to lose",
    "forming partnerships with people who commit early",
    "treating surprises as chances to change course",
  ],
};

const MYTHS: Record<string, readonly string[]> = {
  "a common myth": [
    "Entrepreneurs are born, not made",
    "Entrepreneurs are gamblers who love wild risks",
    "You need a lot of money to start any business",
    "Entrepreneurs are driven only by money",
    "A business needs a brand-new invention to succeed",
  ],
  "supported by evidence": [
    "Entrepreneurial skills can be learned and improved through training and practice",
    "Successful entrepreneurs usually prefer moderate, calculated risks",
    "Many businesses start small, funded by the founders' own savings",
    "Many successful businesses improve or adapt existing ideas rather than inventing new ones",
  ],
};

const IMPORT_GOODS: ReadonlyArray<readonly [string, readonly number[]]> = [
  ["plastic jerrycans", [1, 1.5, 2, 2.5]],
  ["exercise books", [0.3, 0.4, 0.5, 0.6]],
  ["packaging bags", [0.1, 0.2, 0.25]],
  ["light bulbs", [0.8, 1, 1.2, 1.5]],
  ["pairs of school shoes", [6, 8, 10, 12]],
];

const MINDSET_ITEMS: FixedItem[] = [
  [
    "Which of these is NOT among the five kinds of innovation that Schumpeter described?",
    "A cut in the central bank's interest rate",
    ["A new method of production", "A new source of supply", "The opening of a new market"],
    "Schumpeter's five kinds are a new product, a new method of production, a new market, a new source of supply and a new organisation of an industry. An interest-rate cut is a government policy, not an entrepreneur's new combination.",
  ],
  [
    "According to Frank Knight, profit is mainly the reward for…",
    "bearing uncertainty that cannot be measured or insured against",
    [
      "working longer hours than employees",
      "owning land and buildings",
      "lending money at interest",
    ],
    "Knight separated measurable risk, which can be insured, from true uncertainty, which cannot; he saw profit as the entrepreneur's reward for bearing that uncertainty.",
  ],
  [
    "Why do people with a high need for achievement tend to prefer moderate risks, according to McClelland?",
    "Because the outcome then depends mostly on their own skill and effort rather than on luck",
    [
      "Because they dislike any chance of failure",
      "Because high risks are forbidden by law",
      "Because moderate risks need no planning",
    ],
    "McClelland found that high achievers avoid both very safe tasks (no challenge) and wild gambles (success is down to luck); they prefer moderate risks where their effort decides the result.",
  ],
  [
    "What does Schumpeter's term “creative destruction” describe?",
    "New products and methods replacing old ones, destroying established firms while creating new industries",
    [
      "Rivals deliberately damaging each other's property",
      "A government policy of closing inefficient firms",
      "Destroying unsold stock to make room for new goods",
    ],
    "Schumpeter used creative destruction for the way innovations, such as digital cameras replacing film, sweep away old industries while building new ones.",
  ],
  [
    "Which statement best describes calculated risk-taking?",
    "Taking a risk only after weighing the possible gains and losses and finding ways to limit the downside",
    [
      "Avoiding every decision that involves any risk",
      "Choosing the biggest risk available for the biggest possible reward",
      "Leaving the outcome to chance and hoping for the best",
    ],
    "Calculated risk-takers do not avoid risk or gamble blindly: they estimate the odds and the possible loss, and act to reduce it.",
  ],
  [
    "How does an intrapreneur differ from an entrepreneur?",
    "An intrapreneur develops new ventures inside an existing organisation, using its resources",
    [
      "An intrapreneur only works for government offices",
      "An intrapreneur never takes any initiative",
      "An intrapreneur must own the company outright",
    ],
    "An intrapreneur behaves entrepreneurially as an employee, building new products or units within the employer's organisation, which usually bears the financial risk.",
  ],
];

const mindsetGens: Generator[] = [
  labelGen("pec", PEC_BEHAVIOURS, {
    ask: (item) =>
      `Which Personal Entrepreneurial Competency (PEC) does this behaviour show? ${item}`,
    explain: (item, label) => `${item} This shows the PEC of ${label}`,
    capitalize: true,
  }),

  groupGen("pec-clusters", PEC_CLUSTERS, {
    ask: (label) =>
      `In the ten Personal Entrepreneurial Competencies, which of these belongs to ${label}?`,
    askNot: (label) =>
      `In the ten Personal Entrepreneurial Competencies, which of these does NOT belong to ${label}?`,
    explain: (item, label) => `${item} belongs to ${label}`,
    explainMembers: (items, label) => `${listJoin(items)} all belong to ${label}`,
    capitalize: true,
  }),

  labelGen("schumpeter-types", SCHUMPETER_TYPES, {
    ask: (item) => `Which of Schumpeter's five types of innovation does this example show? ${item}`,
    explain: (item, label) =>
      `${item} This is ${label}, one of Schumpeter's five types of innovation`,
    capitalize: true,
  }),

  labelGen("effectuation", EFFECTUATION, {
    ask: (item) => `Which principle of effectuation does this example show? ${item}`,
    explain: (item, label) =>
      `${item} This is the ${label} principle: ${EFFECTUATION_MEANING[label] ?? ""}`,
    capitalize: true,
  }),

  groupGen("causal-effectual", REASONING, {
    ask: (label) => `In Sarasvathy's terms, which of these is typical of ${label}?`,
    explain: (item, label) => `${item} is typical of ${label}`,
    capitalize: true,
  }),

  groupGen("myth-or-evidence", MYTHS, {
    ask: (label) =>
      label === "a common myth"
        ? "Which statement about entrepreneurship is a common myth?"
        : "Which statement about entrepreneurship is supported by evidence?",
    explain: (item, label) => `“${item}” is ${label}`,
  }),

  gen("opportunity-cost", (r) => {
    const name = r.pick(NAMES);
    const salary = r.int(8, 40) * 500;
    if (r.next() < 0.35) {
      const yearly = salary * 12;
      return numItem({
        q: `${name} gives up a salaried job paying ${birr(salary)} a month to work full time on a new business. In lost salary, what is the opportunity cost of that choice for one year?`,
        ans: yearly,
        wrong: [salary, salary * 6, salary * 24],
        format: birr,
        why: `Opportunity cost is the value of the best alternative given up: ${fixed(salary, 0)} × 12 = ${birr(yearly)} of salary a year.`,
      });
    }
    const profit = r.int(6, 50) * 500;
    const diff = profit - salary;
    if (diff === 0) return null;
    const line = (x: number) => `${birr(Math.abs(x))} a month ${x > 0 ? "better" : "worse"} off`;
    return textItem(
      `${name} leaves a salaried job paying ${birr(salary)} a month to run a shop that makes ${birr(profit)} a month after all business costs, before ${name} takes any pay. Counting the lost salary as an opportunity cost, how much better or worse off is ${name}?`,
      line(diff),
      [line(-diff), line(profit), line(profit + salary), line(-salary)],
      `Gain over the job = shop profit − salary given up = ${fixed(profit, 0)} − ${fixed(salary, 0)} = ${fixed(diff, 0)} birr, so ${name} is ${line(diff)}. The lost salary is the opportunity cost of running the shop.`,
    );
  }),

  gen("expected-value", (r) => {
    const p = r.pick([30, 40, 50, 60, 70, 75, 80]);
    const gain = r.int(4, 40) * 10_000;
    const loss = r.int(2, 20) * 5_000;
    const good = (p * gain) / 100;
    const bad = ((100 - p) * loss) / 100;
    const ev = good - bad;
    if (ev === 0) return null;
    const show = (x: number) => (x < 0 ? `An expected loss of ${birr(-x)}` : birr(x));
    return numItem({
      q: `A founder estimates a ${p}% chance that a new product line will make a profit of ${birr(gain)} and a ${100 - p}% chance that it will lose ${birr(loss)}. What is the expected profit?`,
      ans: ev,
      wrong: [good, good + bad, gain - loss],
      format: show,
      why: `Expected profit = ${p}% × ${fixed(gain, 0)} − ${100 - p}% × ${fixed(loss, 0)} = ${fixed(good, 0)} − ${fixed(bad, 0)} = ${fixed(ev, 0)} birr. Weighing each outcome by its chance is what makes a risk calculated rather than a gamble.`,
    });
  }),

  gen("affordable-loss", (r) => {
    if (r.next() < 0.5) {
      const savings = r.int(5, 60) * 10_000;
      const share = r.pick([5, 10, 15, 20, 25, 30]);
      const limit = (savings * share) / 100;
      return numItem({
        q: `Following effectuation's affordable-loss principle, a founder with savings of ${birr(savings)} decides that no more than ${share}% of them can be put at risk on a new venture. What is the most the founder should risk?`,
        ans: limit,
        wrong: [savings - limit, savings / share, limit / 10],
        format: birr,
        why: `${share}% of ${fixed(savings, 0)} = ${fixed(savings, 0)} × ${share} ÷ 100 = ${birr(limit)}. Affordable loss sets the limit by what the founder can bear to lose, not by the hoped-for return.`,
      });
    }
    // Chosen backwards from a whole number of months, so every draw is usable.
    const share = r.pick([10, 20, 25]);
    const monthly = r.pick([2_500, 5_000, 7_500, 10_000]);
    const months = r.int(2, 12);
    const limit = monthly * months;
    const savings = (limit * 100) / share;
    return numItem({
      q: `A founder with savings of ${birr(savings)} decides, following the affordable-loss principle, to risk at most ${share}% of them. Testing the idea costs ${birr(monthly)} a month. For how many months can the test run before that limit is reached?`,
      ans: months,
      wrong: [savings / monthly, (savings - limit) / monthly, months * 2],
      format: (x) => `${f1(x)} months`,
      why: `The limit is ${share}% × ${fixed(savings, 0)} = ${birr(limit)}, and ${fixed(limit, 0)} ÷ ${fixed(monthly, 0)} = ${n(months)} months.`,
    });
  }),

  gen("job-growth", (r) => {
    const start = r.int(2, 12);
    const end = start + r.int(3, 40);
    const growth = ((end - start) / start) * 100;
    return numItem({
      q: `Suppose a small business grows from ${start} employees to ${end} employees over three years. By what percentage has its workforce grown?`,
      ans: growth,
      wrong: [(end / start) * 100, ((end - start) / end) * 100, end - start],
      format: (x) => `${f1(x)}%`,
      why: `Growth = (new − old) ÷ old × 100 = (${end} − ${start}) ÷ ${start} × 100 ${eq(growth, 1)} ${f1(growth)}%.`,
    });
  }),

  gen("jobs-created", (r) => {
    const firms = r.int(4, 30) * 10;
    const hires = r.pick([1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]);
    const jobs = firms * (hires + 1);
    return numItem({
      q: `Suppose ${firms} new small businesses open in a district. Each employs an average of ${f1(hires)} workers besides its owner, who also works full time in the business. How many jobs do they create in all, counting the owners?`,
      ans: jobs,
      wrong: [firms * hires, firms, firms * (hires + 2)],
      format: (x) => `${n(Math.round(x))} jobs`,
      why: `Each business provides ${f1(hires)} + 1 = ${f1(hires + 1)} jobs, so ${firms} × ${f1(hires + 1)} = ${n(jobs)} jobs.`,
    });
  }),

  gen("import-substitution", (r) => {
    const [goods, prices] = r.pick(IMPORT_GOODS);
    const price = r.pick(prices);
    const units = r.int(4, 60) * 5_000;
    const saved = units * price;
    return numItem({
      q: `Suppose a new local factory makes ${n(units)} ${goods} a year that the country used to import at US$${price.toFixed(2)} each. If its output fully replaces those imports, how much foreign currency is saved each year?`,
      ans: saved,
      wrong: [units / price, saved / 12, units],
      format: (x) => `US$${fixed(x, 0)}`,
      why: `${n(units)} × US$${price.toFixed(2)} = US$${fixed(saved, 0)} a year that no longer has to be spent abroad. Replacing imports with local production (import substitution) saves foreign currency.`,
    });
  }),

  listGen("mindset-items", MINDSET_ITEMS),
];

// ─── ch-2 Opportunity Recognition ───────────────────────────────────────────────────────────

const opportunityFacts: FactRow[] = [
  [
    "a business idea",
    "a thought about a possible product or service that has not yet been tested against real customer demand",
    "A student thinks a laundry-pickup app would be nice but has not checked whether anyone would pay for it.",
    "opportunity",
  ],
  [
    "a business opportunity",
    "an attractive, timely chance to meet a real customer need profitably",
    "A founder confirms that many offices nearby want healthy lunches delivered, would pay enough for a profit, and have no one offering it yet.",
    "opportunity",
  ],
  [
    "the window of opportunity",
    "the limited period during which a new venture can still enter a market and succeed",
    "Demand for home solar kits is growing, but within a few years large firms are expected to dominate, leaving little room for newcomers.",
    "opportunity",
  ],
  [
    "a trend",
    "a lasting change in behaviour or demand that unfolds over many years",
    "Over many years, more and more people choose to pay for everyday goods with their phones.",
    "opportunity",
  ],
  [
    "a fad",
    "a burst of popularity that rises quickly and fades just as fast",
    "A novelty toy sells out everywhere for two months, and a year later almost no one buys it.",
    "opportunity",
  ],
  [
    "first-mover advantage",
    "the benefits a firm may gain by entering a new market before its rivals, such as brand recognition and loyal early customers",
    "The first company to offer ride-hailing in a city becomes the name everyone knows and keeps most of its early customers.",
    "opportunity",
  ],
  [
    "a pivot",
    "a deliberate change in a startup's product or strategy, based on what it has learned, while keeping its core vision",
    "A startup selling a budgeting app to students finds that shop owners love its record-keeping feature, so it refocuses on shops.",
    "opportunity",
  ],
  [
    "problem–solution fit",
    "evidence that customers really have a problem and that a proposed solution addresses it",
    "Interviews show that market traders lose hours each week keeping accounts by hand, and a simple test of a record-keeping app saves them most of that time.",
    "opportunity",
  ],

  [
    "brainstorming",
    "a group technique in which people suggest as many ideas as possible while holding back all criticism",
    "A team spends twenty minutes calling out every idea for a new snack, writing all of them on a board and judging none until the end.",
    "technique",
  ],
  [
    "reverse brainstorming",
    "a technique that starts by asking how to cause or worsen a problem, then turns those answers around into solutions",
    "To improve customer service, a team first lists every way it could make customers angry, then turns each one into a fix.",
    "technique",
  ],
  [
    "mind mapping",
    "drawing a diagram with a central topic and branches of related ideas spreading out from it",
    "A founder writes “healthy lunch” in the middle of a page and draws branches for menus, prices, delivery and customers.",
    "technique",
  ],
  [
    "the Delphi technique",
    "gathering anonymous forecasts from experts over several rounds, with feedback between rounds, until their views converge",
    "A firm emails a panel of experts in different cities for anonymous forecasts, shares a summary and asks them to revise their views over three rounds.",
    "technique",
  ],
  [
    "the nominal group technique",
    "a structured method in which members first write ideas silently, then share them one by one and rank them by vote",
    "Each member silently writes down ideas, then the group hears every idea in turn and ranks them by private vote.",
    "technique",
  ],
  [
    "morphological analysis",
    "listing a product's main features and the options for each, then combining options in new ways",
    "A team lists the frame, wheels and power source of a cart, then tries new combinations, such as a bamboo frame with an electric motor.",
    "technique",
  ],
  [
    "SCAMPER",
    "a checklist of seven prompts, such as substitute and combine, for turning an existing product into something new",
    undefined,
    "technique",
  ],
  [
    "the Six Thinking Hats",
    "Edward de Bono's method in which a group looks at a problem from six set points of view, one at a time",
    "A team spends ten minutes only on facts, then ten only on risks, then ten only on new ideas.",
    "technique",
  ],

  [
    "the preparation stage",
    "the stage of creativity in which a person builds up knowledge and experience of a problem or field",
    "A future café owner works in a coffee shop for two years and reads everything she can about the trade.",
    "creative stage",
  ],
  [
    "the incubation stage",
    "the stage of creativity in which a person stops working on a problem consciously and lets ideas develop in the back of the mind",
    "After weeks of struggling with a packaging problem, a founder stops thinking about it and goes on holiday.",
    "creative stage",
  ],
  [
    "the insight stage",
    "the stage of creativity in which a solution suddenly becomes clear, also called illumination",
    "While waiting for a bus, a founder suddenly realises how to make her delivery routes cheaper.",
    "creative stage",
  ],
  [
    "the evaluation stage",
    "the stage of creativity in which a person tests whether an idea is practical and worth pursuing",
    "A founder asks potential customers and an accountant whether her idea is workable and profitable before going further.",
    "creative stage",
  ],
  [
    "the elaboration stage",
    "the stage of creativity in which an idea is worked out in detail and turned into a workable plan or product",
    "A founder turns her idea into a detailed plan with a product design, prices and a launch schedule.",
    "creative stage",
  ],

  [
    "product or service feasibility",
    "an assessment of whether a proposed product or service appeals to its intended customers",
    "A founder lets 30 potential customers try a sample of her new spice mix and asks whether they would buy it.",
    "feasibility",
  ],
  [
    "industry and target market feasibility",
    "an assessment of how attractive the industry is and whether the chosen customer group is large enough and reachable",
    "A founder studies whether the sector is growing and how many customers in her chosen group can actually be reached.",
    "feasibility",
  ],
  [
    "organisational feasibility",
    "an assessment of whether the founders have enough management skill, expertise and resources to launch the business",
    "A founder lists the skills her team has and the skills it still lacks, such as accounting and sales.",
    "feasibility",
  ],
  [
    "financial feasibility",
    "an assessment of whether the venture can raise the money it needs and earn an acceptable return",
    "A founder estimates the total start-up cost, how she will raise it and when the business could become profitable.",
    "feasibility",
  ],

  [
    "a patent",
    "an exclusive right to make and sell a new, inventive and useful invention for a limited period, in return for publicly disclosing how it works",
    "An engineer obtains exclusive rights to her new water pump, which uses half the energy of existing pumps, so that no one else may make it for years.",
    "ip",
  ],
  [
    "copyright",
    "protection for original creative works such as books, music, films and software code",
    "A musician's new album may not be copied and sold by others without permission.",
    "ip",
  ],
  [
    "a trademark",
    "protection for a sign, such as a brand name, logo or slogan, that identifies whose goods or services they are",
    "A coffee company registers its name and logo so that rivals cannot use anything confusingly similar.",
    "ip",
  ],
  [
    "a trade secret",
    "valuable business information, such as a recipe or formula, protected only as long as it is kept confidential",
    "A spice blender never writes down the full recipe and requires staff to sign confidentiality agreements.",
    "ip",
  ],
  [
    "an industrial design",
    "protection for the new appearance of a product, such as its shape or pattern, rather than how it works",
    "A furniture maker protects the distinctive curved shape of her new chair.",
    "ip",
  ],
];

const PESTEL: Record<string, readonly string[]> = {
  political: [
    "a period of political instability that makes investors cautious",
    "a new government's decision to make industrial parks a national priority",
    "improved relations with a neighbouring country that reopen a border to trade",
  ],
  economic: [
    "rising inflation that reduces what households can afford",
    "a fall in the exchange rate that makes imported inputs more expensive",
    "higher interest rates on business loans",
  ],
  social: [
    "a growing number of young people moving from villages to cities",
    "rising interest in healthy eating among urban families",
    "more women joining the paid workforce",
  ],
  technological: [
    "wider mobile internet coverage in rural towns",
    "cheaper and more efficient solar panels",
    "the spread of mobile money services",
  ],
  environmental: [
    "longer and more frequent droughts that cut crop yields",
    "soil erosion on highland farms",
    "worsening air pollution in a growing city",
  ],
  legal: [
    "a new law requiring food businesses to hold hygiene certificates",
    "a new law setting health-and-safety standards that every workshop must meet",
    "new consumer-protection rules on product labelling",
  ],
};

const FIVE_FORCES: Record<string, readonly string[]> = {
  "the threat of new entrants": [
    "Low start-up costs mean that new phone-repair stalls can open on the same street at any time.",
    "A large company with deep pockets announces that it will enter the local cement market.",
    "No licence or special equipment is needed to start selling bottled water.",
  ],
  "the bargaining power of suppliers": [
    "Only one company in the country makes the special packaging a juice maker needs.",
    "A key raw material is controlled by two large importers who can raise prices at will.",
    "A small bakery depends on a single mill that can choose whom to sell flour to.",
  ],
  "the bargaining power of buyers": [
    "One supermarket chain buys most of a small dairy's milk and demands lower prices.",
    "Customers can easily compare prices online and switch to the cheapest seller.",
    "A few large hotels buy most of the linen that local weavers produce.",
  ],
  "the threat of substitutes": [
    "Video calls reduce the need for business travel, hurting hotels near the airport.",
    "More households cook with electricity, reducing demand for charcoal.",
    "Mobile money transfers reduce demand for traditional money-transfer agents.",
  ],
  "rivalry among existing competitors": [
    "Ten similar cafés on one street compete fiercely by cutting prices.",
    "Several equally sized phone shops in a slow-growing market fight for customers with discounts.",
    "Bus companies on the same route keep matching each other's fare cuts.",
  ],
};

const SCAMPER_PROMPTS: Record<string, readonly string[]> = {
  substitute: [
    "replacing plastic straws with straws made from paper",
    "using teff flour instead of wheat flour in a biscuit recipe",
  ],
  combine: ["a phone case that also works as a wallet", "a café that is also a bookshop"],
  adapt: [
    "borrowing the drive-through idea from fast-food restaurants for a pharmacy",
    "copying the fixed routes and timetables of city buses to start a scheduled boat service on a lake",
  ],
  "modify (magnify or minify)": [
    "selling shampoo in small single-use sachets that low-income shoppers can afford",
    "making a family-size version of a popular snack pack",
  ],
  "put to another use": [
    "turning coffee husks into fuel briquettes",
    "making sandals from old car tyres",
  ],
  eliminate: [
    "a budget airline dropping free meals to cut its fares",
    "a budget hotel that leaves out room service and other extras to keep its prices low",
  ],
  "reverse or rearrange": [
    "a sauce bottle designed to stand upside down on its lid so that the last drops pour out easily",
    "rearranging a shop so that everyday essentials sit at the back and customers pass other goods on the way",
  ],
};

const DRUCKER_SOURCES: Record<string, readonly string[]> = {
  "the unexpected": [
    "A shop that stocked umbrellas for the rainy season finds they sell even better in the dry season as sunshades.",
    "A product designed for farmers turns out to be bought mostly by city gardeners.",
  ],
  "an incongruity": [
    "Demand for intercity transport keeps growing, yet the bus companies serving it keep losing money.",
    "Manufacturers assume buyers want more features, but customers actually value simplicity and a low price.",
  ],
  "a process need": [
    "Farmers lose many tomatoes on the way to market because there is no cold storage along the route.",
    "Exporters wait weeks for paperwork that could be handled online.",
  ],
  "a change in industry or market structure": [
    "A state monopoly in a service is opened up to private competitors.",
    "Mergers leave a sector with a few large firms and an unserved gap for small local suppliers.",
  ],
  "demographic change": [
    "A rapidly growing number of older people creates demand for home-care services.",
    "A rising share of young adults in the population boosts demand for affordable housing.",
  ],
  "a change in perception": [
    "People begin to see regular exercise as part of a modern urban lifestyle, and gym membership rises.",
    "Consumers start to view locally made clothing as stylish rather than second-rate.",
  ],
  "new knowledge": [
    "A university laboratory develops a drought-resistant seed variety.",
    "Researchers find a cheaper way to make batteries from local materials.",
  ],
};

const THINKING_HATS: ReadonlyArray<readonly [string, string]> = [
  ["the white hat", "facts, figures and the information available or still needed"],
  ["the red hat", "feelings, hunches and intuition, with no need to justify them"],
  ["the black hat", "caution: risks, weaknesses and what could go wrong"],
  ["the yellow hat", "optimism: benefits, value and reasons an idea could work"],
  ["the green hat", "creativity: new ideas, alternatives and possibilities"],
  [
    "the blue hat",
    "managing the thinking process: setting the agenda, summarising and deciding next steps",
  ],
];

const DESIGN_STAGES = ["empathise", "define", "ideate", "prototype", "test"];

const DESIGN_ACTIVITIES: Record<string, readonly string[]> = {
  empathise: [
    "interviewing and observing users to understand their needs and feelings",
    "spending a day with market traders to see how they really work",
  ],
  define: [
    "writing a clear problem statement based on what was learned about users",
    "summing up the user research as one core need to solve",
  ],
  ideate: [
    "generating many possible solutions in a brainstorming session",
    "sketching dozens of rough ideas without judging them",
  ],
  prototype: [
    "building a quick, cheap cardboard model of a new product",
    "making a simple clickable mock-up of an app",
  ],
  test: [
    "letting users try a model and collecting their feedback",
    "watching customers use a mock-up to find where they get stuck",
  ],
};

const IP_MATCH: Record<string, readonly string[]> = {
  "a patent": [
    "a new type of solar lantern with a novel charging circuit",
    "a new mechanism that lets a water pump run on less power",
    "a newly invented machine that sorts coffee beans by size",
  ],
  copyright: ["a novel", "the source code of a mobile app", "a recorded song"],
  "a trademark": [
    "a company's logo",
    "a distinctive brand name for bottled water",
    "a slogan that customers link with one company",
  ],
  "a trade secret": [
    "a restaurant's sauce recipe that it never discloses",
    "a confidential list of a firm's best customers and the prices they pay",
    "an unpublished manufacturing technique known only to a few staff",
  ],
  "an industrial design": [
    "the distinctive shape of a new perfume bottle",
    "the decorative pattern on a range of ceramic plates",
    "the look of a new chair",
  ],
};

const SCREEN_CRITERIA = [
  "market size",
  "start-up cost",
  "fit with the team's skills",
  "level of competition",
  "profit margin",
  "ease of reaching customers",
];

const WEIGHT_SETS: ReadonlyArray<readonly [number, number, number]> = [
  [50, 30, 20],
  [40, 40, 20],
  [40, 30, 30],
  [60, 20, 20],
  [50, 25, 25],
  [45, 35, 20],
];

/** [crop, lowest price, highest price] in birr per kg */
const CROPS: ReadonlyArray<readonly [string, number, number]> = [
  ["tomatoes", 10, 30],
  ["mangoes", 15, 40],
  ["onions", 15, 35],
  ["bananas", 10, 25],
  ["avocados", 15, 40],
];

const opportunityGens: Generator[] = [
  labelGen("pestel", PESTEL, {
    ask: (item) => `In a PESTEL analysis, which factor does this change belong to: ${item}?`,
    explain: (item, label) => `${item} counts as ${label}`,
    capitalize: true,
  }),

  labelGen("five-forces", FIVE_FORCES, {
    ask: (item) => `Which of Porter's five forces does this situation mainly illustrate? ${item}`,
    explain: (item, label) => `${item} This mainly reflects ${label}`,
    capitalize: true,
  }),

  labelGen("scamper", SCAMPER_PROMPTS, {
    ask: (item) => `Which SCAMPER prompt does this idea apply: ${item}?`,
    explain: (item, label) => `${item} applies the “${label}” prompt`,
    capitalize: true,
  }),

  labelGen("drucker-sources", DRUCKER_SOURCES, {
    ask: (item) => `Which of Drucker's seven sources of innovation does this example show? ${item}`,
    explain: (item, label) => `${item} Drucker would class this as ${label}`,
    capitalize: true,
  }),

  pairGen("thinking-hats", THINKING_HATS, {
    ask: (hat) => `In Edward de Bono's Six Thinking Hats, what does ${hat} stand for?`,
    askReverse: (focus) => `In Edward de Bono's Six Thinking Hats, which hat stands for ${focus}?`,
    explain: (hat, focus) => `${cap(hat)} stands for ${focus}.`,
    capitalize: true,
  }),

  gen("design-thinking-order", (r) => {
    const order = `The five stages, in order, are ${listJoin(DESIGN_STAGES)}.`;
    const intro = "In the five-stage design thinking process taught at Stanford's d.school";
    const roll = r.int(0, 3);
    if (roll === 0) {
      return textItem(
        `${intro}, which stage comes first?`,
        cap(DESIGN_STAGES[0]),
        DESIGN_STAGES.slice(1).map(cap),
        order,
        ["design-order:first"],
      );
    }
    if (roll === 1) {
      return textItem(
        `${intro}, which stage comes last?`,
        cap(DESIGN_STAGES[4]),
        DESIGN_STAGES.slice(0, 4).map(cap),
        order,
        ["design-order:last"],
      );
    }
    if (roll === 2) {
      const i = r.int(0, 3);
      return textItem(
        `${intro}, which stage comes straight after the ${DESIGN_STAGES[i]} stage?`,
        cap(DESIGN_STAGES[i + 1]),
        DESIGN_STAGES.filter((_, j) => j !== i && j !== i + 1).map(cap),
        order,
        [`design-order:after-${i}`],
      );
    }
    const k = r.int(1, 4);
    return textItem(
      `${intro}, which stage comes straight before the ${DESIGN_STAGES[k]} stage?`,
      cap(DESIGN_STAGES[k - 1]),
      DESIGN_STAGES.filter((_, j) => j !== k && j !== k - 1).map(cap),
      order,
      [`design-order:before-${k}`],
    );
  }),

  labelGen("design-thinking-stage", DESIGN_ACTIVITIES, {
    ask: (item) => `In design thinking, which stage involves ${item}?`,
    explain: (item, label) => `${item} is part of the ${label} stage`,
    capitalize: true,
  }),

  labelGen("ip-match", IP_MATCH, {
    ask: (item) => `Which form of intellectual property protection best fits ${item}?`,
    explain: (item, label) => `${item} is best protected by ${label}`,
    capitalize: true,
  }),

  gen("weighted-score", (r) => {
    const criteria = r.sample(SCREEN_CRITERIA, 3);
    const weights = r.pick(WEIGHT_SETS);
    const scores = criteria.map(() => r.int(2, 10));
    const total = weights.reduce((s, w, i) => s + (w * scores[i]) / 100, 0);
    const sum = scores.reduce((a, b) => a + b, 0);
    const reversed = weights.reduce((s, w, i) => s + (w * scores[2 - i]) / 100, 0);
    const lines = criteria.map((c, i) => `${c} (weight ${weights[i]}%): ${scores[i]}`).join("; ");
    return numItem({
      q: `A founder screens a business idea with a weighted scoring matrix, rating each criterion from 1 (poor) to 10 (excellent): ${lines}. What is the idea's weighted score out of 10?`,
      ans: total,
      wrong: [sum / 3, reversed, sum],
      format: f2,
      why: `Weighted score = ${criteria.map((_, i) => `${weights[i] / 100} × ${scores[i]}`).join(" + ")} = ${f2(total)}. The weights let the most important criteria count for more than a simple average (${f2(sum / 3)}) would.`,
    });
  }),

  gen("post-harvest", (r) => {
    const [crop, low, high] = r.pick(CROPS);
    const harvest = r.int(4, 60) * 500;
    const lossPct = r.pick([10, 15, 20, 25, 30, 35, 40]);
    const lost = (harvest * lossPct) / 100;
    if (!Number.isInteger(lost)) return null;
    if (r.next() < 0.45) {
      const reach = harvest - lost;
      return numItem({
        q: `Suppose a farmers' group harvests ${n(harvest)} kg of ${crop}, but ${lossPct}% spoils on the way to city markets. How many kilograms reach the market?`,
        ans: reach,
        wrong: [lost, harvest - lossPct, harvest * (1 - lossPct / 1000)],
        format: (x) => `${n(Math.round(x))} kg`,
        why: `Spoiled: ${lossPct}% × ${n(harvest)} = ${n(lost)} kg, so ${n(harvest)} − ${n(lost)} = ${n(reach)} kg reach the market.`,
      });
    }
    const price = r.int(low, high);
    const value = lost * price;
    return numItem({
      q: `Suppose a farmers' group harvests ${n(harvest)} kg of ${crop}, but ${lossPct}% spoils on the way to city markets, where ${crop} sell for ${birr(price)} per kg. How much potential revenue is lost to spoilage?`,
      ans: value,
      wrong: [harvest * price, (harvest - lost) * price, lost],
      format: birr,
      why: `Spoiled: ${lossPct}% × ${n(harvest)} = ${n(lost)} kg; lost revenue = ${n(lost)} × ${price} = ${birr(value)}. A gap this large in the value chain points to an opportunity, such as cold storage or faster transport.`,
    });
  }),

  gen("trend-growth", (r) => {
    const now = r.int(2, 40) * 1_000;
    const g = r.pick([5, 10, 15, 20, 25]);
    const t = r.pick([2, 3]);
    const future = now * (1 + g / 100) ** t;
    const simple = now * (1 + (g * t) / 100);
    return numItem({
      q: `Suppose yearly demand for a product is ${n(now)} units, and a lasting trend makes it grow by ${g}% a year, compounding. What will yearly demand be after ${t} years?`,
      ans: future,
      wrong: [simple, now * (1 + g / 100) ** (t - 1), (now * g * t) / 100],
      format: (x) => `${fixed(x, 0)} units`,
      why: `Demand after ${t} years = ${n(now)} × ${f2(1 + g / 100)}${sup(t)} ${eq(future, 0)} ${fixed(future, 0)} units. Adding ${g}% of the starting figure each year (simple growth) would give only ${fixed(simple, 0)}.`,
    });
  }),
];

// ─── ch-3 Business Models ───────────────────────────────────────────────────────────────────

const modelFacts: FactRow[] = [
  [
    "customer segments",
    "the different groups of people or organisations a business aims to reach and serve",
    undefined,
    "block",
  ],
  [
    "value propositions",
    "the bundles of products and services that create value for a particular group of customers",
    undefined,
    "block",
  ],
  [
    "channels",
    "the ways a business communicates with its customers and delivers its offer to them",
    undefined,
    "block",
  ],
  [
    "customer relationships",
    "the types of relationship a business builds with each group of customers",
    undefined,
    "block",
  ],
  [
    "revenue streams",
    "the ways a business earns money from each group of customers",
    undefined,
    "block",
  ],
  [
    "key resources",
    "the most important assets, such as people, money, equipment or intellectual property, that a business model needs",
    undefined,
    "block",
  ],
  [
    "key activities",
    "the most important things a business must do to make its model work",
    undefined,
    "block",
  ],
  [
    "key partnerships",
    "the network of suppliers and allies that help a business model work",
    undefined,
    "block",
  ],
  ["cost structure", "all the costs incurred in running a business model", undefined, "block"],

  [
    "a sole proprietorship",
    "a business owned and run by one person, who keeps all the profit but is personally liable for all its debts",
    "Almaz owns and runs a small shop alone; when the shop could not pay a supplier, her personal savings had to cover the debt.",
    "legal form",
  ],
  [
    "a general partnership",
    "a business owned by two or more partners who share the profits and are each personally liable for all its debts",
    "Two friends run a printing business together, and either of them can be made to pay all of the business's debts from personal assets.",
    "legal form",
  ],
  [
    "a limited partnership",
    "a partnership with at least one partner who is fully liable for its debts and others whose liability is limited to what they invested",
    "A retired teacher invests in her nephew's workshop but takes no part in running it; she can lose only what she put in, while he is fully liable.",
    "legal form",
  ],
  [
    "a private limited company",
    "a company whose members are liable only up to their capital contributions and whose shares cannot be offered to the public",
    "Five friends form a company in which each can lose only the capital they contributed, and no shares are sold to the public.",
    "legal form",
  ],
  [
    "a share company",
    "a company whose capital is divided into shares that may be offered to the public, with each shareholder liable only up to the value of their shares",
    "A bank raises capital by selling shares to thousands of members of the public.",
    "legal form",
  ],
  [
    "a cooperative",
    "a business owned and democratically controlled by its members, usually on a one-member, one-vote basis, for their shared benefit",
    "Coffee farmers pool their beans to sell them together, and each member has one vote at the annual meeting.",
    "legal form",
  ],

  [
    "a multi-sided platform",
    "a business that creates value by connecting two or more distinct groups of customers who need each other",
    "A booking app earns fees from both guesthouses and travellers by matching them.",
    "pattern",
  ],
  [
    "dropshipping",
    "selling products online without holding stock, by passing each order to a supplier who ships it straight to the customer",
    "An online phone-accessories store holds no stock; each order goes to a wholesaler, who sends it straight to the buyer.",
    "pattern",
  ],
  [
    "franchising",
    "letting other business owners use a proven brand and system in return for fees and ongoing royalties",
    "A popular burger brand lets local owners open branches under its name and recipes in return for a joining fee and a share of sales.",
    "pattern",
  ],
  [
    "the long tail",
    "selling small numbers of each of a very large range of niche products rather than large numbers of a few best-sellers",
    "An online bookshop earns much of its revenue from thousands of rarely bought titles that a small physical shop could never stock.",
    "pattern",
  ],
  [
    "direct-to-consumer selling",
    "selling straight to end customers, without wholesalers or retailers in between",
    "A honey producer stops selling through wholesalers and shops and instead takes orders straight from households online.",
    "pattern",
  ],
  [
    "a circular business model",
    "keeping products and materials in use through repair, reuse and recycling instead of take–make–dispose",
    "A furniture company buys back old chairs, repairs them and sells them again.",
    "pattern",
  ],
  [
    "the freemium model",
    "offering a basic service free of charge and charging for premium features",
    "A photo-editing app is free to download, but users pay to unlock advanced filters.",
    "pattern",
  ],

  [
    "a business model",
    "the logic of how an organisation creates, delivers and captures value",
    undefined,
    "model concept",
  ],
  [
    "a business plan",
    "a detailed written document setting out a venture's goals, strategy, market, operations and financial forecasts",
    "Before approaching a bank, a founder writes a 25-page document covering her market, marketing, operations and three-year financial forecasts.",
    "model concept",
  ],
  [
    "economies of scale",
    "the fall in average cost per unit as a firm produces more of the same product",
    "When a bakery doubles its output with the same ovens and managers, its cost per loaf falls.",
    "model concept",
  ],
  [
    "economies of scope",
    "cost savings from producing several different products with the same resources",
    "A dairy uses the same trucks and fridges to deliver yogurt and butter as well as milk, lowering the cost of each product.",
    "model concept",
  ],
  [
    "a network effect",
    "the rise in a product's value to each user as more people use it",
    "A messaging app becomes more useful to each person as more of their friends join it.",
    "model concept",
  ],
  [
    "the Lean Canvas",
    "Ash Maurya's one-page adaptation of the Business Model Canvas for early-stage startups, with blocks such as problem, solution and unfair advantage",
    undefined,
    "model concept",
  ],
];

const BMC_EXAMPLES: Record<string, readonly string[]> = {
  "customer segments": [
    "young professionals in the city who work long hours",
    "small shop owners in regional towns",
  ],
  "value propositions": [
    "a promise that the product saves farmers half their watering time",
    "a battery that lasts twice as long as rival brands at the same price",
  ],
  channels: [
    "selling through a mobile app and partner kiosks",
    "delivering orders to customers' doors by motorbike",
  ],
  "customer relationships": [
    "a dedicated account manager for each corporate client",
    "an online community where users help each other",
  ],
  "revenue streams": [
    "a monthly subscription fee",
    "a commission on each sale made through the platform",
  ],
  "key resources": [
    "the company's patented recipe and trusted brand",
    "a team of skilled software engineers",
  ],
  "key activities": [
    "producing and bottling the juice every day",
    "maintaining and improving the platform's software",
  ],
  "key partnerships": [
    "a long-term supply deal with a farmers' cooperative",
    "an alliance with a logistics firm that handles deliveries",
  ],
  "cost structure": [
    "rent, salaries and the cost of ingredients",
    "server hosting and advertising costs",
  ],
};

const BMC_SIDES: Record<string, readonly string[]> = {
  "the left (efficiency) side": [
    "key partnerships",
    "key activities",
    "key resources",
    "cost structure",
  ],
  "the right (value) side": [
    "customer segments",
    "channels",
    "customer relationships",
    "revenue streams",
  ],
};

const REVENUE_MODELS: Record<string, readonly string[]> = {
  "a subscription fee": [
    "A gym charges members 800 birr a month for unlimited visits.",
    "A software company bills each business user a monthly fee instead of selling a permanent licence.",
  ],
  "the freemium model": [
    "A language app is free to use, but learners pay to unlock advanced lessons.",
    "A cloud storage service gives everyone a small amount of space free and charges for more.",
  ],
  "the razor-and-blades model": [
    "A company sells water purifiers cheaply and makes most of its profit on replacement filters.",
    "A coffee-machine maker sells its machines near cost and profits from the capsules that fit them.",
  ],
  advertising: [
    "A free news app earns money by showing sponsors' banners.",
    "A free radio station is paid by businesses to air their adverts.",
  ],
  "a brokerage or commission fee": [
    "A job website earns a fee from an employer each time a candidate it found is hired.",
    "An online marketplace keeps a percentage of every sale between buyers and sellers.",
  ],
  licensing: [
    "A software firm lets other companies use its patented technology in return for royalties.",
    "A cartoon studio earns fees from firms that print its characters on school bags.",
  ],
  "a usage fee": [
    "A courier company charges a fee for each parcel it delivers.",
    "A mobile network charges customers for each megabyte of data they use.",
  ],
  "an asset sale": [
    "A shoe shop sells each pair outright to the customer, who then owns it.",
    "A carpenter sells finished tables to buyers.",
  ],
  "lending or renting": [
    "A company lets filmmakers use its cameras for a few days at a time for a daily fee, then takes them back.",
    "A firm lets event organisers use its tents for a weekend for a fixed charge.",
  ],
};

const RELATIONSHIPS: Record<string, readonly string[]> = {
  "personal assistance": [
    "Customers can phone a help line and speak to whichever staff member is on duty.",
    "Shoppers can ask a salesperson in the store for advice before buying.",
  ],
  "dedicated personal assistance": [
    "Each large corporate client is assigned one account manager who knows its needs well.",
    "A private bank gives each wealthy client a named adviser who handles all their affairs.",
  ],
  "self-service": [
    "Customers use an ATM and FAQ pages to handle routine needs without any staff.",
    "A laundromat provides machines and instructions, and customers do everything themselves.",
  ],
  communities: [
    "A company runs an online forum where users answer each other's questions and share tips.",
    "A farm-equipment brand hosts groups where farmers swap advice on using its machines.",
  ],
  "co-creation": [
    "A video-sharing platform relies on its users to make the content that others watch.",
    "A clothing brand invites customers to submit designs, and the best ones go on sale.",
  ],
};

const LEAN_SWAPS: ReadonlyArray<readonly [string, string]> = [
  ["key partnerships", "problem"],
  ["key activities", "solution"],
  ["key resources", "key metrics"],
  ["customer relationships", "unfair advantage"],
];

const LIABILITY: Record<string, readonly string[]> = {
  "limited liability": [
    "the shareholders of a share company",
    "the members of a private limited company",
    "a limited partner in a limited partnership",
  ],
  "unlimited liability": [
    "the owner of a sole proprietorship",
    "each partner in a general partnership",
    "the general partner in a limited partnership",
  ],
};

/** [seller, item, lowest price, highest price] in birr */
const MENU: ReadonlyArray<readonly [string, string, number, number]> = [
  ["a juice bar", "a cup of fresh juice", 60, 150],
  ["a sandwich stall", "a sandwich", 80, 200],
  ["a print shop", "a printed T-shirt", 300, 800],
  ["a bakery", "a birthday cake", 400, 1_500],
];

const modelGens: Generator[] = [
  labelGen("bmc-blocks", BMC_EXAMPLES, {
    ask: (item) => `On the Business Model Canvas, which block would “${item}” go in?`,
    explain: (item, label) => `${item} belongs in ${label}`,
    capitalize: true,
  }),

  groupGen("bmc-side", BMC_SIDES, {
    ask: (label) => `Which Business Model Canvas block sits on ${label} of the canvas?`,
    askNot: (label) => `Which Business Model Canvas block does NOT sit on ${label} of the canvas?`,
    explain: (item, label) => `${item} sits on ${label}`,
    explainMembers: (items, label) =>
      `${listJoin(items)} all sit on ${label}; value propositions sit in the centre`,
    capitalize: true,
  }),

  labelGen("revenue-models", REVENUE_MODELS, {
    ask: (item) => `Which revenue model does this example show? ${item}`,
    explain: (item, label) => `${item} This is ${label}`,
    capitalize: true,
  }),

  labelGen("relationships", RELATIONSHIPS, {
    ask: (item) =>
      `Which type of customer relationship on the Business Model Canvas does this describe? ${item}`,
    explain: (item, label) => `${item} This is an example of ${label}`,
    capitalize: true,
  }),

  pairGen("lean-canvas", LEAN_SWAPS, {
    ask: (block) =>
      `Ash Maurya's Lean Canvas replaces four blocks of the Business Model Canvas. Which Lean Canvas block takes the place of “${block}”?`,
    askReverse: (block) =>
      `On Ash Maurya's Lean Canvas, the “${block}” block takes the place of which Business Model Canvas block?`,
    explain: (bmc, lean) =>
      `On the Lean Canvas, “${cap(lean)}” replaces the Business Model Canvas block “${cap(bmc)}”.`,
    capitalize: true,
  }),

  groupGen("liability", LIABILITY, {
    ask: (label) => `Who has ${label} for the business's debts?`,
    explain: (item, label) => `${item}: ${label}`,
    capitalize: true,
  }),

  gen("subscription", (r) => {
    const fee = r.pick([150, 200, 250, 300, 350, 400, 500, 600, 800, 1_000]);
    if (r.next() < 0.55) {
      const members = r.int(4, 60) * 10;
      const monthly = members * fee;
      const yearly = monthly * 12;
      return numItem({
        q: `Suppose a gym has ${n(members)} members, each paying a subscription of ${birr(fee)} a month. What is its yearly subscription revenue?`,
        ans: yearly,
        wrong: [monthly, monthly * 52, monthly * 10],
        format: birr,
        why: `${n(members)} × ${fixed(fee, 0)} = ${birr(monthly)} a month, and × 12 = ${birr(yearly)} a year.`,
      });
    }
    const costs = r.int(10, 80) * 5_000;
    const exact = costs / fee;
    const needed = Math.ceil(exact);
    const rounding = Number.isInteger(exact)
      ? ""
      : " (rounding up, because part of a subscriber is not possible)";
    return numItem({
      q: `A subscription service charges ${birr(fee)} a month and has fixed costs of ${birr(costs)} a month. How many paying subscribers does it need to cover those costs?`,
      ans: needed,
      wrong: [Math.floor(exact), costs / (fee * 12), (costs * 12) / fee],
      format: (x) => n(Math.round(x)),
      why: `${fixed(costs, 0)} ÷ ${fixed(fee, 0)} ${eq(exact, 2)} ${f2(exact)}, so it needs ${n(needed)} subscribers${rounding}.`,
    });
  }),

  gen("freemium", (r) => {
    const users = r.int(5, 80) * 1_000;
    const rate = r.pick([1, 2, 2.5, 3, 4, 5, 6, 8]);
    const price = r.pick([49, 99, 120, 150, 199, 250, 300]);
    const payers = (users * rate) / 100;
    if (!Number.isInteger(payers)) return null;
    const revenue = payers * price;
    return numItem({
      q: `A freemium app has ${n(users)} active users, and ${f1(rate)}% of them pay for its premium plan at ${birr(price)} a month. What monthly revenue does the premium plan bring in?`,
      ans: revenue,
      wrong: [users * price, revenue * 12, (users - payers) * price],
      format: birr,
      why: `Paying users = ${f1(rate)}% × ${n(users)} = ${n(payers)}; revenue = ${n(payers)} × ${fixed(price, 0)} = ${birr(revenue)} a month. The free users bring in nothing directly.`,
    });
  }),

  gen("commission", (r) => {
    const rate = r.pick([5, 8, 10, 12, 15, 18, 20, 25]);
    if (r.next() < 0.6) {
      const sales = r.int(10, 200) * 10_000;
      const fee = (sales * rate) / 100;
      return numItem({
        q: `An online marketplace keeps a ${rate}% commission on every sale made through it. If sales worth ${birr(sales)} go through the platform in a month, what is its commission revenue?`,
        ans: fee,
        wrong: [sales - fee, sales / rate, fee / 10],
        format: birr,
        why: `${rate}% of ${fixed(sales, 0)} = ${fixed(sales, 0)} × ${rate} ÷ 100 = ${birr(fee)}. The rest goes to the sellers.`,
      });
    }
    const target = r.int(2, 40) * 5_000;
    const sales = (target * 100) / rate;
    if (!Number.isInteger(sales)) return null;
    return numItem({
      q: `A delivery platform keeps ${rate}% of the value of each order. What total order value must pass through it in a month for it to earn ${birr(target)} in commission?`,
      ans: sales,
      wrong: [target * rate, target * (1 + rate / 100), target / rate],
      format: birr,
      why: `Order value = commission ÷ rate = ${fixed(target, 0)} ÷ ${rate / 100} = ${birr(sales)}.`,
    });
  }),

  gen("razor-blade", (r) => {
    const loss = r.int(2, 12) * 50;
    const refills = r.pick([4, 6, 12]);
    const profit = r.int(3, 30) * 10;
    const years = r.int(2, 4);
    const filterProfit = refills * profit * years;
    const total = filterProfit - loss;
    if (total <= 0) return null;
    return numItem({
      q: `A company sells water purifiers at a loss of ${birr(loss)} each but makes ${birr(profit)} profit on every replacement filter. A typical customer buys ${refills} filters a year and keeps the purifier for ${years} years. What total profit does the company make from one typical customer?`,
      ans: total,
      wrong: [filterProfit, filterProfit + loss, refills * profit - loss].filter((x) => x > 0),
      format: birr,
      why: `Filter profit = ${refills} × ${fixed(profit, 0)} × ${years} = ${birr(filterProfit)}; minus the ${birr(loss)} lost on the purifier = ${birr(total)}. This is the razor-and-blades model.`,
    });
  }),

  gen("unit-cost", (r) => {
    const fixedCost = r.int(2, 40) * 10_000;
    const variable = r.int(5, 60);
    const low = r.pick([500, 1_000, 2_000, 2_500, 4_000, 5_000]);
    const high = low * r.pick([2, 4, 5]);
    const share = (x: number) => fixedCost / x;
    if (!Number.isInteger(share(high) * 100) || !Number.isInteger(share(low) * 100)) return null;
    const avgLow = share(low) + variable;
    const avgHigh = share(high) + variable;
    if (r.next() < 0.5) {
      return numItem({
        q: `A factory has fixed costs of ${birr(fixedCost)} a month and a variable cost of ${birr(variable)} per unit. What is its average cost per unit when it makes ${n(high)} units a month?`,
        ans: avgHigh,
        wrong: [share(high), (fixedCost + variable) / high, variable],
        format: birr2,
        why: `Average cost = fixed costs ÷ units + variable cost = ${fixed(fixedCost, 0)} ÷ ${n(high)} + ${variable} = ${f2(share(high))} + ${variable} = ${birr2(avgHigh)}.`,
      });
    }
    const fall = avgLow - avgHigh;
    return numItem({
      q: `A factory has fixed costs of ${birr(fixedCost)} a month and a variable cost of ${birr(variable)} per unit. By how much does its average cost per unit fall when monthly output rises from ${n(low)} to ${n(high)} units?`,
      ans: fall,
      wrong: [avgLow, share(low), fall + variable],
      format: birr2,
      why: `At ${n(low)} units: ${fixed(fixedCost, 0)} ÷ ${n(low)} + ${variable} = ${birr2(avgLow)}. At ${n(high)} units: ${fixed(fixedCost, 0)} ÷ ${n(high)} + ${variable} = ${birr2(avgHigh)}. The fall is ${birr2(fall)}: economies of scale, because the fixed costs are spread over more units.`,
    });
  }),

  gen("network-connections", (r) => {
    const users = r.int(5, 60);
    const pairs = (users * (users - 1)) / 2;
    if (r.next() < 0.6) {
      return numItem({
        q: `A network effect grows with the number of possible connections between users. In a messaging app with ${users} users, how many different pairs of users could message each other? (Pairs = n × (n − 1) ÷ 2.)`,
        ans: pairs,
        wrong: [users * (users - 1), users * users, users * 2],
        format: (x) => `${n(x)} pairs`,
        why: `Pairs = ${users} × ${users - 1} ÷ 2 = ${n(pairs)}. Each new user can connect with everyone already there, so possible connections grow much faster than the number of users.`,
      });
    }
    const bigger = users * 2;
    const pairsBig = (bigger * (bigger - 1)) / 2;
    const times = pairsBig / pairs;
    return numItem({
      q: `In a messaging app, the number of possible pairs of users is n × (n − 1) ÷ 2. If the user base doubles from ${users} to ${bigger}, about how many times as many possible pairs are there?`,
      ans: times,
      wrong: [2, 8, times / 2],
      format: (x) => `${f1(x)} times`,
      why: `Pairs rise from ${n(pairs)} to ${n(pairsBig)}, and ${n(pairsBig)} ÷ ${n(pairs)} ${eq(times, 1)} ${f1(times)}: more than double, which is why network effects can make platforms grow so fast.`,
    });
  }),

  gen("franchise-fees", (r) => {
    const upfront = r.int(4, 40) * 25_000;
    const royalty = r.pick([3, 4, 5, 6, 7, 8, 10]);
    const sales = r.int(10, 120) * 50_000;
    const royaltyPaid = (sales * royalty) / 100;
    const paid = upfront + royaltyPaid;
    return numItem({
      q: `A franchisee pays a one-off fee of ${birr(upfront)} and a royalty of ${royalty}% of sales. If first-year sales are ${birr(sales)}, how much does the franchisee pay the franchisor in the first year?`,
      ans: paid,
      wrong: [royaltyPaid, upfront + (sales * royalty) / 10, upfront * (1 + royalty / 100)],
      format: birr,
      why: `Royalty = ${royalty}% × ${fixed(sales, 0)} = ${birr(royaltyPaid)}; total = ${fixed(upfront, 0)} + ${fixed(royaltyPaid, 0)} = ${birr(paid)}.`,
    });
  }),

  gen("partner-liability", (r) => {
    const invested = r.int(4, 40) * 10_000;
    const shortfall = r.int(5, 50) * 20_000;
    return numItem({
      q: `A limited partner invested ${birr(invested)} in a limited partnership and took no part in managing it. The business fails, owing its creditors ${birr(shortfall)} more than its assets are worth. What is the most the limited partner can lose in total?`,
      ans: invested,
      wrong: [shortfall, shortfall / 2, invested + shortfall],
      format: birr,
      why: `A limited partner's liability is limited to the amount invested, ${birr(invested)}. The general partner, whose liability is unlimited, is answerable for the ${birr(shortfall)} shortfall.`,
    });
  }),

  gen("unit-margin", (r) => {
    const [seller, item, low, high] = r.pick(MENU);
    const price = r.int(low / 10, high / 10) * 10;
    const cost = r.int(Math.ceil((price * 0.2) / 5), Math.floor((price * 0.8) / 5)) * 5;
    const margin = ((price - cost) / price) * 100;
    return pctItem(
      `${cap(seller)} sells ${item} for ${birr(price)}, and the direct cost of making it is ${birr(cost)}. What is the gross margin as a percentage of the selling price?`,
      margin,
      [((price - cost) / cost) * 100, (cost / price) * 100],
      `Gross margin = (price − cost) ÷ price × 100 = (${fixed(price, 0)} − ${fixed(cost, 0)}) ÷ ${fixed(price, 0)} × 100 ${eq(margin, 1)} ${pct1(margin)}.`,
    );
  }),
];

// ─── ch-4 Market Research ───────────────────────────────────────────────────────────────────

const researchFacts: FactRow[] = [
  [
    "exploratory research",
    "research used early on to explore a problem and find possible explanations when little is known about it",
    "A startup that knows little about why shoppers abandon its app holds open-ended interviews to find possible reasons.",
    "research",
  ],
  [
    "descriptive research",
    "research that measures how often something happens or describes the characteristics of a market, usually with surveys",
    "A firm surveys 500 households to find how often they buy bottled water and how much they spend on it.",
    "research",
  ],
  [
    "causal research",
    "research, usually an experiment, designed to test whether a change in one factor causes a change in another",
    "A shop offers a discount in half its branches and compares sales with the other half to see whether the discount raises sales.",
    "research",
  ],
  [
    "primary data",
    "data collected first-hand by the researcher for the current purpose",
    "A founder interviews 40 potential customers about their needs before deciding on a product.",
    "research",
  ],
  [
    "secondary data",
    "data that already exists, collected by someone else for another purpose",
    "A founder studies published census tables and an industry report before designing her own survey.",
    "research",
  ],
  [
    "triangulation",
    "checking findings by combining several different research methods or data sources",
    "A founder checks her survey results against sales records and a few long conversations with customers before trusting them.",
    "research",
  ],
  [
    "a sampling frame",
    "the list of the population from which a sample is actually drawn, such as a directory of registered shops",
    undefined,
    "research",
  ],

  [
    "a survey",
    "asking the same set of questions to many respondents, in person, by phone, on paper or online",
    "A firm sends the same written questionnaire to 400 customers.",
    "method",
  ],
  [
    "a focus group",
    "a moderated discussion with a small group of people about a product or idea",
    "A moderator leads a discussion among eight young parents about baby-food brands.",
    "method",
  ],
  [
    "an in-depth interview",
    "a long one-to-one conversation that explores a person's views and experiences in detail",
    "A researcher spends an hour talking privately with a shop owner about how she chooses suppliers.",
    "method",
  ],
  [
    "ethnographic research",
    "studying people by spending extended time in their everyday settings to see how they really live and behave",
    "A researcher lives with farming families for several weeks to understand how they store and sell grain.",
    "method",
  ],
  [
    "mystery shopping",
    "trained researchers posing as ordinary customers to assess service quality",
    "A restaurant chain pays people to dine as normal guests and secretly rate the speed, hygiene and politeness of its service.",
    "method",
  ],
  [
    "test marketing",
    "launching a product in a limited area first to see how it sells before a full launch",
    "A company sells its new drink in one city for three months before deciding whether to launch it nationwide.",
    "method",
  ],
  [
    "A/B testing",
    "randomly showing two versions of something, such as a web page or a price, to similar groups and comparing the results",
    "An online shop shows half its visitors a green “Buy” button and half a red one to see which gets more orders.",
    "method",
  ],

  [
    "validated learning",
    "learning about customers that is proven by real experiments and data rather than by opinions",
    "A startup changes its pricing only after an experiment shows that customers really do pay more for faster delivery.",
    "lean",
  ],
  [
    "a vanity metric",
    "a number that looks impressive, such as total sign-ups or page views, but does not guide decisions",
    "A founder boasts about 50,000 app downloads, although only 300 people used the app last week.",
    "lean",
  ],
  [
    "an actionable metric",
    "a measure that clearly links actions to results, such as the share of trial users who become paying customers",
    "A team tracks what share of free-trial users go on to pay, and changes its sign-up steps when that share falls.",
    "lean",
  ],
  [
    "the build–measure–learn loop",
    "the lean startup cycle of making a quick product version, measuring how customers respond and learning what to change",
    "A team releases a rough version of its app, measures how people use it and changes the next version accordingly.",
    "lean",
  ],
  [
    "the Mom Test",
    "Rob Fitzpatrick's rules for customer interviews: ask about people's real past behaviour and problems, not their opinion of your idea",
    "Instead of asking “Would you buy my app?”, a founder asks a trader how she kept her accounts last month and what went wrong.",
    "lean",
  ],
  [
    "a pilot test",
    "trying out a questionnaire on a small group before the full survey to find confusing or faulty questions",
    "Before surveying 600 households, a researcher tries the questionnaire on 12 people and rewrites two confusing questions.",
    "lean",
  ],
  [
    "cross-tabulation",
    "a table that compares answers across groups, such as how urban and rural respondents answered the same question",
    "A researcher builds a table showing how many men and how many women chose each brand.",
    "lean",
  ],

  [
    "a concierge MVP",
    "an early test in which the founder openly delivers the service by hand to each customer",
    "A founder personally plans each customer's weekly meals by phone, openly doing by hand what an app might do later.",
    "mvp",
  ],
  [
    "a Wizard of Oz MVP",
    "an early test in which customers believe they are using an automated product while people secretly do the work behind the scenes",
    "Customers use what looks like an automated booking app, but staff behind the scenes match every booking by hand.",
    "mvp",
  ],
  [
    "a landing-page MVP",
    "an early test that describes a product not yet built and measures how many visitors sign up or pre-order",
    "A one-page website describes a service that does not exist yet and counts how many visitors click “Join the waiting list”.",
    "mvp",
  ],
  [
    "a piecemeal MVP",
    "an early test built by combining existing tools and services instead of building new technology",
    "A startup tests its delivery idea using a free website builder, a messaging app and a shared spreadsheet instead of building its own software.",
    "mvp",
  ],

  [
    "simple random sampling",
    "choosing respondents purely by chance from the whole population, as in a lottery draw, so that every member has an equal chance of selection",
    "A researcher numbers all 2,000 registered traders and uses a random number generator to pick 100 of them.",
    "sampling",
  ],
  [
    "stratified sampling",
    "dividing the population into subgroups, such as urban and rural, and sampling randomly within each one",
    "A researcher splits customers into men and women and randomly selects from each group in proportion to its size.",
    "sampling",
  ],
  [
    "systematic sampling",
    "picking every k-th member from a list after a random starting point",
    "From an alphabetical list of 600 shops, a researcher picks every 12th shop after a random start.",
    "sampling",
  ],
  [
    "cluster sampling",
    "randomly choosing whole groups, such as villages, and including everyone in the chosen groups",
    "A researcher randomly selects 5 of a city's 40 neighbourhoods and surveys every household in those five.",
    "sampling",
  ],
  [
    "convenience sampling",
    "choosing whoever is easiest to reach",
    "A student interviews whoever happens to walk past the library entrance.",
    "sampling",
  ],
  [
    "snowball sampling",
    "asking each respondent to suggest others to contact, which is useful for hard-to-reach groups",
    "Each street vendor interviewed is asked to name two other vendors to interview next.",
    "sampling",
  ],
  [
    "quota sampling",
    "filling set numbers of respondents in each category, such as 50 men and 50 women, without random selection",
    "Interviewers must find 40 students and 60 workers, choosing anyone willing until each target is met.",
    "sampling",
  ],
  [
    "judgement sampling",
    "the researcher hand-picks the respondents believed to be most useful or typical",
    "A researcher deliberately picks five experienced coffee exporters because she believes they know the market best.",
    "sampling",
  ],

  [
    "social desirability bias",
    "respondents giving the answers they think will make them look good rather than the truth",
    "When asked how often they exercise, many respondents report more sessions than they actually do.",
    "bias",
  ],
  [
    "non-response bias",
    "distortion that arises when the people who do not reply differ in important ways from those who do",
    "Only the most satisfied customers bother to return a feedback form, so the results look better than reality.",
    "bias",
  ],
  [
    "survivorship bias",
    "drawing conclusions only from the cases that survived or succeeded, while ignoring those that failed",
    "A study of why cafés succeed looks only at cafés that are still open today.",
    "bias",
  ],
  [
    "interviewer bias",
    "an interviewer's tone, wording or reactions influencing how respondents answer",
    "An interviewer smiles warmly whenever a respondent praises the product and frowns at complaints.",
    "bias",
  ],
  [
    "a leading question",
    "a question worded in a way that pushes respondents towards a particular answer",
    "A survey asks, “Don't you agree that our new juice tastes delicious?”",
    "bias",
  ],
  [
    "a double-barrelled question",
    "a question that asks about two things at once, so that a single answer cannot cover both",
    "A survey asks, “How satisfied are you with our prices and our delivery times?”",
    "bias",
  ],
  [
    "sampling error",
    "the natural gap between a sample's result and the true population value, which arises because only part of the population is studied",
    "Two random samples of 200 shoppers from the same town give slightly different average spending figures.",
    "bias",
  ],

  [
    "a nominal scale",
    "a scale whose values only name categories, with no order, such as a respondent's region",
    "Respondents tick which of four mobile networks they use.",
    "scale",
  ],
  [
    "an ordinal scale",
    "a scale that puts answers in order, such as a ranking, without equal gaps between positions",
    "Respondents rank five juice flavours from favourite to least favourite.",
    "scale",
  ],
  [
    "an interval scale",
    "a scale with equal gaps between values but no true zero point, so differences make sense but ratios do not",
    "A researcher records the temperature in degrees Celsius inside each shop's cold room.",
    "scale",
  ],
  [
    "a ratio scale",
    "a scale with equal gaps and a true zero, so ratios make sense, as with income or age",
    "A survey asks how many birr each household spent on bread last week.",
    "scale",
  ],

  [
    "TAM (total addressable market)",
    "the total demand for a product or service if every possible customer bought it",
    undefined,
    "sizing",
  ],
  [
    "SAM (serviceable available market)",
    "the part of the total market that a business's products and channels can actually reach",
    undefined,
    "sizing",
  ],
  [
    "SOM (serviceable obtainable market)",
    "the share of the reachable market that a business can realistically win in the near term",
    undefined,
    "sizing",
  ],
  [
    "market share",
    "a firm's sales as a percentage of the total sales in its market",
    undefined,
    "sizing",
  ],
];

const DATA_SOURCES: Record<string, readonly string[]> = {
  "primary data": [
    "answers from the founder's own customer survey",
    "notes from the founder's own interviews with shop owners",
    "results of a taste test the founder ran",
    "the founder's own counts of people passing a possible shop site",
  ],
  "secondary data": [
    "census tables published by the national statistics agency",
    "a trade association's annual industry report",
    "a competitor's published annual report",
    "articles in business magazines",
  ],
};

const RESEARCH_STYLES: Record<string, readonly string[]> = {
  "qualitative research": [
    "a focus group discussion",
    "open-ended in-depth interviews",
    "weeks of observing how families shop",
    "reading customer complaints to find common themes",
  ],
  "quantitative research": [
    "a survey of 600 households using closed questions",
    "counting daily sales before and after a price change",
    "a statistical analysis of website visits",
    "a questionnaire scored on a five-point scale",
  ],
};

const RESEARCH_ITEMS: FixedItem[] = [
  [
    "Why is the survey question “Wouldn't you agree that our new menu is tasty and good value?” poorly written?",
    "It pushes respondents towards agreeing and asks about two things at once",
    [
      "It is too short to be understood",
      "It asks only about facts that can be checked",
      "It can be answered only by people who have never eaten there",
    ],
    "The question is leading (“Wouldn't you agree…”) and double-barrelled (taste and value in one question), so its answers cannot be interpreted clearly.",
  ],
  [
    "Which question best follows the Mom Test for customer interviews?",
    "“When did you last have this problem, and what did you do about it?”",
    [
      "“Would you buy our app if we built it?”",
      "“Don't you think this is a great idea?”",
      "“How much would you pay for this one day?”",
    ],
    "The Mom Test favours questions about specific past behaviour, which people cannot easily answer just to be polite, over opinions or promises about the future.",
  ],
  [
    "Which of these is the strongest evidence that customers want a product?",
    "Customers paying for it in advance",
    [
      "Customers saying in a survey that they like it",
      "Friends praising the idea",
      "Many people liking a post about it online",
    ],
    "What people actually pay for is much stronger evidence than what they say they like.",
  ],
  [
    "A researcher wants to know whether a new package design increases sales. Which research design fits best?",
    "Causal research, such as an experiment comparing shops with and without the new design",
    [
      "Exploratory research using a few open-ended interviews",
      "Descriptive research counting current sales by region",
      "Secondary research reading old industry reports",
    ],
    "Only an experiment that changes one factor and compares the results can show cause and effect.",
  ],
];

const researchGens: Generator[] = [
  groupGen("primary-secondary", DATA_SOURCES, {
    ask: (label) => `For a founder researching a new product, which of these is ${label}?`,
    askNot: (label) => `For a founder researching a new product, which of these is NOT ${label}?`,
    explain: (item, label) => `${item}: ${label}`,
    explainMembers: (items, label) => `${listJoin(items)} are all ${label}`,
    capitalize: true,
  }),

  groupGen("qualitative-quantitative", RESEARCH_STYLES, {
    ask: (label) => `Which of these is an example of ${label}?`,
    askNot: (label) => `Which of these is NOT an example of ${label}?`,
    explain: (item, label) => `${item}: ${label}`,
    explainMembers: (items, label) => `${listJoin(items)} are all ${label}`,
    capitalize: true,
  }),

  listGen("research-items", RESEARCH_ITEMS),

  gen("market-sizing", (r) => {
    const households = r.int(10, 80) * 1_000;
    const withKids = r.pick([20, 25, 30, 40]);
    const spend = r.int(12, 60) * 100;
    const reach = r.pick([40, 50, 60, 75]);
    const win = r.pick([5, 10, 15, 20]);
    const families = (households * withKids) / 100;
    const tam = families * spend;
    const sam = (tam * reach) / 100;
    const som = (sam * win) / 100;
    const setup = `Suppose a town has ${n(households)} households, ${withKids}% of which have young children, and each of those households spends ${birr(spend)} a year on baby food. A new brand can distribute only in districts that hold ${reach}% of those households, and it aims to win ${win}% of the market it can reach.`;
    const why = `TAM = ${n(households)} × ${withKids}% × ${fixed(spend, 0)} = ${birr(tam)}; SAM = ${reach}% of TAM = ${birr(sam)}; SOM = ${win}% of SAM = ${birr(som)}.`;
    const which = r.int(0, 2);
    if (which === 0) {
      return numItem({
        q: `${setup} What is the total addressable market (TAM)?`,
        ans: tam,
        wrong: [households * spend, sam, som],
        format: birr,
        why,
      });
    }
    if (which === 1) {
      return numItem({
        q: `${setup} What is the serviceable available market (SAM)?`,
        ans: sam,
        wrong: [tam, som, (tam * win) / 100],
        format: birr,
        why,
      });
    }
    return numItem({
      q: `${setup} What is the serviceable obtainable market (SOM)?`,
      ans: som,
      wrong: [sam, (tam * win) / 100, tam],
      format: birr,
      why,
    });
  }),

  gen("survey-percent", (r) => {
    const total = r.int(8, 60) * 10;
    if (r.next() < 0.6) {
      const yes = r.int(Math.round(total * 0.1), Math.round(total * 0.9));
      const p = (yes / total) * 100;
      return pctItem(
        `In a hypothetical survey of ${n(total)} people, ${n(yes)} said they would buy a new product. What percentage of respondents is that?`,
        p,
        [(yes / (total - yes)) * 100, ((total - yes) / total) * 100, yes / 10],
        `${n(yes)} ÷ ${n(total)} × 100 ${eq(p, 1)} ${pct1(p)}.`,
      );
    }
    const p = r.pick([12, 15, 18, 22, 24, 35, 36, 45, 48, 64, 72]);
    const count = (total * p) / 100;
    if (!Number.isInteger(count)) return null;
    const candidates = [total - count, p, count * 2, Math.round(count / 2), count + 10, count - 10];
    return textItem(
      `In a hypothetical survey of ${n(total)} people, ${p}% said they shop online every week. How many respondents is that?`,
      n(count),
      candidates.filter((x) => x > 0 && x < total && x !== count).map(n),
      `${p}% of ${n(total)} = ${n(total)} × ${p} ÷ 100 = ${n(count)} respondents.`,
    );
  }),

  gen("systematic-interval", (r) => {
    const k = r.int(5, 40);
    const sample = r.int(2, 20) * 5;
    const listSize = k * sample;
    if (r.next() < 0.6) {
      const others = [sample, k * 2, Math.max(2, Math.round(k / 2)), k + 1].filter((x) => x !== k);
      return textItem(
        `A researcher wants a systematic sample of ${sample} shops from a numbered directory of ${n(listSize)} shops. After a random start, which shops should be picked?`,
        `Every ${ordinal(k)} shop`,
        others.map((x) => `Every ${ordinal(x)} shop`),
        `Sampling interval = population ÷ sample size = ${n(listSize)} ÷ ${sample} = ${k}, so every ${ordinal(k)} shop is picked.`,
      );
    }
    const start = r.int(1, k);
    const which = r.int(3, 6);
    const pick = start + (which - 1) * k;
    return numItem({
      q: `A researcher picks a systematic sample of ${sample} shops from a numbered list of ${n(listSize)}, so the sampling interval is ${n(listSize)} ÷ ${sample}. The random start is shop number ${start}. What is the number of the ${ordinal(which)} shop picked?`,
      ans: pick,
      wrong: [start + which * k, which * k, start * which],
      format: (x) => `Shop ${n(x)}`,
      why: `Interval = ${n(listSize)} ÷ ${sample} = ${k}. The picks are ${start}, ${start + k}, ${start + 2 * k} and so on, so the ${ordinal(which)} is ${start} + ${which - 1} × ${k} = ${n(pick)}.`,
    });
  }),

  gen("stratified-allocation", (r) => {
    const sample = r.pick([100, 120, 150, 200, 240, 250, 300, 400, 500]);
    const urbanShare = r.pick([20, 25, 30, 35, 40, 45, 55, 60, 65, 70, 75, 80]);
    const total = r.int(4, 40) * 1_000;
    const urban = (total * urbanShare) / 100;
    const rural = total - urban;
    const urbanSample = (sample * urbanShare) / 100;
    if (!Number.isInteger(urbanSample) || !Number.isInteger(urban)) return null;
    const askUrban = r.next() < 0.5;
    const share = askUrban ? urbanShare : 100 - urbanShare;
    const ans = askUrban ? urbanSample : sample - urbanSample;
    return numItem({
      q: `A market of ${n(total)} customers has ${n(urban)} urban and ${n(rural)} rural customers. A researcher draws a proportionate stratified sample of ${sample}. How many ${askUrban ? "urban" : "rural"} customers should be in it?`,
      ans,
      wrong: [sample / 2, sample - ans, share],
      format: (x) => n(Math.round(x)),
      why: `${askUrban ? "Urban" : "Rural"} share = ${n(askUrban ? urban : rural)} ÷ ${n(total)} = ${share}%, and ${share}% of ${sample} = ${n(ans)}.`,
    });
  }),

  gen("response-rate", (r) => {
    const sent = r.int(8, 80) * 25;
    const back = r.int(Math.round(sent * 0.08), Math.round(sent * 0.6));
    const rate = (back / sent) * 100;
    const note = rate < 30 ? " With so few replies, non-response bias is a real risk." : "";
    return pctItem(
      `A firm emails a questionnaire to ${n(sent)} customers and receives ${n(back)} completed replies. What is the response rate?`,
      rate,
      [(back / (sent - back)) * 100, ((sent - back) / sent) * 100, rate / 10],
      `Response rate = replies ÷ questionnaires sent × 100 = ${n(back)} ÷ ${n(sent)} × 100 ${eq(rate, 1)} ${pct1(rate)}.${note}`,
    );
  }),

  gen("cross-tab", (r) => {
    const urbanN = r.pick([80, 100, 120, 150, 160, 200, 240]);
    const ruralN = r.pick([60, 80, 100, 120, 150, 200]);
    const pu = r.pick([35, 40, 45, 50, 55, 60, 65, 70, 75, 80]);
    const pr = r.pick([10, 15, 20, 25, 30, 35, 40, 45]);
    const a = (urbanN * pu) / 100;
    const b = (ruralN * pr) / 100;
    if (!Number.isInteger(a) || !Number.isInteger(b) || pu <= pr) return null;
    const setup = `In a hypothetical survey, ${a} of ${urbanN} urban respondents and ${b} of ${ruralN} rural respondents said they use mobile money every week.`;
    if (r.next() < 0.4) {
      return pctItem(
        `${setup} What percentage of the urban respondents use it weekly?`,
        pu,
        [(a / (urbanN + ruralN)) * 100, ((a + b) / (urbanN + ruralN)) * 100, (a / (a + b)) * 100],
        `${a} ÷ ${urbanN} × 100 = ${pct1(pu)}.`,
      );
    }
    const gap = pu - pr;
    return numItem({
      q: `${setup} By how many percentage points does the urban share exceed the rural share?`,
      ans: gap,
      // A gap in percentage points lies between 0 and 100, so the wrong answers do too.
      wrong: [
        a - b,
        ((pu - pr) / pr) * 100,
        ((a - b) / (urbanN + ruralN)) * 100,
        ((a - b) / urbanN) * 100,
        ((a - b) / ruralN) * 100,
        pu,
        pr,
        gap + 5,
        gap - 5,
        gap + 10,
      ].filter((x) => x > 0 && x < 100),
      format: (x) => `${f1(x)} percentage points`,
      why: `Urban: ${a} ÷ ${urbanN} = ${pct1(pu)}; rural: ${b} ÷ ${ruralN} = ${pct1(pr)}. The gap is ${pu} − ${pr} = ${gap} percentage points.`,
    });
  }),

  gen("satisfaction-score", (r) => {
    const counts = [r.int(0, 8), r.int(1, 12), r.int(3, 20), r.int(5, 30), r.int(2, 25)];
    const total = counts.reduce((a, b) => a + b, 0);
    const sum = counts.reduce((s, c, i) => s + c * (i + 1), 0);
    const mean = sum / total;
    const mode = counts.indexOf(Math.max(...counts)) + 1;
    const candidates = [mode, 3, mean + 0.5, mean - 0.5, mean + 0.25, mean - 0.25];
    return textItem(
      `On a five-point scale (1 = very dissatisfied, 5 = very satisfied), ${total} customers answered as follows: ${counts.map((c, i) => `${c} chose ${i + 1}`).join(", ")}. What is the mean satisfaction score?`,
      f2(mean),
      candidates.filter((x) => x >= 1 && x <= 5).map(f2),
      `Mean = (${counts.map((c, i) => `${c} × ${i + 1}`).join(" + ")}) ÷ ${total} = ${sum} ÷ ${total} ${eq(mean, 2)} ${f2(mean)}.`,
    );
  }),

  gen("median-income", (r) => {
    const base = Array.from({ length: 6 }, () => r.int(30, 150) * 100);
    const outlier = r.int(15, 40) * 10_000;
    const values = r.shuffle([...base, outlier]);
    if (new Set(values).size < 7) return null;
    const sorted = [...values].sort((x, y) => x - y);
    const median = sorted[3];
    const mean = values.reduce((x, y) => x + y, 0) / 7;
    return numItem({
      q: `Seven households in a hypothetical survey report these monthly incomes in birr: ${values.map((v) => fixed(v, 0)).join("; ")}. One very high income distorts the average. What is the median income?`,
      ans: median,
      wrong: [mean, values[3], (sorted[2] + sorted[4]) / 2],
      format: birr,
      why: `In order: ${sorted.map((v) => fixed(v, 0)).join("; ")}. The middle (4th) value is ${birr(median)}. The mean, ${Number.isInteger(mean) ? "" : "about "}${birr(mean)}, is pulled up by the very high income, so the median better represents a typical household.`,
    });
  }),

  gen("conversion", (r) => {
    if (r.next() < 0.55) {
      const visitors = r.int(10, 200) * 50;
      const signups = r.int(Math.max(5, Math.round(visitors * 0.01)), Math.round(visitors * 0.15));
      const rate = (signups / visitors) * 100;
      return pctItem(
        `A landing-page test for a product that does not exist yet gets ${n(visitors)} visitors, and ${n(signups)} of them join the waiting list. What is the conversion rate?`,
        rate,
        [(signups / (visitors - signups)) * 100, rate * 10, 100 - rate],
        `Conversion rate = sign-ups ÷ visitors × 100 = ${n(signups)} ÷ ${n(visitors)} × 100 ${eq(rate, 1)} ${pct1(rate)}.`,
      );
    }
    const rate = r.pick([2, 2.5, 4, 5, 8, 10]);
    const target = r.int(2, 30) * 50;
    const visitors = (target * 100) / rate;
    if (!Number.isInteger(visitors)) return null;
    return numItem({
      q: `A landing page turns ${f1(rate)}% of its visitors into sign-ups. How many visitors does it need to collect ${n(target)} sign-ups?`,
      ans: visitors,
      wrong: [target * rate, target * (1 + rate / 100), (target * 100) / (100 - rate)],
      format: (x) => `${n(Math.round(x))} visitors`,
      why: `Visitors = sign-ups ÷ conversion rate = ${n(target)} ÷ ${rate / 100} = ${n(visitors)}.`,
    });
  }),

  gen("market-share", (r) => {
    const market = r.int(20, 400);
    if (r.next() < 0.6) {
      const sales = r.int(1, Math.floor(market * 0.4));
      const share = (sales / market) * 100;
      return pctItem(
        `Suppose total yearly sales in a market are ${mbirr(market)}, and one firm's sales are ${mbirr(sales)}. What is the firm's market share?`,
        share,
        [(sales / (market - sales)) * 100, ((market - sales) / market) * 100, sales / 10],
        `Market share = firm's sales ÷ total market sales × 100 = ${sales} ÷ ${market} × 100 ${eq(share, 1)} ${pct1(share)}.`,
      );
    }
    const target = r.pick([2, 4, 5, 8, 10, 12, 15, 20, 25]);
    const sales = (market * target) / 100;
    return numItem({
      q: `Suppose total yearly sales in a market are ${mbirr(market)}. What yearly sales does a firm need to reach a ${target}% market share?`,
      ans: sales,
      wrong: [market / target, (market * target) / 10, market - sales],
      format: mbirr,
      why: `${target}% of ${fixed(market, 0)} million = ${fixed(market, 0)} × ${target} ÷ 100 = ${mbirr(sales)}.`,
    });
  }),

  gen("cagr", (r) => {
    const start = r.pick([1_000, 2_000, 4_000, 5_000, 8_000, 10_000, 20_000, 40_000, 50_000]);
    const rate = r.pick([10, 20, 30, 40, 50]);
    const years = r.pick([2, 3]);
    const end = Math.round(start * (1 + rate / 100) ** years);
    const total = ((end - start) / start) * 100;
    return numItem({
      q: `Suppose yearly sales of a product in a market grew from ${n(start)} units to ${n(end)} units over ${years} years. What was the compound annual growth rate (CAGR)?`,
      ans: rate,
      wrong: [total / years, total, rate + 5],
      format: (x) => `${f1(x)}%`,
      why: `CAGR = (end ÷ start)^(1/${years}) − 1 = (${n(end)} ÷ ${n(start)})^(1/${years}) − 1 = ${f2(1 + rate / 100)} − 1 = ${rate}% a year. Check: ${n(start)} × ${f2(1 + rate / 100)}${sup(years)} = ${n(end)}. Dividing the total growth of ${f1(total)}% by ${years} ignores compounding.`,
    });
  }),
];

// ─── ch-5 Funding & Finance ─────────────────────────────────────────────────────────────────

const financeFacts: FactRow[] = [
  [
    "the balance sheet",
    "a snapshot of what a business owns, what it owes and the owners' stake at one point in time",
    undefined,
    "statement",
  ],
  [
    "the income statement",
    "a summary of revenue, expenses and the resulting profit or loss over a period such as a month or a year",
    undefined,
    "statement",
  ],
  [
    "the cash flow statement",
    "a record of cash coming in and going out over a period, split into operating, investing and financing activities",
    undefined,
    "statement",
  ],
  [
    "the statement of changes in equity",
    "a statement showing how the owners' stake changed over a period through profit, new capital and withdrawals",
    undefined,
    "statement",
  ],

  [
    "bootstrapping",
    "starting and growing a business with the founder's own savings and the money the business itself earns, without outside investors",
    "A founder funds her bakery from personal savings and puts each month's profit back into new ovens, taking no investors.",
    "funding",
  ],
  [
    "an equb (ekub)",
    "a traditional Ethiopian rotating savings group in which members pay in regularly and each member in turn receives the whole pot",
    "Twelve traders each pay 2,000 birr into a pot every month, and each month a different member takes the full 24,000 birr.",
    "funding",
  ],
  [
    "an angel investor",
    "a wealthy individual who invests personal money in an early-stage startup, usually in return for a share of ownership and often with mentoring",
    "A retired businessman puts his own money into a young tech startup for a minority stake and advises the founders.",
    "funding",
  ],
  [
    "venture capital",
    "professionally managed funds that invest pooled money from institutions in high-growth startups in return for equity",
    "A fund managing money from pension funds and banks invests in a fast-growing logistics startup and takes a seat on its board.",
    "funding",
  ],
  [
    "a microfinance institution",
    "an organisation that offers small loans and savings services to people without access to ordinary banks, often accepting group guarantees instead of collateral",
    "A woman with no land to offer as security gets a small loan through a group whose members guarantee each other's repayments.",
    "funding",
  ],
  [
    "reward crowdfunding",
    "raising small amounts from many people online, each of whom receives the product or another reward in return",
    "A designer raises money online from hundreds of backers, each of whom will get one of the first lamps produced.",
    "funding",
  ],
  [
    "trade credit",
    "buying goods from a supplier now and paying for them later, for example after 30 or 60 days",
    "A wholesaler lets a shop take flour today and pay for it a month later.",
    "funding",
  ],
  [
    "a grant",
    "money from a government, NGO or programme that does not have to be repaid and gives the giver no ownership",
    "An NGO gives a young farmer 50,000 birr to buy irrigation equipment, with no repayment and no share of the farm in return.",
    "funding",
  ],
  [
    "a savings and credit cooperative (SACCO)",
    "a member-owned cooperative that pools its members' savings and lends to members",
    "Members of a teachers' cooperative pool their monthly savings, and the cooperative lends to members who want to start side businesses.",
    "funding",
  ],
  [
    "invoice factoring",
    "selling unpaid customer invoices to a finance company for immediate cash, at a discount",
    "A supplier waiting 90 days for a customer to pay sells the invoice to a finance company today for 95% of its value.",
    "funding",
  ],
  [
    "equipment leasing",
    "paying regular fees to use machinery owned by someone else instead of buying it outright",
    "A printing firm gets a new press by paying a monthly fee to its owner instead of buying it.",
    "funding",
  ],

  [
    "the current ratio",
    "current assets divided by current liabilities, a measure of the ability to pay debts due within a year",
    undefined,
    "ratio",
  ],
  [
    "the quick ratio",
    "current assets minus inventory, divided by current liabilities: a stricter test of short-term liquidity",
    undefined,
    "ratio",
  ],
  [
    "gross profit margin",
    "revenue minus the cost of goods sold, as a percentage of revenue",
    undefined,
    "ratio",
  ],
  [
    "net profit margin",
    "profit after all expenses, as a percentage of revenue",
    undefined,
    "ratio",
  ],
  [
    "the debt-to-equity ratio",
    "total debt divided by owners' equity, showing how heavily a business relies on borrowing",
    undefined,
    "ratio",
  ],
  [
    "inventory turnover",
    "cost of goods sold divided by average inventory, showing how many times stock is sold and replaced in a period",
    undefined,
    "ratio",
  ],
  [
    "return on investment",
    "the gain from an investment divided by its cost, expressed as a percentage",
    undefined,
    "ratio",
  ],

  [
    "net burn rate",
    "how much more cash a startup spends than it brings in each month",
    "A startup spends 300,000 birr a month and earns 120,000 birr, so its cash falls by 180,000 birr a month.",
    "startup term",
  ],
  [
    "gross burn rate",
    "a startup's total cash spending each month, before counting any income",
    undefined,
    "startup term",
  ],
  [
    "runway",
    "the number of months a startup can keep operating before its cash runs out at its current rate of spending",
    undefined,
    "startup term",
  ],
  [
    "equity dilution",
    "the fall in existing owners' percentage stakes when a company issues new shares",
    "After a new investor buys newly issued shares, a founder's stake falls from 60% to 45%.",
    "startup term",
  ],
  [
    "vesting",
    "earning shares gradually over time, so that a founder who leaves early does not keep all of them",
    "A founder's shares are released to her monthly over four years, with nothing released if she leaves within the first year.",
    "startup term",
  ],
  [
    "a cap table",
    "a table recording who owns what share of a company, updated after each funding round",
    undefined,
    "startup term",
  ],
  [
    "a liquidation preference",
    "an investor's right to be paid back before ordinary shareholders if the company is sold or wound up",
    "When a startup is sold for less than expected, its investors get their money back before the founders receive anything.",
    "startup term",
  ],
  [
    "pre-money valuation",
    "what a company is worth just before new investment comes in",
    undefined,
    "startup term",
  ],
  [
    "post-money valuation",
    "what a company is worth just after new investment, equal to its earlier value plus the new money",
    undefined,
    "startup term",
  ],

  [
    "the break-even point",
    "the level of sales at which total revenue equals total costs, giving neither profit nor loss",
    undefined,
    "analysis term",
  ],
  [
    "the margin of safety",
    "how far actual or expected sales can fall before the business starts making a loss",
    undefined,
    "analysis term",
  ],
  [
    "contribution margin",
    "selling price minus variable cost per unit: what each unit adds towards fixed costs and profit",
    undefined,
    "analysis term",
  ],
  [
    "working capital",
    "current assets minus current liabilities: the money available for day-to-day operations",
    undefined,
    "analysis term",
  ],
  [
    "the time value of money",
    "the principle that a birr today is worth more than a birr in the future because it can earn a return meanwhile",
    "Offered 10,000 birr today or 10,000 birr in a year, a founder takes the money today because it can earn interest meanwhile.",
    "analysis term",
  ],
  [
    "net present value",
    "the value today of a project's future cash flows, discounted at a chosen rate, minus the initial investment",
    undefined,
    "analysis term",
  ],
  [
    "the payback period",
    "the time it takes for an investment's cash inflows to repay its initial cost",
    undefined,
    "analysis term",
  ],
  [
    "the internal rate of return",
    "the discount rate at which the present value of a project's future cash flows exactly equals its initial cost",
    undefined,
    "analysis term",
  ],
  [
    "collateral",
    "an asset a borrower pledges to a lender, which the lender may take if the loan is not repaid",
    "To get a bank loan, a shop owner pledges her delivery truck, which the bank may seize if she fails to repay.",
    "analysis term",
  ],
  [
    "the cash conversion cycle",
    "the number of days between paying suppliers for stock and collecting cash from the customers who buy it",
    undefined,
    "analysis term",
  ],
];

const FINANCING_TYPES: Record<string, readonly string[]> = {
  "debt financing": [
    "a bank loan",
    "a microfinance loan",
    "trade credit from a supplier",
    "a bank overdraft",
    "a loan from a savings and credit cooperative",
  ],
  "equity financing": [
    "money from an angel investor in return for shares",
    "venture capital",
    "selling shares to the public",
    "bringing in a new partner who buys a stake",
    "equity crowdfunding",
  ],
};

const COST_TYPES: Record<string, readonly string[]> = {
  "a fixed cost": [
    "monthly shop rent",
    "salaries of permanent office staff",
    "insurance premiums",
    "a yearly business licence fee",
    "depreciation of equipment",
  ],
  "a variable cost": [
    "raw materials for each unit made",
    "packaging for each item sold",
    "sales commission paid on each sale",
    "fuel for each delivery",
    "card payment fees charged on each transaction",
  ],
};

const CASH_FLOW_SECTIONS: Record<string, readonly string[]> = {
  "operating activities": [
    "cash received from customers",
    "wages paid to staff",
    "payments to suppliers for stock",
    "rent paid for the shop",
  ],
  "investing activities": [
    "buying a delivery van",
    "selling an old machine",
    "buying land for a new workshop",
  ],
  "financing activities": [
    "taking out a bank loan",
    "repaying the principal of a loan",
    "owners putting in new capital",
    "issuing new shares to investors",
  ],
};

const BALANCE_ITEMS: Record<string, readonly string[]> = {
  "an asset": [
    "cash in the bank",
    "stock of goods for sale",
    "a delivery truck the business owns",
    "money customers owe the business",
  ],
  "a liability": [
    "a bank loan",
    "money owed to suppliers",
    "wages earned by staff but not yet paid",
    "taxes owed to the government",
  ],
  "part of owners' equity": [
    "capital the owners invested",
    "profits kept in the business (retained earnings)",
    "share capital",
  ],
};

const STATEMENT_QUESTIONS: Record<string, readonly string[]> = {
  "the balance sheet": [
    "What is the total value of the business's assets on the last day of the year?",
    "How much does the business owe its lenders and suppliers at the end of the year?",
  ],
  "the income statement": [
    "Did last year's sales cover all the expenses and leave a profit?",
    "How much did the business spend on salaries over the year, and what was its net profit?",
  ],
  "the cash flow statement": [
    "Why did the bank balance fall this quarter even though the business made a profit?",
    "How much cash came in from customers this year, and how much went on new equipment?",
  ],
  "the statement of changes in equity": [
    "How did the owners' stake change this year through profit, new capital and withdrawals?",
    "How much of this year's profit was kept in the business rather than paid out to the owners?",
  ],
};

const financeGens: Generator[] = [
  groupGen("debt-or-equity", FINANCING_TYPES, {
    ask: (label) => `Which of these is a form of ${label}?`,
    askNot: (label) => `Which of these is NOT a form of ${label}?`,
    explain: (item, label) => `${item}: ${label}`,
    explainMembers: (items, label) => `${listJoin(items)} are all forms of ${label}`,
    capitalize: true,
  }),

  groupGen("fixed-or-variable", COST_TYPES, {
    ask: (label) => `For a small manufacturer, which of these is usually ${label}?`,
    askNot: (label) => `For a small manufacturer, which of these is usually NOT ${label}?`,
    explain: (item, label) => `${item} is usually ${label}`,
    explainMembers: (items, label) => `${listJoin(items)} are each usually ${label}`,
    capitalize: true,
  }),

  groupGen("cash-flow-sections", CASH_FLOW_SECTIONS, {
    ask: (label) => `On a cash flow statement, which of these belongs under ${label}?`,
    askNot: (label) => `On a cash flow statement, which of these does NOT belong under ${label}?`,
    explain: (item, label) => `${item} belongs under ${label}`,
    explainMembers: (items, label) => `${listJoin(items)} all belong under ${label}`,
    capitalize: true,
  }),

  groupGen("balance-sheet-items", BALANCE_ITEMS, {
    ask: (label) => `On a balance sheet, which of these is ${label}?`,
    askNot: (label) => `On a balance sheet, which of these is NOT ${label}?`,
    explain: (item, label) => `${item} is ${label}`,
    explainMembers: (items, label) => `${listJoin(items)} are each ${label}`,
    capitalize: true,
  }),

  labelGen("which-statement", STATEMENT_QUESTIONS, {
    ask: (item) => `Which financial statement best answers this question: “${item}”`,
    explain: (item, label) => `“${item}” is answered by ${label}`,
    capitalize: true,
  }),

  gen("break-even-units", (r) => {
    const [one, many] = r.pick(UNIT_GOODS);
    const contribution = r.pick([20, 25, 40, 50, 60, 75, 80, 100, 120, 150, 200, 250]);
    const variable = r.int(2, 30) * 10;
    const price = variable + contribution;
    const units = r.int(4, 40) * 25;
    const fixedCosts = contribution * units;
    return numItem({
      q: `A business sells each ${one} for ${birr(price)}. Each one costs ${birr(variable)} in materials and other variable costs, and fixed costs are ${birr(fixedCosts)} a month. How many ${many} must it sell each month to break even?`,
      ans: units,
      wrong: [fixedCosts / price, fixedCosts / variable, fixedCosts / (price + variable)],
      format: (x) => n(Math.round(x)),
      why: `Contribution per unit = ${fixed(price, 0)} − ${fixed(variable, 0)} = ${birr(contribution)}. Break-even = fixed costs ÷ contribution = ${fixed(fixedCosts, 0)} ÷ ${contribution} = ${n(units)} ${many}.`,
    });
  }),

  gen("break-even-revenue", (r) => {
    const ratio = r.pick([20, 25, 30, 40, 50, 60]);
    const revenue = r.int(10, 100) * 10_000;
    const fixedCosts = (revenue * ratio) / 100;
    return numItem({
      q: `A shop's contribution margin ratio is ${ratio}%: each birr of sales leaves ${fixed(ratio / 100, 2)} birr after variable costs. Its fixed costs are ${birr(fixedCosts)} a year. What yearly sales revenue does it need to break even?`,
      ans: revenue,
      wrong: [
        (fixedCosts * ratio) / 100,
        fixedCosts / (1 - ratio / 100),
        fixedCosts * (1 + ratio / 100),
      ],
      format: birr,
      why: `Break-even revenue = fixed costs ÷ contribution margin ratio = ${fixed(fixedCosts, 0)} ÷ ${fixed(ratio / 100, 2)} = ${birr(revenue)}.`,
    });
  }),

  gen("margin-of-safety", (r) => {
    const breakEven = r.int(4, 40) * 50;
    const expected = breakEven + r.int(1, 30) * 50;
    const margin = expected - breakEven;
    if (r.next() < 0.5) {
      const pct = (margin / expected) * 100;
      return pctItem(
        `A workshop breaks even at ${n(breakEven)} units a month and expects to sell ${n(expected)} units. What is its margin of safety as a percentage of expected sales?`,
        pct,
        [(margin / breakEven) * 100, (breakEven / expected) * 100],
        `Margin of safety = (expected − break-even) ÷ expected × 100 = (${n(expected)} − ${n(breakEven)}) ÷ ${n(expected)} × 100 ${eq(pct, 1)} ${pct1(pct)}. Sales could fall this far before losses begin.`,
      );
    }
    return numItem({
      q: `A workshop breaks even at ${n(breakEven)} units a month and expects to sell ${n(expected)} units. What is its margin of safety in units?`,
      ans: margin,
      wrong: [expected, breakEven, expected + breakEven],
      format: (x) => `${n(x)} units`,
      why: `Margin of safety = expected sales − break-even sales = ${n(expected)} − ${n(breakEven)} = ${n(margin)} units.`,
    });
  }),

  gen("target-profit", (r) => {
    const [one, many] = r.pick(UNIT_GOODS);
    const contribution = r.pick([25, 40, 50, 60, 75, 80, 100, 125, 150, 200]);
    const variable = r.int(2, 30) * 10;
    const price = variable + contribution;
    const beUnits = r.int(4, 30) * 20;
    const extraUnits = r.int(2, 30) * 20;
    const fixedCosts = contribution * beUnits;
    const target = contribution * extraUnits;
    const units = beUnits + extraUnits;
    return numItem({
      q: `A business sells each ${one} for ${birr(price)}, with a variable cost of ${birr(variable)} per unit and fixed costs of ${birr(fixedCosts)} a month. How many ${many} must it sell in a month to make a profit of ${birr(target)}?`,
      ans: units,
      wrong: [beUnits, extraUnits, (fixedCosts + target) / price],
      format: (x) => n(Math.round(x)),
      why: `Units = (fixed costs + target profit) ÷ contribution per unit = (${fixed(fixedCosts, 0)} + ${fixed(target, 0)}) ÷ (${fixed(price, 0)} − ${fixed(variable, 0)}) = ${fixed(fixedCosts + target, 0)} ÷ ${contribution} = ${n(units)} ${many}.`,
    });
  }),

  gen("runway", (r) => {
    const net = r.int(3, 40) * 10_000;
    const months = r.int(4, 24);
    const cash = net * months;
    if (r.next() < 0.3) {
      return numItem({
        q: `A startup has ${birr(cash)} in the bank and a net burn rate of ${birr(net)} a month. How many months of runway does it have?`,
        ans: months,
        wrong: [months / 12, cash / (net * 2), months * 2],
        format: (x) => `${f1(x)} months`,
        why: `Runway = cash ÷ net burn = ${fixed(cash, 0)} ÷ ${fixed(net, 0)} = ${months} months.`,
      });
    }
    const income = r.int(1, 30) * 10_000;
    const spend = net + income;
    return numItem({
      q: `A startup has ${birr(cash)} in the bank. It spends ${birr(spend)} a month and brings in ${birr(income)} a month in revenue. If nothing changes, how many months of runway does it have?`,
      ans: months,
      wrong: [cash / spend, cash / income, (cash + income) / spend],
      format: (x) => `${f1(x)} months`,
      why: `Net burn = spending − revenue = ${fixed(spend, 0)} − ${fixed(income, 0)} = ${birr(net)} a month. Runway = cash ÷ net burn = ${fixed(cash, 0)} ÷ ${fixed(net, 0)} = ${months} months.`,
    });
  }),

  gen("valuation", (r) => {
    const pre = r.pick([2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 20]);
    const invest = r.pick([0.5, 1, 1.5, 2, 2.5, 3, 4, 5]);
    const post = pre + invest;
    if (r.next() < 0.45) {
      return numItem({
        q: `An investor puts ${mbirr(invest)} into a startup valued at ${mbirr(pre)} just before the investment (its pre-money valuation). What is the post-money valuation?`,
        ans: post,
        wrong: [pre, pre - invest, invest].filter((x) => x > 0),
        format: mbirr,
        why: `Post-money valuation = pre-money valuation + new investment = ${fixed(pre, 2)} + ${fixed(invest, 2)} = ${mbirr(post)}.`,
      });
    }
    const stake = (invest / post) * 100;
    return pctItem(
      `An investor puts ${mbirr(invest)} into a startup with a pre-money valuation of ${mbirr(pre)}. What percentage of the company does the investor own after the deal?`,
      stake,
      [(invest / pre) * 100, (pre / post) * 100],
      `Post-money = ${fixed(pre, 2)} + ${fixed(invest, 2)} = ${mbirr(post)}; stake = ${fixed(invest, 2)} ÷ ${fixed(post, 2)} × 100 ${eq(stake, 1)} ${pct1(stake)}.`,
    );
  }),

  gen("dilution", (r) => {
    const before = r.pick([50, 60, 70, 75, 80, 90]);
    const sold = r.pick([10, 15, 20, 25, 30]);
    const after = before * (1 - sold / 100);
    return pctItem(
      `A founder owns ${before}% of a startup. In a new funding round the company issues new shares to an investor, who ends up with ${sold}% of the enlarged company. What percentage does the founder own after the round?`,
      after,
      [before - sold, 100 - sold, (before * sold) / 100],
      `Every existing owner keeps ${100 - sold}% of their old stake: ${before}% × ${100 - sold}% = ${pct1(after)}. This fall is equity dilution.`,
    );
  }),

  gen("profit-margins", (r) => {
    const revenue = r.int(10, 100) * 10_000;
    const cogsPct = r.int(30, 75);
    const cogs = (revenue * cogsPct) / 100;
    const gross = revenue - cogs;
    if (r.next() < 0.5) {
      const gm = (gross / revenue) * 100;
      return pctItem(
        `A clothing workshop has revenue of ${birr(revenue)} and a cost of goods sold of ${birr(cogs)}. What is its gross profit margin?`,
        gm,
        [(gross / cogs) * 100, (cogs / revenue) * 100],
        `Gross profit = ${fixed(revenue, 0)} − ${fixed(cogs, 0)} = ${birr(gross)}; margin = ${fixed(gross, 0)} ÷ ${fixed(revenue, 0)} × 100 = ${pct1(gm)}.`,
      );
    }
    const expensesPct = r.int(5, 100 - cogsPct - 5);
    const expenses = (revenue * expensesPct) / 100;
    const net = gross - expenses;
    const nm = (net / revenue) * 100;
    return pctItem(
      `A shop has revenue of ${birr(revenue)}, a cost of goods sold of ${birr(cogs)} and other expenses (rent, salaries and so on) of ${birr(expenses)}. What is its net profit margin?`,
      nm,
      [(gross / revenue) * 100, (net / (cogs + expenses)) * 100, (expenses / revenue) * 100],
      `Net profit = ${fixed(revenue, 0)} − ${fixed(cogs, 0)} − ${fixed(expenses, 0)} = ${birr(net)}; margin = ${fixed(net, 0)} ÷ ${fixed(revenue, 0)} × 100 = ${pct1(nm)}.`,
    );
  }),

  gen("liquidity", (r) => {
    const liabilities = r.int(5, 40) * 10_000;
    const ratio = r.pick([0.8, 1.2, 1.25, 1.5, 1.75, 2, 2.5, 3]);
    const assets = Math.round(liabilities * ratio);
    const roll = r.int(0, 2);
    if (roll === 0) {
      return numItem({
        q: `A retailer has current assets of ${birr(assets)} and current liabilities of ${birr(liabilities)}. What is its current ratio?`,
        ans: ratio,
        wrong: [
          liabilities / assets,
          (assets - liabilities) / liabilities,
          assets / (assets + liabilities),
        ].filter((x) => x > 0),
        format: (x) => `${f2(x)} : 1`,
        why: `Current ratio = current assets ÷ current liabilities = ${fixed(assets, 0)} ÷ ${fixed(liabilities, 0)} = ${f2(ratio)}.${ratio < 1 ? " Below 1, the business may struggle to pay the debts due within a year." : ""}`,
      });
    }
    if (roll === 1) {
      const inventoryShare = r.pick([20, 25, 30, 40, 50]);
      const inventory = (assets * inventoryShare) / 100;
      const quick = (assets - inventory) / liabilities;
      return numItem({
        q: `A retailer has current assets of ${birr(assets)}, of which ${birr(inventory)} is inventory, and current liabilities of ${birr(liabilities)}. What is its quick (acid-test) ratio?`,
        ans: quick,
        wrong: [ratio, inventory / liabilities, (assets - inventory) / assets],
        format: (x) => `${f2(x)} : 1`,
        why: `Quick ratio = (current assets − inventory) ÷ current liabilities = (${fixed(assets, 0)} − ${fixed(inventory, 0)}) ÷ ${fixed(liabilities, 0)} ${eq(quick, 2)} ${f2(quick)}. Inventory is left out because it may not turn into cash quickly.`,
      });
    }
    const wc = assets - liabilities;
    return numItem({
      q: `A business has current assets of ${birr(assets)} and current liabilities of ${birr(liabilities)}. What is its working capital?`,
      ans: wc,
      wrong: [assets + liabilities, liabilities - assets, assets],
      format: birr,
      why: `Working capital = current assets − current liabilities = ${fixed(assets, 0)} − ${fixed(liabilities, 0)} = ${birr(wc)}.${wc < 0 ? " Negative working capital means short-term debts exceed short-term assets." : ""}`,
    });
  }),

  gen("debt-equity", (r) => {
    const equity = r.int(5, 50) * 20_000;
    const de = r.pick([0.25, 0.4, 0.5, 0.75, 1.2, 1.5, 2, 2.5, 3]);
    const debt = Math.round(equity * de);
    return numItem({
      q: `A company has total debt of ${birr(debt)} and owners' equity of ${birr(equity)}. What is its debt-to-equity ratio?`,
      ans: de,
      wrong: [equity / debt, debt / (debt + equity), (debt + equity) / equity],
      format: f2,
      why: `Debt-to-equity = total debt ÷ owners' equity = ${fixed(debt, 0)} ÷ ${fixed(equity, 0)} = ${f2(de)}. ${de > 1 ? "The business relies more on borrowed money than on owners' money." : "Owners' money funds more of the business than borrowing does."}`,
    });
  }),

  gen("roi", (r) => {
    const cost = r.int(2, 50) * 10_000;
    const roi = r.pick([5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 75]);
    const value = (cost * (100 + roi)) / 100;
    const gain = value - cost;
    return numItem({
      q: `An investment of ${birr(cost)} returns ${birr(value)} in total after one year. What is the return on investment (ROI)?`,
      ans: roi,
      wrong: [(value / cost) * 100, (gain / value) * 100, roi / 10],
      format: (x) => `${f1(x)}%`,
      why: `ROI = (return − cost) ÷ cost × 100 = (${fixed(value, 0)} − ${fixed(cost, 0)}) ÷ ${fixed(cost, 0)} × 100 = ${roi}%.`,
    });
  }),

  gen("loan-interest", (r) => {
    const principal = r.int(2, 60) * 5_000;
    const rate = r.pick([8, 10, 12, 13, 14, 15, 18, 20]);
    const years = r.int(1, 4);
    const interest = (principal * rate * years) / 100;
    const yearsText = `${years} year${years === 1 ? "" : "s"}`;
    if (r.next() < 0.5) {
      return numItem({
        q: `A founder borrows ${birr(principal)} at ${rate}% simple interest per year for ${yearsText}. How much interest is due in total?`,
        ans: interest,
        wrong: [
          (principal * rate) / 100,
          principal * ((1 + rate / 100) ** years - 1),
          principal + interest,
        ],
        format: birr,
        why: `Simple interest = principal × rate × time = ${fixed(principal, 0)} × ${rate}% × ${years} = ${birr(interest)}.`,
      });
    }
    const months = years * 12;
    const instalment = (principal + interest) / months;
    return numItem({
      q: `A microfinance loan of ${birr(principal)} carries ${rate}% flat (simple) interest per year for ${yearsText} and is repaid in ${months} equal monthly instalments. How much is each instalment?`,
      ans: instalment,
      wrong: [
        principal / months,
        interest / months,
        (principal + (principal * rate) / 100) / months,
      ],
      format: birr2,
      why: `Total interest = ${fixed(principal, 0)} × ${rate}% × ${years} = ${birr(interest)}; total to repay = ${birr(principal + interest)}; ÷ ${months} = ${birr2(instalment)} a month.`,
    });
  }),

  gen("payback", (r) => {
    const inflow = r.int(2, 40) * 5_000;
    const payback = r.pick([1.5, 2, 2.5, 3, 3.5, 4, 5, 6]);
    const cost = inflow * payback;
    const life = Math.ceil(payback) + r.int(2, 5);
    return numItem({
      q: `A machine costs ${birr(cost)} and is expected to bring in ${birr(inflow)} of extra cash each year for ${life} years. What is its payback period?`,
      ans: payback,
      wrong: [life, cost / (inflow * life), life - payback],
      format: (x) => `${f1(x)} years`,
      why: `Payback period = initial cost ÷ yearly cash inflow = ${fixed(cost, 0)} ÷ ${fixed(inflow, 0)} = ${f1(payback)} years. It ignores the cash earned after that point.`,
    });
  }),

  gen("present-value", (r) => {
    const rate = r.pick([5, 8, 10, 12, 15, 20]);
    const years = r.pick([1, 2, 3]);
    const future = r.int(2, 50) * 10_000;
    const pv = future / (1 + rate / 100) ** years;
    const power = years > 1 ? sup(years) : "";
    return numItem({
      q: `Using a discount rate of ${rate}% a year, what is the present value of ${birr(future)} to be received in ${years} year${years === 1 ? "" : "s"}' time?`,
      ans: pv,
      wrong: [
        future * (1 - (rate * years) / 100),
        future / (1 + (rate * years) / 100),
        future * (1 + rate / 100) ** years,
      ],
      format: birr,
      why: `Present value = future amount ÷ (1 + r)ⁿ, where n is the number of years: ${fixed(future, 0)} ÷ ${f2(1 + rate / 100)}${power} ${eq(pv, 0)} ${birr(pv)}. Money received later is worth less today: the time value of money.`,
    });
  }),

  gen("npv", (r) => {
    const rate = r.pick([5, 10, 20, 25]);
    const pvInflow = r.int(5, 80) * 2_000;
    const inflow = (pvInflow * (100 + rate)) / 100;
    const cost = pvInflow + r.pick([-1, 1]) * r.int(1, 10) * 1_000;
    if (cost <= 0) return null;
    const npv = pvInflow - cost;
    return numItem({
      q: `A project costs ${birr(cost)} today and will return ${birr(inflow)} one year from now. At a discount rate of ${rate}%, what is its net present value (NPV)?`,
      ans: npv,
      wrong: [inflow - cost, pvInflow, cost - pvInflow],
      format: birr,
      why: `Present value of the return = ${fixed(inflow, 0)} ÷ ${f2(1 + rate / 100)} = ${birr(pvInflow)}; NPV = ${fixed(pvInflow, 0)} − ${fixed(cost, 0)} = ${birr(npv)}. ${npv > 0 ? "A positive NPV means the project adds value at this rate." : "A negative NPV means the project earns less than the required rate."}`,
    });
  }),

  gen("inventory-turnover", (r) => {
    const average = r.int(2, 40) * 10_000;
    const turns = r.pick([3, 4, 5, 6, 8, 10, 12]);
    const cogs = average * turns;
    const diff = r.int(1, 8) * 2_000;
    if (diff >= average) return null;
    const [first, second] =
      r.next() < 0.5 ? [average - diff, average + diff] : [average + diff, average - diff];
    return numItem({
      q: `A shop's cost of goods sold for the year was ${birr(cogs)}. Its inventory was worth ${birr(first)} at the start of the year and ${birr(second)} at the end. What was its inventory turnover?`,
      ans: turns,
      wrong: [cogs / second, cogs / first, cogs / (first + second)],
      format: (x) => `${f1(x)} times`,
      why: `Average inventory = (${fixed(first, 0)} + ${fixed(second, 0)}) ÷ 2 = ${birr(average)}; turnover = ${fixed(cogs, 0)} ÷ ${fixed(average, 0)} = ${turns} times a year.`,
    });
  }),

  gen("equb", (r) => {
    const members = r.int(6, 30);
    const amount = r.pick([200, 250, 500, 1_000, 1_500, 2_000, 2_500, 5_000]);
    const period = r.pick(["week", "month"]);
    const pot = members * amount;
    return numItem({
      q: `An equb has ${members} members, and every member, including the one whose turn it is, pays ${birr(amount)} into the pot each ${period}. How much does a member receive on their turn?`,
      ans: pot,
      wrong: [
        (members - 1) * amount,
        amount * (period === "week" ? 52 : 12),
        (members + 1) * amount,
      ],
      format: birr,
      why: `Pot = members × contribution = ${members} × ${fixed(amount, 0)} = ${birr(pot)} each ${period}. Over ${members} ${period}s, every member receives the pot once.`,
    });
  }),

  gen("cash-conversion-cycle", (r) => {
    const dio = r.int(10, 90);
    const dso = r.int(0, 60);
    const dpo = r.int(5, 60);
    const ccc = dio + dso - dpo;
    if (ccc <= 0) return null;
    const collect = dso === 0 ? "pay in cash at once" : `pay ${dso} days after buying`;
    return numItem({
      q: `A shop holds stock for ${dio} days on average before selling it, its customers ${collect}, and it pays its suppliers ${dpo} days after receiving goods. What is its cash conversion cycle?`,
      ans: ccc,
      wrong: [dio + dso + dpo, dio + dpo - dso, dio - dpo].filter((x) => x > 0),
      format: (x) => `${n(x)} days`,
      why: `Cash conversion cycle = days holding stock + days to collect − days to pay = ${dio} + ${dso} − ${dpo} = ${ccc} days: how long cash is tied up between paying suppliers and collecting from customers.`,
    });
  }),

  gen("accounting-equation", (r) => {
    const liabilities = r.int(2, 60) * 10_000;
    const equity = r.int(2, 60) * 10_000;
    const assets = liabilities + equity;
    const roll = r.int(0, 2);
    const rule = "The accounting equation: assets = liabilities + owners' equity.";
    if (roll === 0) {
      return numItem({
        q: `A business has liabilities of ${birr(liabilities)} and owners' equity of ${birr(equity)}. What are its total assets?`,
        ans: assets,
        wrong: [Math.abs(liabilities - equity), liabilities, equity].filter((x) => x > 0),
        format: birr,
        why: `${rule} ${fixed(liabilities, 0)} + ${fixed(equity, 0)} = ${birr(assets)}.`,
      });
    }
    if (roll === 1) {
      return numItem({
        q: `A business has total assets of ${birr(assets)} and liabilities of ${birr(liabilities)}. What is the owners' equity?`,
        ans: equity,
        wrong: [assets + liabilities, liabilities, assets],
        format: birr,
        why: `${rule} Equity = ${fixed(assets, 0)} − ${fixed(liabilities, 0)} = ${birr(equity)}.`,
      });
    }
    return numItem({
      q: `A business has total assets of ${birr(assets)} and owners' equity of ${birr(equity)}. What are its liabilities?`,
      ans: liabilities,
      wrong: [assets + equity, equity, assets],
      format: birr,
      why: `${rule} Liabilities = ${fixed(assets, 0)} − ${fixed(equity, 0)} = ${birr(liabilities)}.`,
    });
  }),
];

// ─── ch-6 Marketing & Scaling ───────────────────────────────────────────────────────────────

const marketingFacts: FactRow[] = [
  [
    "price skimming",
    "launching at a high price to capture keen early buyers, then lowering it over time",
    "A new phone launches at a high price for eager early buyers, then the price is cut step by step.",
    "pricing",
  ],
  [
    "penetration pricing",
    "launching at a very low price to win market share quickly and discourage rivals",
    "A new mobile network offers very cheap data at launch to sign up many customers quickly.",
    "pricing",
  ],
  [
    "cost-plus pricing",
    "setting a price by adding a fixed percentage markup to the cost of making the product",
    "A carpenter adds 30% to the cost of materials and labour to set the price of each table.",
    "pricing",
  ],
  [
    "value-based pricing",
    "setting a price according to how much customers value the product rather than how much it costs to make",
    "A software firm prices its tool at a share of the money it saves each client, whatever the tool costs to produce.",
    "pricing",
  ],
  [
    "psychological pricing",
    "using prices such as 999 instead of 1,000 that seem noticeably lower to shoppers",
    "A shop prices a dress at 1,999 birr instead of 2,000 birr.",
    "pricing",
  ],
  [
    "bundle pricing",
    "selling several products together for less than their combined separate prices",
    "A restaurant sells a burger, chips and a drink together for less than their separate prices.",
    "pricing",
  ],
  [
    "loss-leader pricing",
    "selling one item below cost to attract shoppers who will also buy profitable items",
    "A supermarket sells sugar below cost to bring in shoppers who then buy other goods.",
    "pricing",
  ],
  [
    "dynamic pricing",
    "changing prices automatically and often in response to demand, time or supply",
    "A ride-hailing app raises fares automatically when demand is high, such as during heavy rain.",
    "pricing",
  ],

  [
    "innovators",
    "in Rogers' diffusion of innovations, the first 2.5% of adopters: venturesome people eager to try new ideas",
    undefined,
    "adopter",
  ],
  [
    "early adopters",
    "in Rogers' diffusion of innovations, the next 13.5% of adopters: respected opinion leaders whose example others follow",
    undefined,
    "adopter",
  ],
  [
    "the early majority",
    "in Rogers' diffusion of innovations, the 34% who adopt just before the average person, after careful thought",
    undefined,
    "adopter",
  ],
  [
    "the late majority",
    "in Rogers' diffusion of innovations, the 34% who adopt after the average person, often sceptically or under pressure",
    undefined,
    "adopter",
  ],
  [
    "laggards",
    "in Rogers' diffusion of innovations, the last 16% to adopt: traditional people who are suspicious of change",
    undefined,
    "adopter",
  ],

  [
    "the introduction stage",
    "the product life cycle stage when a product is newly launched, sales are low and profits are usually negative",
    "A firm has just launched a new type of electric scooter; few people know about it and it is still making a loss on it.",
    "plc",
  ],
  [
    "the growth stage",
    "the product life cycle stage when sales rise quickly, profits appear and competitors enter",
    "Sales of a new snack are rising fast, profits have appeared, and several copycat brands have entered the market.",
    "plc",
  ],
  [
    "the maturity stage",
    "the product life cycle stage when sales growth slows and levels off and competition is fiercest",
    "Sales of a washing powder have levelled off, and the brand competes mainly on price promotions against many rivals.",
    "plc",
  ],
  [
    "the decline stage",
    "the product life cycle stage when sales and profits fall as buyers move to newer alternatives",
    "Fewer and fewer people buy DVD players as streaming replaces them.",
    "plc",
  ],

  [
    "intensive distribution",
    "making a product available in as many outlets as possible",
    "A brand of chewing gum is stocked by almost every kiosk, shop and supermarket in the country.",
    "distribution",
  ],
  [
    "selective distribution",
    "using a limited number of carefully chosen outlets in each area",
    "A brand of quality kitchen appliances is sold only through a few approved electronics stores in each city.",
    "distribution",
  ],
  [
    "exclusive distribution",
    "giving one outlet or dealer the sole right to sell a product in an area",
    "A luxury car brand appoints a single dealer for each region.",
    "distribution",
  ],
  [
    "direct distribution",
    "selling straight to customers with no intermediaries",
    "A farm sells its vegetables only at its own farm stand and by home delivery.",
    "distribution",
  ],

  [
    "customer acquisition cost (CAC)",
    "total sales and marketing spending divided by the number of new customers it wins",
    undefined,
    "metric",
  ],
  [
    "customer lifetime value (LTV)",
    "the total profit a business expects to earn from one customer over the whole relationship",
    undefined,
    "metric",
  ],
  [
    "the churn rate",
    "the percentage of customers who stop buying or cancel during a period",
    undefined,
    "metric",
  ],
  [
    "average revenue per user (ARPU)",
    "total revenue divided by the number of active users in a period",
    undefined,
    "metric",
  ],
  [
    "the viral coefficient",
    "the average number of new users that each existing user brings in",
    undefined,
    "metric",
  ],
  [
    "the conversion rate",
    "the percentage of visitors or leads who take a desired action, such as buying",
    undefined,
    "metric",
  ],
  [
    "the retention rate",
    "the percentage of customers who keep buying or stay subscribed over a period",
    undefined,
    "metric",
  ],

  [
    "product–market fit",
    "the point at which a product clearly satisfies strong market demand, so that customers buy, stay and recommend it",
    undefined,
    "growth",
  ],
  [
    "premature scaling",
    "spending heavily on growth, such as hiring and advertising, before the product has proven it fits its market",
    "A startup hires 40 salespeople and launches in five cities before most of its first customers have come back for a second order.",
    "growth",
  ],
  [
    "scaling",
    "growing revenue much faster than costs, so that each extra customer costs less to serve",
    undefined,
    "growth",
  ],
  [
    "a unique selling proposition",
    "the one feature or benefit that sets a product apart from every competitor",
    "A courier promotes itself as the only firm in the city that guarantees delivery within two hours.",
    "growth",
  ],
  [
    "brand equity",
    "the extra value that a well-known, trusted brand name adds to a product",
    "Shoppers happily pay more for a famous brand of cooking oil than for an identical unbranded one.",
    "growth",
  ],
  [
    "omnichannel marketing",
    "linking all of a firm's channels, such as shops, app and website, into one seamless customer experience",
    "A customer adds shoes to her basket in the app, tries them on in the store, and finds the same basket waiting at the till.",
    "growth",
  ],
  [
    "integrated marketing communications",
    "coordinating all promotional tools so that they deliver one clear, consistent message",
    "A bank makes sure its TV adverts, social media posts and branch posters all carry the same slogan and message.",
    "growth",
  ],
  [
    "a push strategy",
    "promoting a product mainly to wholesalers and retailers so that they push it on to customers",
    "A snack maker gives shops extra discounts and display stands so that they stock and recommend its crisps.",
    "growth",
  ],
  [
    "a pull strategy",
    "promoting directly to final customers so that they ask retailers for the product",
    "A drinks brand runs TV adverts so that shoppers ask for it by name in shops.",
    "growth",
  ],
  [
    "the societal marketing concept",
    "the idea that a firm should satisfy customers profitably while also protecting the long-term well-being of society and the environment",
    "A detergent maker reformulates its product to be biodegradable even though this costs more, and explains why to its customers.",
    "growth",
  ],
  [
    "crossing the chasm",
    "Geoffrey Moore's term for the hard leap from selling to enthusiasts and visionaries to winning over the mainstream market",
    undefined,
    "growth",
  ],
];

const MARKETING_MIX: Record<string, readonly string[]> = {
  product: [
    "deciding which features, sizes and packaging a new juice will have",
    "adding a one-year warranty to a water pump",
  ],
  price: [
    "offering wholesalers a discount for buying in bulk",
    "setting a launch price below that of rival brands",
  ],
  place: [
    "choosing to sell through supermarkets and kiosks in three cities",
    "signing up a distributor to reach regional towns",
  ],
  promotion: [
    "running radio adverts and social media posts",
    "giving out free samples at a trade fair",
  ],
  people: [
    "training staff to greet every customer warmly",
    "hiring nurses known for their patience with children",
  ],
  process: [
    "cutting the steps from order to delivery so that meals arrive within 30 minutes",
    "introducing online booking so that patients wait less at a clinic",
  ],
  "physical evidence": [
    "keeping a clinic's waiting room clean and well decorated",
    "giving customers branded receipts and brochures",
  ],
};

const SEGMENTATION: Record<string, readonly string[]> = {
  demographic: [
    "grouping customers by age, gender and income",
    "targeting families with children under five",
    "aiming a product at university graduates aged 22 to 30",
  ],
  geographic: [
    "grouping customers by region, city or climate",
    "offering a different product range in highland and lowland towns",
    "targeting only customers who live in the capital",
  ],
  psychographic: [
    "grouping customers by lifestyle, values and personality",
    "targeting adventurous people who love trying new experiences",
    "aiming a brand at health-conscious, environmentally minded shoppers",
  ],
  behavioural: [
    "grouping customers by how often they buy and how loyal they are",
    "targeting customers who buy only during holidays",
    "targeting heavy users who order every week",
  ],
};

const ANSOFF: Record<string, readonly string[]> = {
  "market penetration": [
    "A coffee brand runs promotions to sell more of its existing coffee to its current customers.",
    "A bakery cuts prices to win a bigger share of its existing neighbourhood market.",
  ],
  "market development": [
    "A honey producer starts exporting its existing honey to buyers abroad.",
    "A city-based furniture maker begins selling the same range in regional towns.",
  ],
  "product development": [
    "A dairy launches a new flavoured yogurt for its existing supermarket shoppers.",
    "A mobile network adds a savings product for its current subscribers.",
  ],
  diversification: [
    "A textile company opens a hotel.",
    "A coffee exporter starts a software company.",
  ],
};

const ANSOFF_MEANING: Record<string, string> = {
  "market penetration": "existing products in existing markets",
  "market development": "existing products in new markets",
  "product development": "new products for existing markets",
  diversification: "new products in new markets",
};

const AIDA = ["attention", "interest", "desire", "action"];
const AARRR = ["acquisition", "activation", "retention", "referral", "revenue"];

const ROGERS: ReadonlyArray<readonly [string, number]> = [
  ["innovators", 2.5],
  ["early adopters", 13.5],
  ["the early majority", 34],
  ["the late majority", 34],
  ["laggards", 16],
];

const marketingGens: Generator[] = [
  labelGen("marketing-mix", MARKETING_MIX, {
    ask: (item) =>
      `Which element of the extended marketing mix (the 7 Ps) does this decision belong to: ${item}?`,
    explain: (item, label) => `${item} is a “${label}” decision`,
    capitalize: true,
  }),

  labelGen("segmentation", SEGMENTATION, {
    ask: (item) => `Which basis of market segmentation does this use: ${item}?`,
    explain: (item, label) => `${item} is ${label} segmentation`,
    capitalize: true,
  }),

  labelGen("ansoff", ANSOFF, {
    ask: (item) => `Which growth strategy in the Ansoff matrix does this show? ${item}`,
    explain: (item, label) => `${item} This is ${label}: ${ANSOFF_MEANING[label] ?? ""}`,
    capitalize: true,
  }),

  gen("funnel-order", (r) => {
    const useAida = r.next() < 0.45;
    const steps = useAida ? AIDA : AARRR;
    const decoys = useAida ? AARRR : AIDA;
    const name = useAida ? "the AIDA model" : "Dave McClure's AARRR (“pirate metrics”) funnel";
    const order = `The stages of ${name}, in order, are ${listJoin(steps)}.`;
    const tag = useAida ? "aida" : "aarrr";
    const fill = (answer: string, exclude: readonly string[]) => {
      const pool = steps.filter((s) => s !== answer && !exclude.includes(s));
      return [...pool, ...r.sample(decoys, 3)].slice(0, 3).map(cap);
    };
    const roll = r.int(0, 2);
    if (roll === 0) {
      return textItem(
        `In ${name}, which stage comes first?`,
        cap(steps[0]),
        fill(steps[0], []),
        order,
        [`funnel:${tag}:first`],
      );
    }
    const i = r.int(0, steps.length - 2);
    if (roll === 1) {
      return textItem(
        `In ${name}, which stage comes straight after ${steps[i]}?`,
        cap(steps[i + 1]),
        fill(steps[i + 1], [steps[i]]),
        order,
        [`funnel:${tag}:after-${i}`],
      );
    }
    return textItem(
      `In ${name}, which stage comes straight before ${steps[i + 1]}?`,
      cap(steps[i]),
      fill(steps[i], [steps[i + 1]]),
      order,
      [`funnel:${tag}:before-${i + 1}`],
    );
  }),

  gen("cac", (r) => {
    if (r.next() < 0.6) {
      const customers = r.int(4, 80) * 5;
      const cac = r.pick([150, 200, 250, 300, 400, 500, 600, 750, 800, 1_000]);
      const spend = customers * cac;
      const existing = r.int(2, 40) * 50;
      return numItem({
        q: `A startup that already has ${n(existing)} customers spends ${birr(spend)} on marketing and sales in a month and wins ${n(customers)} new paying customers. What is its customer acquisition cost (CAC)?`,
        ans: cac,
        wrong: [spend / (customers + existing), spend / existing, cac * 12],
        format: birr2,
        why: `CAC = marketing and sales spending ÷ new customers won = ${fixed(spend, 0)} ÷ ${n(customers)} = ${birr2(cac)}. Existing customers are not counted.`,
      });
    }
    const aCustomers = r.int(4, 40) * 5;
    const bCustomers = r.int(4, 40) * 5;
    const aCac = r.pick([150, 200, 250, 300, 400, 500]);
    const bCac = r.pick([150, 200, 250, 300, 400, 500]);
    if (aCac === bCac) return null;
    const aSpend = aCustomers * aCac;
    const bSpend = bCustomers * bCac;
    const line = (channel: string, value: number) =>
      `${channel}, at ${birr(value)} per new customer`;
    const best = aCac < bCac ? line("Radio", aCac) : line("Social media", bCac);
    return textItem(
      `A startup spends ${birr(aSpend)} on radio adverts, which win ${aCustomers} new customers, and ${birr(bSpend)} on social media adverts, which win ${bCustomers}. Which channel has the lower customer acquisition cost?`,
      best,
      [
        line("Radio", bCac),
        line("Social media", aCac),
        aCac < bCac ? line("Social media", bCac) : line("Radio", aCac),
        line(aSpend < bSpend ? "Radio" : "Social media", Math.min(aSpend, bSpend) / 10),
      ],
      `Radio: ${fixed(aSpend, 0)} ÷ ${aCustomers} = ${birr(aCac)} per customer. Social media: ${fixed(bSpend, 0)} ÷ ${bCustomers} = ${birr(bCac)} per customer. The lower figure wins, whatever the total spent.`,
    );
  }),

  gen("ltv", (r) => {
    const arpu = r.pick([100, 150, 200, 250, 300, 400, 500]);
    const margin = r.pick([40, 50, 60, 70, 75, 80]);
    const churn = r.pick([2, 4, 5, 8, 10, 20, 25]);
    const lifetime = 100 / churn;
    const ltv = (arpu * margin * lifetime) / 100;
    if (!Number.isInteger(ltv)) return null;
    if (r.next() < 0.55) {
      return numItem({
        q: `A subscription service earns ${birr(arpu)} per customer each month at a ${margin}% gross margin, and ${churn}% of customers cancel each month, so the average customer stays 100 ÷ ${churn} = ${f1(lifetime)} months. Using the simple formula, what is the customer lifetime value (LTV)?`,
        ans: ltv,
        wrong: [arpu * lifetime, (arpu * margin) / 100, (arpu * margin * churn) / 100],
        format: birr,
        why: `LTV = monthly revenue × gross margin × average lifetime = ${arpu} × ${margin}% × ${f1(lifetime)} = ${birr(ltv)}.`,
      });
    }
    const ratio = r.pick([1.5, 2, 2.5, 4, 5]);
    const cac = ltv / ratio;
    if (!Number.isInteger(cac)) return null;
    const verdict = (x: number) =>
      x >= 3
        ? "above the widely quoted 3 : 1 rule of thumb"
        : "below the widely quoted 3 : 1 rule of thumb";
    const flip = (x: number) =>
      x >= 3
        ? "below the widely quoted 3 : 1 rule of thumb"
        : "above the widely quoted 3 : 1 rule of thumb";
    return textItem(
      `A startup's customer lifetime value (LTV) is ${birr(ltv)} and its customer acquisition cost (CAC) is ${birr(cac)}. What is its LTV : CAC ratio, and how does it compare with the common benchmark?`,
      `${f1(ratio)} : 1, ${verdict(ratio)}`,
      [
        `${f1(ratio)} : 1, ${flip(ratio)}`,
        `${f2(1 / ratio)} : 1, ${verdict(1 / ratio)}`,
        `${f1(ratio - 1)} : 1, ${verdict(ratio - 1)}`,
      ],
      `LTV ÷ CAC = ${fixed(ltv, 0)} ÷ ${fixed(cac, 0)} = ${f1(ratio)}, so the ratio is ${f1(ratio)} : 1, ${verdict(ratio)}.`,
    );
  }),

  gen("churn", (r) => {
    if (r.next() < 0.6) {
      const start = r.int(4, 60) * 25;
      const lost = r.int(Math.max(1, Math.round(start * 0.01)), Math.round(start * 0.2));
      const rate = (lost / start) * 100;
      return pctItem(
        `A subscription platform starts the month with ${n(start)} paying subscribers, and ${n(lost)} of them cancel during the month. What is its monthly churn rate?`,
        rate,
        [(lost / (start - lost)) * 100, 100 - rate, rate * 10],
        `Churn rate = cancellations ÷ subscribers at the start × 100 = ${n(lost)} ÷ ${n(start)} × 100 ${eq(rate, 1)} ${pct1(rate)}.`,
      );
    }
    const churn = r.pick([2, 4, 5, 8, 10, 20, 25]);
    const life = 100 / churn;
    return numItem({
      q: `If ${churn}% of a service's customers cancel each month, roughly how long does the average customer stay? (Average lifetime ≈ 1 ÷ monthly churn rate.)`,
      ans: life,
      wrong: [churn, 100 - churn, life / 12],
      format: (x) => `${f1(x)} months`,
      why: `Average lifetime ≈ 1 ÷ ${churn}% = 1 ÷ ${churn / 100} = ${f1(life)} months.`,
    });
  }),

  gen("markup-margin", (r) => {
    const cost = r.int(4, 60) * 25;
    const roll = r.int(0, 2);
    if (roll < 2) {
      const markup = r.pick([20, 25, 40, 50, 60, 75, 80, 100]);
      const price = (cost * (100 + markup)) / 100;
      const margin = ((price - cost) / price) * 100;
      const money = (x: number) => (Number.isInteger(x) ? birr(x) : birr2(x));
      if (roll === 0) {
        return numItem({
          q: `A shop buys a product for ${money(cost)} and sells it for ${money(price)}. What is its markup on cost?`,
          ans: markup,
          wrong: [margin, (cost / price) * 100, (price / cost) * 100],
          format: (x) => `${f1(x)}%`,
          why: `Markup = (price − cost) ÷ cost × 100 = ${f2(price - cost)} ÷ ${fixed(cost, 0)} × 100 = ${f1(markup)}%. As a margin on the selling price, the same profit is only ${f1(margin)}%.`,
        });
      }
      return numItem({
        q: `A shop buys a product for ${money(cost)} and sells it for ${money(price)}. What is its profit margin on the selling price?`,
        ans: margin,
        wrong: [markup, (cost / price) * 100, ((price - cost) / (price + cost)) * 100],
        format: (x) => `${f1(x)}%`,
        why: `Margin = (price − cost) ÷ price × 100 = ${f2(price - cost)} ÷ ${f2(price)} × 100 ${eq(margin, 1)} ${f1(margin)}%. The markup on cost is ${f1(markup)}%.`,
      });
    }
    const target = r.pick([20, 25, 40, 50, 60, 75, 80]);
    const price = (cost * 100) / (100 - target);
    if (!Number.isInteger(price * 100)) return null;
    return numItem({
      q: `A product costs ${birr(cost)} to make. What selling price gives a ${target}% profit margin on the selling price?`,
      ans: price,
      wrong: [(cost * (100 + target)) / 100, (cost * 100) / target, cost + target],
      format: birr2,
      why: `Price = cost ÷ (1 − margin) = ${fixed(cost, 0)} ÷ ${f2(1 - target / 100)} = ${birr2(price)}. Adding ${target}% to the cost (${birr2((cost * (100 + target)) / 100)}) would give a smaller margin.`,
    });
  }),

  gen("elasticity", (r) => {
    const dp = r.pick([5, 8, 10, 12, 15, 20, 25]);
    const e = r.pick([0.2, 0.4, 0.5, 0.6, 0.8, 1.5, 2, 2.5, 3]);
    const dq = dp * e;
    const rise = r.next() < 0.5;
    const kind = (x: number) => (x > 1 ? "elastic" : "inelastic");
    const other = (x: number) => (x > 1 ? "inelastic" : "elastic");
    const line = (x: number, k: string) => `${f2(x)}: demand is ${k}`;
    return textItem(
      `Suppose a ${dp}% ${rise ? "rise" : "cut"} in the price of a product leads to a ${f1(dq)}% ${rise ? "fall" : "rise"} in the quantity demanded. Ignoring the minus sign, what is the price elasticity of demand, and is demand elastic or inelastic?`,
      line(e, kind(e)),
      [line(e, other(e)), line(1 / e, kind(1 / e)), line(1 / e, kind(e))],
      `Elasticity = % change in quantity ÷ % change in price = ${f1(dq)} ÷ ${dp} = ${f2(e)}. ${e > 1 ? "Above 1, demand is elastic: quantity reacts more strongly than price." : "Below 1, demand is inelastic: quantity reacts less strongly than price."}`,
    );
  }),

  gen("viral-coefficient", (r) => {
    const invites = r.pick([2, 3, 4, 5, 6, 8, 10]);
    const conv = r.pick([5, 10, 12, 15, 20, 25, 30, 40]);
    const k = (invites * conv) / 100;
    if (Math.abs(k - 1) < 1e-9) return null;
    const meaning = (x: number) =>
      x > 1
        ? "each user brings in more than one new user, so growth can feed itself"
        : "each user brings in fewer than one new user, so referrals alone will not sustain growth";
    return textItem(
      `In a referral programme, each user sends an average of ${invites} invitations, and ${conv}% of invitations turn into new users. What is the viral coefficient (K), and what does it mean?`,
      `K = ${f2(k)}: ${meaning(k)}`,
      [
        `K = ${f2(k)}: ${meaning(k > 1 ? 0.5 : 2)}`,
        `K = ${f2(invites * conv)}: ${meaning(invites * conv)}`,
        `K = ${f2(conv / 100)}: ${meaning(conv / 100)}`,
      ],
      `K = invitations per user × conversion rate = ${invites} × ${conv}% = ${f2(k)}. ${k > 1 ? "Above 1, every user brings in more than one more user." : "Below 1, referral growth fades out unless other channels add users."}`,
    );
  }),

  gen("pmf-survey", (r) => {
    const surveyed = r.int(4, 40) * 25;
    const very = r.int(Math.round(surveyed * 0.15), Math.round(surveyed * 0.65));
    const share = (very / surveyed) * 100;
    if (Math.abs(share - 40) < 0.05) return null;
    const verdict = (x: number) =>
      x >= 40
        ? "which meets Sean Ellis's 40% benchmark, a promising sign of product–market fit"
        : "which is below Sean Ellis's 40% benchmark, so product–market fit is not yet clear";
    const ratio = (very / (surveyed - very)) * 100;
    const wrong = [
      `${pct1(share)}, ${verdict(share >= 40 ? 0 : 100)}`,
      `${pct1(100 - share)}, ${verdict(100 - share)}`,
    ];
    if (ratio < 100) wrong.push(`${pct1(ratio)}, ${verdict(ratio)}`);
    wrong.push(`${pct1(100 - share)}, ${verdict(share)}`);
    return textItem(
      `In a product–market fit survey, ${n(very)} of ${n(surveyed)} users say they would be “very disappointed” if they could no longer use the product. What share is that, and what does it suggest?`,
      `${pct1(share)}, ${verdict(share)}`,
      wrong,
      `${n(very)} ÷ ${n(surveyed)} × 100 ${eq(share, 1)} ${pct1(share)}. Sean Ellis's rule of thumb treats 40% or more “very disappointed” users as a sign of product–market fit.`,
    );
  }),

  gen("adopters", (r) => {
    const market = r.int(2, 80) * 1_000;
    if (r.next() < 0.7) {
      const [group, share] = r.pick(ROGERS);
      const count = (market * share) / 100;
      return numItem({
        q: `By Rogers' diffusion of innovations model, about how many of ${n(market)} eventual buyers of a new product would be ${group}?`,
        ans: count,
        wrong: ROGERS.filter(([g]) => g !== group).map(([, s]) => (market * s) / 100),
        format: (x) => n(Math.round(x)),
        why: `Rogers puts ${group} at ${share}% of adopters: ${share}% × ${n(market)} = ${n(count)}.`,
      });
    }
    const CUMULATIVE = [2.5, 16, 50, 84];
    const k = r.int(1, 3);
    const cum = CUMULATIVE[k];
    const group = ROGERS[k][0];
    return textItem(
      `In Rogers' diffusion of innovations model, what share of all eventual adopters has adopted by the time ${group} have all adopted?`,
      `${cum}%`,
      [2.5, 16, 50, 84, 13.5, 34].filter((x) => x !== cum).map((x) => `${x}%`),
      "Cumulative shares: innovators 2.5%; + early adopters 13.5% = 16%; + early majority 34% = 50%; + late majority 34% = 84%; + laggards 16% = 100%.",
    );
  }),

  gen("bundle", (r) => {
    const sandwich = r.int(8, 20) * 10;
    const juice = r.int(4, 12) * 10;
    const pastry = r.int(3, 10) * 10;
    const total = sandwich + juice + pastry;
    const saving = r.int(2, Math.floor((total * 0.3) / 10)) * 10;
    const deal = total - saving;
    const setup = `A café sells a sandwich for ${birr(sandwich)}, a juice for ${birr(juice)} and a pastry for ${birr(pastry)}, or all three as a meal deal for ${birr(deal)}.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${setup} How much does a customer save by buying the meal deal?`,
        ans: saving,
        wrong: [total, deal, Math.round(saving / 3)],
        format: birr,
        why: `Separate total = ${sandwich} + ${juice} + ${pastry} = ${birr(total)}; saving = ${fixed(total, 0)} − ${fixed(deal, 0)} = ${birr(saving)}.`,
      });
    }
    const pct = (saving / total) * 100;
    return pctItem(
      `${setup} What percentage discount does the bundle give on the separate prices?`,
      pct,
      [(saving / deal) * 100, (deal / total) * 100],
      `Separate total = ${sandwich} + ${juice} + ${pastry} = ${birr(total)}; saving = ${fixed(total, 0)} − ${fixed(deal, 0)} = ${birr(saving)}; ${fixed(saving, 0)} ÷ ${fixed(total, 0)} × 100 ${eq(pct, 1)} ${pct1(pct)}.`,
    );
  }),

  gen("campaign-roi", (r) => {
    const spend = r.int(2, 40) * 5_000;
    const margin = r.pick([20, 25, 30, 40, 50, 60]);
    const extraSales = r.int(4, 40) * 10_000;
    const grossProfit = (extraSales * margin) / 100;
    const profit = grossProfit - spend;
    if (profit === 0) return null;
    const roi = (profit / spend) * 100;
    return numItem({
      q: `A shop spends ${birr(spend)} on an advertising campaign, which brings in ${birr(extraSales)} of extra sales at a gross margin of ${margin}%. What is the campaign's return on investment?`,
      ans: roi,
      wrong: [
        ((extraSales - spend) / spend) * 100,
        (grossProfit / spend) * 100,
        (profit / extraSales) * 100,
      ],
      format: (x) => `${f1(x)}%`,
      why: `Extra gross profit = ${margin}% × ${fixed(extraSales, 0)} = ${birr(grossProfit)}; minus the ${birr(spend)} cost = ${fixed(profit, 0)} birr; ROI = ${fixed(profit, 0)} ÷ ${fixed(spend, 0)} × 100 ${eq(roi, 1)} ${f1(roi)}%.${profit < 0 ? " The campaign lost money." : ""}`,
    });
  }),

  gen("arpu", (r) => {
    const users = r.int(2, 80) * 500;
    const registered = users + r.int(1, 40) * 500;
    const arpu = r.pick([12, 15, 20, 25, 30, 40, 45, 60, 75]);
    const revenue = users * arpu;
    return numItem({
      q: `A mobile app has ${n(registered)} registered users, of whom ${n(users)} were active last month. It earned ${birr(revenue)} that month. What was its average revenue per active user (ARPU) for the month?`,
      ans: arpu,
      wrong: [revenue / registered, arpu * 12, revenue / (registered - users)],
      format: birr2,
      why: `ARPU = revenue ÷ active users = ${fixed(revenue, 0)} ÷ ${n(users)} = ${birr2(arpu)}.`,
    });
  }),
];

const spec: CourseSpec = {
  "ch-1": { facts: mindsetFacts, gens: mindsetGens, genShare: 0.45 },
  "ch-2": { facts: opportunityFacts, gens: opportunityGens, genShare: 0.5 },
  "ch-3": { facts: modelFacts, gens: modelGens, genShare: 0.5 },
  "ch-4": { facts: researchFacts, gens: researchGens, genShare: 0.5 },
  "ch-5": { facts: financeFacts, gens: financeGens, genShare: 0.55 },
  "ch-6": { facts: marketingFacts, gens: marketingGens, genShare: 0.5 },
};

export default spec;
