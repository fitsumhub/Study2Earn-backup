/** Physical Fitness — key terms per chapter, plus fitness, heart-rate and nutrition calculations. */

import { cap, fixed, num, sup } from "../format";
import { gen, groupGen, numItem, pairGen, textItem } from "../helpers";
import type { CourseSpec, FactRow, Generator } from "../types";

const n = (x: number) => num(x);
const one = (x: number) => fixed(x, 1);

/* ───────────────────────── ch-1 Health & Wellness Foundations ───────────────────────── */

const healthFacts: FactRow[] = [
  [
    "health",
    "a state of complete physical, mental and social well-being, not merely the absence of disease or infirmity",
    undefined,
    "core",
  ],
  [
    "wellness",
    "actively making choices and building habits that lead to a healthy and fulfilling life",
    undefined,
    "core",
  ],
  [
    "physical activity",
    "any body movement produced by skeletal muscles that uses energy",
    "Walking to the market or carrying water.",
    "activity",
  ],
  [
    "exercise",
    "planned, structured and repeated physical activity done to improve or keep up fitness",
    "Jogging for 30 minutes three times a week to build endurance.",
    "activity",
  ],
  [
    "physical fitness",
    "the ability to carry out daily tasks with energy and alertness, with enough left for leisure and emergencies",
    undefined,
    "activity",
  ],
  [
    "a sedentary lifestyle",
    "a way of life with a lot of sitting and very little physical activity",
    undefined,
    "risk",
  ],
  [
    "hypokinetic diseases",
    "health problems caused or made worse by too little physical activity, such as heart disease and type 2 diabetes",
    undefined,
    "risk",
  ],
  [
    "non-communicable diseases",
    "diseases that do not spread from person to person, such as heart disease, cancer and diabetes",
    undefined,
    "risk",
  ],
  [
    "a modifiable risk factor",
    "a risk factor that a person can change, such as smoking or physical inactivity",
    undefined,
    "risk",
  ],
  [
    "a non-modifiable risk factor",
    "a risk factor that cannot be changed, such as age or family history",
    undefined,
    "risk",
  ],
  [
    "cardiorespiratory endurance",
    "the ability of the heart, lungs and blood vessels to supply oxygen to working muscles during sustained activity",
    undefined,
    "health component",
  ],
  [
    "muscular strength",
    "the greatest force a muscle or muscle group can produce in one effort",
    undefined,
    "health component",
  ],
  [
    "muscular endurance",
    "the ability of a muscle to keep working repeatedly without tiring",
    undefined,
    "health component",
  ],
  ["flexibility", "the range of movement possible at a joint", undefined, "health component"],
  [
    "body composition",
    "the proportion of fat mass to lean mass, such as muscle and bone, in the body",
    undefined,
    "health component",
  ],
  [
    "agility",
    "the ability to change direction quickly while keeping control",
    undefined,
    "skill component",
  ],
  [
    "balance",
    "the ability to keep the body stable, whether still or moving",
    undefined,
    "skill component",
  ],
  [
    "coordination",
    "the ability to use different body parts together smoothly and accurately",
    undefined,
    "skill component",
  ],
  [
    "power",
    "the ability to apply strength quickly, combining strength and speed",
    undefined,
    "skill component",
  ],
  [
    "reaction time",
    "the time between a signal and the start of a response",
    undefined,
    "skill component",
  ],
  ["speed", "the ability to move the body, or a part of it, quickly", undefined, "skill component"],
  [
    "the FITT principle",
    "planning exercise by its frequency, intensity, time and type",
    undefined,
    "measure",
  ],
  [
    "body mass index (BMI)",
    "body weight in kilograms divided by the square of height in metres",
    undefined,
    "measure",
  ],
  ["stress", "the body's and mind's reaction to demands or threats", undefined, "measure"],
  [
    "emotional wellness",
    "understanding your feelings and coping well with stress",
    undefined,
    "dimension",
  ],
  [
    "social wellness",
    "building healthy, supportive relationships with other people",
    undefined,
    "dimension",
  ],
  [
    "intellectual wellness",
    "keeping the mind active through learning, reading and problem-solving",
    undefined,
    "dimension",
  ],
  [
    "spiritual wellness",
    "having a sense of meaning, purpose and values in life",
    undefined,
    "dimension",
  ],
  [
    "occupational wellness",
    "finding satisfaction and balance in your work or studies",
    undefined,
    "dimension",
  ],
  [
    "environmental wellness",
    "living in, and caring for, safe and healthy surroundings",
    undefined,
    "dimension",
  ],
];

function bmiCategory(bmi: number): string {
  if (bmi < 18.5) return "Underweight";
  if (bmi < 25) return "Normal (healthy) weight";
  if (bmi < 30) return "Overweight";
  return "Obese";
}

const BMI_CATEGORIES = ["Underweight", "Normal (healthy) weight", "Overweight", "Obese"];

