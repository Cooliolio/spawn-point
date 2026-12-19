/**
 * Builds body.json: how tall you grow, which hand you write with, how many
 * siblings you have, and whether someone trained was there when you were born.
 *
 * Height is vendored (the NCD-RisC download is a 4.5 MB zip of every age from 5
 * to 19); the rest comes from the World Bank, which the build already uses.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Country, Source, Stat } from "../src/data/types.ts";
import type { BodyFile } from "../src/data/body-types.ts";

const WB = "https://api.worldbank.org/v2";

const NCD_RISC: Source = {
  title:
    "NCD Risk Factor Collaboration (2020) Height and body-mass index trajectories of school-aged children and adolescents from 1985 to 2019 in 200 countries and territories. Lancet 396:1511–1524",
  url: "https://ncdrisc.org/data-downloads-height.html",
};
const PAPADATOU_2020: Source = {
  title:
    "Papadatou-Pastou M et al. (2020) Human handedness: A meta-analysis. Psychological Bulletin 146(6):481–524 — 2.4 million people",
  url: "https://doi.org/10.1037/bul0000229",
};
const WB_FERTILITY: Source = {
  title: "World Bank / UN Population Division — total fertility rate, births per woman (SP.DYN.TFRT.IN)",
  url: "https://data.worldbank.org/indicator/SP.DYN.TFRT.IN",
};
const WB_ATTENDED: Source = {
  title:
    "World Bank / WHO and UNICEF joint database — births attended by skilled health staff, % of total (SH.STA.BRTC.ZS)",
  url: "https://data.worldbank.org/indicator/SH.STA.BRTC.ZS",
};

/**
 * Adult height within one country and sex is close to normal, with a spread of
 * about 7 cm for men and 6.5 cm for women across the populations where it has
 * been measured. NCD-RisC publishes means only, so these are taken from the
 * literature and the same two numbers are used everywhere — which is why the
 * trait is marked an estimate rather than solid.
 */
const HEIGHT_SD: [number, number] = [7, 6.5];
/** Heights are rolled in bands this wide, so a band has an honest probability. */
const HEIGHT_BAND = 2;

/** Papadatou-Pastou 2020, the largest meta-analysis: 10.6% (95% CI 9.2–12.2). */
const LEFT_HANDED = 0.106;

/** The model will not put more than this many children in one family. */
const FAMILY_CAP = 16;

// ---------------------------------------------------------------------------

interface WbRow {
  countryiso3code: string;
  date: string;
  value: number | null;
}

async function wbLatest(indicator: string): Promise<Map<string, { value: number; year: number }>> {
  const res = await fetch(`${WB}/country/all/indicator/${indicator}?format=json&mrnev=1&per_page=400`);
  if (!res.ok) throw new Error(`${indicator}: HTTP ${res.status}`);
  const body = (await res.json()) as [unknown, WbRow[]];
  const out = new Map<string, { value: number; year: number }>();
  for (const r of body[1] ?? []) {
    if (!r.countryiso3code || r.countryiso3code.length !== 3 || r.value == null) continue;
    out.set(r.countryiso3code, { value: r.value, year: Number(r.date) });
  }
  return out;
}

/** NCD-RisC names its countries its own way; these are ours, theirs. */
const HEIGHT_ALIAS: Record<string, string> = {
  "Bahamas, The": "Bahamas",
  "Congo, Dem. Rep.": "DR Congo",
  "Congo, Rep.": "Congo",
  Czechia: "Czech Republic",
  "Egypt, Arab Rep.": "Egypt",
  Eswatini: "Swaziland",
  "Gambia, The": "Gambia",
  "Guinea-Bissau": "Guinea Bissau",
  "Hong Kong SAR, China": "China (Hong Kong SAR)",
  "Iran, Islamic Rep.": "Iran",
  "Korea, Dem. People's Rep.": "North Korea",
  "Korea, Rep.": "South Korea",
  "Kyrgyz Republic": "Kyrgyzstan",
  "Micronesia, Fed. Sts.": "Micronesia (Federated States of)",
  Naoero: "Nauru",
  "North Macedonia": "Macedonia (TFYR)",
  "Puerto Rico (US)": "Puerto Rico",
  "Slovak Republic": "Slovakia",
  "Somalia, Fed. Rep.": "Somalia",
  "St. Kitts and Nevis": "Saint Kitts and Nevis",
  "St. Lucia": "Saint Lucia",
  "St. Vincent and the Grenadines": "Saint Vincent and the Grenadines",
  Turkiye: "Turkey",
  "United States": "United States of America",
  "Venezuela, RB": "Venezuela",
  "West Bank and Gaza": "Occupied Palestinian Territory",
  "Yemen, Rep.": "Yemen",
};

function readHeights(countries: Country[], log: string[]) {
  const text = readFileSync(join(import.meta.dirname, "sources", "height-ncdrisc-2019.csv"), "utf8");
  const byName = new Map<string, [number, number]>();
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const [name, boys, girls] = line.split(",");
    byName.set(name!, [Number(boys), Number(girls)]);
  }

  const out: Record<string, [number, number]> = {};
  let sumB = 0;
  let sumG = 0;
  let weight = 0;
  for (const c of countries) {
    const hit = byName.get(HEIGHT_ALIAS[c.name] ?? c.name);
    if (!hit) continue;
    out[c.iso3] = hit;
    sumB += hit[0] * c.births;
    sumG += hit[1] * c.births;
    weight += c.births;
  }
  for (const c of countries) {
    if (!out[c.iso3]) log.push(`Height: ${c.iso3} ${c.name} is not in NCD-RisC, using the world means`);
  }
  const global: [number, number] = [Number((sumB / weight).toFixed(1)), Number((sumG / weight).toFixed(1))];
  return { countries: out, global };
}

