/**
 * Geography of Ethiopia and the Horn — landforms and climate, hydrology and natural resources,
 * population, regional studies, urbanization and environmental challenges.
 *
 * Every population, rainfall, map, land and money figure in a calculation is invented
 * ("Suppose…", "Zone A") and never presented as a real statistic. Facts that change, or that
 * textbooks disagree on, are left out: the current number of regional states, exact mountain
 * heights and depths, border lengths, dam capacities and the date of any future census. Where a
 * question needs the boundaries of the traditional climatic zones, the stem states them.
 */

import { cap, exact, fixed, listJoin, num, sup } from "../format";
import { gen, groupGen, labelGen, numItem, pairGen, textItem } from "../helpers";
import type { CourseSpec, FactRow, Generator } from "../types";

const n = (x: number) => num(x);
const f1 = (x: number) => fixed(x, 1);
const f2 = (x: number) => fixed(x, 2);
const pct1 = (x: number) => `${fixed(x, 1)}%`;
const plural = (x: number, one: string, many: string) => `${n(x)} ${x === 1 ? one : many}`;

/** What each classification label means, added to the explanations of "which X is this?" items. */
const LABEL_MEANINGS: Readonly<Record<string, string>> = {
  "an administrative centre": "a town whose main role is government and public administration",
  "a market (commercial) centre":
    "a town whose main role is trade, where people from the surrounding area buy and sell",
  "an industrial centre": "a town whose economy rests mainly on manufacturing",
  "a religious centre": "a town that matters mainly as a place of worship and pilgrimage",
  "a transport centre": "a town that grew where roads, railways or other transport routes meet",
  "a mining centre": "a town that grew up around, and depends on, the extraction of minerals",
  "the seed-farming (plough) complex":
    "cereals and pulses grown from seed on fields ploughed with oxen, typical of the northern and central highlands",
  "the enset-planting complex":
    "farming based on enset (false banana), whose stem and corm are made into kocho, typical of parts of the south and southwest",
  "the pastoral complex":
    "livelihoods based mainly on herding livestock, moving with the seasons in search of water and pasture",
  "shifting cultivation":
    "clearing a patch of land, farming it for a few years and then moving on so that the soil can recover",
  "splash erosion":
    "the first stage of water erosion, when raindrops hit bare soil and knock particles loose",
  "sheet erosion":
    "a thin, even layer of soil is removed from a wide area by water flowing over the surface",
  "rill erosion": "runoff cuts small channels that ordinary ploughing can still smooth out",
  "gully erosion": "runoff cuts channels too deep and wide to be removed by ordinary ploughing",
};

const meaningOf = (label: string) => LABEL_MEANINGS[label.toLowerCase()];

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

/** 48 → "48 minutes", 64 → "1 hour 4 minutes". */
function duration(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return plural(rest, "minute", "minutes");
  if (rest === 0) return plural(h, "hour", "hours");
  return `${plural(h, "hour", "hours")} ${plural(rest, "minute", "minutes")}`;
}

