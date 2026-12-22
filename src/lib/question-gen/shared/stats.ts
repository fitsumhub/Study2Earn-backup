/** Statistics and probability generators shared by the two mathematics courses. */

import { exact, fixed, frac, num, sup } from "../format";
import { fracItem, gen, numItem, textItem } from "../helpers";
import { arrange, choose, factorial, numList, ordinal } from "../mathtext";
import type { Rng } from "../rng";
import type { Generator } from "../types";

const total = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const ascending = (xs: readonly number[]) => [...xs].sort((a, b) => a - b);

function median(xs: readonly number[]): number {
  const s = ascending(xs);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** A context sentence for a small data set. */
const CONTEXTS: ReadonlyArray<(list: string, count: number) => string> = [
  (list) => `the data set ${list}`,
  (list, count) => `the quiz scores of ${count} students: ${list}`,
  (list, count) => `the number of customers a shop served on each of ${count} days: ${list}`,
  (list, count) => `the ages of ${count} members of a youth club: ${list}`,
  (list, count) => `the daily rainfall in millimetres over ${count} days: ${list}`,
];

function context(r: Rng, xs: readonly number[]): string {
  return r.pick(CONTEXTS)(numList(xs), xs.length);
}

/* ─────────────── descriptive statistics ─────────────── */

export const meanGen: Generator = gen("mean", (r) => {
  const count = r.int(5, 8);
  const data = Array.from({ length: count - 1 }, () => r.int(2, 40));
  let last = r.int(2, 40);
  while ((total(data) + last) % count !== 0) last += 1;
  const xs = r.shuffle([...data, last]);
  const sum = total(xs);
  const mean = sum / count;
  return numItem({
    q: `What is the mean of ${context(r, xs)}?`,
    ans: mean,
    wrong: [
      median(xs),
      sum / (count - 1),
      sum / (count + 1),
      (Math.max(...xs) + Math.min(...xs)) / 2,
    ],
    why: `Mean = sum ÷ number of values = ${num(sum)} ÷ ${count} = ${num(mean)}.`,
  });
});

export const medianGen: Generator = gen("median", (r) => {
  const count = r.int(5, 10);
  const xs = Array.from({ length: count }, () => r.int(1, 60));
  const s = ascending(xs);
  const med = median(xs);
  const half = Math.floor(count / 2);
  return numItem({
    q: `What is the median of ${context(r, xs)}?`,
    ans: med,
    wrong: [xs[half], total(xs) / count, s[half - 1], s[Math.min(count - 1, half + 1)]],
    why:
      count % 2
        ? `In order: ${numList(s)}. The middle (${ordinal(half + 1)}) value is ${num(med)}.`
        : `In order: ${numList(s)}. The two middle values are ${s[half - 1]} and ${s[half]}, so the median is their mean, ${num(med)}.`,
  });
});

export const modeGen: Generator = gen("mode", (r) => {
  const [m, twice, ...singles] = r.sample(
    Array.from({ length: 40 }, (_, i) => i + 1),
    6,
  );
  const xs = r.shuffle([m, m, m, twice, twice, ...singles]);
  return numItem({
    q: `What is the mode of ${context(r, xs)}?`,
    ans: m,
    wrong: [twice, median(xs), Math.round(total(xs) / xs.length), Math.max(...xs)],
    why: `${m} appears three times, more often than any other value, so the mode is ${m}.`,
  });
});

export const rangeGen: Generator = gen("range", (r) => {
  const count = r.int(5, 9);
  const xs = Array.from({ length: count }, () => r.int(3, 95));
  const hi = Math.max(...xs);
  const lo = Math.min(...xs);
  if (hi === lo) return null;
  return numItem({
    q: `What is the range of ${context(r, xs)}?`,
    ans: hi - lo,
    wrong: [hi, hi + lo, xs[xs.length - 1] - xs[0], median(xs)],
    why: `Range = largest − smallest = ${hi} − ${lo} = ${hi - lo}.`,
  });
});

export const spreadGen: Generator = gen("spread", (r) => {
  const count = r.int(4, 6);
  const mean = r.int(5, 30);
  const devs = Array.from({ length: count - 1 }, () => r.int(-6, 6));
  const last = -total(devs);
  if (Math.abs(last) > 8) return null;
  devs.push(last);
  const squares = total(devs.map((d) => d * d));
  if (squares === 0) return null;
  const xs = r.shuffle(devs.map((d) => mean + d));
  const variance = squares / count;
  const sd = Math.sqrt(variance);
  const sampleVariance = squares / (count - 1);
  const mad = total(devs.map((d) => Math.abs(d))) / count;
  const askSd = r.next() < 0.5;
  return numItem({
    q: `What is the ${askSd ? "standard deviation" : "variance"} of ${numList(xs)}? (Treat the values as a whole population.)`,
    ans: askSd ? sd : variance,
    wrong: askSd
      ? [variance, Math.sqrt(sampleVariance), mad, 2 * sd]
      : [sd, sampleVariance, mad, squares],
    why: `Mean = ${mean}. Squared deviations add up to ${squares}, so the variance = ${squares} ÷ ${count} = ${num(variance)}${askSd ? ` and the standard deviation = √(${squares} ÷ ${count}) = ${num(sd)}` : ""}.`,
  });
});

const GRADES = [
  ["A", 4],
  ["B", 3],
  ["C", 2],
  ["D", 1],
] as const;

export const gpaGen: Generator = gen("gpa", (r) => {
  const k = r.int(3, 5);
  const rows = Array.from({ length: k }, () => ({
    grade: r.pick(GRADES),
    credits: r.pick([2, 3, 4, 5]),
  }));
  const credits = total(rows.map((x) => x.credits));
  const points = total(rows.map((x) => x.grade[1] * x.credits));
  const gpa = points / credits;
  const plain = total(rows.map((x) => x.grade[1])) / k;
  if (Math.abs(plain - gpa) < 0.005) return null;
  const list = rows.map((x) => `${x.grade[0]} in a ${x.credits}-credit-hour course`).join(", ");
  return numItem({
    q: `A student earns ${list}. With A = 4, B = 3, C = 2 and D = 1 grade points, what is the student's GPA?`,
    ans: gpa,
    format: (x) => fixed(x, 2),
    wrong: [plain, points / k, gpa + 0.25, credits / k],
    why: `GPA = Σ(grade points × credit hours) ÷ Σ credit hours = ${points} ÷ ${credits} = ${fixed(gpa, 2)}.`,
  });
});

export const frequencyMeanGen: Generator = gen("frequency-mean", (r) => {
  const start = r.int(0, 3);
  const values = [start, start + 1, start + 2, start + 3, start + 4];
  const freq = values.map(() => r.int(1, 9));
  const n = total(freq);
  const sum = total(values.map((x, i) => x * freq[i]));
  const mean = sum / n;
  const what = r.pick(["children", "radios", "rooms", "goats"]);
  const rows = values.map((x, i) => `${x} ${what} (${freq[i]} households)`).join(", ");
  return numItem({
    q: `A survey of ${n} households recorded the number of ${what} in each: ${rows}. What is the mean number of ${what} per household?`,
    ans: mean,
    wrong: [
      total(values) / values.length,
      sum / values.length,
      n / values.length,
      median(values.flatMap((x, i) => Array(freq[i]).fill(x))),
    ],
    why: `Mean = Σ(value × frequency) ÷ Σ frequency = ${sum} ÷ ${n} = ${num(mean)}.`,
  });
});

export const iqrGen: Generator = gen("iqr", (r) => {
  const count = r.pick([7, 8, 9, 11]);
  const xs = Array.from({ length: count }, () => r.int(1, 50));
  const s = ascending(xs);
  const half = Math.floor(count / 2);
  const lower = s.slice(0, half);
  const upper = s.slice(count % 2 ? half + 1 : half);
  const q1 = median(lower);
  const q3 = median(upper);
  if (q3 === q1) return null;
  return numItem({
    q: `Find the interquartile range of ${numList(xs)}. (Use the median of the lower half and of the upper half, leaving out the overall median when the number of values is odd.)`,
    ans: q3 - q1,
    wrong: [s[count - 1] - s[0], q3, q1, q3 - median(xs)],
    why: `In order: ${numList(s)}. Q1 = ${num(q1)} and Q3 = ${num(q3)}, so IQR = ${num(q3)} − ${num(q1)} = ${num(q3 - q1)}.`,
  });
});

export const cvGen: Generator = gen("coefficient-of-variation", (r) => {
  const mean = r.int(4, 40) * 5;
  const sd = r.pick([0.05, 0.08, 0.1, 0.12, 0.15, 0.2, 0.25]) * mean;
  const cv = (sd / mean) * 100;
  return numItem({
    q: `A data set has a mean of ${num(mean)} and a standard deviation of ${exact(sd)}. What is its coefficient of variation?`,
    ans: cv,
    format: (x) => `${num(x)}%`,
    wrong: [(mean / sd) * 100, sd / mean, ((sd * sd) / mean) * 100],
    why: `CV = (standard deviation ÷ mean) × 100 = (${exact(sd)} ÷ ${num(mean)}) × 100 = ${num(cv)}%.`,
  });
});

export const shiftGen: Generator = gen("transform-data", (r) => {
  const mean = r.int(10, 60);
  const sd = r.int(2, 9);
  const k = r.int(2, 10);
  const add = r.next() < 0.5;
  const pair = (m: number, s: number) => `Mean ${num(m)}, standard deviation ${num(s)}`;
  return textItem(
    add
      ? `A data set has mean ${mean} and standard deviation ${sd}. If ${k} is added to every value, what are the new mean and standard deviation?`
      : `A data set has mean ${mean} and standard deviation ${sd}. If every value is multiplied by ${k}, what are the new mean and standard deviation?`,
    add ? pair(mean + k, sd) : pair(mean * k, sd * k),
    add
      ? [pair(mean + k, sd + k), pair(mean, sd), pair(mean * k, sd)]
      : [pair(mean * k, sd), pair(mean + k, sd + k), pair(mean * k, sd * k * k)],
    add
      ? `Adding ${k} shifts every value, so the mean rises by ${k}, but the spread does not change: the standard deviation stays ${sd}.`
      : `Multiplying by ${k} scales every value and every distance from the mean, so both the mean and the standard deviation are multiplied by ${k}.`,
  );
});

/* ─────────────── probability ─────────────── */

export const diceGen: Generator = gen("dice", (r) => {
  const type = r.int(0, 3);
  if (type === 0) {
    const s = r.int(2, 12);
    const ways = 6 - Math.abs(s - 7);
    return fracItem({
      q: `Two fair dice are rolled. What is the probability that the sum is ${s}?`,
      ans: [ways, 36],
      wrong: [
        [1, 11],
        [ways, 12],
        [ways + 1, 36],
        [1, s],
      ],
      why: `There are 6 × 6 = 36 equally likely outcomes, and ${ways} of them give a sum of ${s}: P = ${ways}/36 = ${frac(ways, 36)}.`,
    });
  }
  if (type === 1) {
    const s = r.int(7, 11);
    let ways = 0;
    for (let t = s; t <= 12; t++) ways += 6 - Math.abs(t - 7);
    return fracItem({
      q: `Two fair dice are rolled. What is the probability that the sum is at least ${s}?`,
      ans: [ways, 36],
      wrong: [
        [6 - Math.abs(s - 7), 36],
        [36 - ways, 36],
        [13 - s, 11],
      ],
      why: `Count the outcomes with sums ${s} to 12: ${ways} of the 36 outcomes, so P = ${frac(ways, 36)}.`,
    });
  }
  if (type === 2) {
    const events = [
      ["an even number", 3],
      ["a number greater than 4", 2],
      ["a prime number", 3],
      ["a multiple of 3", 2],
      ["a number less than 3", 2],
      ["a 6", 1],
      ["a number that is not 6", 5],
      ["a factor of 6", 4],
    ] as const;
    const [label, count] = r.pick(events);
    return fracItem({
      q: `A fair six-sided die is rolled once. What is the probability of getting ${label}?`,
      ans: [count, 6],
      wrong: [
        [1, count],
        [6 - count, 6],
        [count, 5],
      ],
      why: `${count} of the 6 equally likely faces give ${label}, so P = ${count}/6 = ${frac(count, 6)}.`,
    });
  }
  return fracItem({
    q: "Two fair dice are rolled. What is the probability of rolling a double (both dice showing the same number)?",
    ans: [6, 36],
    wrong: [
      [1, 36],
      [1, 12],
      [2, 6],
    ],
    why: "6 of the 36 equally likely outcomes are doubles (1-1, 2-2, …, 6-6), so P = 6/36 = 1/6.",
  });
});

const CARD_EVENTS: ReadonlyArray<readonly [string, number, string]> = [
  ["a heart", 13, "There are 13 hearts"],
  ["a king", 4, "There are 4 kings"],
  ["a red card", 26, "Half the cards (hearts and diamonds) are red"],
  ["a face card (jack, queen or king)", 12, "There are 3 face cards in each of the 4 suits"],
  ["the ace of spades", 1, "There is only one ace of spades"],
  ["a red king", 2, "There are 2 red kings"],
  ["a black face card", 6, "There are 3 face cards in each of the 2 black suits"],
  ["a card that is not a heart", 39, "52 − 13 = 39 cards are not hearts"],
  ["a queen or a heart", 16, "13 hearts plus the 3 queens that are not hearts make 16"],
  ["a king or a queen", 8, "4 kings plus 4 queens make 8"],
  ["a numbered card from 2 to 10", 36, "Each suit has 9 cards numbered 2 to 10"],
  ["an ace or a club", 16, "13 clubs plus the 3 other aces make 16"],
];

export const cardsGen: Generator = gen("cards", (r) => {
  const [label, count, reason] = r.pick(CARD_EVENTS);
  return fracItem({
    q: `One card is drawn at random from a standard deck of 52 playing cards. What is the probability that it is ${label}?`,
    ans: [count, 52],
    wrong: [
      [count + 1, 52],
      [count - 1, 52],
      [1, count],
      [count, 13],
      [52 - count, 52],
    ],
    why: `${reason}, so P = ${count}/52 = ${frac(count, 52)}.`,
  });
});

export const countingGen: Generator = gen("counting", (r) => {
  const type = r.int(0, 3);
  if (type === 0) {
    const n = r.int(6, 15);
    const k = r.int(2, 4);
    const c = choose(n, k);
    return numItem({
      q: `In how many ways can a committee of ${k} be chosen from ${n} students?`,
      ans: c,
      wrong: [arrange(n, k), n * k, choose(n, k - 1), c * 2],
      why: `Order does not matter, so use combinations: C(${n}, ${k}) = ${n}! ÷ (${k}! × ${n - k}!) = ${num(c)}.`,
    });
  }
  if (type === 1) {
    const n = r.int(5, 12);
    const k = r.pick([2, 3]);
    const p = arrange(n, k);
    const roles =
      k === 2 ? "a chairperson and a secretary" : "a chairperson, a secretary and a treasurer";
    return numItem({
      q: `In how many ways can ${roles} be chosen from ${n} club members if no one holds two posts?`,
      ans: p,
      wrong: [choose(n, k), n ** k, n * k, arrange(n, k + 1)],
      why: `Order matters (each post is different), so use permutations: ${Array.from({ length: k }, (_, i) => n - i).join(" × ")} = ${num(p)}.`,
    });
  }
  if (type === 2) {
    const k = r.int(4, 7);
    return numItem({
      q: `In how many different orders can ${k} different books be arranged on a shelf?`,
      ans: factorial(k),
      wrong: [k * k, k ** k, factorial(k - 1), 2 * k],
      why: `${k}! = ${Array.from({ length: k }, (_, i) => k - i).join(" × ")} = ${num(factorial(k))}.`,
    });
  }
  const shirts = r.int(2, 6);
  const trousers = r.int(2, 5);
  const shoes = r.int(2, 4);
  const ways = shirts * trousers * shoes;
  return numItem({
    q: `A student has ${shirts} shirts, ${trousers} pairs of trousers and ${shoes} pairs of shoes. How many different outfits of one shirt, one pair of trousers and one pair of shoes are possible?`,
    ans: ways,
    wrong: [
      shirts + trousers + shoes,
      shirts * trousers + shoes,
      choose(shirts + trousers + shoes, 3),
    ],
    why: `By the multiplication principle: ${shirts} × ${trousers} × ${shoes} = ${ways}.`,
  });
});

export const probabilityRulesGen: Generator = gen("probability-rules", (r) => {
  const type = r.int(0, 3);
  const tenth = (k: number) => k / 10;
  const show = (x: number) => num(x, 3);
  if (type === 0) {
    const a = r.int(3, 7);
    const b = r.int(2, 6);
    const both = r.int(1, Math.min(a, b) - 1);
    if (a + b - both > 10) return null;
    const pa = tenth(a);
    const pb = tenth(b);
    const pab = tenth(both);
    const ans = pa + pb - pab;
    return numItem({
      q: `For two events, P(A) = ${show(pa)}, P(B) = ${show(pb)} and P(A and B) = ${show(pab)}. What is P(A or B)?`,
      ans,
      format: show,
      wrong: [pa + pb, pa * pb, pa + pb - 2 * pab, pa + pb + pab],
      why: `Addition rule: P(A or B) = P(A) + P(B) − P(A and B) = ${show(pa)} + ${show(pb)} − ${show(pab)} = ${show(ans)}.`,
    });
  }
  if (type === 1) {
    const pa = tenth(r.int(1, 9));
    const pb = tenth(r.int(1, 9));
    const ans = pa * pb;
    return numItem({
      q: `A and B are independent events with P(A) = ${show(pa)} and P(B) = ${show(pb)}. What is P(A and B)?`,
      ans,
      format: show,
      wrong: [pa + pb, (pa + pb) / 2, pa + pb - pa * pb, 1 - ans],
      why: `For independent events, P(A and B) = P(A) × P(B) = ${show(pa)} × ${show(pb)} = ${show(ans)}.`,
    });
  }
  if (type === 2) {
    const p = r.int(1, 99) / 100;
    return numItem({
      q: `The probability that it rains tomorrow is ${show(p)}. What is the probability that it does not rain?`,
      ans: 1 - p,
      format: show,
      wrong: [p, 1 / p, 100 - p * 100, 1 + p],
      why: `P(not A) = 1 − P(A) = 1 − ${show(p)} = ${show(1 - p)}.`,
    });
  }
  const a = r.int(1, 5);
  const b = r.int(1, 4);
  const pa = tenth(a);
  const pb = tenth(b);
  return numItem({
    q: `A and B are mutually exclusive events with P(A) = ${show(pa)} and P(B) = ${show(pb)}. What is P(A or B)?`,
    ans: pa + pb,
    format: show,
    wrong: [pa * pb, pa + pb - pa * pb, Math.abs(pa - pb), 1 - pa - pb],
    why: `Mutually exclusive events cannot happen together, so P(A or B) = P(A) + P(B) = ${show(pa + pb)}.`,
  });
});

export const drawTwoGen: Generator = gen("draw-two", (r) => {
  const red = r.int(2, 8);
  const blue = r.int(2, 8);
  const n = red + blue;
  if (r.next() < 0.6) {
    return fracItem({
      q: `A bag holds ${red} red and ${blue} blue balls. Two balls are drawn at random without replacement. What is the probability that both are red?`,
      ans: [red * (red - 1), n * (n - 1)],
      wrong: [
        [red * red, n * n],
        [red, n],
        [red * (red - 1), n * n],
        [2 * red, n],
      ],
      why: `P(first red) = ${red}/${n}; then P(second red) = ${red - 1}/${n - 1}. Multiply: ${frac(red * (red - 1), n * (n - 1))}.`,
    });
  }
  return fracItem({
    q: `A bag holds ${red} red and ${blue} blue balls. Two balls are drawn at random without replacement. What is the probability of getting one of each colour?`,
    ans: [2 * red * blue, n * (n - 1)],
    wrong: [
      [red * blue, n * (n - 1)],
      [2 * red * blue, n * n],
      [red * blue, n * n],
      [1, 2],
    ],
    why: `Red then blue: ${red}/${n} × ${blue}/${n - 1}; blue then red: ${blue}/${n} × ${red}/${n - 1}. Add: ${frac(2 * red * blue, n * (n - 1))}.`,
  });
});

export const coinsGen: Generator = gen("coins", (r) => {
  const n = r.int(3, 7);
  if (r.next() < 0.3) {
    return fracItem({
      q: `A fair coin is tossed ${n} times. What is the probability of getting at least one head?`,
      ans: [2 ** n - 1, 2 ** n],
      wrong: [
        [1, 2 ** n],
        [1, 2],
        [n, 2 ** n],
        [n - 1, n],
      ],
      why: `P(no heads) = (1/2)${sup(n)} = 1/${2 ** n}, so P(at least one head) = 1 − 1/${2 ** n} = ${frac(2 ** n - 1, 2 ** n)}.`,
    });
  }
  const k = r.int(1, n - 1);
  const ways = choose(n, k);
  return fracItem({
    q: `A fair coin is tossed ${n} times. What is the probability of getting exactly ${k} head${k === 1 ? "" : "s"}?`,
    ans: [ways, 2 ** n],
    wrong: [
      [1, 2 ** n],
      [k, n],
      [ways, 2 ** (n - 1)],
      [k, 2 ** n],
    ],
    why: `There are 2${sup(n)} = ${2 ** n} equally likely sequences, and C(${n}, ${k}) = ${ways} of them have exactly ${k} head${k === 1 ? "" : "s"}: P = ${frac(ways, 2 ** n)}.`,
  });
});

export const expectedValueGen: Generator = gen("expected-value", (r) => {
  if (r.next() < 0.5) {
    const xs = [0, 1, 2, 3];
    const parts = [r.int(1, 4), r.int(1, 4), r.int(1, 4)];
    const rest = 10 - total(parts);
    if (rest < 1) return null;
    const ps = [...parts, rest].map((k) => k / 10);
    const ev = total(xs.map((x, i) => x * ps[i]));
    const table = xs.map((x, i) => `P(X = ${x}) = ${num(ps[i])}`).join(", ");
    return numItem({
      q: `A random variable X has ${table}. What is E(X)?`,
      ans: ev,
      wrong: [total(xs) / xs.length, total(xs.map((x, i) => x * x * ps[i])), 1, 3 * ev],
      why: `E(X) = Σ x·P(x) = ${xs.map((x, i) => `${x} × ${num(ps[i])}`).join(" + ")} = ${num(ev)}.`,
    });
  }
  const cost = r.pick([5, 10, 20]);
  const prize = cost * r.pick([3, 4, 5, 8, 10]);
  const odds = r.pick([4, 5, 8, 10, 20]);
  const gain = prize / odds - cost;
  return numItem({
    q: `A game costs ${cost} birr to play. A player wins a prize of ${prize} birr with probability 1/${odds} and nothing otherwise. What is the expected gain per game?`,
    ans: gain,
    unit: "birr",
    wrong: [prize / odds, prize - cost, (prize - cost) / odds, -cost],
    why: `Expected winnings = ${prize} × 1/${odds} = ${num(prize / odds)} birr. Subtract the ${cost} birr cost: ${num(gain)} birr per game.`,
  });
});

export const conditionalGen: Generator = gen("conditional", (r) => {
  const n = r.int(4, 12) * 10;
  const a = r.int(Math.round(n * 0.3), Math.round(n * 0.7));
  const b = r.int(Math.round(n * 0.3), Math.round(n * 0.7));
  const lo = Math.max(1, a + b - n);
  const hi = Math.min(a, b) - 1;
  if (lo > hi) return null;
  const both = r.int(lo, hi);
  const subjects = r.pick([
    ["passed mathematics", "passed physics"],
    ["own a smartphone", "use mobile banking"],
    ["play football", "play basketball"],
    ["read newspapers", "listen to the radio"],
  ] as const);
  return fracItem({
    q: `Of ${n} students, ${a} ${subjects[0]}, ${b} ${subjects[1]}, and ${both} did both. A student who ${subjects[0]} is chosen at random. What is the probability that this student also ${subjects[1]}?`,
    ans: [both, a],
    wrong: [
      [both, n],
      [b, n],
      [both, b],
      [a, n],
    ],
    why: `Only the ${a} students who ${subjects[0]} count, and ${both} of them also ${subjects[1]}: P = ${both}/${a} = ${frac(both, a)}.`,
  });
});

export const zScoreGen: Generator = gen("z-score", (r) => {
  const mu = r.int(40, 80);
  const sigma = r.pick([4, 5, 8, 10, 12]);
  const z = r.pick([-2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2, 2.5]);
  const x = mu + z * sigma;
  return numItem({
    q: `Exam scores have a mean of ${mu} and a standard deviation of ${sigma}. What is the z-score of a score of ${num(x)}?`,
    ans: z,
    wrong: [x / sigma, -z, (x - mu) / (sigma * sigma), z * 2],
    why: `z = (x − μ) ÷ σ = (${num(x)} − ${mu}) ÷ ${sigma} = ${num(z)}.`,
  });
});

export const STATS_GENS: readonly Generator[] = [
  meanGen,
  medianGen,
  modeGen,
  rangeGen,
  spreadGen,
  gpaGen,
  frequencyMeanGen,
  iqrGen,
  cvGen,
  shiftGen,
];

export const PROBABILITY_GENS: readonly Generator[] = [
  diceGen,
  cardsGen,
  countingGen,
  probabilityRulesGen,
  drawTwoGen,
  coinsGen,
  expectedValueGen,
  conditionalGen,
];