export async function bodyFile(countries: Country[], log: string[]): Promise<BodyFile> {
  const [fertility, attended] = await Promise.all([wbLatest("SP.DYN.TFRT.IN"), wbLatest("SH.STA.BRTC.ZS")]);
  const height = readHeights(countries, log);

  // Fertility, births-weighted, as the fallback.
  let tfrSum = 0;
  let tfrWeight = 0;
  const tfr: Record<string, number> = {};
  const years: number[] = [];
  for (const c of countries) {
    const v = fertility.get(c.iso3);
    if (!v) {
      log.push(`Siblings: ${c.iso3} ${c.name} has no fertility rate, using the world figure`);
      continue;
    }
    tfr[c.iso3] = Number(v.value.toFixed(3));
    years.push(v.year);
    tfrSum += v.value * c.births;
    tfrWeight += c.births;
  }

  // Births attended by skilled staff: a plain country stat, world average behind it.
  const stat: Stat = { global: 0, countries: {}, globalNote: "worldwide" };
  let attSum = 0;
  let attWeight = 0;
  const attYears: number[] = [];
  for (const c of countries) {
    const v = attended.get(c.iso3);
    if (!v) continue;
    stat.countries![c.iso3] = Math.min(1, v.value / 100);
    attYears.push(v.year);
    attSum += (v.value / 100) * c.births;
    attWeight += c.births;
  }
  stat.global = attSum / attWeight;
  for (const c of countries) {
    if (stat.countries![c.iso3] === undefined) {
      log.push(`Birth setting: ${c.iso3} ${c.name} has no figure, using the world share`);
    }
  }

  return {
    note: "Body and family traits. Height is the mean at 19 from NCD-RisC with a spread taken from the literature; the number of siblings is modelled from the country's fertility rate rather than measured. Each one says which it is.",
    height: {
      countries: height.countries,
      global: height.global,
      sd: HEIGHT_SD,
      band: HEIGHT_BAND,
      info: "How tall you grow, if you grow up well fed and well. The gap between the tallest and shortest countries is about 20 cm, and almost all of it is what children eat and the illnesses they do or do not get, not ancestry: South Korean women gained 20 cm in a century.",
      year: 2019,
      quality: "estimate",
      source: NCD_RISC,
    },
    handedness: {
      left: LEFT_HANDED,
      info: "About 1 in 9 people write with their left hand, and that has been true for as long as anyone has counted. Countries report very different rates, but the meta-analysis puts most of that down to pressure on children to switch hands rather than to any real difference, so the game uses one worldwide figure.",
      year: 2020,
      quality: "solid",
      source: PAPADATOU_2020,
    },
    siblings: {
      countries: tfr,
      global: Number((tfrSum / tfrWeight).toFixed(3)),
      cap: FAMILY_CAP,
      info: "How many children your parents have, and where you come in. Children are not spread evenly across families: a big family holds more children than a small one, so the average child grows up with more siblings than the average family has. That is why the number here runs above the country's births per woman.",
      model:
        "Family size is drawn from a Poisson distribution with the country's births per woman as its mean, with 2% of the weight moved to a long tail averaging four children, conditioned on at least one child (you exist) and capped at 16. Poisson alone gets the common cases right but its tail is far too thin for real families; the tail term makes a large family uncommon rather than impossible. Families are then weighted by how many children they hold, because a child is more likely to be born into a large one, and birth order is uniform within the family. It is a model on real data, not a count of real families.",
      year: years.length ? Math.max(...years) : "—",
      quality: "estimate",
      source: WB_FERTILITY,
    },
    birthSetting: {
      stat,
      info: "Whether a doctor, nurse or midwife was there for the birth. It is the clearest single line between a birth that is safe and one that is not, and it is the one thing that most changes how both the mother and the baby fare. Millions of births a year still happen without anyone trained present.",
      year: attYears.length ? `${Math.min(...attYears)}–${Math.max(...attYears)}` : "—",
      quality: "solid",
      source: WB_ATTENDED,
    },
  };
}

export function bodySummary(b: BodyFile) {
  console.log("\nBody and family:");
  const hs = Object.entries(b.height.countries);
  const tall = hs.sort((x, y) => y[1][0] - x[1][0]).slice(0, 3);
  const short = hs.slice(-3).reverse();
  console.log(`  height       [${b.height.quality}] ${hs.length} countries, world ${b.height.global[0]}/${b.height.global[1]} cm (m/f), sd ${b.height.sd.join("/")}`);
  console.log(`    tallest: ${tall.map(([i, v]) => `${i} ${v[0]}`).join(", ")} · shortest: ${short.map(([i, v]) => `${i} ${v[0]}`).join(", ")}`);
  console.log(`  handedness   [${b.handedness.quality}] left ${(b.handedness.left * 100).toFixed(1)}% worldwide`);
  console.log(`  siblings     [${b.siblings.quality}] ${Object.keys(b.siblings.countries).length} countries, world ${b.siblings.global} children per woman`);
  console.log(`  birthSetting [${b.birthSetting.quality}] ${Object.keys(b.birthSetting.stat.countries ?? {}).length} countries, world ${(b.birthSetting.stat.global * 100).toFixed(1)}% attended`);
}