/** Minutes after midnight → "14:08" (wraps around the day). */
function clock(totalMinutes: number): string {
  const m = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** 9.5 → "9°30′", 12 → "12°". */
function deg(x: number): string {
  const whole = Math.floor(x);
  const minutes = Math.round((x - whole) * 60);
  return minutes === 0 ? `${whole}°` : `${whole}°${minutes}′`;
}

// ─── ch-1 Landforms & Climate ───────────────────────────────────────────────────────────────

const landFacts: FactRow[] = [
  [
    "the Precambrian era",
    "the oldest era of Ethiopia's geological history, when the crystalline basement rocks such as granite, gneiss and schist were formed",
    undefined,
    "era",
  ],
  [
    "the Paleozoic era",
    "the long era in which Ethiopia stood above the sea and was worn down by erosion to a nearly flat surface, so very few rocks were laid down",
    undefined,
    "era",
  ],
  [
    "the Mesozoic era",
    "the era in which the sea spread over much of Ethiopia and laid down sedimentary rocks such as Adigrat sandstone and Hintalo limestone",
    undefined,
    "era",
  ],
  [
    "the Cenozoic era",
    "the era of uplift, huge outpourings of flood basalt and rifting that built the Ethiopian highlands and opened the Rift Valley",
    undefined,
    "era",
  ],
  [
    "faulting",
    "the cracking of the Earth's crust and the movement of blocks of rock along the cracks",
    "A strip of land sinks between two parallel cracks in the crust, leaving steep walls on either side.",
    "process",
  ],
  [
    "volcanism",
    "the rise of molten rock (magma) to the Earth's surface, where it erupts as lava, ash and gas",
    "Lava pours out of a vent in the Afar again and again and slowly builds a broad mountain.",
    "process",
  ],
  [
    "weathering",
    "the breaking down of rock where it lies, by heat, water, frost, plant roots or chemical action",
    "Strong daytime heat and cold nights make the surface of a granite boulder crack and peel off in thin layers.",
    "process",
  ],
  [
    "erosion",
    "the wearing away of rock and soil and their removal by running water, wind or ice",
    "Heavy rain washes soil from a bare hillside and carries it down into a river.",
    "process",
  ],
  [
    "deposition",
    "the laying down of sediment by rivers, wind or the sea when they slow down",
    "A river that floods every year leaves layers of fine silt on the flat land beside it.",
    "process",
  ],
  [
    "a plateau",
    "a large, high area of fairly flat land that rises steeply above the land around it",
    undefined,
    "landform",
  ],
  [
    "an escarpment",
    "a long, steep slope or cliff separating two areas of land at different heights",
    undefined,
    "landform",
  ],
  [
    "a rift valley",
    "a long, narrow lowland formed where a strip of the crust has sunk between parallel faults",
    undefined,
    "landform",
  ],
  [
    "a caldera",
    "a large basin-shaped hollow formed when the top of a volcano collapses after an eruption",
    undefined,
    "landform",
  ],
  [
    "a gorge",
    "a deep, narrow valley with steep rocky sides, cut by a river",
    undefined,
    "landform",
  ],
  [
    "a cinder cone",
    "a small, steep-sided volcanic hill built from fragments of lava thrown out of a single vent",
    undefined,
    "landform",
  ],
  [
    "latitude",
    "the distance of a place north or south of the equator, which sets how high the midday sun climbs",
    undefined,
    "control",
  ],
  [
    "altitude",
    "the height of a place above sea level; temperature falls by about 6.5 °C for every 1,000 m of rise",
    undefined,
    "control",
  ],
  [
    "the Inter-Tropical Convergence Zone (ITCZ)",
    "the low-pressure belt where the trade winds of the two hemispheres meet; its northward shift in the middle of the year brings Ethiopia's main rains",
    undefined,
    "control",
  ],
  [
    "distance from the sea",
    "how far a place is from the ocean, which affects how much moisture its winds carry",
    undefined,
    "control",
  ],
  [
    "Kiremt",
    "Ethiopia's main rainy season, roughly June to September, when moist south-westerly winds blow over the highlands",
    undefined,
    "season",
  ],
  [
    "Belg",
    "the short, lighter rainy season, roughly February to May, before the main rains",
    undefined,
    "season",
  ],
  [
    "Bega",
    "the dry season, roughly October to January, when dry north-easterly winds blow",
    undefined,
    "season",
  ],
  [
    "convectional rainfall",
    "rain that falls when strongly heated ground warms the air above it, which rises, cools and forms towering storm clouds",
    undefined,
    "rain",
  ],
  [
    "relief (orographic) rainfall",
    "rain that falls when moist winds are forced to rise over mountains and cool on the windward slopes",
    undefined,
    "rain",
  ],
  [
    "frontal rainfall",
    "rain that falls where warm air is forced to rise over a mass of colder, denser air",
    undefined,
    "rain",
  ],
  [
    "a rain shadow",
    "the drier area on the sheltered (leeward) side of a mountain range, where descending air warms and gives little rain",
    undefined,
    "rain",
  ],
  // Traditional climatic zones, described by their relative position (boundary heights differ
  // between textbooks, so the calculation below states the bands it uses).
  [
    "Bereha",
    "the hottest and driest traditional climatic zone, found in the lowest desert areas such as the Danakil",
    undefined,
    "zone",
  ],
  [
    "Kolla",
    "the hot lowland zone just below the temperate middle altitudes, where sorghum, sesame and livestock are common",
    undefined,
    "zone",
  ],
  [
    "Woina Dega",
    "the warm temperate middle-altitude zone, the most densely settled, where teff and maize grow well",
    undefined,
    "zone",
  ],
  [
    "Dega",
    "the cool highland zone, higher than the temperate middle altitudes, where barley and wheat are the main crops",
    undefined,
    "zone",
  ],
  [
    "Wurch (Kur)",
    "the cold zone on the highest mountains, with frequent frost and afro-alpine plants such as giant lobelia",
    undefined,
    "zone",
  ],
];

const BANDS: ReadonlyArray<readonly [zone: string, low: number, high: number]> = [
  ["Bereha", 0, 500],
  ["Kolla", 500, 1500],
  ["Woina Dega", 1500, 2300],
  ["Dega", 2300, 3200],
  ["Wurch", 3200, 5000],
];
const BAND_TEXT =
  "Bereha below 500 m, Kolla 500–1,500 m, Woina Dega 1,500–2,300 m, Dega 2,300–3,200 m and Wurch above 3,200 m";

function bandOf(altitude: number): readonly [zone: string, low: number, high: number] {
  return (
    BANDS.find(([, low, high]) => altitude >= low && altitude < high) ?? BANDS[BANDS.length - 1]
  );
}

function bandRange(zone: string, low: number, high: number): string {
  if (zone === "Bereha") return "below 500 m";
  if (zone === "Wurch") return "above 3,200 m";
  return `between ${n(low)} and ${n(high)} m`;
}

/** At least 60 m from every band boundary, so rounding never changes the zone. */
function clearOfBoundaries(altitude: number): boolean {
  return [500, 1500, 2300, 3200].every((b) => Math.abs(altitude - b) >= 60);
}

const RELIEF_REGIONS: Readonly<Record<string, readonly string[]>> = {
  "the northwestern highlands": [
    "the Simien Mountains",
    "Ras Dashen",
    "the Choke Mountains of Gojjam",
    "Mount Guna",
    "the basin of Lake Tana",
  ],
  "the southeastern highlands": [
    "the Bale Mountains",
    "the Sanetti Plateau",
    "the Arsi highlands around Mount Chilalo",
    "the Ahmar (Chercher) Mountains",
    "the Harar plateau",
  ],
  "the Rift Valley": [
    "the Danakil Depression",
    "Lake Ziway and Lake Langano",
    "Lake Abaya and Lake Chamo",
    "the Erta Ale volcano",
    "Mount Fentale near Metehara",
  ],
  "the western lowlands": [
    "the Gambela plains along the Baro River",
    "the lowlands around Metema on the Sudan border",
    "the Humera plains of the lower Tekeze",
  ],
  "the southeastern lowlands": [
    "the Ogaden",
    "the lower Wabi Shebelle valley near Somalia",
    "the lowlands of the lower Genale and Dawa rivers",
  ],
};

const REGION_NOTES: Readonly<Record<string, string>> = {
  "the northwestern highlands": "the larger highland block west of the Rift Valley",
  "the southeastern highlands": "the highland block east of the Rift Valley",
  "the Rift Valley":
    "the faulted lowland that runs from the Afar south-west through the Main Ethiopian Rift",
  "the western lowlands": "the low plains along the borders with Sudan and South Sudan",
  "the southeastern lowlands": "the low plains that slope down towards Somalia and Kenya",
};

const ERA_ITEMS: readonly FixedItem[] = [
  [
    "Which of these lists Ethiopia's geological eras in order from oldest to youngest?",
    "Precambrian, Paleozoic, Mesozoic, Cenozoic",
    [
      "Paleozoic, Precambrian, Mesozoic, Cenozoic",
      "Precambrian, Mesozoic, Paleozoic, Cenozoic",
      "Cenozoic, Mesozoic, Paleozoic, Precambrian",
    ],
    "From oldest to youngest: Precambrian, Paleozoic, Mesozoic and Cenozoic.",
  ],
  [
    "In which era were the thick flood basalts of the Ethiopian highlands (the Trap Series) poured out?",
    "The Cenozoic",
    ["The Precambrian", "The Paleozoic", "The Mesozoic"],
    "The Trap Series basalts were erupted in the Cenozoic era, during the uplift that built the highlands.",
  ],
  [
    "In which era was Adigrat sandstone laid down?",
    "The Mesozoic",
    ["The Precambrian", "The Paleozoic", "The Cenozoic"],
    "Adigrat sandstone was laid down in the Mesozoic, as the sea began to advance over Ethiopia.",
  ],
  [
    "In which era did the Ethiopian Rift Valley begin to open?",
    "The Cenozoic",
    ["The Precambrian", "The Paleozoic", "The Mesozoic"],
    "Rifting, like the great basalt eruptions, belongs to the Cenozoic era.",
  ],
  [
    "Which kind of rock makes up the Precambrian basement of Ethiopia?",
    "Crystalline metamorphic and igneous rocks such as gneiss and granite",
    [
      "Marine limestone laid down in a shallow sea",
      "Young flood basalts from fissure eruptions",
      "River sands and gravels in the Rift Valley",
    ],
    "The basement complex is made of crystalline metamorphic and igneous rocks formed in the Precambrian.",
  ],
  [
    "Hintalo limestone, found in Tigray, tells us that the area was once what?",
    "Covered by a shallow sea",
    ["Covered by an ice sheet", "A chain of active volcanoes", "A hot sandy desert"],
    "Limestone forms on the floor of a shallow sea: the Mesozoic sea spread over the area when Hintalo limestone was laid down.",
  ],
];

const landGens: Generator[] = [
  gen("lapse-rate", (r) => {
    const low = r.int(2, 18) * 100;
    if (r.next() < 0.6) {
      const rise = r.int(5, 25) * 100;
      const high = low + rise;
      const t0 = r.int(20, 32) + r.pick([0, 0.5]);
      const drop = (6.5 * rise) / 1000;
      const t1 = t0 - drop;
      return numItem({
        q: `A town at ${n(low)} m has a mean annual temperature of ${f1(t0)} °C. Using the normal lapse rate of 6.5 °C per 1,000 m, what mean temperature would you expect at ${n(high)} m?`,
        ans: t1,
        wrong: [
          t0 + drop,
          t0 - 6.5,
          t0 - (6.5 * high) / 1000,
          t0 - (10 * rise) / 1000,
          t0 - drop / 2,
        ],
        format: (x) => `${f2(x)} °C`,
        why: `The height difference is ${n(high)} − ${n(low)} = ${n(rise)} m, so the temperature falls by 6.5 × ${f1(rise / 1000)} = ${f2(drop)} °C: ${f1(t0)} − ${f2(drop)} = ${f2(t1)} °C.`,
      });
    }
    const steps = r.int(3, 12);
    const rise = steps * 200;
    const drop = 1.3 * steps;
    const t0 = r.int(22, 32) + r.pick([0, 0.5]);
    const t1 = t0 - drop;
    const high = low + rise;
    return numItem({
      q: `At ${n(low)} m the mean annual temperature is ${f1(t0)} °C. At a weather station on a nearby mountain it is ${f1(t1)} °C. Using a lapse rate of 6.5 °C per 1,000 m, about how high is the station?`,
      ans: high,
      wrong: [rise, Math.round(low + drop * 100), low + rise / 10, high + 1000],
      unit: "m",
      format: n,
      why: `The temperature difference is ${f1(t0)} − ${f1(t1)} = ${f1(drop)} °C, and ${f1(drop)} ÷ 6.5 × 1,000 = ${n(rise)} m, so the station is at ${n(low)} + ${n(rise)} = ${n(high)} m.`,
    });
  }),

  gen("zone-bands", (r) => {
    const zones = BANDS.map(([zone]) => zone);
    if (r.next() < 0.5) {
      const altitude = r.int(10, 440) * 10;
      if (!clearOfBoundaries(altitude)) return null;
      const [zone, low, high] = bandOf(altitude);
      return textItem(
        `Using the traditional climatic zones (${BAND_TEXT}), in which zone does a village at ${n(altitude)} m lie?`,
        zone,
        r.shuffle(zones.filter((z) => z !== zone)),
        `${n(altitude)} m is ${bandRange(zone, low, high)}, the band for ${zone}.`,
      );
    }
    const start = r.int(30, 380) * 10;
    const climb = r.int(3, 16) * 50;
    const up = r.next() < 0.6;
    const end = up ? start + climb : start - climb;
    if (end < 100 || end > 4400 || !clearOfBoundaries(start) || !clearOfBoundaries(end)) {
      return null;
    }
    const [startZone] = bandOf(start);
    const [zone, low, high] = bandOf(end);
    const others = zones.filter((z) => z !== zone);
    const wrong = startZone !== zone ? [startZone, ...r.shuffle(others)] : r.shuffle(others);
    return textItem(
      `Using the traditional climatic zones (${BAND_TEXT}): a road ${up ? "climbs" : "descends"} ${n(climb)} m from a village at ${n(start)} m to a pass. In which zone is the pass?`,
      zone,
      wrong,
      `The pass is at ${n(start)} ${up ? "+" : "−"} ${n(climb)} = ${n(end)} m, which is ${bandRange(zone, low, high)}: ${zone}.`,
    );
  }),

  gen("gradient", (r) => {
    const ratio = r.pick([4, 5, 8, 10, 12, 15, 20, 25, 40, 50]);
    const rise = r.int(2, 30) * 10;
    const run = ratio * rise;
    const top = r.int(150, 330) * 10;
    const bottom = top - rise;
    const distance = run >= 1000 ? `${f2(run / 1000)} km` : `${n(run)} m`;
    const setup = `Two points on a contour map are at ${n(top)} m and ${n(bottom)} m above sea level, and the horizontal distance between them is ${distance}.`;
    if (r.next() < 0.6) {
      return textItem(
        `${setup} What is the average gradient between them?`,
        `1 in ${n(ratio)}`,
        [
          `${n(ratio)} in 1`,
          `1 in ${n(ratio * 10)}`,
          `1 in ${n(ratio * 2)}`,
          `1 in ${n(Math.max(2, ratio / 2))}`,
        ],
        `Vertical rise = ${n(top)} − ${n(bottom)} = ${n(rise)} m; horizontal distance = ${n(run)} m. Gradient = ${n(rise)} : ${n(run)} = 1 in ${n(ratio)}.`,
      );
    }
    const percent = 100 / ratio;
    return numItem({
      q: `${setup} What is the average slope, as a percentage?`,
      ans: percent,
      wrong: [ratio, percent * 10, 100 - percent, percent / 10],
      format: (x) => `${f2(x)}%`,
      why: `Slope = vertical rise ÷ horizontal distance × 100 = ${n(rise)} ÷ ${n(run)} × 100 = ${f2(percent)}%.`,
    });
  }),

  gen("station-climate", (r) => {
    const type = r.int(0, 2);
    if (type === 0) {
      const total = r.int(60, 180) * 10;
      const kiremt = Math.round((total * r.int(45, 85)) / 100);
      const share = (kiremt / total) * 100;
      return numItem({
        q: `A highland weather station records ${n(total)} mm of rain in a year, ${n(kiremt)} mm of it in the Kiremt months of June to September. What percentage of the year's rain falls in Kiremt?`,
        ans: share,
        wrong: [100 - share, (kiremt / (total - kiremt)) * 100, share / 10, (total / kiremt) * 10],
        format: pct1,
        why: `${n(kiremt)} ÷ ${n(total)} × 100 ${eq(share, 1)} ${pct1(share)}.`,
      });
    }
    if (type === 1) {
      const warm = r.int(180, 300) / 10;
      const range = r.int(20, 110) / 10;
      const cool = warm - range;
      const warmMonth = r.pick(["March", "April", "May"]);
      const coolMonth = r.pick(["July", "August", "December"]);
      return numItem({
        q: `At a highland station the warmest month, ${warmMonth}, has a mean temperature of ${f1(warm)} °C and the coolest month, ${coolMonth}, has ${f1(cool)} °C. What is the mean annual range of temperature?`,
        ans: range,
        wrong: [warm + cool, (warm + cool) / 2, range / 2, range * 2],
        format: (x) => `${f1(x)} °C`,
        why: `Annual range = mean of the warmest month − mean of the coolest month = ${f1(warm)} − ${f1(cool)} = ${f1(range)} °C.`,
      });
    }
    const years = [0, 1, 2, 3, 4].map(() => r.int(80, 160) * 10);
    const sum = years.reduce((a, b) => a + b, 0);
    const mean = sum / 5;
    const sorted = [...years].sort((a, b) => a - b);
    return numItem({
      q: `A station recorded these yearly rainfall totals over five years: ${years.map(n).join(", ")} mm. What was its mean annual rainfall?`,
      ans: mean,
      wrong: [sorted[2], sum / 4, sorted[4] - sorted[0], sum / 6],
      format: (x) => `${f1(x)} mm`,
      why: `Mean = (${years.map(n).join(" + ")}) ÷ 5 = ${n(sum)} ÷ 5 = ${f1(mean)} mm.`,
    });
  }),

  gen("humidity", (r) => {
    const most = r.int(10, 30);
    if (r.next() < 0.6) {
      const actual = r.int(2, most - 1);
      const rh = (actual / most) * 100;
      return numItem({
        q: `Suppose a body of air could hold at most ${most} g of water vapour per cubic metre at its present temperature, and it actually holds ${actual} g per cubic metre. What is its relative humidity?`,
        ans: rh,
        wrong: [(most / actual) * 100, ((most - actual) / most) * 100, most - actual, rh / 10],
        format: pct1,
        why: `Relative humidity = actual ÷ maximum × 100 = ${actual} ÷ ${most} × 100 ${eq(rh, 1)} ${pct1(rh)}.`,
      });
    }
    const rh = r.int(2, 19) * 5;
    const actual = (most * rh) / 100;
    return numItem({
      q: `Suppose air at its present temperature can hold at most ${most} g of water vapour per cubic metre, and its relative humidity is ${rh}%. How much water vapour does it actually hold?`,
      ans: actual,
      wrong: [most - actual, (most * 100) / rh, most * rh, rh / most],
      format: (x) => `${f2(x)} g per m³`,
      why: `Actual = maximum × relative humidity = ${most} × ${rh}% = ${f2(actual)} g per m³.`,
    });
  }),

  labelGen("relief-regions", RELIEF_REGIONS, {
    ask: (feature) => `In which major relief region of Ethiopia do we find ${feature}?`,
    explain: (feature, region) => `${feature}: ${region}, ${REGION_NOTES[region]}`,
    capitalize: true,
  }),

  listGen("geological-history", ERA_ITEMS),
];

// ─── ch-2 Hydrology & Natural Resources ─────────────────────────────────────────────────────

const waterFacts: FactRow[] = [
  [
    "a drainage basin",
    "the whole area of land drained by a river and all its tributaries",
    undefined,
    "hydro",
  ],
  [
    "a watershed (drainage divide)",
    "the high ground that separates neighbouring drainage basins",
    undefined,
    "hydro",
  ],
  ["a tributary", "a smaller river or stream that flows into a larger one", undefined, "hydro"],
  ["a confluence", "the place where two rivers meet and join", undefined, "hydro"],
  [
    "inland drainage",
    "drainage in which rivers end in a lake or a desert basin and never reach the sea",
    "A river flows north-east into the Afar and ends in a salt lake on the Djibouti border.",
    "hydro",
  ],
  [
    "river discharge",
    "the volume of water that flows past a point in a river each second, measured in cubic metres per second",
    undefined,
    "hydro",
  ],
  [
    "an aquifer",
    "a layer of porous rock, sand or gravel that stores groundwater and lets it flow to wells and springs",
    undefined,
    "hydro",
  ],
  [
    "a river regime",
    "the pattern of a river's flow through the year, with high water in the rainy season and low water in the dry season",
    undefined,
    "hydro",
  ],
  [
    "a radial drainage pattern",
    "rivers flowing outwards in all directions from a central high area, like the spokes of a wheel",
    "From the central highlands of Ethiopia, rivers flow away to the north, west, south and east.",
    "pattern",
  ],
  [
    "a dendritic drainage pattern",
    "rivers branching like the limbs of a tree, typical of land made of rock of even hardness",
    undefined,
    "pattern",
  ],
  [
    "a trellis drainage pattern",
    "rivers that join at nearly right angles where bands of hard and soft rock alternate",
    undefined,
    "pattern",
  ],
  [
    "a centripetal drainage pattern",
    "rivers flowing inwards from all sides into a central basin or lake",
    "Streams from the hills on every side drain into one lake that has no outlet.",
    "pattern",
  ],
  [
    "Nitisols",
    "deep, well-drained red clay soils of the wet highlands, among Ethiopia's most productive soils",
    undefined,
    "soil",
  ],
  [
    "Vertisols",
    "heavy black clay soils that swell and turn sticky when wet and crack deeply when dry",
    undefined,
    "soil",
  ],
  [
    "Andosols",
    "light, porous soils formed from volcanic ash, common in the Rift Valley",
    undefined,
    "soil",
  ],
  [
    "Leptosols",
    "very shallow, stony soils over hard rock, common on steep slopes",
    undefined,
    "soil",
  ],
  [
    "Fluvisols",
    "young soils built up from sediment laid down by rivers on their floodplains",
    undefined,
    "soil",
  ],
  [
    "Solonchaks",
    "salty soils of hot, dry lowlands, where evaporation draws salts up to the surface",
    undefined,
    "soil",
  ],
  [
    "afro-alpine vegetation",
    "the cold-adapted plants of the highest mountains above the tree line, such as giant lobelia and heather",
    undefined,
    "vegetation",
  ],
  [
    "dry evergreen montane forest",
    "highland forest dominated by African juniper (tid) and podocarpus (zigba)",
    undefined,
    "vegetation",
  ],
  [
    "moist montane forest",
    "the wet forest of the southwestern highlands, where wild arabica coffee grows in the undergrowth",
    undefined,
    "vegetation",
  ],
  [
    "Acacia–Commiphora woodland",
    "drought-tolerant, thorny woodland and bushland of the southern and eastern lowlands",
    undefined,
    "vegetation",
  ],
  [
    "Combretum–Terminalia woodland",
    "broad-leaved woodland of the western lowlands whose trees shed their leaves in the dry season",
    undefined,
    "vegetation",
  ],
  [
    "desert and semi-desert scrubland",
    "sparse shrubs and grasses of the driest lowlands, such as the Afar and parts of the Ogaden",
    undefined,
    "vegetation",
  ],
  [
    "a renewable resource",
    "a resource that nature replaces within a human lifetime if it is used carefully, such as forests, wind or river flow",
    undefined,
    "resource",
  ],
  [
    "a non-renewable resource",
    "a resource that exists in a fixed amount and cannot be replaced once it is used, such as gold or natural gas",
    undefined,
    "resource",
  ],
  [
    "sustainable use",
    "using a resource in a way that meets present needs without reducing what is left for future generations",
    undefined,
    "resource",
  ],
  [
    "resource depletion",
    "the using up of a resource faster than it can be replaced",
    undefined,
    "resource",
  ],
];

const RIVER_ENDS: ReadonlyArray<readonly [string, string]> = [
  ["the Abay (Blue Nile)", "joins the White Nile at Khartoum to form the main Nile"],
  ["the Tekeze", "joins the Atbara River in Sudan, which then flows into the Nile"],
  ["the Baro", "joins the Pibor in South Sudan to form the Sobat, a tributary of the White Nile"],
  ["the Awash", "ends in Lake Abbe on the Djibouti border without reaching the sea"],
  ["the Omo", "flows into Lake Turkana on the border with Kenya"],
  [
    "the Genale",
    "joins the Dawa at the Somali border to form the Juba, which reaches the Indian Ocean",
  ],
  [
    "the Wabi Shebelle",
    "crosses Somalia towards the Indian Ocean but usually dies out in swamps and sand before reaching the sea",
  ],
];

const DAM_ITEMS: readonly FixedItem[] = [
  [
    "On which river is the Koka Dam, south-east of Addis Ababa?",
    "The Awash",
    ["The Omo", "The Abay", "The Wabi Shebelle"],
    "The Koka Dam holds back the Awash and forms Lake Koka.",
  ],
  [
    "On which river is the Gilgel Gibe III Dam?",
    "The Omo",
    ["The Awash", "The Abay", "The Tekeze"],
    "Gilgel Gibe III is on the Omo, which flows on to Lake Turkana.",
  ],
  [
    "On which river is the Grand Ethiopian Renaissance Dam (GERD)?",
    "The Abay (Blue Nile)",
    ["The Tekeze", "The Baro", "The Omo"],
    "The GERD is on the Abay (Blue Nile) near the border with Sudan.",
  ],
  [
    "On which river is the Melka Wakena hydropower dam in the Bale highlands?",
    "The Wabi Shebelle",
    ["The Awash", "The Omo", "The Abay"],
    "Melka Wakena is on the upper Wabi Shebelle in the Bale highlands.",
  ],
  [
    "In which region of Ethiopia is the Grand Ethiopian Renaissance Dam?",
    "Benishangul-Gumuz",
    ["Gambela", "Afar", "Somali"],
    "The GERD is in Benishangul-Gumuz, close to the border with Sudan.",
  ],
  [
    "Water from which lake is led through a tunnel to the Beles River to generate hydropower?",
    "Lake Tana",
    ["Lake Abaya", "Lake Ziway", "Lake Hayq"],
    "The Tana Beles scheme carries water from Lake Tana through a tunnel to a power station on the Beles River.",
  ],
  [
    "The Tis Abay (Tis Issat) Falls, near Bahir Dar, are on which river?",
    "The Abay (Blue Nile)",
    ["The Awash", "The Tekeze", "The Omo"],
    "The Tis Abay Falls are on the Abay a short distance downstream of Lake Tana.",
  ],
  [
    "Which dam on the lower Awash in the Afar stores water to irrigate sugar-cane plantations?",
    "The Tendaho Dam",
    ["The Gilgel Gibe III Dam", "The Melka Wakena Dam", "The Grand Ethiopian Renaissance Dam"],
    "The Tendaho Dam on the lower Awash supplies irrigation water to the Tendaho sugar plantations.",
  ],
];

const LAKE_ORIGINS: Readonly<Record<string, readonly string[]>> = {
  "by faulting in the Rift Valley": [
    "Lake Ziway",
    "Lake Langano",
    "Lake Abijatta",
    "Lake Abaya",
    "Lake Chamo",
  ],
  "in the crater of an extinct volcano": [
    "Lake Hora at Bishoftu",
    "Lake Babogaya at Bishoftu",
    "Lake Wonchi",
  ],
  "behind lava flows that blocked river valleys": ["Lake Tana"],
  "behind a man-made dam": ["Lake Koka", "the Fincha'a reservoir", "the Gibe III reservoir"],
};

const LAKE_ITEMS: readonly FixedItem[] = [
  [
    "Which is the largest lake in Ethiopia?",
    "Lake Tana",
    ["Lake Abaya", "Lake Ziway", "Lake Chamo"],
    "Lake Tana, in the northwestern highlands, is Ethiopia's largest lake.",
  ],
  [
    "Which lake is the source of the Abay (Blue Nile)?",
    "Lake Tana",
    ["Lake Hayq", "Lake Ziway", "Lake Abaya"],
    "The Abay leaves Lake Tana near Bahir Dar.",
  ],
  [
    "Which is the largest lake in the Ethiopian Rift Valley?",
    "Lake Abaya",
    ["Lake Ziway", "Lake Langano", "Lake Hawassa"],
    "Lake Abaya, near Arba Minch, is the largest of the Ethiopian Rift Valley lakes.",
  ],
  [
    "Which is the deepest lake in Ethiopia?",
    "Lake Shala",
    ["Lake Tana", "Lake Ziway", "Lake Abaya"],
    "Lake Shala, a Rift Valley lake lying in a volcanic caldera, is the deepest lake in Ethiopia; Lake Tana is large but shallow.",
  ],
  [
    "Lake Abijatta and Lake Shala, famous for their flamingos, are what kind of lakes?",
    "Alkaline (soda) lakes",
    ["Freshwater crater lakes", "Man-made reservoirs", "Glacial lakes"],
    "Abijatta and Shala are alkaline soda lakes; their algae and small crustaceans feed large flocks of flamingos.",
  ],
  [
    "Which lake is the end point of the Awash River?",
    "Lake Abbe",
    ["Lake Turkana", "Lake Tana", "Lake Ziway"],
    "The Awash never reaches the sea: it ends in Lake Abbe on the Djibouti border.",
  ],
  [
    "The town of Arba Minch lies between which two lakes?",
    "Lake Abaya and Lake Chamo",
    ["Lake Ziway and Lake Langano", "Lake Abijatta and Lake Shala", "Lake Tana and Lake Hayq"],
    "Arba Minch lies between Lake Abaya to the north and Lake Chamo to the south.",
  ],
  [
    "Bahir Dar lies on the shore of which lake?",
    "Lake Tana",
    ["Lake Hawassa", "Lake Ziway", "Lake Abaya"],
    "Bahir Dar lies on the southern shore of Lake Tana, where the Abay leaves the lake.",
  ],
  [
    "Which crater lakes are found around the town of Bishoftu?",
    "Hora, Babogaya and Bishoftu",
    ["Ziway, Langano and Abijatta", "Abaya, Chamo and Chew Bahir", "Tana, Hayq and Ashenge"],
    "Bishoftu is ringed by crater lakes, among them Hora, Babogaya and Lake Bishoftu itself.",
  ],
];

const WILDLIFE: readonly FixedItem[] = [
  [
    "Which national park is the only home of the Walia ibex?",
    "The Simien Mountains National Park",
    ["The Bale Mountains National Park", "The Awash National Park", "The Gambela National Park"],
    "The Walia ibex lives only in the Simien Mountains, which were made a national park largely to protect it.",
  ],
  [
    "Which national park holds the largest population of the endangered Ethiopian wolf?",
    "The Bale Mountains National Park",
    ["The Simien Mountains National Park", "The Nechisar National Park", "The Omo National Park"],
    "The Bale Mountains, especially the Sanetti Plateau, hold the largest population of Ethiopian wolves.",
  ],
  [
    "Which sanctuary near Shashemene was set up to protect Swayne's hartebeest?",
    "The Senkelle Sanctuary",
    ["The Babile Sanctuary", "The Yabelo Sanctuary", "The Kuni-Muktar Sanctuary"],
    "The Senkelle Swayne's Hartebeest Sanctuary protects this rare antelope.",
  ],
  [
    "Which sanctuary in eastern Ethiopia protects elephants?",
    "The Babile Elephant Sanctuary",
    ["The Senkelle Sanctuary", "The Yabelo Sanctuary", "The Kuni-Muktar Sanctuary"],
    "The Babile Elephant Sanctuary, in the east of the country, protects a population of African elephants.",
  ],
  [
    "Lakes Abijatta and Shala, famous for flamingos and pelicans, lie in which national park?",
    "Abijatta-Shalla National Park",
    ["Nechisar National Park", "Awash National Park", "Mago National Park"],
    "Abijatta-Shalla National Park protects the two Rift Valley lakes and their water birds.",
  ],
  [
    "Which national park in the Afar was set up to protect the African wild ass?",
    "Yangudi Rassa National Park",
    ["Mago National Park", "Gambela National Park", "Bale Mountains National Park"],
    "Yangudi Rassa National Park in the Afar protects the critically endangered African wild ass.",
  ],
  [
    "The gelada, a grass-eating primate, lives in the wild only in which area?",
    "The Ethiopian highlands",
    ["The Rift Valley lake shores", "The Ogaden lowlands", "The Gambela lowlands"],
    "Geladas live only in the Ethiopian highlands, for example in the Simien Mountains.",
  ],
  [
    "Which large antelope, found only in Ethiopia, lives mainly in the Bale and Arsi mountains?",
    "The mountain nyala",
    ["The Walia ibex", "The Beisa oryx", "Swayne's hartebeest"],
    "The mountain nyala is endemic to Ethiopia and lives mainly in the highlands of Bale and Arsi.",
  ],
  [
    "Gambela National Park is known for the seasonal migration of which antelope?",
    "The white-eared kob",
    ["The mountain nyala", "The Walia ibex", "The gerenuk"],
    "Large herds of white-eared kob migrate between South Sudan and the Gambela area.",
  ],
];

const MINERALS: ReadonlyArray<readonly [string, string]> = [
  ["Lega Dembi, near Adola in the south", "gold"],
  ["Kenticha, in the Guji zone", "tantalum"],
  ["Dallol, in the Danakil Depression", "potash"],
  ["Calub and Hilala, in the Ogaden", "natural gas"],
  ["Wegel Tena, in Wollo", "opal"],
  ["Yayu, in Illubabor", "coal"],
];

const waterGens: Generator[] = [
  gen("discharge", (r) => {
    const type = r.int(0, 2);
    if (type === 0) {
      const width = r.int(8, 60);
      const depth = r.int(5, 40) / 10;
      const speed = r.int(3, 25) / 10;
      const area = width * depth;
      const q = area * speed;
      return numItem({
        q: `A river channel is ${width} m wide and ${f1(depth)} m deep on average, and the water flows at ${f1(speed)} m/s. What is the river's discharge?`,
        ans: q,
        wrong: [width * speed, area + speed, area / speed, area, depth * speed],
        format: (x) => `${f2(x)} m³/s`,
        why: `Discharge = cross-sectional area × velocity = (${width} × ${f1(depth)}) × ${f1(speed)} = ${f2(area)} × ${f1(speed)} = ${f2(q)} m³/s.`,
      });
    }
    if (type === 1) {
      const q = r.int(5, 400);
      const perDay = q * 86400;
      const million = (x: number) => `${f2(x / 1e6)} million m³`;
      return numItem({
        q: `A river's average discharge is ${n(q)} m³/s. How much water flows past a point in one day? (One day has 86,400 seconds.)`,
        ans: perDay,
        wrong: [q * 3600, q * 1440, perDay * 10, q * 24],
        format: million,
        why: `${n(q)} m³/s × 86,400 s = ${n(perDay)} m³ = ${million(perDay)}.`,
      });
    }
    const area = r.int(20, 300);
    const speed = r.int(4, 30) / 10;
    const q = Math.round(area * speed);
    const v = q / area;
    return numItem({
      q: `A river's discharge is ${n(q)} m³/s where its channel has a cross-sectional area of ${n(area)} m². What is the average speed of the water there?`,
      ans: v,
      wrong: [area / q, v * 10, v / 10, v * 2],
      format: (x) => `${f2(x)} m/s`,
      why: `Velocity = discharge ÷ cross-sectional area = ${n(q)} ÷ ${n(area)} ${eq(v, 2)} ${f2(v)} m/s.`,
    });
  }),

  gen("catchment", (r) => {
    const rain = r.int(40, 160) * 10;
    const area = r.int(5, 120) * 10;
    const volume = rain * area * 1000;
    const million = (x: number) => `${f2(x / 1e6)} million m³`;
    if (r.next() < 0.5) {
      return numItem({
        q: `Suppose ${n(rain)} mm of rain falls in a year on a catchment of ${n(area)} km². What volume of water is that? (1 mm of rain on 1 km² is 1,000 m³.)`,
        ans: volume,
        wrong: [volume / 1000, volume * 10, rain * area, volume / 10],
        format: million,
        why: `${n(rain)} mm × ${n(area)} km² × 1,000 m³ = ${fixed(volume, 0)} m³ = ${million(volume)}.`,
      });
    }
    const share = r.int(10, 45);
    const runoff = (volume * share) / 100;
    return numItem({
      q: `Suppose ${n(rain)} mm of rain falls in a year on a catchment of ${n(area)} km², and ${share}% of it runs off into the river. How much water reaches the river? (1 mm of rain on 1 km² is 1,000 m³.)`,
      ans: runoff,
      wrong: [volume, volume - runoff, runoff / 10, runoff * 10],
      format: million,
      why: `Total rain = ${n(rain)} × ${n(area)} × 1,000 = ${fixed(volume, 0)} m³, and ${share}% of it is ${fixed(runoff, 0)} m³ = ${million(runoff)}.`,
    });
  }),

  gen("reservoir", (r) => {
    const capacity = r.int(5, 60) / 10;
    const inflow = r.int(4, 30) * 25;
    const seconds = (capacity * 1e9) / inflow;
    const days = seconds / 86400;
    return numItem({
      q: `Suppose a new reservoir holds ${f1(capacity)} billion m³ and its river brings in an average of ${n(inflow)} m³/s. Ignoring evaporation and water released downstream, about how many days would it take to fill? (One day has 86,400 seconds.)`,
      ans: days,
      wrong: [seconds / 3600, days * 24, days / 7, days * 10],
      format: (x) => `${f1(x)} days`,
      why: `${f1(capacity)} billion m³ ÷ ${n(inflow)} m³/s ≈ ${n(Math.round(seconds))} s, and ${n(Math.round(seconds))} ÷ 86,400 ≈ ${f1(days)} days.`,
    });
  }),

  pairGen("river-ends", RIVER_ENDS, {
    ask: (river) => `Which of these describes where ${river} ends?`,
    askReverse: (end) => `Which Ethiopian river ${end}?`,
    explain: (river, end) => `${cap(river)} ${end}.`,
    capitalize: true,
  }),

  listGen("dams", DAM_ITEMS),

  labelGen("lake-origins", LAKE_ORIGINS, {
    ask: (lake) => `How was ${lake} formed?`,
    explain: (lake, how) => `${lake} was formed ${how}`,
    capitalize: true,
  }),

  listGen("lakes", LAKE_ITEMS),

  listGen("wildlife", WILDLIFE),

  groupGen(
    "resource-types",
    {
      "a renewable resource": [
        "forests",
        "wind",
        "sunlight",
        "the flow of rivers",
        "fish in lakes",
      ],
      "a non-renewable resource": ["gold", "potash", "natural gas", "coal", "tantalum"],
    },
    {
      // No "NOT" form: "NOT a non-renewable resource" would be a double negative.
      ask: (label) => `Which of these is ${label}?`,
      capitalize: true,
    },
  ),

  pairGen("minerals", MINERALS, {
    ask: (place) => `Which mineral resource is found at ${place}?`,
    askReverse: (mineral) => `Where in Ethiopia is a well-known deposit of ${mineral} found?`,
    explain: (place, mineral) => `${cap(place)}: ${mineral}.`,
    capitalize: true,
  }),
];

// ─── ch-3 Population Dynamics ───────────────────────────────────────────────────────────────

const populationFacts: FactRow[] = [
  [
    "the crude birth rate",
    "the number of live births in a year for every 1,000 people in a population",
    undefined,
    "measure",
  ],
  [
    "the crude death rate",
    "the number of deaths in a year for every 1,000 people in a population",
    undefined,
    "measure",
  ],
  [
    "the rate of natural increase",
    "the birth rate minus the death rate, usually given as a percentage and ignoring migration",
    undefined,
    "measure",
  ],
  [
    "the total fertility rate",
    "the average number of children a woman would have in her lifetime if the current birth rates at each age stayed the same",
    undefined,
    "measure",
  ],
  [
    "the infant mortality rate",
    "the number of babies who die before their first birthday for every 1,000 live births in a year",
    undefined,
    "measure",
  ],
  [
    "life expectancy at birth",
    "the average number of years a newborn baby can expect to live if current death rates stay the same",
    undefined,
    "measure",
  ],
  [
    "the dependency ratio",
    "the number of people aged under 15 or 65 and over for every 100 people aged 15 to 64",
    undefined,
    "measure",
  ],
  [
    "the sex ratio",
    "the number of males for every 100 females in a population",
    undefined,
    "measure",
  ],
  ["population density", "the number of people per square kilometre of land", undefined, "measure"],
  [
    "push factors",
    "conditions that drive people away from where they live, such as drought, shortage of land or conflict",
    undefined,
    "migration",
  ],
  [
    "pull factors",
    "attractions that draw people to a new place, such as jobs, schools and health services",
    undefined,
    "migration",
  ],
  [
    "rural-urban migration",
    "the movement of people from the countryside to towns and cities to live",
    "A young farmer from a village in Wolaita moves to Hawassa for good to work in an industrial park.",
    "migration",
  ],
  [
    "seasonal migration",
    "moving away for part of each year, for example to work on harvests elsewhere, and then returning home",
    "Every harvest season, labourers from the highlands travel to the sesame farms of Humera and return home afterwards.",
    "migration",
  ],
  ["emigration", "leaving one's own country to live in another country", undefined, "migration"],
  ["immigration", "arriving in a new country to live there", undefined, "migration"],
  [
    "net migration",
    "the number of people moving into an area minus the number moving out",
    undefined,
    "migration",
  ],
  [
    "Malthusian theory",
    "the idea that population tends to grow geometrically while food supply grows only arithmetically, so famine, disease and war eventually check growth",
    undefined,
    "theory",
  ],
  [
    "Boserup's theory",
    "the idea that population pressure pushes farmers to adopt more intensive methods, so food production rises along with population",
    undefined,
    "theory",
  ],
  [
    "the demographic transition model",
    "a model of how countries move from high birth and death rates to low birth and death rates as they develop",
    undefined,
    "theory",
  ],
  [
    "the neo-Malthusian view",
    "the modern view that rapid population growth strains resources and the environment, so family planning is needed",
    undefined,
    "theory",
  ],
  [
    "optimum population",
    "the number of people that gives the highest standard of living with the resources and technology available",
    undefined,
    "size",
  ],
  [
    "overpopulation",
    "a situation in which an area has more people than its resources and technology can support at a decent standard of living",
    undefined,
    "size",
  ],
  [
    "underpopulation",
    "a situation in which an area has too few people to make full use of its resources",
    undefined,
    "size",
  ],
  [
    "carrying capacity",
    "the largest population that an environment can support over time without being damaged",
    undefined,
    "size",
  ],
  [
    "a population pyramid",
    "a bar chart showing the number or percentage of males and females in each age group of a population",
    undefined,
    "structure",
  ],
  [
    "an ageing population",
    "a population in which the share of older people keeps rising as birth rates fall and people live longer",
    undefined,
    "structure",
  ],
  [
    "a youthful population",
    "a population with a large share of children and young people, the result of high birth rates",
    undefined,
    "structure",
  ],
  [
    "the demographic dividend",
    "the boost to economic growth that becomes possible when falling birth rates raise the working-age share of the population",
    undefined,
    "structure",
  ],
];

const TRANSITION_STAGES: Readonly<Record<string, readonly string[]>> = {
  "stage 1 (high stationary)": [
    "Birth rates and death rates are both high, and the death rate swings up and down with famines and epidemics, so the population grows very slowly.",
    "High birth rates and high death rates nearly cancel out, and life expectancy is short.",
  ],
  "stage 2 (early expanding)": [
    "The death rate falls quickly thanks to better food, clean water and vaccination, while the birth rate stays high, so the population grows rapidly.",
    "Births remain high, but deaths have started to fall sharply, opening a wide gap between the two rates.",
  ],
  "stage 3 (late expanding)": [
    "The birth rate begins to fall as more children survive, girls stay longer in school and family planning spreads, so growth starts to slow.",
    "The death rate is already low and the birth rate is now falling steadily, so the gap between them narrows.",
  ],
  "stage 4 (low stationary)": [
    "Birth rates and death rates are both low and roughly equal, so the population is fairly stable.",
    "Low birth rates and low death rates nearly cancel out, and life expectancy is long.",
  ],
  "stage 5 (declining)": [
    "The birth rate has fallen below the death rate, so the population is slowly getting smaller and older.",
  ],
};

const STAGE_NOTES: Readonly<Record<string, string>> = {
  "stage 1 (high stationary)": "high birth and death rates, very slow growth",
  "stage 2 (early expanding)": "high birth rate, falling death rate, rapid growth",
  "stage 3 (late expanding)": "falling birth rate, low death rate, slowing growth",
  "stage 4 (low stationary)": "low birth and death rates, stable population",
  "stage 5 (declining)": "birth rate below death rate, shrinking population",
};

const POPULATION_DATA: readonly FixedItem[] = [
  [
    "In which year did Ethiopia carry out its first national population and housing census?",
    "1984",
    ["1974", "1994", "2007"],
    "Ethiopia's first national population and housing census was held in 1984, the second in 1994 and the third in 2007.",
  ],
  [
    "In which year was Ethiopia's second national population and housing census held?",
    "1994",
    ["1984", "2000", "2007"],
    "The national censuses were held in 1984, 1994 and 2007; the second was in 1994.",
  ],
  [
    "In which year was Ethiopia's third national population and housing census held?",
    "2007",
    ["1994", "2005", "2012"],
    "The national censuses were held in 1984, 1994 and 2007; the third was in 2007.",
  ],
  [
    "A population pyramid with a wide base that narrows quickly towards the top shows what?",
    "High birth rates and a young, fast-growing population",
    [
      "Low birth rates and an ageing population",
      "A stable population with similar numbers in every age group",
      "A population shrinking because deaths exceed births",
    ],
    "A wide base means many children, which comes from high birth rates; the quick narrowing shows a young, fast-growing population.",
  ],
  [
    "A population pyramid that is narrower at the base than in the middle shows what?",
    "Falling birth rates, so there are fewer children than young adults",
    [
      "High birth rates and a young, fast-growing population",
      "High death rates among children only",
      "Heavy immigration of children",
    ],
    "A base narrower than the middle means fewer recent births than in earlier years: birth rates have fallen.",
  ],
  [
    "What is shown on the two axes of a population pyramid?",
    "Age groups, and the number or percentage of males and females in each",
    [
      "Birth rates and death rates over time",
      "Population and land area",
      "Income and years of schooling",
    ],
    "A population pyramid shows age groups on the vertical axis and the number or share of males (one side) and females (the other) on the horizontal axis.",
  ],
  [
    "What is the main purpose of a population census?",
    "To count every person in the country and record their characteristics at a set time",
    [
      "To estimate the population from a small sample of households",
      "To register births and deaths as they happen",
      "To count only the people who are eligible to vote",
    ],
    "A census is a complete count of the whole population at one time, with details such as age, sex and occupation.",
  ],
  [
    "Which source records births, deaths and marriages continuously as they happen?",
    "Vital (civil) registration",
    ["A population census", "A sample survey", "A population projection"],
    "Vital registration records each birth, death and marriage as it occurs; a census is a count made at one time.",
  ],
];

const populationGens: Generator[] = [
  gen("vital-rates", (r) => {
    const type = r.int(0, 2);
    const pop = r.int(20, 400) * 1000;
    if (type === 0) {
      const births = Math.round((pop * r.int(180, 420)) / 10000);
      const rate = (births / pop) * 1000;
      return numItem({
        q: `Suppose a district of ${n(pop)} people records ${n(births)} live births in a year. What is its crude birth rate?`,
        ans: rate,
        wrong: [rate / 10, rate * 10, pop / births, rate / 100],
        format: (x) => `${f1(x)} per 1,000`,
        why: `Crude birth rate = births ÷ population × 1,000 = ${n(births)} ÷ ${n(pop)} × 1,000 ${eq(rate, 1)} ${f1(rate)} per 1,000.`,
      });
    }
    if (type === 1) {
      const cbr = r.int(200, 450) / 10;
      const cdr = r.int(50, 150) / 10;
      const rni = (cbr - cdr) / 10;
      return numItem({
        q: `Suppose a country has a crude birth rate of ${f1(cbr)} per 1,000 and a crude death rate of ${f1(cdr)} per 1,000. What is its rate of natural increase?`,
        ans: rni,
        wrong: [cbr - cdr, (cbr + cdr) / 10, (cbr - cdr) / 100, cbr / 10],
        format: (x) => `${f2(x)}%`,
        why: `Rate of natural increase = (birth rate − death rate) ÷ 10 = (${f1(cbr)} − ${f1(cdr)}) ÷ 10 = ${f2(rni)}% a year.`,
      });
    }
    const cbr = r.int(20, 45);
    const cdr = r.int(5, 15);
    const growth = (pop * (cbr - cdr)) / 1000;
    return numItem({
      q: `Suppose a district of ${n(pop)} people has a crude birth rate of ${cbr} per 1,000 and a crude death rate of ${cdr} per 1,000. Ignoring migration, by how many people does its population grow in a year?`,
      ans: growth,
      wrong: [(pop * cbr) / 1000, (pop * (cbr + cdr)) / 1000, (pop * (cbr - cdr)) / 100, cbr - cdr],
      format: n,
      why: `Births − deaths = ${n(pop)} × (${cbr} − ${cdr}) ÷ 1,000 = ${n(growth)} people.`,
    });
  }),

  gen("doubling", (r) => {
    if (r.next() < 0.6) {
      const rate = r.int(5, 40) / 10;
      const years = 70 / rate;
      return numItem({
        q: `Suppose a population grows by a steady ${f1(rate)}% a year. Using the rule of 70, about how many years will it take to double?`,
        ans: years,
        wrong: [years / 2, years * 2, 100 / rate, 70 * rate],
        format: (x) => `${f1(x)} years`,
        why: `Doubling time ≈ 70 ÷ growth rate = 70 ÷ ${f1(rate)} ${eq(years, 1)} ${f1(years)} years.`,
      });
    }
    const years = r.pick([20, 25, 28, 35, 40, 50, 70, 100]);
    const rate = 70 / years;
    return numItem({
      q: `Using the rule of 70, what steady yearly growth rate would make a population double in ${years} years?`,
      ans: rate,
      wrong: [rate * 2, rate / 2, 100 / years, years / 70],
      format: (x) => `${f2(x)}%`,
      why: `Growth rate ≈ 70 ÷ doubling time = 70 ÷ ${years} = ${f2(rate)}% a year.`,
    });
  }),

  gen("dependency", (r) => {
    const total = r.int(40, 400) * 1000;
    const young = (total * r.int(28, 48)) / 100;
    const old = (total * r.int(2, 9)) / 100;
    const working = total - young - old;
    const setup = `Suppose a district's population is made up of ${n(young)} people aged 0–14, ${n(working)} aged 15–64 and ${n(old)} aged 65 and over.`;
    const show = (x: number) => f1(x);
    const type = r.int(0, 2);
    if (type === 0) {
      const ratio = ((young + old) / working) * 100;
      return numItem({
        q: `${setup} What is its dependency ratio?`,
        ans: ratio,
        wrong: [
          ((young + old) / total) * 100,
          (working / (young + old)) * 100,
          (young / working) * 100,
        ],
        format: show,
        why: `Dependency ratio = (aged 0–14 + aged 65 and over) ÷ aged 15–64 × 100 = (${n(young)} + ${n(old)}) ÷ ${n(working)} × 100 ${eq(ratio, 1)} ${show(ratio)} dependants for every 100 people of working age.`,
      });
    }
    if (type === 1) {
      const ratio = (young / working) * 100;
      return numItem({
        q: `${setup} What is its youth (child) dependency ratio?`,
        ans: ratio,
        wrong: [((young + old) / working) * 100, (young / total) * 100, (working / young) * 100],
        format: show,
        why: `Youth dependency ratio = aged 0–14 ÷ aged 15–64 × 100 = ${n(young)} ÷ ${n(working)} × 100 ${eq(ratio, 1)} ${show(ratio)}.`,
      });
    }
    const ratio = (old / working) * 100;
    return numItem({
      q: `${setup} What is its old-age dependency ratio?`,
      ans: ratio,
      wrong: [((young + old) / working) * 100, (old / total) * 100, (old / young) * 100],
      format: show,
      why: `Old-age dependency ratio = aged 65 and over ÷ aged 15–64 × 100 = ${n(old)} ÷ ${n(working)} × 100 ${eq(ratio, 1)} ${show(ratio)}.`,
    });
  }),

  gen("sex-ratio", (r) => {
    if (r.next() < 0.5) {
      const females = r.int(200, 5000) * 10;
      const males = Math.round((females * r.int(90, 110)) / 100);
      const ratio = (males / females) * 100;
      return numItem({
        q: `Suppose a town has ${n(males)} males and ${n(females)} females. What is its sex ratio?`,
        ans: ratio,
        wrong: [(females / males) * 100, (males / (males + females)) * 100, ratio / 10],
        format: (x) => f1(x),
        why: `Sex ratio = males ÷ females × 100 = ${n(males)} ÷ ${n(females)} × 100 ${eq(ratio, 1)} ${f1(ratio)} males for every 100 females.`,
      });
    }
    const ratio = r.int(92, 108);
    const k = r.int(100, 3000);
    const total = (100 + ratio) * k;
    const males = ratio * k;
    return numItem({
      q: `Suppose a district of ${n(total)} people has a sex ratio of ${ratio} (males for every 100 females). How many males live there?`,
      ans: males,
      wrong: [100 * k, Math.round((total * ratio) / 100), Math.round(total / 2)],
      format: n,
      why: `Out of every ${100 + ratio} people, ${ratio} are male: ${n(total)} × ${ratio} ÷ ${100 + ratio} = ${n(males)} males.`,
    });
  }),

  gen("density", (r) => {
    const pop = r.int(50, 900) * 1000;
    if (r.next() < 0.5) {
      const area = r.int(400, 9000);
      const density = pop / area;
      return numItem({
        q: `Suppose a zone has ${n(pop)} people living on ${n(area)} km². What is its population density?`,
        ans: density,
        wrong: [density / 10, density * 10, (area / pop) * 1000, density / 100],
        format: (x) => `${f1(x)} people per km²`,
        why: `Population density = population ÷ area = ${n(pop)} ÷ ${n(area)} ${eq(density, 1)} ${f1(density)} people per km².`,
      });
    }
    const area = r.int(4, 90) * 100;
    const arableShare = r.int(15, 60);
    const arable = (area * arableShare) / 100;
    const density = pop / arable;
    return numItem({
      q: `Suppose a zone has ${n(pop)} people and ${n(area)} km² of land, of which ${arableShare}% is cultivable. What is its physiological density (people per km² of cultivable land)?`,
      ans: density,
      wrong: [pop / area, pop / (area - arable), (density * arableShare) / 100, density / 10],
      format: (x) => `${f1(x)} people per km²`,
      why: `Cultivable land = ${n(area)} × ${arableShare}% = ${n(arable)} km², and ${n(pop)} ÷ ${n(arable)} ${eq(density, 1)} ${f1(density)} people per km² of cultivable land.`,
    });
  }),

  gen("projection", (r) => {
    const p0 = r.int(20, 300) * 1000;
    const rate = r.int(15, 35) / 10;
    const years = r.int(3, 10);
    const growth = 1 + rate / 100;
    const near10 = (x: number) => Math.round(x / 10) * 10;
    const exact = p0 * growth ** years;
    return numItem({
      q: `Suppose a town of ${n(p0)} people grows by ${f1(rate)}% a year, compounded yearly. Using P = P₀(1 + r)ᵗ, what will its population be after ${years} years, to the nearest 10?`,
      ans: near10(exact),
      wrong: [
        near10(p0 * (1 + (rate / 100) * years)),
        near10(p0 * growth ** (years - 1)),
        near10(p0 * growth ** (years + 1)),
      ],
      format: n,
      why: `P = ${n(p0)} × ${fixed(growth, 3)}${sup(years)} = ${n(p0)} × ${fixed(growth ** years, 5)} ≈ ${n(near10(exact))}.`,
    });
  }),

  gen("census-change", (r) => {
    const before = r.int(30, 400) * 1000;
    const years = r.int(5, 15);
    const change = years * r.int(50, 3000);
    const after = before + change;
    if (r.next() < 0.5) {
      const percent = (change / before) * 100;
      return numItem({
        q: `Suppose two censuses ${years} years apart counted ${n(before)} and then ${n(after)} people in a district. By what percentage did its population grow between them?`,
        ans: percent,
        wrong: [(change / after) * 100, percent / years, (after / before) * 100],
        format: pct1,
        why: `Growth = (${n(after)} − ${n(before)}) ÷ ${n(before)} × 100 = ${n(change)} ÷ ${n(before)} × 100 ${eq(percent, 1)} ${pct1(percent)}.`,
      });
    }
    const perYear = change / years;
    return numItem({
      q: `Suppose two censuses ${years} years apart counted ${n(before)} and then ${n(after)} people in a district. On average, by how many people did its population grow each year?`,
      ans: perYear,
      wrong: [change, after / years, change / (years + 1)],
      format: (x) => n(Math.round(x)),
      why: `(${n(after)} − ${n(before)}) ÷ ${years} = ${n(change)} ÷ ${years} = ${n(perYear)} people a year.`,
    });
  }),

  gen("net-migration", (r) => {
    const pop = r.int(50, 600) * 1000;
    // Yearly flows of 0.5–4% of the population keep the rates within realistic bounds.
    const inflow = Math.round((pop * r.int(5, 40)) / 10000) * 10;
    const outflow = Math.round((pop * r.int(5, 40)) / 10000) * 10;
    if (inflow === outflow) return null;
    const net = inflow - outflow;
    if (r.next() < 0.5) {
      const words = (x: number) =>
        x >= 0
          ? `A net gain of ${plural(x, "person", "people")}`
          : `A net loss of ${plural(-x, "person", "people")}`;
      return numItem({
        q: `Suppose ${n(inflow)} people moved into a town last year and ${n(outflow)} moved out. What was its net migration?`,
        ans: net,
        wrong: [-net, inflow + outflow, -(inflow + outflow)],
        format: words,
        why: `Net migration = in-migrants − out-migrants = ${n(inflow)} − ${n(outflow)} = ${net >= 0 ? n(net) : `−${n(-net)}`}, ${net >= 0 ? "a net gain" : "a net loss"}.`,
      });
    }
    const rate = (net / pop) * 1000;
    const show = (x: number) => `${x >= 0 ? "" : "−"}${f2(Math.abs(x))} per 1,000`;
    return numItem({
      q: `Suppose a town of ${n(pop)} people gained ${n(inflow)} in-migrants and lost ${n(outflow)} out-migrants in a year. What was its net migration rate?`,
      ans: rate,
      wrong: [-rate, ((inflow + outflow) / pop) * 1000, rate / 10],
      format: show,
      why: `Net migration rate = (in − out) ÷ population × 1,000 = (${n(inflow)} − ${n(outflow)}) ÷ ${n(pop)} × 1,000 ${eq(rate, 2)} ${show(rate)}.`,
    });
  }),

  labelGen("transition-stages", TRANSITION_STAGES, {
    ask: (description) =>
      `Which stage of the demographic transition model does this describe? ${description}`,
    explain: (_description, stage) => `This describes ${stage}: ${STAGE_NOTES[stage]}`,
    capitalize: true,
  }),

  listGen("population-data", POPULATION_DATA),

  groupGen(
    "push-pull",
    {
      "a push factor": [
        "repeated drought that ruins harvests",
        "a shortage of farmland as families grow",
        "conflict and insecurity",
        "a lack of schools and clinics in the village",
      ],
      "a pull factor": [
        "jobs in factories and offices in the city",
        "access to universities and colleges",
        "better hospitals and health services",
        "relatives already settled in the city who can help newcomers",
      ],
    },
    {
      ask: (label) => `In rural-urban migration, which of these is ${label}?`,
      askNot: (label) => `In rural-urban migration, which of these is NOT ${label}?`,
      explainMembers: (items, label) => `${listJoin(items)} are each ${label}`,
      capitalize: true,
    },
  ),
];

// ─── ch-4 Regional Studies ──────────────────────────────────────────────────────────────────

const regionFacts: FactRow[] = [
  [
    "a formal (uniform) region",
    "an area that shares one or more characteristics, such as a climate, crop or language, throughout",
    "The area where enset is the main staple food is treated as one region because the same crop dominates everywhere in it.",
    "region",
  ],
  [
    "a functional (nodal) region",
    "an area organised around a central place and tied to it by flows such as trade, commuting or transport",
    "The villages whose traders and shoppers travel daily by bus to Adama's markets form one region around the city.",
    "region",
  ],
  [
    "a perceptual (vernacular) region",
    "an area that people believe exists as part of their sense of identity, without precise official boundaries",
    "People speak of 'the south' of the country, although no two people draw its edge in the same place.",
    "region",
  ],
  [
    "the core",
    "the central, most developed part of a country, where industry, investment and government are concentrated",
    undefined,
    "region",
  ],
  [
    "the periphery",
    "the outlying, less developed areas of a country that depend on its central area for capital and services",
    undefined,
    "region",
  ],
  [
    "regionalization",
    "the process of dividing a large area into smaller regions using chosen criteria such as relief, climate or language",
    undefined,
    "region",
  ],
  [
    "the Horn of Africa",
    "the peninsula of north-east Africa that juts into the Arabian Sea, usually taken to mean Ethiopia, Eritrea, Djibouti and Somalia",
    undefined,
    "place",
  ],
  [
    "the Bab-el-Mandeb",
    "the narrow strait between Djibouti and Eritrea on one side and Yemen on the other, linking the Red Sea with the Gulf of Aden",
    undefined,
    "place",
  ],
  [
    "the Gulf of Aden",
    "the arm of the sea between Somalia and Yemen that opens eastwards into the Arabian Sea",
    undefined,
    "place",
  ],
  [
    "the Red Sea",
    "the long, narrow sea between north-east Africa and the Arabian Peninsula, linked to the Mediterranean by the Suez Canal",
    undefined,
    "place",
  ],
  [
    "the Afar Triangle",
    "the low, hot, triangular region in north-east Ethiopia where three rift systems meet",
    undefined,
    "place",
  ],
  [
    "the Ogaden",
    "the dry south-eastern lowland of Ethiopia, in the Somali Region, used mainly by pastoralists",
    undefined,
    "place",
  ],
  [
    "enset",
    "a drought-tolerant, banana-like perennial plant whose starchy stem and corm are a staple food in south-central and southwestern Ethiopia",
    undefined,
    "crop",
  ],
  ["teff", "a tiny-grained cereal native to Ethiopia, used to make injera", undefined, "crop"],
  [
    "arabica coffee",
    "the coffee species that originated in the forests of southwestern Ethiopia",
    undefined,
    "crop",
  ],
  [
    "khat",
    "a stimulant leaf grown widely in the eastern highlands, chewed locally and exported to neighbouring countries",
    undefined,
    "crop",
  ],
  [
    "sesame",
    "an oilseed grown widely in the northwestern lowlands around Humera and exported in large amounts",
    undefined,
    "crop",
  ],
  [
    "a landlocked country",
    "a country with no coastline, which must use its neighbours' ports for sea trade",
    undefined,
    "position",
  ],
  [
    "a transit corridor",
    "a road or rail route through a neighbouring country that a landlocked country uses to reach a port",
    undefined,
    "position",
  ],
  [
    "a dry port",
    "an inland terminal linked by road or rail to a seaport, where imports and exports are cleared through customs",
    undefined,
    "position",
  ],
  [
    "a strategic chokepoint",
    "a narrow sea passage, such as a strait, that much of the world's shipping must pass through",
    undefined,
    "position",
  ],
];

const SCALES = [25000, 50000, 100000, 250000, 500000, 1000000, 2000000];

const FARMING_SYSTEMS: Readonly<Record<string, readonly string[]>> = {
  "the seed-farming (plough) complex": [
    "Farmers in the northern highlands plough their fields with oxen and sow teff, barley and wheat.",
    "Cereals and pulses grown from seed on ox-ploughed fields are the basis of the diet.",
  ],
  "the enset-planting complex": [
    "Households in the Gurage and Sidama areas grow a banana-like plant around their homes as their main staple.",
    "The stem and corm of a perennial plant are scraped and fermented to make kocho, the main food.",
  ],
  "the pastoral complex": [
    "Afar herders move their camels and goats between wells and grazing areas with the seasons.",
    "Borana families depend mainly on cattle, watering them at deep traditional wells in the dry season.",
    "Somali families rely on camel milk and move long distances in search of pasture.",
  ],
  "shifting cultivation": [
    "Farmers in the western lowlands clear and burn a patch of woodland, farm it for a few years and then move on.",
    "Fields are abandoned after a few harvests so that the bush can grow back and restore the soil.",
  ],
};

const WORLD_HERITAGE: ReadonlyArray<readonly [string, string]> = [
  ["Aksum", "the tall carved obelisks (stelae) and ruins of an ancient trading kingdom's capital"],
  ["Lalibela", "eleven medieval churches carved out of solid rock"],
  ["Fasil Ghebbi in Gondar", "a walled royal compound of castles built from the 17th century"],
  ["Harar Jugol", "a walled historic Muslim city with many mosques and shrines"],
  [
    "the Simien Mountains National Park",
    "dramatic eroded peaks and gorges and rare animals such as the Walia ibex",
  ],
  [
    "the Lower Valley of the Awash",
    "the fossil site where the 3.2-million-year-old skeleton known as Lucy was found",
  ],
  [
    "the Lower Valley of the Omo",
    "deposits that hold some of the oldest known fossils of modern humans",
  ],
  ["Tiya", "carved standing stones that mark an ancient burial ground south of Addis Ababa"],
  ["the Konso cultural landscape", "dry-stone terraces and walled hilltop towns in the south"],
];

const HORN_ITEMS: readonly FixedItem[] = [
  [
    "Which river forms part of Ethiopia's border with Kenya?",
    "The Dawa",
    ["The Awash", "The Abay", "The Mereb"],
    "The Dawa forms part of the Ethiopia–Kenya border before it joins the Genale to form the Juba.",
  ],
  [
    "Which river forms part of Ethiopia's border with Eritrea?",
    "The Mereb",
    ["The Awash", "The Dawa", "The Omo"],
    "The Mereb (and, further west, the Tekeze) forms part of the Ethiopia–Eritrea border.",
  ],
  [
    "Which river forms part of Ethiopia's border with South Sudan?",
    "The Akobo",
    ["The Awash", "The Mereb", "The Wabi Shebelle"],
    "The Akobo forms part of the Ethiopia–South Sudan border in the Gambela area.",
  ],
  [
    "Which lake lies mostly in Kenya but has its northern tip in Ethiopia, where the Omo River enters it?",
    "Lake Turkana",
    ["Lake Victoria", "Lake Abaya", "Lake Tana"],
    "The northern end of Lake Turkana, with the Omo delta, lies in Ethiopia; most of the lake is in Kenya.",
  ],
  [
    "Ethiopia's standard time is East Africa Time. How many hours ahead of Coordinated Universal Time (UTC) is it?",
    "3 hours",
    ["2 hours", "4 hours", "1 hour"],
    "East Africa Time is UTC+3.",
  ],
  [
    "The Horn of Africa is also known by which other name?",
    "The Somali Peninsula",
    ["The Arabian Peninsula", "The Sinai Peninsula", "The Cape Peninsula"],
    "The Horn of Africa is also called the Somali Peninsula.",
  ],
  [
    "Which country lies across the Bab-el-Mandeb from Djibouti?",
    "Yemen",
    ["Oman", "Egypt", "Sudan"],
    "Yemen, at the south-western corner of the Arabian Peninsula, faces Djibouti and Eritrea across the Bab-el-Mandeb.",
  ],
  [
    "Which of Ethiopia's neighbours became independent from France in 1977?",
    "Djibouti",
    ["Eritrea", "Somalia", "South Sudan"],
    "Djibouti, formerly French Somaliland, became independent from France in 1977.",
  ],
  [
    "Somalia became independent in 1960 when which two territories united?",
    "British Somaliland and Italian Somaliland",
    [
      "French Somaliland and Italian Somaliland",
      "British Somaliland and Eritrea",
      "Italian Somaliland and the Ogaden",
    ],
    "In 1960 British Somaliland and the Italian-administered territory of Somalia united to form the Somali Republic.",
  ],
  [
    "Eritrea was a colony of which European country until 1941?",
    "Italy",
    ["Britain", "France", "Portugal"],
    "Italy ruled Eritrea from 1890 until 1941, when British forces took over.",
  ],
];

const regionGens: Generator[] = [
  gen("map-scale", (r) => {
    const type = r.int(0, 3);
    const scale = r.pick(SCALES);
    const kmPerCm = scale / 100000;
    const km = (x: number) => `${fixed(x, 3)} km`;
    if (type === 0) {
      const cm = r.int(12, 180) / 10;
      const real = cm * kmPerCm;
      return numItem({
        q: `On a map with a scale of 1:${n(scale)}, two towns are ${f1(cm)} cm apart. What is the real distance between them?`,
        ans: real,
        wrong: [real * 10, real / 10, real * 100, real / 100],
        format: km,
        why: `${f1(cm)} cm × ${n(scale)} = ${n(Math.round(cm * scale))} cm on the ground, and 100,000 cm = 1 km, so the distance is ${km(real)}.`,
      });
    }
    if (type === 1) {
      const cm = r.int(12, 180) / 10;
      const real = cm * kmPerCm;
      return numItem({
        q: `Two towns are ${km(real)} apart. How far apart will they be on a map with a scale of 1:${n(scale)}?`,
        ans: cm,
        wrong: [cm * 10, cm / 10, cm * 100],
        format: (x) => `${fixed(x, 2)} cm`,
        why: `${km(real)} = ${n(Math.round(real * 100000))} cm, and ${n(Math.round(real * 100000))} ÷ ${n(scale)} = ${fixed(cm, 2)} cm.`,
      });
    }
    if (type === 2) {
      const cm = r.int(2, 20);
      const real = cm * kmPerCm;
      const others = SCALES.filter((s) => s !== scale);
      return textItem(
        `On a map, a road ${km(real)} long is drawn ${cm} cm long. What is the scale of the map?`,
        `1:${n(scale)}`,
        r.shuffle(others).map((s) => `1:${n(s)}`),
        `${km(real)} = ${n(Math.round(real * 100000))} cm, and ${n(Math.round(real * 100000))} ÷ ${cm} = ${n(scale)}, so the scale is 1:${n(scale)}.`,
      );
    }
    return numItem({
      q: `On a map with a scale of 1:${n(scale)}, 1 cm on the map stands for how far on the ground?`,
      ans: kmPerCm,
      wrong: [kmPerCm * 10, kmPerCm / 10, kmPerCm * 100],
      format: km,
      why: `1 cm stands for ${n(scale)} cm, and 100,000 cm = 1 km, so 1 cm stands for ${km(kmPerCm)}.`,
    });
  }),

  gen("map-area", (r) => {
    const scale = r.pick([25000, 50000, 100000, 250000]);
    const kmPerCm = scale / 100000;
    const perSquare = kmPerCm * kmPerCm;
    const cm2 = r.int(2, 60);
    const area = cm2 * perSquare;
    const show = (x: number) => `${fixed(x, 4)} km²`;
    return numItem({
      q: `On a map with a scale of 1:${n(scale)}, a lake covers ${cm2} cm². What is its real area?`,
      ans: area,
      wrong: [cm2 * kmPerCm, area * 100, area / 100, area * 10],
      format: show,
      why: `1 cm stands for ${fixed(kmPerCm, 4)} km, so 1 cm² stands for ${fixed(kmPerCm, 4)} × ${fixed(kmPerCm, 4)} = ${show(perSquare)}; ${cm2} × ${fixed(perSquare, 4)} = ${show(area)}.`,
    });
  }),

  gen("solar-time", (r) => {
    const west = r.int(33, 46);
    const east = r.int(west + 2, 48);
    const diff = east - west;
    if (r.next() < 0.4) {
      const minutes = diff * 4;
      return numItem({
        q: `The Earth turns through 15° of longitude every hour, or 1° every 4 minutes. What is the difference in local solar time between places on ${west}°E and ${east}°E?`,
        ans: minutes,
        wrong: [diff * 15, diff, diff * 60, minutes * 2],
        format: duration,
        why: `${east} − ${west} = ${diff}°, and ${diff} × 4 = ${minutes} minutes${minutes >= 60 ? ` (${duration(minutes)})` : ""}.`,
      });
    }
    const eastKnown = r.next() < 0.5;
    const base = r.int(7, 17) * 60 + r.pick([0, 0, 15, 30]);
    const known = eastKnown ? east : west;
    const asked = eastKnown ? west : east;
    const sign = eastKnown ? -1 : 1;
    const shift = diff * 4;
    const answer = base + sign * shift;
    return textItem(
      `When it is ${clock(base)} local solar time at a place on ${known}°E, what is the local solar time at a place on ${asked}°E? (Places further east have later solar time; 1° of longitude = 4 minutes.)`,
      clock(answer),
      [clock(base - sign * shift), clock(base + sign * diff * 15), clock(base + sign * diff * 60)],
      `The places are ${diff}° apart, which is ${diff} × 4 = ${shift} minutes. ${asked}°E is ${eastKnown ? "west" : "east"} of ${known}°E, so its solar time is ${eastKnown ? "earlier" : "later"}: ${clock(base)} ${eastKnown ? "−" : "+"} ${shift} minutes = ${clock(answer)}.`,
    );
  }),

  gen("latitude-distance", (r) => {
    const a = r.int(6, 28) / 2;
    const b = r.int(a * 2 + 2, 30) / 2;
    const d = b - a;
    const km = d * 111;
    return numItem({
      q: `Two places lie on the same line of longitude, one at ${deg(a)}N and the other at ${deg(b)}N. Taking 1° of latitude as about 111 km, about how far apart are they?`,
      ans: km,
      wrong: [d * 60, (a + b) * 111, km / 2, d * 1110],
      format: (x) => `${f1(x)} km`,
      why: `They are ${deg(b)} − ${deg(a)} = ${deg(d)} of latitude apart, and ${f1(d)} × 111 = ${f1(km)} km.`,
    });
  }),

  gen("compare-density", (r) => {
    const popA = r.int(20, 90) * 100000;
    const areaA = r.int(10, 60) * 1000;
    const popB = r.int(10, 60) * 100000;
    const areaB = r.int(20, 120) * 1000;
    const dA = popA / areaA;
    const dB = popB / areaB;
    if (dA / dB < 1.3) return null;
    const ratio = dA / dB;
    return numItem({
      q: `Suppose Zone A has ${n(popA)} people on ${n(areaA)} km² and Zone B has ${n(popB)} people on ${n(areaB)} km². How many times as densely populated as Zone B is Zone A?`,
      ans: ratio,
      wrong: [popA / popB, areaB / areaA, dB / dA, ratio * 10],
      format: (x) => `${f2(x)} times`,
      why: `Zone A has ${n(popA)} ÷ ${n(areaA)} ${eq(dA, 2)} ${f2(dA)} people per km² and Zone B has ${n(popB)} ÷ ${n(areaB)} ${eq(dB, 2)} ${f2(dB)}; (${n(popA)} ÷ ${n(areaA)}) ÷ (${n(popB)} ÷ ${n(areaB)}) ≈ ${f2(ratio)}.`,
    });
  }),

  pairGen(
    "capitals",
    [
      ["Ethiopia", "Addis Ababa"],
      ["Eritrea", "Asmara"],
      ["Somalia", "Mogadishu"],
      ["Kenya", "Nairobi"],
      ["South Sudan", "Juba"],
      ["Uganda", "Kampala"],
    ],
    {
      ask: (country) => `What is the capital city of ${country}?`,
      askReverse: (city) => `${city} is the capital of which country?`,
      explain: (country, city) => `${city} is the capital of ${country}.`,
    },
  ),

  groupGen(
    "neighbours",
    {
      "borders Ethiopia": ["Eritrea", "Djibouti", "Somalia", "Kenya", "South Sudan", "Sudan"],
      "does not border Ethiopia": ["Uganda", "Tanzania", "Yemen", "Egypt", "Chad", "Rwanda"],
    },
    {
      ask: (label) =>
        label === "borders Ethiopia"
          ? "Which of these countries shares a land border with Ethiopia?"
          : "Which of these countries does NOT share a land border with Ethiopia?",
      explain: (country, label) =>
        `${country} ${label === "borders Ethiopia" ? "borders" : "does not border"} Ethiopia`,
    },
  ),

  labelGen("farming-systems", FARMING_SYSTEMS, {
    ask: (description) =>
      `Which of Ethiopia's traditional farming systems does this describe? ${description}`,
    define: meaningOf,
    explain: (_description, system) => `This describes ${system}`,
    capitalize: true,
  }),

  pairGen("world-heritage", WORLD_HERITAGE, {
    ask: (site) => `What is ${site}, a UNESCO World Heritage site, best known for?`,
    askReverse: (feature) => `Which Ethiopian World Heritage site is known for ${feature}?`,
    explain: (site, feature) => `${cap(site)} is known for ${feature}.`,
    capitalize: true,
  }),

  listGen("horn-facts", HORN_ITEMS),
];

// ─── ch-5 Urbanization ──────────────────────────────────────────────────────────────────────

const urbanFacts: FactRow[] = [
  [
    "urbanization",
    "the increase in the share of a country's population that lives in towns and cities",
    undefined,
    "process",
  ],
  [
    "urban growth",
    "the increase in the total number of people living in towns, whether or not their share of the population rises",
    undefined,
    "process",
  ],
  [
    "urban sprawl",
    "the unplanned spread of a city's built-up area outwards into the surrounding farmland",
    undefined,
    "process",
  ],
  [
    "counter-urbanization",
    "the movement of people out of large cities to small towns and the countryside",
    "Retired civil servants leave the capital to live in a quiet small town in the countryside.",
    "process",
  ],
  [
    "suburbanization",
    "the growth of housing areas on the edge of a city as people move outwards from its centre but stay part of the city",
    undefined,
    "process",
  ],
  [
    "a primate city",
    "a country's largest city that is many times bigger than the next largest and dominates its economy and politics",
    undefined,
    "place",
  ],
  [
    "an informal settlement",
    "housing built without legal permission or planning, often lacking water, sanitation and secure ownership",
    "Families build houses on empty land at the city's edge without permits, water connections or title deeds.",
    "place",
  ],
  [
    "a conurbation",
    "a continuous urban area formed when neighbouring towns grow and merge into each other",
    undefined,
    "place",
  ],
  ["a megacity", "a metropolitan area with more than 10 million people", undefined, "place"],
  [
    "the central business district (CBD)",
    "the commercial heart of a city, with the most offices and shops and the highest land values",
    undefined,
    "place",
  ],
  [
    "an urban heat island",
    "a city area that is noticeably warmer than the surrounding countryside because of its buildings, roads and activity",
    "On calm nights the centre of a big city stays several degrees warmer than the farmland around it.",
    "place",
  ],
  [
    "a satellite town",
    "a smaller town near a large city that houses some of its workers and depends on it for many services",
    "Many people who work in the capital live in a smaller town nearby and travel in each day.",
    "place",
  ],
  [
    "central place theory",
    "Walter Christaller's theory explaining the number, size and spacing of settlements that serve the area around them",
    undefined,
    "theory",
  ],
  [
    "the concentric zone model",
    "Ernest Burgess's model of a city growing outwards in rings around its central business district",
    undefined,
    "theory",
  ],
  [
    "the sector model",
    "Homer Hoyt's model of a city growing in wedges along its main transport routes",
    undefined,
    "theory",
  ],
  [
    "the multiple nuclei model",
    "Harris and Ullman's model of a city growing around several separate centres instead of one",
    undefined,
    "theory",
  ],
  [
    "the rank-size rule",
    "the idea that the nth largest city in a country has about 1/n of the population of the largest city",
    undefined,
    "theory",
  ],
  [
    "site",
    "the actual land a settlement is built on, such as a hilltop, a river crossing or a spring",
    "A town was built on a hilltop beside a reliable spring, where it was easy to defend.",
    "settlement",
  ],
  [
    "situation",
    "the location of a settlement in relation to the routes, resources and other places around it",
    // No example: the stem "Which of the following does this situation illustrate?" would give it away.
    undefined,
    "settlement",
  ],
  [
    "threshold population",
    "the minimum number of customers needed to keep a shop or service in business",
    "A supermarket chain will only open a branch where at least 10,000 people live nearby.",
    "settlement",
  ],
  [
    "the range of a good",
    "the maximum distance people are willing to travel to buy a good or use a service",
    "People travel up to 50 km to see a specialist doctor, but only a few hundred metres to buy bread.",
    "settlement",
  ],
  [
    "a sphere of influence",
    "the area around a settlement whose people depend on it for services and trade",
    "Villagers from all around come to a town for its market, hospital and secondary school.",
    "settlement",
  ],
  [
    "a settlement hierarchy",
    "the ranking of settlements by size and by the number of services they offer, from hamlets up to cities",
    undefined,
    "settlement",
  ],
  [
    "urban renewal",
    "redeveloping run-down inner-city areas by clearing or rebuilding old buildings",
    undefined,
    "planning",
  ],
  [
    "a master plan",
    "a long-term official plan that sets out how a city's land will be used and where it will grow",
    undefined,
    "planning",
  ],
  [
    "a condominium housing programme",
    "a government programme that builds blocks of flats and sells them to residents on subsidised terms",
    undefined,
    "planning",
  ],
  [
    "a greenbelt",
    "a ring of protected open land around a city, meant to limit its outward spread",
    undefined,
    "planning",
  ],
];

const TOWN_ITEMS: readonly FixedItem[] = [
  [
    "Which emperor founded Addis Ababa in 1886?",
    "Menelik II",
    ["Tewodros II", "Yohannes IV", "Haile Selassie I"],
    "Menelik II and Empress Taytu founded Addis Ababa in 1886, near the hot springs below Entoto.",
  ],
  [
    "Which city grew up from 1902 around the railway from Djibouti?",
    "Dire Dawa",
    ["Adama", "Harar", "Jijiga"],
    "Dire Dawa was founded in 1902 when the railway from Djibouti reached the area.",
  ],
  [
    "Which city became the royal capital under Emperor Fasiladas in the 1630s?",
    "Gondar",
    ["Aksum", "Lalibela", "Debre Markos"],
    "Fasiladas made Gondar his capital in the 1630s and built the first of its castles.",
  ],
  [
    "Which walled city in eastern Ethiopia is a UNESCO World Heritage site known as Jugol?",
    "Harar",
    ["Dire Dawa", "Jijiga", "Kombolcha"],
    "Harar's old walled town, Jugol, is a World Heritage site.",
  ],
  [
    "Which town is famous for its eleven medieval rock-hewn churches?",
    "Lalibela",
    ["Aksum", "Gondar", "Bahir Dar"],
    "The rock-hewn churches of Lalibela were carved out of solid rock in the Middle Ages.",
  ],
  [
    "Which town was the centre of the ancient Aksumite kingdom, famous for its stelae?",
    "Aksum",
    ["Lalibela", "Gondar", "Yeha"],
    "Aksum was the capital of the Aksumite kingdom; its tall carved stelae still stand there.",
  ],
  [
    "Before Addis Ababa was founded, Menelik II had his capital on which mountain on its northern edge?",
    "Entoto",
    ["Zuqualla", "Wechecha", "Yerer"],
    "Menelik II's capital was on Mount Entoto before the court moved down to found Addis Ababa.",
  ],
  [
    "Which city lies on the southern shore of Lake Tana?",
    "Bahir Dar",
    ["Gondar", "Debre Tabor", "Dessie"],
    "Bahir Dar lies on the southern shore of Lake Tana, where the Abay leaves the lake.",
  ],
  [
    "Which Ethiopian city was formerly called Nazret?",
    "Adama",
    ["Bishoftu", "Hawassa", "Ziway (Batu)"],
    "Adama was known as Nazret for much of the 20th century.",
  ],
  [
    "Which Ethiopian city was formerly called Debre Zeit?",
    "Bishoftu",
    ["Adama", "Sebeta", "Mojo"],
    "Bishoftu, famous for its crater lakes, was formerly called Debre Zeit.",
  ],
];

const TOWN_FUNCTIONS: Readonly<Record<string, readonly string[]>> = {
  "an administrative centre": [
    "The town grew because regional government offices and courts were placed there.",
    "Most of the town's jobs are in government bureaus and public offices.",
  ],
  "a market (commercial) centre": [
    "Traders from dozens of surrounding villages come to the town's large weekly market.",
    "The town grew where farmers bring grain and livestock to sell and buy manufactured goods.",
  ],
  "an industrial centre": [
    "The town grew around a large cement factory and a textile mill.",
    "Most of the town's workers are employed in factories that process raw materials.",
  ],
  "a religious centre": [
    "The town grew around a famous monastery that thousands of pilgrims visit every year.",
    "Most visitors come for an annual religious festival at the town's ancient church.",
  ],
  "a transport centre": [
    "The town grew where a railway line meets two main highways, and many jobs are in handling freight.",
    "The town developed around a dry port where containers are moved between trucks and trains.",
  ],
  "a mining centre": [
    "The town grew up next to a gold mine, and most jobs depend on the mine.",
    "Workers settled near a potash and salt works in the desert, and the town depends on it.",
  ],
};

const urbanGens: Generator[] = [
  gen("urban-share", (r) => {
    const type = r.int(0, 2);
    const total = r.int(20, 150) * 100000;
    if (type === 0) {
      const urban = Math.round((total * r.int(12, 45)) / 100000) * 1000;
      const share = (urban / total) * 100;
      return numItem({
        q: `Suppose Country A has ${n(total)} people, of whom ${n(urban)} live in towns and cities. What is its level of urbanization?`,
        ans: share,
        wrong: [100 - share, (urban / (total - urban)) * 100, share / 10],
        format: pct1,
        why: `Level of urbanization = urban population ÷ total population × 100 = ${n(urban)} ÷ ${n(total)} × 100 ${eq(share, 1)} ${pct1(share)}.`,
      });
    }
    if (type === 1) {
      const before = r.int(100, 300) / 10;
      const after = before + r.int(15, 80) / 10;
      const points = after - before;
      return numItem({
        q: `Suppose the share of Country A's people living in towns rose from ${f1(before)}% to ${f1(after)}% in ten years. By how many percentage points did its level of urbanization rise?`,
        ans: points,
        wrong: [(points / before) * 100, after + before, points / 10],
        format: (x) => `${f1(x)} percentage points`,
        why: `${f1(after)} − ${f1(before)} = ${f1(points)} percentage points. (As a percentage of the starting level the rise would be ${pct1((points / before) * 100)}, which is a different measure.)`,
      });
    }
    const level = r.int(12, 45);
    const rural = (total * (100 - level)) / 100;
    return numItem({
      q: `Suppose Country A has ${n(total)} people and its level of urbanization is ${level}%. How many of its people live in rural areas?`,
      ans: rural,
      wrong: [(total * level) / 100, Math.round((total * 100) / (100 - level)), rural / 10],
      format: n,
      why: `Rural share = 100% − ${level}% = ${100 - level}%, and ${n(total)} × ${100 - level}% = ${n(rural)} people.`,
    });
  }),

  gen("town-growth", (r) => {
    const type = r.int(0, 2);
    if (type === 0) {
      const before = r.int(20, 500) * 1000;
      const after = before + Math.round((before * r.int(20, 80)) / 1000 / 10) * 10;
      const rate = ((after - before) / before) * 100;
      return numItem({
        q: `Suppose a town grew from ${n(before)} to ${n(after)} people in one year. What was its growth rate?`,
        ans: rate,
        wrong: [((after - before) / after) * 100, (after / before) * 100, rate * 10],
        format: (x) => `${f2(x)}%`,
        why: `Growth rate = (${n(after)} − ${n(before)}) ÷ ${n(before)} × 100 ${eq(rate, 2)} ${f2(rate)}%.`,
      });
    }
    if (type === 1) {
      const rate = r.int(25, 80) / 10;
      const years = 70 / rate;
      return numItem({
        q: `Suppose a city is growing by a steady ${f1(rate)}% a year. Using the rule of 70, about how many years will it take to double in size?`,
        ans: years,
        wrong: [years / 2, years * 2, 100 / rate],
        format: (x) => `${f1(x)} years`,
        why: `Doubling time ≈ 70 ÷ ${f1(rate)} ${eq(years, 1)} ${f1(years)} years.`,
      });
    }
    const p0 = r.int(50, 900) * 1000;
    const rate = r.int(30, 60) / 10;
    const years = r.int(3, 8);
    const growth = 1 + rate / 100;
    const near100 = (x: number) => Math.round(x / 100) * 100;
    const exact = p0 * growth ** years;
    return numItem({
      q: `Suppose a city of ${n(p0)} people grows by ${f1(rate)}% a year, compounded yearly. Using P = P₀(1 + r)ᵗ, what will its population be after ${years} years, to the nearest 100?`,
      ans: near100(exact),
      wrong: [
        near100(p0 * (1 + (rate / 100) * years)),
        near100(p0 * growth ** (years - 1)),
        near100(p0 * growth ** (years + 1)),
      ],
      format: n,
      why: `P = ${n(p0)} × ${fixed(growth, 3)}${sup(years)} = ${n(p0)} × ${fixed(growth ** years, 5)} ≈ ${n(near100(exact))}.`,
    });
  }),

  gen("primacy", (r) => {
    const type = r.int(0, 2);
    if (type === 0) {
      const second = r.int(20, 120) * 10000;
      const first = (second * r.int(30, 140)) / 10;
      const index = first / second;
      return numItem({
        q: `Suppose the largest city in Country B has ${n(first)} people and the second largest has ${n(second)}. What is the two-city primacy index (largest ÷ second largest)?`,
        ans: index,
        wrong: [second / first, first - second, index * 10],
        format: (x) => f2(x),
        why: `Primacy index = ${n(first)} ÷ ${n(second)} ${eq(index, 2)} ${f2(index)}. A value far above 2 marks a primate city.`,
      });
    }
    if (type === 1) {
      const first = r.int(10, 80) * 60000;
      const rank = r.int(2, 6);
      const expected = first / rank;
      return numItem({
        q: `Suppose the largest city in Country B has ${n(first)} people. According to the rank-size rule, about how many people would its city of rank ${rank} have?`,
        ans: expected,
        wrong: [first * rank, first - first / rank, first / (rank + 1)],
        format: n,
        why: `Rank-size rule: P(n) = P(1) ÷ n, so ${n(first)} ÷ ${rank} = ${n(expected)} people.`,
      });
    }
    const rank = r.int(2, 5);
    const city = r.int(30, 300) * 1000;
    const largest = city * rank;
    return numItem({
      q: `Suppose the city of rank ${rank} in Country B has ${n(city)} people. If the country followed the rank-size rule, about how many people would its largest city have?`,
      ans: largest,
      wrong: [city / rank, city * (rank - 1), city * (rank + 1)],
      format: n,
      why: `Rank-size rule: P(n) = P(1) ÷ n, so P(1) = ${n(city)} × ${rank} = ${n(largest)} people.`,
    });
  }),

  gen("town-density", (r) => {
    const pop = r.int(20, 800) * 1000;
    const area = r.int(10, 200);
    if (r.next() < 0.5) {
      const density = pop / area;
      return numItem({
        q: `Suppose a town of ${n(pop)} people covers ${n(area)} km². What is its population density?`,
        ans: density,
        wrong: [density / 100, density * 10, density / 10],
        format: (x) => `${f1(x)} people per km²`,
        why: `${n(pop)} ÷ ${n(area)} ${eq(density, 1)} ${f1(density)} people per km².`,
      });
    }
    const perHectare = pop / (area * 100);
    return numItem({
      q: `Suppose a town of ${n(pop)} people covers ${n(area)} km². How many people is that per hectare? (1 km² = 100 hectares.)`,
      ans: perHectare,
      wrong: [pop / area, perHectare / 100, perHectare * 10],
      format: (x) => `${f1(x)} people per hectare`,
      why: `${n(area)} km² = ${n(area * 100)} hectares, and ${n(pop)} ÷ ${n(area * 100)} ${eq(perHectare, 1)} ${f1(perHectare)} people per hectare.`,
    });
  }),

  gen("housing", (r) => {
    const type = r.int(0, 2);
    const size = r.int(35, 55) / 10;
    const households = r.int(100, 4000) * 10;
    // A whole number (households is a multiple of 10, size has one decimal); rounding only
    // removes floating-point noise, which would otherwise show as a rounded population.
    const pop = Math.round(households * size);
    if (type === 0) {
      return numItem({
        q: `Suppose a town of ${n(pop)} people has an average household size of ${f1(size)}. How many households does it have?`,
        ans: households,
        wrong: [Math.round(pop * size), Math.round(pop / (size + 1)), Math.round(pop / (size - 1))],
        format: n,
        why: `Households = population ÷ average household size = ${n(pop)} ÷ ${f1(size)} = ${n(households)}.`,
      });
    }
    if (type === 1) {
      const units = Math.round((households * r.int(55, 90)) / 100);
      const gap = households - units;
      return numItem({
        q: `Suppose a town of ${n(pop)} people has an average household size of ${f1(size)} and ${n(units)} housing units. If every household needs one unit, how many more units are needed?`,
        ans: gap,
        wrong: [pop - units, households, Math.round(gap / size)],
        format: n,
        why: `Households = ${n(pop)} ÷ ${f1(size)} = ${n(households)}; ${n(households)} − ${n(units)} = ${n(gap)} more units.`,
      });
    }
    const informal = Math.round((households * r.int(15, 60)) / 100);
    const share = (informal / households) * 100;
    return numItem({
      q: `Suppose ${n(informal)} of a town's ${n(households)} households live in informal settlements. What percentage is that?`,
      ans: share,
      wrong: [100 - share, (informal / (households - informal)) * 100, share / 10],
      format: pct1,
      why: `${n(informal)} ÷ ${n(households)} × 100 ${eq(share, 1)} ${pct1(share)}.`,
    });
  }),

  listGen("ethiopian-towns", TOWN_ITEMS),

  groupGen(
    "urban-problems",
    {
      "a problem caused by rapid urban growth": [
        "traffic congestion",
        "a shortage of affordable housing",
        "the spread of informal settlements",
        "overloaded water supply and sanitation",
        "uncollected solid waste",
      ],
      "a planning response to rapid urban growth": [
        "building low-cost condominium housing",
        "expanding public transport such as light rail and buses",
        "upgrading informal settlements with water and sanitation",
        "organising household waste collection and recycling",
        "preparing a master plan to guide land use",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      askNot: (label) => `Which of these is NOT ${label}?`,
      capitalize: true,
    },
  ),

  labelGen("town-functions", TOWN_FUNCTIONS, {
    ask: (description) => `Which main function of a town does this describe? ${description}`,
    define: meaningOf,
    explain: (_description, label) => `This describes ${label}`,
    capitalize: true,
  }),
];

// ─── ch-6 Environmental Challenges ──────────────────────────────────────────────────────────

const environmentFacts: FactRow[] = [
  [
    "soil erosion",
    "the removal of fertile topsoil by running water and wind, much faster on steep, bare and overgrazed land",
    undefined,
    "problem",
  ],
  [
    "deforestation",
    "the clearing of forests for farmland, fuelwood, charcoal or settlement without replanting",
    "Farmers clear a patch of natural forest in the south-west to plant maize and never replant trees.",
    "problem",
  ],
  [
    "desertification",
    "the spread of desert-like conditions into once-productive dry lands, through climate variations and human misuse of the land",
    "Over decades, a once-productive dry grassland turns into barren, desert-like land with drifting sand.",
    "problem",
  ],
  [
    "overgrazing",
    "keeping more livestock on a pasture than it can support, so plants cannot regrow and the soil is left bare",
    "A village keeps far more goats and cattle on its common pasture than the grass can support.",
    "problem",
  ],
  [
    "salinization",
    "the build-up of salts in the soil, often where irrigation water evaporates in hot, dry areas without proper drainage",
    "After years of irrigation in a hot lowland without proper drainage, a white crust forms on the fields and crops wilt.",
    "problem",
  ],
  [
    "siltation",
    "the filling of rivers, lakes and reservoirs with soil washed down from eroding land",
    "A reservoir loses much of its storage space as soil washed from the hills settles on its bed.",
    "problem",
  ],
  [
    "drought",
    "a long period of below-normal rainfall that leads to water shortages and crop and livestock losses",
    undefined,
    "problem",
  ],
  [
    "biodiversity loss",
    "the decline in the variety of plants, animals and ecosystems in an area as habitats are destroyed and species die out",
    undefined,
    "problem",
  ],
  [
    "water pollution",
    "the contamination of rivers, lakes and groundwater by sewage, factory waste and farm chemicals",
    "Untreated waste from tanneries and textile factories is discharged into a river near a city.",
    "problem",
  ],
  [
    "an invasive species",
    "a plant or animal brought from elsewhere that spreads aggressively and harms local ecosystems",
    "Water hyacinth, a floating plant from South America, spreads across Lake Tana and chokes the water.",
    "problem",
  ],
  [
    "terracing",
    "building level steps across a slope so that rainwater soaks in instead of washing the soil away",
    "Farmers on a steep slope in Tigray build level stone steps so that rain soaks in instead of rushing downhill.",
    "conservation",
  ],
  [
    "contour ploughing",
    "ploughing along lines of equal height on a slope instead of up and down it",
    "A farmer ploughs across the hillside, following the lines of equal height, instead of up and down it.",
    "conservation",
  ],
  [
    "area closure",
    "protecting degraded land from livestock and cutting so that its vegetation can recover naturally",
    "A bare hillside is fenced off from cattle and goats for several years so that grass and shrubs grow back.",
    "conservation",
  ],
  [
    "afforestation",
    "planting trees on land that has not been forest for a long time",
    "Trees are planted on hills that have been bare grassland for centuries.",
    "conservation",
  ],
  [
    "reforestation",
    "replanting trees where a forest has recently been cut down",
    "After a plantation forest is logged, the same area is replanted with seedlings.",
    "conservation",
  ],
  [
    "agroforestry",
    "growing trees together with crops or livestock on the same land",
    "A farmer grows coffee and enset under the shade of scattered native trees.",
    "conservation",
  ],
  [
    "check dams",
    "small barriers built across gullies to slow down runoff and trap soil",
    "Villagers pile stones across a gully every few metres to slow the water and trap soil.",
    "conservation",
  ],
  [
    "crop rotation",
    "growing different crops one after another on the same field, such as a cereal followed by a pulse, to keep the soil fertile",
    "A farmer grows wheat one year and faba beans the next on the same plot.",
    "conservation",
  ],
  [
    "mulching",
    "covering the soil with crop residues or leaves to reduce evaporation and erosion",
    "Leftover maize stalks are spread over the soil between the rows to keep moisture in.",
    "conservation",
  ],
  [
    "strip cropping",
    "growing alternate strips of different crops across a slope to slow down runoff",
    "Strips of maize alternate with strips of grass across the slope.",
    "conservation",
  ],
  [
    "the Climate Resilient Green Economy (CRGE) strategy",
    "Ethiopia's 2011 strategy to reach middle-income status by 2025 without increasing its net greenhouse gas emissions",
    undefined,
    "policy",
  ],
  [
    "the Green Legacy Initiative",
    "Ethiopia's national tree-planting campaign launched in 2019, in which citizens plant seedlings every rainy season",
    undefined,
    "policy",
  ],
  [
    "an environmental impact assessment (EIA)",
    "a study required before a major project is approved, to predict its harm to the environment and plan how to reduce it",
    undefined,
    "policy",
  ],
  [
    "a national park",
    "a large area protected by law to conserve wildlife and landscapes, where farming and settlement are not allowed",
    undefined,
    "policy",
  ],
  [
    "a wildlife sanctuary",
    "a protected area set up mainly to conserve one particular species",
    undefined,
    "policy",
  ],
];

const EROSION_TYPES: Readonly<Record<string, readonly string[]>> = {
  "splash erosion": [
    "Raindrops strike bare soil and knock soil particles loose, scattering them.",
    "Heavy raindrops hit a freshly ploughed field with no plant cover and break the clods into fine particles that bounce away.",
  ],
  "sheet erosion": [
    "A thin, even layer of topsoil is washed off a whole field, so slowly that farmers hardly notice it at first.",
    "After each storm the whole surface of a gentle slope loses a little topsoil evenly.",
  ],
  "rill erosion": [
    "Runoff cuts many small channels a few centimetres deep down a field, which ploughing can still smooth out.",
    "Small parallel grooves appear down a slope after a storm but can be filled in by normal tillage.",
  ],
  "gully erosion": [
    "Running water cuts deep, wide channels that are too big to be removed by ordinary ploughing.",
    "A channel several metres deep keeps growing back into the farmland after every rainy season.",
  ],
};

const ENVIRONMENT_ITEMS: readonly FixedItem[] = [
  [
    "Which floating invasive plant has spread across large parts of Lake Tana in recent years?",
    "Water hyacinth",
    ["Papyrus", "Prosopis juliflora", "Parthenium weed"],
    "Water hyacinth, a floating plant from South America, has spread over parts of Lake Tana, blocking boats and harming fish and birds.",
  ],
  [
    "Which invasive shrub, first planted in the Afar to fight desert spread, now covers large areas of grazing land?",
    "Prosopis juliflora",
    ["Water hyacinth", "Eucalyptus", "Vetiver grass"],
    "Prosopis juliflora was introduced to stop desert spread and provide shade, but it has invaded rangeland and riverbanks in the Afar.",
  ],
  [
    "Which lake near Harar dried up in the early 2000s, after years of overuse of its water and soil erosion around it?",
    "Lake Haramaya",
    ["Lake Hawassa", "Lake Ziway", "Lake Tana"],
    "Lake Haramaya dried up in the early 2000s because of heavy water extraction, siltation and changes in land use.",
  ],
  [
    "Which national tree-planting campaign was launched in Ethiopia in 2019?",
    "The Green Legacy Initiative",
    [
      "The Climate Resilient Green Economy strategy",
      "The Great Green Wall",
      "The Montreal Protocol",
    ],
    "The Green Legacy Initiative, launched in 2019, mobilises citizens to plant seedlings every rainy season.",
  ],
  [
    "Which tree, brought from Australia in the 1890s, now dominates many woodlots around Addis Ababa?",
    "Eucalyptus",
    ["African juniper (tid)", "Podocarpus (zigba)", "Hagenia (kosso)"],
    "Eucalyptus was introduced in Menelik II's time for fast-growing fuelwood and building poles; juniper, podocarpus and hagenia are native trees.",
  ],
];

const environmentGens: Generator[] = [
  gen("soil-loss", (r) => {
    const type = r.int(0, 3);
    const rate = r.int(10, 80);
    if (type === 0) {
      const area = r.int(2, 60);
      const total = rate * area;
      return numItem({
        q: `Suppose a farm of ${n(area)} hectares loses ${rate} tonnes of soil per hectare each year. How much soil does the whole farm lose in a year?`,
        ans: total,
        wrong: [rate + area, total / 10, total * 10],
        unit: "tonnes",
        format: n,
        why: `${rate} t per ha × ${n(area)} ha = ${n(total)} tonnes a year.`,
      });
    }
    if (type === 1) {
      const cut = r.int(4, 9) * 10;
      const after = (rate * (100 - cut)) / 100;
      return numItem({
        q: `Suppose a field loses ${rate} tonnes of soil per hectare each year. After terraces are built, the loss falls by ${cut}%. What is the new yearly loss per hectare?`,
        ans: after,
        wrong: [(rate * cut) / 100, rate - cut, after / 10, after * 2].filter((x) => x > 0),
        format: (x) => `${f1(x)} ${x === 1 ? "tonne" : "tonnes"}`,
        why: `The loss falls by ${cut}%, so ${100 - cut}% remains: ${rate} × ${100 - cut}% = ${f1(after)} tonnes per hectare.`,
      });
    }
    const depth = rate / 13;
    if (type === 2) {
      return numItem({
        q: `Suppose 1 mm of topsoil spread over one hectare weighs about 13 tonnes. A field loses ${rate} tonnes of soil per hectare each year. How many millimetres of topsoil is that each year?`,
        ans: depth,
        wrong: [rate * 13, depth * 10, 13 / rate],
        format: (x) => `${f2(x)} mm`,
        why: `${rate} ÷ 13 ${eq(depth, 2)} ${f2(depth)} mm of topsoil a year.`,
      });
    }
    const topsoil = r.int(10, 40) * 10;
    const years = topsoil / depth;
    return numItem({
      q: `Suppose 1 mm of topsoil spread over one hectare weighs about 13 tonnes, and a field with ${topsoil} mm of topsoil loses ${rate} tonnes per hectare each year. At that rate, about how many years until all the topsoil is gone?`,
      ans: years,
      wrong: [topsoil / rate, (topsoil * rate) / 13, years / 10],
      format: (x) => `${n(Math.round(x))} years`,
      why: `${rate} ÷ 13 ≈ ${f2(depth)} mm is lost a year, so the ${topsoil} mm lasts ${topsoil} ÷ (${rate} ÷ 13) = ${topsoil} × 13 ÷ ${rate} ≈ ${n(Math.round(years))} years.`,
    });
  }),

  gen("forest-cover", (r) => {
    const type = r.int(0, 3);
    if (type === 0) {
      const land = r.int(20, 200) * 100;
      const forest = Math.round((land * r.int(3, 40)) / 100);
      const share = (forest / land) * 100;
      return numItem({
        q: `Suppose a zone has ${n(land)} km² of land, of which ${n(forest)} km² is forest. What percentage of the zone is forested?`,
        ans: share,
        wrong: [100 - share, (forest / (land - forest)) * 100, share / 10],
        format: pct1,
        why: `${n(forest)} ÷ ${n(land)} × 100 ${eq(share, 1)} ${pct1(share)}.`,
      });
    }
    if (type === 1) {
      const start = r.int(20, 400) * 100;
      const lost = Math.round((start * r.int(5, 40)) / 1000);
      const rate = (lost / start) * 100;
      return numItem({
        q: `Suppose a forest of ${n(start)} hectares loses ${n(lost)} hectares in one year. What is the yearly rate of forest loss?`,
        ans: rate,
        wrong: [(lost / (start - lost)) * 100, rate * 10, 100 - rate],
        format: (x) => `${f2(x)}%`,
        why: `${n(lost)} ÷ ${n(start)} × 100 ${eq(rate, 2)} ${f2(rate)}% a year.`,
      });
    }
    if (type === 2) {
      const start = r.int(20, 400) * 100;
      const rate = r.int(10, 50) / 10;
      const years = r.int(3, 10);
      const left = start * (1 - rate / 100) ** years;
      const near10 = (x: number) => Math.round(x / 10) * 10;
      return numItem({
        q: `Suppose a forest of ${n(start)} hectares shrinks by ${f1(rate)}% of what is left each year. About how many hectares remain after ${years} years (to the nearest 10)?`,
        ans: near10(left),
        wrong: [
          near10(start * (1 - (rate / 100) * years)),
          near10(start * (1 - rate / 100) ** (years - 1)),
          near10(start * (1 + rate / 100) ** years),
        ],
        format: (x) => `${n(x)} hectares`,
        why: `${n(start)} × (1 − ${fixed(rate / 100, 3)})${sup(years)} = ${n(start)} × ${fixed((1 - rate / 100) ** years, 5)} ≈ ${n(near10(left))} hectares.`,
      });
    }
    const loss = r.int(5, 60) * 10;
    const area = loss * r.int(8, 60);
    const years = area / loss;
    return numItem({
      q: `Suppose a forest of ${n(area)} hectares loses ${n(loss)} hectares every year. If nothing changes, how many years will it last?`,
      ans: years,
      wrong: [years * 10, years / 2, years / 10],
      unit: "years",
      format: n,
      why: `${n(area)} ÷ ${n(loss)} = ${n(years)} years.`,
    });
  }),

  gen("seedlings", (r) => {
    const type = r.int(0, 2);
    if (type === 0) {
      const [a, b] = r.pick([
        [1, 2],
        [2, 2],
        [2, 2.5],
        [2.5, 2.5],
        [2, 4],
        [4, 4],
        [4, 5],
        [5, 5],
        [2, 5],
      ] as const);
      const perHectare = 10000 / (a * b);
      const area = r.int(1, 30);
      const total = perHectare * area;
      return numItem({
        q: `Seedlings are planted ${f1(a)} m apart in rows ${f1(b)} m apart. How many seedlings are needed for ${plural(area, "hectare", "hectares")}? (1 hectare = 10,000 m².)`,
        ans: total,
        wrong: [(10000 / (a + b)) * area, perHectare, total * 2],
        format: n,
        why: `Each seedling needs ${f1(a)} × ${f1(b)} = ${exact(a * b)} m², so one hectare takes 10,000 ÷ ${exact(a * b)} = ${n(perHectare)} seedlings; × ${n(area)} = ${n(total)}.`,
      });
    }
    if (type === 1) {
      const planted = r.int(10, 400) * 100;
      const survival = r.int(40, 90);
      const alive = (planted * survival) / 100;
      return numItem({
        q: `Suppose ${n(planted)} seedlings are planted and ${survival}% of them survive. How many trees survive?`,
        ans: alive,
        wrong: [planted - alive, alive / 10, alive / 2],
        format: n,
        why: `${n(planted)} × ${survival}% = ${n(alive)} trees.`,
      });
    }
    const target = r.int(10, 200) * 100;
    const survival = r.pick([40, 50, 60, 75, 80]);
    const needed = Math.ceil((target * 100) / survival);
    return numItem({
      q: `Suppose only ${survival}% of seedlings survive. How many must be planted to end up with ${n(target)} living trees?`,
      ans: needed,
      wrong: [Math.round((target * survival) / 100), target + survival, target * 2],
      format: n,
      why: `Seedlings needed = ${n(target)} ÷ ${survival}% = ${n(target)} × 100 ÷ ${survival} ${(target * 100) % survival === 0 ? "=" : "≈"} ${n(needed)}.`,
    });
  }),

  gen("carrying-capacity", (r) => {
    const type = r.int(0, 2);
    const perHa = r.pick([0.2, 0.25, 0.4, 0.5, 0.8, 1, 1.2]);
    const area = r.int(4, 60) * 10;
    const capacity = area * perHa;
    if (type === 0) {
      const herd = Math.round(capacity * (1 + r.int(10, 80) / 100));
      const excess = herd - capacity;
      if (excess <= 0) return null;
      return numItem({
        q: `Suppose a ${n(area)}-hectare pasture can support ${fixed(perHa, 2)} livestock units per hectare without damage, and a village grazes ${n(herd)} livestock units on it. By how many livestock units is it overstocked?`,
        ans: excess,
        wrong: [capacity, herd, excess * 2],
        format: (x) => f1(x),
        why: `Carrying capacity = ${n(area)} × ${fixed(perHa, 2)} = ${f1(capacity)} units; ${n(herd)} − ${f1(capacity)} = ${f1(excess)} units too many.`,
      });
    }
    if (type === 1) {
      const herd = r.int(20, 400);
      const stocking = herd / area;
      return numItem({
        q: `Suppose ${n(herd)} livestock units graze on a ${n(area)}-hectare pasture. What is the stocking rate?`,
        ans: stocking,
        wrong: [area / herd, stocking * 10, stocking / 10],
        format: (x) => `${fixed(x, 2)} units per hectare`,
        why: `Stocking rate = ${n(herd)} ÷ ${n(area)} ${eq(stocking, 2)} ${fixed(stocking, 2)} livestock units per hectare.`,
      });
    }
    const herd = r.int(10, 300);
    const needed = herd / perHa;
    return numItem({
      q: `Suppose a pasture can support ${fixed(perHa, 2)} livestock units per hectare. How many hectares are needed to graze ${n(herd)} units without damage?`,
      ans: needed,
      wrong: [herd * perHa, needed / 10, needed * 2],
      format: (x) => `${f1(x)} hectares`,
      why: `Area = ${n(herd)} ÷ ${fixed(perHa, 2)} = ${f1(needed)} hectares.`,
    });
  }),

  gen("rainwater", (r) => {
    const roof = r.int(4, 40) * 5;
    const rain = r.int(40, 160) * 10;
    const share = r.int(6, 9) * 10;
    const litres = (roof * rain * share) / 100;
    if (r.next() < 0.6) {
      return numItem({
        q: `Suppose a school roof of ${n(roof)} m² receives ${n(rain)} mm of rain in a year and ${share}% of it can be collected. How many litres can be harvested? (1 mm of rain on 1 m² gives 1 litre.)`,
        ans: litres,
        wrong: [roof * rain, litres / 1000, (roof * share) / 100],
        format: (x) => `${n(x)} litres`,
        why: `${n(roof)} m² × ${n(rain)} mm × ${share}% = ${n(litres)} litres.`,
      });
    }
    const tank = r.int(10, 100) * 1000;
    const daily = r.int(5, 40) * 10;
    const days = tank / daily;
    return numItem({
      q: `Suppose a family stores ${n(tank)} litres of harvested rainwater and uses ${n(daily)} litres a day. How many days will it last?`,
      ans: days,
      wrong: [days / 7, days / 30, days * 2],
      format: (x) => `${f1(x)} days`,
      why: `${n(tank)} ÷ ${n(daily)} ${eq(days, 1)} ${f1(days)} days.`,
    });
  }),

  labelGen("erosion-types", EROSION_TYPES, {
    ask: (description) => `Which type of soil erosion does this describe? ${description}`,
    define: meaningOf,
    explain: (_description, label) => `This describes ${label}`,
    capitalize: true,
  }),

  groupGen(
    "conservation-measures",
    {
      "a physical (structural) soil conservation measure": [
        "building stone bunds along the contour",
        "digging cut-off drains above farmland",
        "building bench terraces on steep slopes",
        "placing gabions (wire baskets of stones) in gullies",
        "building check dams across gullies",
      ],
      "a biological soil conservation measure": [
        "planting vetiver grass strips along the contour",
        "mulching fields with crop residues",
        "planting trees and shrubs on gully banks",
        "growing cover crops between seasons",
        "growing trees among crops (agroforestry)",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      askNot: (label) => `Which of these is NOT ${label}?`,
      capitalize: true,
    },
  ),

  groupGen(
    "deforestation-causes-effects",
    {
      "a cause of deforestation": [
        "clearing forest to create new farmland",
        "cutting trees for fuelwood and charcoal",
        "the spread of towns and roads into forest land",
        "setting fires to clear land for grazing",
      ],
      "an effect of deforestation": [
        "faster soil erosion on cleared slopes",
        "loss of habitat for wildlife",
        "springs and streams drying up in the dry season",
        "less carbon dioxide absorbed from the air",
      ],
    },
    {
      ask: (label) => `Which of these is ${label}?`,
      askNot: (label) => `Which of these is NOT ${label}?`,
      capitalize: true,
    },
  ),

  listGen("environment-facts", ENVIRONMENT_ITEMS),
];

const spec: CourseSpec = {
  "ch-1": { facts: landFacts, gens: landGens, genShare: 0.5 },
  "ch-2": { facts: waterFacts, gens: waterGens, genShare: 0.5 },
  "ch-3": { facts: populationFacts, gens: populationGens, genShare: 0.55 },
  "ch-4": { facts: regionFacts, gens: regionGens, genShare: 0.5 },
  "ch-5": { facts: urbanFacts, gens: urbanGens, genShare: 0.5 },
  "ch-6": { facts: environmentFacts, gens: environmentGens, genShare: 0.5 },
};

export default spec;