const healthGens: Generator[] = [
  gen("bmi", (r) => {
    const cm = r.int(150, 195);
    const h = cm / 100;
    const kg = Math.round((r.int(165, 360) / 10) * h * h);
    const bmi = kg / (h * h);
    const type = r.int(0, 2);
    if (type === 0) {
      return numItem({
        q: `A student weighs ${kg} kg and is ${fixed(h, 2)} m tall. What is their body mass index (BMI), to one decimal place?`,
        ans: bmi,
        format: one,
        wrong: [kg / h, kg * h * h, kg / (2 * h), kg / h / 2],
        why: `BMI = weight ÷ height² = ${kg} ÷ ${fixed(h, 2)}² = ${kg} ÷ ${fixed(h * h, 4)} = ${one(bmi)}.`,
      });
    }
    if (type === 1) {
      // Values within 0.15 of a boundary depend on rounding, so they are skipped.
      if ([18.5, 25, 30].some((b) => Math.abs(bmi - b) < 0.15)) return null;
      const category = bmiCategory(bmi);
      return textItem(
        `A student weighs ${kg} kg and is ${fixed(h, 2)} m tall. Using the WHO adult categories, which BMI category are they in?`,
        category,
        BMI_CATEGORIES.filter((c) => c !== category),
        `BMI = ${kg} ÷ ${fixed(h, 2)}² = ${one(bmi)}. WHO adult categories: below 18.5 underweight, 18.5–24.9 normal, 25–29.9 overweight, 30 or more obese.`,
      );
    }
    const low = r.next() < 0.5;
    const limit = low ? 18.5 : 25;
    const weight = limit * h * h;
    return numItem({
      q: low
        ? `What is the lowest weight in the normal BMI range (BMI 18.5) for a person ${fixed(h, 2)} m tall, to one decimal place?`
        : `At what weight does a person ${fixed(h, 2)} m tall reach a BMI of 25, the start of the overweight range? Give it to one decimal place.`,
      ans: weight,
      format: (x) => `${one(x)} kg`,
      wrong: [limit * h, (low ? 25 : 18.5) * h * h, limit / (h * h), weight + 10],
      why: `Weight = BMI × height² = ${limit} × ${fixed(h, 2)}² = ${limit} × ${fixed(h * h, 4)} = ${one(weight)} kg.`,
    });
  }),
  gen("weekly-activity", (r) => {
    const moderateDays = r.int(1, 6);
    const moderateMins = r.pick([10, 15, 20, 25, 30, 40]);
    const vigorousDays = r.int(0, 3);
    const vigorousMins = r.pick([15, 20, 30, 40, 45, 60]);
    const equivalent = moderateDays * moderateMins + 2 * vigorousDays * vigorousMins;
    const plan = `A student walks briskly for ${moderateMins} minutes on ${moderateDays} day${moderateDays === 1 ? "" : "s"} a week${vigorousDays ? ` and plays football (vigorous activity) for ${vigorousMins} minutes on ${vigorousDays} day${vigorousDays === 1 ? "" : "s"}` : ""}.`;
    if (r.next() < 0.5) {
      return numItem({
        q: `${plan} Counting each minute of vigorous activity as 2 minutes of moderate activity, how many moderate-equivalent minutes is that per week?`,
        ans: equivalent,
        unit: "minutes",
        wrong: [
          moderateDays * moderateMins + vigorousDays * vigorousMins,
          moderateMins + 2 * vigorousMins,
          moderateDays * moderateMins,
          equivalent + 2 * vigorousMins,
        ],
        why: `Moderate: ${moderateDays} × ${moderateMins} = ${moderateDays * moderateMins} minutes. Vigorous: ${vigorousDays} × ${vigorousMins} × 2 = ${2 * vigorousDays * vigorousMins} minutes. Total: ${equivalent} minutes.`,
      });
    }
    if (Math.abs(equivalent - 150) < 1) return null;
    const meets = equivalent >= 150;
    return textItem(
      `${plan} The WHO recommends at least 150 minutes of moderate activity a week for adults, with 1 minute of vigorous activity counting as 2 minutes of moderate. Does this student meet it?`,
      meets
        ? `Yes: ${equivalent} moderate-equivalent minutes`
        : `No: only ${equivalent} moderate-equivalent minutes`,
      meets
        ? [
            `No: only ${moderateDays * moderateMins + vigorousDays * vigorousMins} moderate-equivalent minutes`,
            `No: only ${moderateDays * moderateMins} moderate-equivalent minutes`,
            `Yes: ${equivalent * 2} moderate-equivalent minutes`,
          ]
        : [
            `Yes: ${equivalent + 150} moderate-equivalent minutes`,
            `Yes: ${equivalent * 2} moderate-equivalent minutes`,
            `No: only ${Math.max(0, equivalent - moderateMins)} moderate-equivalent minutes`,
          ],
      `Moderate ${moderateDays} × ${moderateMins} = ${moderateDays * moderateMins}, vigorous ${vigorousDays} × ${vigorousMins} × 2 = ${2 * vigorousDays * vigorousMins}, total ${equivalent} minutes, which is ${meets ? "at least" : "less than"} 150.`,
    );
  }),
  groupGen(
    "fitness-components",
    {
      "a health-related fitness component": [
        "cardiorespiratory endurance",
        "muscular strength",
        "muscular endurance",
        "flexibility",
        "body composition",
      ],
      "a skill-related fitness component": [
        "agility",
        "balance",
        "coordination",
        "power",
        "reaction time",
        "speed",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      askNot: (label) => `Which of the following is NOT ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "fitness-tests",
    [
      ["the sit-and-reach test", "flexibility"],
      ["the 12-minute Cooper run", "cardiorespiratory endurance"],
      ["counting the most push-ups done without stopping", "muscular endurance"],
      ["a one-repetition maximum bench press", "muscular strength"],
      ["skinfold measurements", "body composition"],
      ["the Illinois agility run", "agility"],
      ["the vertical jump", "power"],
      ["the stork stand", "balance"],
      ["the ruler drop test", "reaction time"],
      ["a 30 m sprint", "speed"],
      ["the alternate-hand wall toss", "coordination"],
    ],
    {
      ask: (test) => `Which fitness component does ${test} measure?`,
      askReverse: (component) => `Which test measures ${component}?`,
      explain: (test, component) => `${cap(test)} measures ${component}.`,
      capitalize: true,
    },
  ),
  groupGen(
    "wellness-dimensions",
    {
      "physical wellness": [
        "sleeping seven to nine hours a night",
        "walking to class instead of taking a taxi",
      ],
      "emotional wellness": [
        "talking to a counsellor about exam stress",
        "keeping a journal of your feelings",
      ],
      "social wellness": [
        "spending time with supportive friends",
        "joining a community volunteer group",
      ],
      "intellectual wellness": ["reading widely outside your course", "learning a new language"],
      "spiritual wellness": [
        "reflecting on your values and purpose in life",
        "taking part in prayer or meditation",
      ],
      "environmental wellness": [
        "keeping your living space clean and safe",
        "planting trees in your neighbourhood",
      ],
      "occupational wellness": [
        "choosing a career that fits your interests",
        "balancing study with a part-time job",
      ],
    },
    {
      ask: (label) => `Which habit most directly supports ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "risk-factors",
    {
      "a modifiable risk factor": [
        "smoking",
        "physical inactivity",
        "an unhealthy diet",
        "harmful use of alcohol",
        "being overweight",
      ],
      "a non-modifiable risk factor": [
        "age",
        "sex",
        "family history of heart disease",
        "genetic inheritance",
      ],
    },
    {
      ask: (label) => `For heart disease, which of the following is ${label}?`,
      askNot: (label) => `For heart disease, which of the following is NOT ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-2 Cardiovascular Fitness ───────────────────────── */

const cardioFacts: FactRow[] = [
  [
    "aerobic exercise",
    "steady, rhythmic exercise during which the body can supply enough oxygen to the working muscles",
    "Jogging for 30 minutes.",
    "energy",
  ],
  [
    "anaerobic exercise",
    "short, intense exercise during which energy is used faster than oxygen can be supplied",
    "A 100 m sprint.",
    "energy",
  ],
  [
    "VO₂ max",
    "the maximum rate at which the body can take in and use oxygen during intense exercise",
    undefined,
    "measure",
  ],
  [
    "resting heart rate",
    "the number of heartbeats per minute when the body is fully at rest",
    undefined,
    "measure",
  ],
  [
    "maximum heart rate",
    "the highest number of beats per minute the heart can reach during an all-out effort",
    undefined,
    "measure",
  ],
  [
    "a target heart rate zone",
    "the range of heart rates at which exercise gives the intended training effect",
    undefined,
    "measure",
  ],
  [
    "heart rate reserve",
    "the difference between maximum heart rate and resting heart rate",
    undefined,
    "measure",
  ],
  [
    "the talk test",
    "a simple check of intensity: during moderate exercise you can talk but not sing",
    undefined,
    "measure",
  ],
  [
    "the Borg scale",
    "a rating of perceived exertion running from 6 (no exertion at all) to 20 (maximal exertion)",
    undefined,
    "measure",
  ],
  ["stroke volume", "the volume of blood the heart pumps with each beat", undefined, "heart"],
  [
    "cardiac output",
    "the volume of blood the heart pumps per minute: heart rate multiplied by stroke volume",
    undefined,
    "heart",
  ],
  [
    "blood pressure",
    "the force of blood pushing against the walls of the arteries",
    undefined,
    "heart",
  ],
  [
    "systolic pressure",
    "the pressure in the arteries while the heart contracts: the higher number in a reading",
    undefined,
    "heart",
  ],
  [
    "diastolic pressure",
    "the pressure in the arteries while the heart relaxes between beats: the lower number in a reading",
    undefined,
    "heart",
  ],
  ["hypertension", "blood pressure that stays higher than normal over time", undefined, "heart"],
  [
    "continuous training",
    "exercising at a steady, moderate pace for a long time without rest",
    "A 40-minute steady run.",
    "method",
  ],
  [
    "interval training",
    "alternating periods of hard work with periods of rest or easy work",
    "Eight 200 m fast runs, each followed by a 200 m walk.",
    "method",
  ],
  [
    "fartlek training",
    "'speed play': a Swedish method that mixes fast and slow running over varied ground",
    undefined,
    "method",
  ],
  [
    "circuit training",
    "moving through a series of exercise stations with little rest between them",
    undefined,
    "method",
  ],
  [
    "the Cooper test",
    "a fitness test in which you run as far as possible in 12 minutes",
    undefined,
    "test",
  ],
  [
    "the multistage fitness test",
    "a test of running 20 m shuttles in time with beeps that get faster at each level",
    undefined,
    "test",
  ],
  [
    "Abebe Bikila",
    "the Ethiopian runner who won the Olympic marathon in 1960, running barefoot in Rome, and won it again in 1964",
    undefined,
    "person",
  ],
  [
    "Derartu Tulu",
    "the Ethiopian runner who won the 10,000 m at the 1992 Olympics, the first black African woman to win an Olympic gold medal",
    undefined,
    "person",
  ],
  [
    "Haile Gebrselassie",
    "the Ethiopian runner who won the Olympic 10,000 m in both 1996 and 2000",
    undefined,
    "person",
  ],
  [
    "Tirunesh Dibaba",
    "the Ethiopian woman who won both the 5,000 m and the 10,000 m at the 2008 Olympics",
    undefined,
    "person",
  ],
  [
    "Miruts Yifter",
    "the Ethiopian runner who won both the 5,000 m and the 10,000 m at the 1980 Olympics",
    undefined,
    "person",
  ],
];

/** Pace text such as "5 min 20 s per km". */
function pace(secondsPerKm: number): string {
  const s = Math.round(secondsPerKm);
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest === 0 ? `${m} min per km` : `${m} min ${rest} s per km`;
}

const cardioGens: Generator[] = [
  gen("max-heart-rate", (r) => {
    const age = r.int(14, 65);
    const max = 220 - age;
    const pct = r.pick([50, 60, 65, 70, 75, 80, 85, 90]);
    if (r.next() < 0.4) {
      return numItem({
        q: `Using the formula 220 − age, estimate the maximum heart rate of a ${age}-year-old.`,
        ans: max,
        unit: "beats per minute",
        wrong: [220 + age, 200 - age, 220 - 2 * age, max - 10],
        why: `Maximum heart rate ≈ 220 − ${age} = ${max} beats per minute.`,
      });
    }
    const exact = (max * pct) / 100;
    // Halves would make "nearest whole number" depend on the rounding rule, so they are skipped.
    if (Math.abs(exact - Math.floor(exact) - 0.5) < 1e-9) return null;
    const target = Math.round(exact);
    const whole = Number.isInteger(exact);
    return numItem({
      q: `Using 220 − age for maximum heart rate, what is ${pct}% of the maximum heart rate of a ${age}-year-old${whole ? "" : ", to the nearest whole number"}?`,
      ans: target,
      unit: "beats per minute",
      wrong: [
        max,
        Math.round((220 * pct) / 100) - age,
        Math.round(((220 + age) * pct) / 100),
        max - pct,
      ],
      why: `Maximum = 220 − ${age} = ${max}. ${pct}% of ${max} = ${num(exact, 5)}${whole ? "" : `, about ${target}`} beats per minute.`,
    });
  }),
  gen("karvonen", (r) => {
    const age = r.int(16, 50);
    const rest = r.int(50, 80);
    const pct = r.pick([50, 60, 70, 80]);
    const max = 220 - age;
    const reserve = max - rest;
    const exact = (reserve * pct) / 100 + rest;
    if (Math.abs(exact - Math.floor(exact) - 0.5) < 1e-9) return null;
    const target = Math.round(exact);
    const whole = Number.isInteger(exact);
    return numItem({
      q: `A ${age}-year-old has a resting heart rate of ${rest} beats per minute. Using the Karvonen formula (target = (max − rest) × intensity + rest, with max = 220 − age), what is the target heart rate at ${pct}% intensity${whole ? "" : ", to the nearest whole number"}?`,
      ans: target,
      unit: "beats per minute",
      wrong: [
        Math.round((max * pct) / 100),
        Math.round((reserve * pct) / 100),
        Math.round((max * pct) / 100) + rest,
        target + 10,
      ],
      why: `Max = 220 − ${age} = ${max}. Reserve = ${max} − ${rest} = ${reserve}. ${pct}% of ${reserve} = ${num((reserve * pct) / 100, 5)}, plus ${rest} = ${num(exact, 5)}${whole ? "" : `, about ${target}`} beats per minute.`,
    });
  }),
  gen("pulse", (r) => {
    const [seconds, factor] = r.pick([
      [10, 6],
      [15, 4],
      [20, 3],
      [30, 2],
    ] as const);
    const beats = r.int(10, 50);
    const bpm = beats * factor;
    if (bpm < 45 || bpm > 200) return null;
    return numItem({
      q: `You count ${beats} beats of your pulse in ${seconds} seconds. What is your heart rate in beats per minute?`,
      ans: bpm,
      unit: "beats per minute",
      wrong: [beats * seconds, beats + 60, (beats * factor) / 2, beats * (factor + 2)],
      why: `A minute is ${factor} lots of ${seconds} seconds, so ${beats} × ${factor} = ${bpm} beats per minute.`,
    });
  }),
  gen("cardiac-output", (r) => {
    const hr = r.int(55, 190);
    const sv = r.int(50, 130);
    const litres = (hr * sv) / 1000;
    return numItem({
      q: `An athlete's heart beats ${hr} times a minute with a stroke volume of ${sv} ml. What is the cardiac output in litres per minute?`,
      ans: litres,
      unit: "litres per minute",
      sig: 4,
      wrong: [hr * sv, (hr + sv) / 10, litres * 10, sv / hr],
      why: `Cardiac output = heart rate × stroke volume = ${hr} × ${sv} ml = ${n(hr * sv)} ml = ${num(litres, 4)} litres per minute.`,
    });
  }),
  gen("pace", (r) => {
    const km = r.pick([3, 4, 5, 8, 10, 21.1, 42.2]);
    const secPerKm = r.int(170, 420);
    const total = Math.round(km * secPerKm);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    const time = secs ? `${mins} minutes ${secs} seconds` : `${mins} minutes`;
    const exactPace = total / km;
    if (r.next() < 0.5) {
      const speed = (km * 3600) / total;
      return numItem({
        q: `A runner covers ${num(km)} km in ${time}. What is the average speed in km per hour, to one decimal place?`,
        ans: speed,
        format: (x) => `${one(x)} km/h`,
        wrong: [km / (total / 60), (km * 60) / mins, speed * 2, total / 60 / km],
        why: `${time} = ${num(total)} seconds, and an hour is 3600 seconds. Speed = ${num(km)} × 3600 ÷ ${num(total)} = ${one(speed)} km/h.`,
      });
    }
    // Common slip: reading 5.33 minutes as "5 min 33 s".
    const decimalMinutes = total / 60 / km;
    const whole = Math.floor(decimalMinutes);
    const misread = Math.round((decimalMinutes - whole) * 100);
    return textItem(
      `A runner covers ${num(km)} km in ${time}. What is the average pace?`,
      pace(exactPace),
      [
        misread < 60 ? pace(whole * 60 + misread) : pace(exactPace + 40),
        pace(exactPace + 20),
        pace(exactPace - 20),
        pace(exactPace + 60),
      ],
      `Pace = time ÷ distance = ${n(total)} s ÷ ${num(km)} km = ${num(exactPace, 4)} s per km, which is ${pace(exactPace)}.`,
    );
  }),
  gen("cooper", (r) => {
    const distance = r.int(16, 36) * 100;
    const vo2 = (distance - 504.9) / 44.73;
    return numItem({
      q: `In the Cooper test a student runs ${n(distance)} m in 12 minutes. Using VO₂ max = (distance in metres − 504.9) ÷ 44.73, estimate their VO₂ max in ml/kg/min, to one decimal place.`,
      ans: vo2,
      format: one,
      wrong: [distance / 44.73, (distance + 504.9) / 44.73, (distance - 504.9) / 4.473, vo2 + 5],
      why: `(${n(distance)} − 504.9) ÷ 44.73 = ${num(distance - 504.9, 5)} ÷ 44.73 = ${one(vo2)} ml/kg/min.`,
    });
  }),
  groupGen(
    "energy-systems",
    {
      "mainly aerobic": [
        "a 10,000 m race",
        "a marathon",
        "an hour of steady cycling",
        "a 30-minute swim at an easy pace",
      ],
      "mainly anaerobic": [
        "a 100 m sprint",
        "a single heavy lift in weightlifting",
        "a 200 m sprint",
        "a high jump",
      ],
    },
    {
      ask: (label) => `Which of these activities is ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "training-methods",
    [
      ["a steady 40-minute run at the same moderate pace", "continuous training"],
      ["eight fast 200 m runs, each followed by a slow 200 m walk", "interval training"],
      [
        "a run that mixes sprints, jogging and hill climbs as the runner feels like it",
        "fartlek training",
      ],
      ["ten exercise stations, 45 seconds at each, moving on with little rest", "circuit training"],
    ],
    {
      ask: (session) => `Which training method is this: ${session}?`,
      explain: (session, method) => `${cap(session)}: ${method}.`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-3 Strength & Flexibility ───────────────────────── */

const strengthFacts: FactRow[] = [
  [
    "muscular power",
    "the ability to exert force quickly, as in a jump or a throw",
    undefined,
    "quality",
  ],
  [
    "hypertrophy",
    "an increase in the size of muscle fibres in response to training",
    undefined,
    "quality",
  ],
  [
    "atrophy",
    "the wasting or shrinking of muscle, for example from lack of use",
    undefined,
    "quality",
  ],
  [
    "delayed onset muscle soreness (DOMS)",
    "muscle pain and stiffness that appears a day or two after hard or unfamiliar exercise",
    undefined,
    "quality",
  ],
  ["a repetition", "one complete movement of an exercise", undefined, "term"],
  ["a set", "a group of repetitions done without stopping", undefined, "term"],
  [
    "a one-repetition maximum (1RM)",
    "the heaviest weight a person can lift once with correct form",
    undefined,
    "term",
  ],
  ["range of motion", "how far a joint can move in each direction", undefined, "term"],
  [
    "progressive overload",
    "gradually increasing the demands on the body so that it keeps adapting",
    "Adding a little weight or a few repetitions each week.",
    "principle",
  ],
  [
    "specificity",
    "the principle that the body adapts to the particular kind of training it does",
    "A sprinter training mostly with short, fast runs.",
    "principle",
  ],
  [
    "reversibility",
    "the principle that fitness gains are gradually lost when training stops",
    undefined,
    "principle",
  ],
  [
    "individuality",
    "the principle that people respond differently to the same training",
    undefined,
    "principle",
  ],
  [
    "recovery",
    "rest between training sessions that lets the body repair itself and adapt",
    undefined,
    "principle",
  ],
  [
    "an isometric contraction",
    "a muscle contraction that produces force without the muscle changing length",
    "Holding a plank.",
    "contraction",
  ],
  [
    "a concentric contraction",
    "a muscle contraction in which the muscle shortens while producing force",
    "Lifting the weight in a biceps curl.",
    "contraction",
  ],
  [
    "an eccentric contraction",
    "a muscle contraction in which the muscle lengthens while producing force",
    "Lowering the weight slowly in a biceps curl.",
    "contraction",
  ],
  [
    "an isokinetic contraction",
    "a contraction at a constant speed through the whole movement, usually on a special machine",
    undefined,
    "contraction",
  ],
  ["an agonist", "the muscle mainly responsible for a movement", undefined, "pair"],
  [
    "an antagonist",
    "the muscle that relaxes and lengthens to allow a movement, opposing the agonist",
    undefined,
    "pair",
  ],
  [
    "static stretching",
    "holding a stretch in a still position, often for 15 to 30 seconds",
    undefined,
    "stretch",
  ],
  [
    "dynamic stretching",
    "moving parts of the body through their range of motion in a controlled way",
    "Leg swings and arm circles before a match.",
    "stretch",
  ],
  [
    "ballistic stretching",
    "bouncing movements that push a muscle beyond its normal range",
    undefined,
    "stretch",
  ],
  [
    "PNF stretching",
    "stretching that combines a passive stretch with contracting the target muscle, usually with a partner",
    undefined,
    "stretch",
  ],
  ["a ligament", "tough tissue that connects bone to bone at a joint", undefined, "tissue"],
  ["a tendon", "tough tissue that connects muscle to bone", undefined, "tissue"],
  [
    "cartilage",
    "smooth, firm tissue that cushions the ends of bones in a joint",
    undefined,
    "tissue",
  ],
];

const strengthGens: Generator[] = [
  gen("one-rep-max", (r) => {
    const weight = r.int(8, 48) * 2.5;
    const reps = r.int(2, 12);
    const oneRm = weight * (1 + reps / 30);
    return numItem({
      q: `An athlete lifts ${one(weight)} kg for ${reps} repetitions. Using the Epley formula, 1RM = weight × (1 + reps ÷ 30), estimate their one-repetition maximum to one decimal place.`,
      ans: oneRm,
      format: (x) => `${one(x)} kg`,
      wrong: [
        weight * reps,
        weight + reps / 30,
        weight * (1 + 30 / reps),
        weight * (1 + reps / 10),
      ],
      why: `${one(weight)} × (1 + ${reps} ÷ 30) = ${one(weight)} × ${num(1 + reps / 30, 4)} = ${one(oneRm)} kg.`,
    });
  }),
  gen("training-load", (r) => {
    const max = r.int(8, 40) * 5;
    const pct = r.pick([50, 60, 65, 70, 75, 80, 85, 90]);
    const load = (max * pct) / 100;
    if (r.next() < 0.5) {
      return numItem({
        q: `A student's one-repetition maximum squat is ${max} kg. What load is ${pct}% of it?`,
        ans: load,
        unit: "kg",
        sig: 4,
        wrong: [max - pct, max * pct, (max * (100 - pct)) / 100, load + 10],
        why: `${pct}% of ${max} kg = ${max} × ${pct} ÷ 100 = ${num(load, 4)} kg.`,
      });
    }
    const sets = r.int(2, 5);
    const reps = r.int(5, 15);
    const kg = r.int(4, 24) * 5;
    return numItem({
      q: `A workout has ${sets} sets of ${reps} repetitions with ${kg} kg. What is the total volume load (sets × repetitions × load)?`,
      ans: sets * reps * kg,
      unit: "kg",
      wrong: [sets * reps, reps * kg, sets * kg, (sets + reps) * kg],
      why: `${sets} × ${reps} × ${kg} = ${n(sets * reps * kg)} kg.`,
    });
  }),
  pairGen(
    "muscles",
    [
      ["a biceps curl", "the biceps"],
      ["a triceps dip", "the triceps"],
      ["a squat", "the quadriceps and gluteal muscles"],
      ["a hamstring curl", "the hamstrings"],
      ["a calf raise", "the calf muscles (gastrocnemius)"],
      ["a bench press", "the chest (pectoral) muscles"],
      ["a pull-up", "the back (latissimus dorsi) muscles"],
      ["a shoulder press", "the shoulder (deltoid) muscles"],
      ["a sit-up", "the abdominal muscles"],
    ],
    {
      ask: (exercise) => `Which muscles does ${exercise} mainly work?`,
      askReverse: (muscle) => `Which exercise mainly works ${muscle}?`,
      explain: (exercise, muscle) => `${cap(exercise)} mainly works ${muscle}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "rep-ranges",
    [
      ["muscular strength", "heavy loads for about 1 to 6 repetitions per set"],
      ["muscle size (hypertrophy)", "moderate loads for about 6 to 12 repetitions per set"],
      ["muscular endurance", "light loads for 12 or more repetitions per set"],
      ["power", "fast, explosive lifts or jumps with few repetitions"],
    ],
    {
      ask: (goal) => `Which kind of training is usually recommended to build ${goal}?`,
      askReverse: (plan) => `Training with ${plan} mainly builds what?`,
      explain: (goal, plan) => `${cap(goal)} is usually built with ${plan}.`,
      capitalize: true,
    },
  ),
  groupGen(
    "contractions",
    {
      "an isometric contraction": [
        "holding a plank",
        "pushing against a wall that does not move",
        "holding a heavy bag still with a bent arm",
      ],
      "a concentric contraction": [
        "the biceps lifting the weight in a curl",
        "the quadriceps straightening the knee as you stand up from a squat",
        "the chest muscles pushing the bar up in a bench press",
      ],
      "an eccentric contraction": [
        "the biceps lowering the weight slowly in a curl",
        "the quadriceps controlling the knee as you sit down into a squat",
        "the thigh muscles braking your body as you walk downhill",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
  groupGen(
    "training-principles",
    {
      "progressive overload": [
        "adding 2.5 kg to the bar each week",
        "running a little further every few weeks",
      ],
      specificity: [
        "a swimmer doing most training in the pool",
        "a sprinter training with short, fast runs",
      ],
      reversibility: [
        "losing fitness after two months off training",
        "muscles shrinking after a leg is kept in a cast",
      ],
      recovery: [
        "taking a rest day after a hard session",
        "sleeping well so that muscles can repair",
      ],
    },
    {
      ask: (label) => `Which example shows the principle of ${label}?`,
      explain: (item, label) => `${item}: ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-4 Nutrition & Hydration ───────────────────────── */

const nutritionFacts: FactRow[] = [
  ["nutrition", "taking in and using food for growth, energy and health", undefined, "core"],
  [
    "a nutrient",
    "a substance in food that the body needs for energy, growth or repair",
    undefined,
    "core",
  ],
  [
    "macronutrients",
    "nutrients needed in large amounts: carbohydrates, proteins and fats",
    undefined,
    "group",
  ],
  [
    "micronutrients",
    "nutrients needed in small amounts: vitamins and minerals",
    undefined,
    "group",
  ],
  [
    "carbohydrates",
    "the body's main source of energy, found in grains, root crops and sugars",
    "Injera, bread and kocho.",
    "macro",
  ],
  [
    "proteins",
    "nutrients made of amino acids that build and repair body tissues",
    "Eggs, fish and meat.",
    "macro",
  ],
  [
    "fats",
    "a concentrated store of energy that also helps the body absorb vitamins A, D, E and K",
    "Butter and cooking oil.",
    "macro",
  ],
  [
    "dietary fibre",
    "the part of plant foods that the body cannot digest, which keeps digestion healthy",
    undefined,
    "macro",
  ],
  [
    "vitamins",
    "organic substances needed in small amounts to keep body processes working",
    undefined,
    "micro",
  ],
  [
    "minerals",
    "inorganic elements, such as calcium and iron, needed for body structures and processes",
    undefined,
    "micro",
  ],
  [
    "water",
    "the nutrient that makes up more than half of body mass and helps control body temperature",
    undefined,
    "micro",
  ],
  [
    "a kilocalorie",
    "the unit of food energy: the energy needed to warm 1 kg of water by 1 °C",
    undefined,
    "energy",
  ],
  [
    "energy balance",
    "the balance between the energy taken in from food and the energy the body uses",
    undefined,
    "energy",
  ],
  [
    "basal metabolic rate (BMR)",
    "the energy the body uses at complete rest just to stay alive",
    undefined,
    "energy",
  ],
  [
    "the glycaemic index",
    "a ranking of carbohydrate foods by how quickly they raise blood sugar",
    undefined,
    "energy",
  ],
  [
    "essential amino acids",
    "amino acids that the body cannot make, so they must come from food",
    undefined,
    "protein",
  ],
  [
    "a complete protein",
    "a protein source that supplies all the essential amino acids",
    "Eggs, milk or meat.",
    "protein",
  ],
  [
    "complementary proteins",
    "two incomplete protein foods eaten together so that between them they supply all the essential amino acids",
    "Injera with shiro: a cereal eaten with a legume.",
    "protein",
  ],
  [
    "saturated fat",
    "fat that is usually solid at room temperature, found mainly in animal foods such as butter",
    undefined,
    "fat",
  ],
  [
    "unsaturated fat",
    "fat that is usually liquid at room temperature, found in plant oils, nuts and fish",
    undefined,
    "fat",
  ],
  [
    "trans fat",
    "fat formed when vegetable oils are partly hydrogenated, which raises the risk of heart disease",
    undefined,
    "fat",
  ],
  [
    "dehydration",
    "a shortage of water in the body, causing thirst, tiredness, headache and dark urine",
    undefined,
    "fluid",
  ],
  [
    "electrolytes",
    "minerals such as sodium and potassium that carry an electric charge and help control fluid balance and muscle function",
    undefined,
    "fluid",
  ],
  [
    "malnutrition",
    "poor nutrition caused by too little, too much or the wrong balance of nutrients",
    undefined,
    "problem",
  ],
  ["stunting", "low height for age, caused by long-term undernutrition", undefined, "problem"],
  [
    "wasting",
    "low weight for height, usually from recent severe weight loss or illness",
    undefined,
    "problem",
  ],
  [
    "kwashiorkor",
    "severe protein deficiency that causes swelling, a swollen belly and skin changes",
    undefined,
    "problem",
  ],
  [
    "marasmus",
    "severe shortage of energy and nutrients that causes extreme thinness",
    undefined,
    "problem",
  ],
];

const nutritionGens: Generator[] = [
  gen("food-energy", (r) => {
    const carbs = r.int(10, 90);
    const protein = r.int(3, 40);
    const fat = r.int(1, 30);
    const kcal = 4 * carbs + 4 * protein + 9 * fat;
    if (r.next() < 0.6) {
      return numItem({
        q: `A meal contains ${carbs} g of carbohydrate, ${protein} g of protein and ${fat} g of fat. Using 4 kcal per gram for carbohydrate and protein and 9 kcal per gram for fat, how much energy does it provide?`,
        ans: kcal,
        unit: "kcal",
        wrong: [
          4 * (carbs + protein + fat),
          9 * carbs + 4 * protein + 4 * fat,
          4 * carbs + 9 * protein + 4 * fat,
          carbs + protein + fat,
        ],
        why: `${carbs} × 4 + ${protein} × 4 + ${fat} × 9 = ${4 * carbs} + ${4 * protein} + ${9 * fat} = ${kcal} kcal.`,
      });
    }
    const share = ((9 * fat) / kcal) * 100;
    return numItem({
      q: `A snack has ${carbs} g of carbohydrate, ${protein} g of protein and ${fat} g of fat (4, 4 and 9 kcal per gram). What percentage of its energy comes from fat, to one decimal place?`,
      ans: share,
      format: (x) => `${one(x)}%`,
      wrong: [
        (fat / (carbs + protein + fat)) * 100,
        ((4 * fat) / kcal) * 100,
        ((9 * fat) / (4 * carbs + 4 * protein)) * 100,
        100 - share,
      ],
      why: `Fat gives ${fat} × 9 = ${9 * fat} kcal out of ${kcal} kcal in total: ${9 * fat} ÷ ${kcal} × 100 = ${one(share)}%.`,
    });
  }),
  gen("bmr", (r) => {
    const male = r.next() < 0.5;
    const kg = r.int(45, 95);
    const cm = r.int(38, 49) * 4;
    const age = r.int(18, 45);
    const bmr = 10 * kg + 6.25 * cm - 5 * age + (male ? 5 : -161);
    const who = male ? "man" : "woman";
    if (r.next() < 0.6) {
      return numItem({
        q: `Using the Mifflin–St Jeor equation (BMR = 10 × kg + 6.25 × cm − 5 × age ${male ? "+ 5" : "− 161"}), what is the BMR of a ${age}-year-old ${who} who weighs ${kg} kg and is ${cm} cm tall?`,
        ans: bmr,
        unit: "kcal per day",
        wrong: [bmr + 5 * age * 2, bmr - (male ? 166 : -166), 10 * kg + 6.25 * cm, bmr * 1.2],
        why: `10 × ${kg} + 6.25 × ${cm} − 5 × ${age} ${male ? "+ 5" : "− 161"} = ${10 * kg} + ${n(6.25 * cm)} − ${5 * age} ${male ? "+ 5" : "− 161"} = ${n(bmr)} kcal per day.`,
      });
    }
    const [level, factor] = r.pick([
      ["sedentary", 1.2],
      ["lightly active", 1.375],
      ["moderately active", 1.55],
      ["very active", 1.725],
    ] as const);
    const total = bmr * factor;
    return numItem({
      q: `A ${who} has a BMR of ${n(bmr)} kcal per day and is ${level} (activity factor ${factor}). About how many kilocalories do they use per day?`,
      ans: total,
      unit: "kcal",
      sig: 4,
      wrong: [bmr + factor * 100, bmr / factor, bmr * (factor + 0.2), total - 300],
      why: `Total energy use ≈ BMR × activity factor = ${n(bmr)} × ${factor} = ${num(total, 4)} kcal per day.`,
    });
  }),
  gen("hydration", (r) => {
    const before = r.int(500, 900) / 10;
    const lossPct = r.pick([1, 1.5, 2, 2.5, 3, 4]);
    const loss = Math.round(before * lossPct * 10) / 1000;
    const after = Math.round((before - loss) * 10) / 10;
    const realLoss = Math.round((before - after) * 10) / 10;
    if (realLoss <= 0) return null;
    const pct = (realLoss / before) * 100;
    if (r.next() < 0.5) {
      return numItem({
        q: `An athlete weighs ${one(before)} kg before training and ${one(after)} kg after. What percentage of body mass was lost, to one decimal place?`,
        ans: pct,
        format: (x) => `${one(x)}%`,
        wrong: [realLoss, pct * 10, 100 - pct, pct / 2, pct + 1],
        why: `Loss = ${one(before)} − ${one(after)} = ${one(realLoss)} kg. ${one(realLoss)} ÷ ${one(before)} × 100 = ${one(pct)}%. Losses above about 2% can harm performance.`,
      });
    }
    const drink = realLoss * 1.5;
    return numItem({
      q: `An athlete is ${one(realLoss)} kg lighter after a long run. A common guideline is to drink about 1.5 litres of fluid for every kilogram lost. How much should they drink?`,
      ans: drink,
      unit: "litres",
      sig: 3,
      wrong: [realLoss, realLoss / 1.5, realLoss * 15, drink + 1],
      why: `${one(realLoss)} kg × 1.5 litres per kg = ${num(drink, 3)} litres.`,
    });
  }),
  pairGen(
    "deficiencies",
    [
      ["vitamin A", "night blindness"],
      ["vitamin C", "scurvy"],
      ["vitamin D", "rickets"],
      ["iron", "iron-deficiency anaemia"],
      ["iodine", "goitre"],
      ["vitamin B1 (thiamine)", "beriberi"],
      ["vitamin B3 (niacin)", "pellagra"],
    ],
    {
      ask: (nutrient) => `A long-term lack of ${nutrient} causes which condition?`,
      askReverse: (condition) => `Lack of which nutrient causes ${condition}?`,
      explain: (nutrient, condition) => `Lack of ${nutrient} causes ${condition}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "nutrient-roles",
    [
      ["calcium", "building strong bones and teeth"],
      ["iron", "making haemoglobin, which carries oxygen in the blood"],
      ["vitamin A", "good vision, especially in dim light"],
      ["vitamin C", "healing wounds and keeping gums healthy"],
      ["vitamin D", "helping the body absorb calcium"],
      ["iodine", "making thyroid hormones"],
      ["protein", "building and repairing body tissues"],
      ["fibre", "keeping digestion regular"],
    ],
    {
      ask: (nutrient) => `What is the main role of ${nutrient} in the body?`,
      askReverse: (role) => `Which nutrient is most important for ${role}?`,
      explain: (nutrient, role) => `${cap(nutrient)} is needed for ${role}.`,
      capitalize: true,
    },
  ),
  groupGen(
    "food-sources",
    {
      "a rich source of carbohydrate": ["injera", "bread", "rice", "kocho (from enset)", "pasta"],
      "a rich source of protein": ["eggs", "fish", "chicken", "beef"],
      "a rich source of fat": [
        "butter",
        "cooking oil",
        "niter kibbeh (spiced butter)",
        "sesame oil",
      ],
      "a rich source of vitamin C": ["oranges", "lemons", "guava", "papaya"],
    },
    {
      ask: (label) => `Which food is ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
      capitalize: true,
    },
  ),
];

/* ───────────────────────── ch-5 Sports Safety & Injury Prevention ───────────────────────── */

const safetyFacts: FactRow[] = [
  [
    "a warm-up",
    "light activity before exercise that raises heart rate, breathing and muscle temperature",
    undefined,
    "routine",
  ],
  [
    "a cool-down",
    "easy activity after exercise that brings heart rate and breathing gradually back to normal",
    undefined,
    "routine",
  ],
  [
    "overtraining",
    "training too hard or too often without enough rest, leading to tiredness, poor performance and injury",
    undefined,
    "routine",
  ],
  [
    "protective equipment",
    "gear such as helmets, mouthguards and shin pads that reduces the risk of injury",
    undefined,
    "routine",
  ],
  [
    "an acute injury",
    "an injury that happens suddenly, such as a sprain from a bad landing",
    undefined,
    "injury type",
  ],
  [
    "an overuse injury",
    "an injury that develops gradually from repeated stress on the same part of the body",
    undefined,
    "injury type",
  ],
  ["a sprain", "a stretched or torn ligament", "Twisting an ankle on uneven ground.", "injury"],
  [
    "a strain",
    "a stretched or torn muscle or tendon",
    "A pulled hamstring during a sprint.",
    "injury",
  ],
  ["a fracture", "a broken or cracked bone", undefined, "injury"],
  [
    "a dislocation",
    "an injury in which a bone is forced out of its normal position in a joint",
    undefined,
    "injury",
  ],
  [
    "a contusion",
    "a bruise caused by a blow that damages small blood vessels under the skin",
    undefined,
    "injury",
  ],
  [
    "a concussion",
    "a brain injury caused by a blow to the head or body that shakes the brain",
    undefined,
    "injury",
  ],
  [
    "shin splints",
    "pain along the shinbone, often from too much running on hard surfaces",
    undefined,
    "injury",
  ],
  ["tendinitis", "inflammation of a tendon, usually from overuse", undefined, "injury"],
  [
    "a stress fracture",
    "a tiny crack in a bone caused by repeated impact over time",
    undefined,
    "injury",
  ],
  ["a muscle cramp", "a sudden, painful, involuntary tightening of a muscle", undefined, "injury"],
  ["a blister", "a fluid-filled bubble on the skin caused by friction", undefined, "injury"],
  [
    "heat exhaustion",
    "heavy sweating, weakness, dizziness and nausea from losing water and salt in hot conditions",
    undefined,
    "temperature",
  ],
  [
    "heat stroke",
    "a life-threatening condition in which body temperature rises very high and the body can no longer cool itself",
    undefined,
    "temperature",
  ],
  ["hypothermia", "a dangerous drop in body temperature, below 35 °C", undefined, "temperature"],
  [
    "RICE",
    "first aid for soft-tissue injuries: rest, ice, compression and elevation",
    undefined,
    "aid",
  ],
  [
    "first aid",
    "the immediate help given to an injured or ill person before professional help arrives",
    undefined,
    "aid",
  ],
  [
    "CPR",
    "chest compressions, with or without rescue breaths, to keep blood flowing when the heart has stopped",
    undefined,
    "aid",
  ],
  [
    "the recovery position",
    "a stable position on the side for an unconscious person who is breathing, which keeps the airway open",
    undefined,
    "aid",
  ],
  [
    "an AED",
    "a portable device that checks the heart's rhythm and can give an electric shock to restore a normal beat",
    undefined,
    "aid",
  ],
];

const safetyGens: Generator[] = [
  pairGen(
    "first-aid",
    [
      ["a sprained ankle", "rest, ice, compression and elevation (RICE)"],
      ["a nosebleed", "sitting, leaning forward and pinching the soft part of the nose"],
      ["a minor burn", "cooling it under cool running water for at least 10 minutes"],
      ["a suspected fracture", "keeping the limb still and getting medical help"],
      ["heat exhaustion", "moving the person somewhere cool and giving them water to drink"],
      ["heat stroke", "calling emergency help and cooling the person down quickly"],
      ["a muscle cramp", "gently stretching and massaging the muscle"],
      ["a bleeding cut", "pressing firmly on the wound with a clean cloth"],
      ["an unconscious person who is breathing", "placing them in the recovery position"],
      ["a person who is unresponsive and not breathing", "calling for help and starting CPR"],
      ["a suspected concussion", "stopping play and getting a medical check"],
    ],
    {
      ask: (problem) => `What is the correct first aid for ${problem}?`,
      askReverse: (aid) => `For which problem is "${aid}" the correct first aid?`,
      explain: (problem, aid) => `For ${problem}: ${aid}.`,
      capitalize: true,
    },
  ),
  groupGen(
    "acute-overuse",
    {
      "an acute injury": [
        "an ankle sprain from a bad landing",
        "a broken wrist from a fall",
        "a dislocated shoulder in a tackle",
        "a cut lip from a collision",
      ],
      "an overuse injury": [
        "shin splints from running every day on hard roads",
        "tennis elbow",
        "a stress fracture in the foot of a long-distance runner",
        "tendinitis in a swimmer's shoulder",
      ],
    },
    {
      ask: (label) => `Which of the following is ${label}?`,
      askNot: (label) => `Which of the following is NOT ${label}?`,
      explain: (item, label) => `${item} is ${label}`,
      capitalize: true,
    },
  ),
  pairGen(
    "tissues",
    [
      ["a sprain", "a ligament"],
      ["a strain", "a muscle or tendon"],
      ["a fracture", "a bone"],
      ["a contusion", "small blood vessels under the skin"],
      ["a concussion", "the brain"],
      ["a dislocation", "a joint, where a bone is forced out of place"],
    ],
    {
      ask: (injury) => `What is damaged in ${injury}?`,
      askReverse: (part) => `Which injury involves damage to ${part}?`,
      explain: (injury, part) => `${cap(injury)} damages ${part}.`,
      capitalize: true,
    },
  ),
  pairGen(
    "protective-gear",
    [
      ["cycling", "a helmet"],
      ["football", "shin pads"],
      ["boxing", "a mouthguard and padded gloves"],
      ["swimming in open water", "a brightly coloured cap and a swimming partner"],
      ["running on roads at night", "bright, reflective clothing"],
    ],
    {
      ask: (sport) => `Which protection is most important for ${sport}?`,
      askReverse: (gear) => `For which activity is ${gear} the most important protection?`,
      explain: (sport, gear) => `For ${sport}, ${gear} is the key protection.`,
      capitalize: true,
    },
  ),
  gen("cpr", (r) => {
    const cycles = r.int(2, 12);
    if (r.next() < 0.5) {
      return numItem({
        q: `Adult CPR is given in cycles of 30 chest compressions and 2 rescue breaths. How many compressions are given in ${cycles} cycles?`,
        ans: 30 * cycles,
        unit: "compressions",
        wrong: [32 * cycles, 15 * cycles, 2 * cycles, 30 + cycles],
        why: `Each cycle has 30 compressions: 30 × ${cycles} = ${30 * cycles}.`,
      });
    }
    const rate = r.pick([100, 110, 120]);
    const seconds = r.pick([30, 60, 90, 120]);
    const count = (rate * seconds) / 60;
    return numItem({
      q: `Chest compressions are given at ${rate} per minute. How many compressions is that in ${seconds} seconds?`,
      ans: count,
      unit: "compressions",
      wrong: [rate * seconds, rate, count * 2, count / 2, seconds],
      why: `${seconds} seconds = ${num(seconds / 60)} minute${seconds === 60 ? "" : "s"}, so ${rate} × ${num(seconds / 60)} = ${n(count)} compressions.`,
    });
  }),
  gen("ten-percent", (r) => {
    const km = r.int(10, 60);
    const weeks = r.int(1, 3);
    const next = km * 1.1 ** weeks;
    return numItem({
      q: `A runner covers ${km} km this week. Following the common "10% rule" (raise weekly distance by no more than 10% a week), what is the most they should run ${weeks === 1 ? "next week" : `in ${weeks} weeks' time`}, to one decimal place?`,
      ans: next,
      format: (x) => `${one(x)} km`,
      wrong: [km + 10 * weeks, km * (1 + 0.1 * weeks), km * 1.01 ** weeks, km * 2],
      why: `Each week multiplies the distance by 1.1: ${km} × 1.1${weeks > 1 ? sup(weeks) : ""} = ${one(next)} km.`,
    });
  }),
];

const spec: CourseSpec = {
  "ch-1": { facts: healthFacts, gens: healthGens, genShare: 0.55 },
  "ch-2": { facts: cardioFacts, gens: cardioGens, genShare: 0.6 },
  "ch-3": { facts: strengthFacts, gens: strengthGens, genShare: 0.5 },
  "ch-4": { facts: nutritionFacts, gens: nutritionGens, genShare: 0.55 },
  "ch-5": { facts: safetyFacts, gens: safetyGens, genShare: 0.45 },
};

export default spec;
