/**
 * Builds risks.json: the Hyper-realistic stages — the mother's age, and the
 * risks a pregnancy and a small child actually face, per country.
 *
 * Sources are fetched live where they have an open API (WHO Global Health
 * Observatory, World Bank) and vendored where they do not (the UN's births by
 * age of mother, whose download is 83 MB). Rates are per pregnancy, per birth or
 * per live birth as each source defines them; every one says which in its note.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Country, Quality, Source, Stat } from "../src/data/types.ts";
import type { AgeBand, RiskId, RisksFile, RiskStat } from "../src/data/risk-types.ts";

const GHO = "https://ghoapi.azureedge.net/api";
const WB = "https://api.worldbank.org/v2";

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

const WPP_2024: Source = {
  title: "United Nations, World Population Prospects 2024 — births by age of mother, 2023 (medium variant)",
  url: "https://population.un.org/wpp/downloads",
};
const QUENBY_2021: Source = {
  title: "Quenby S et al. (2021) Miscarriage matters: the epidemiological, physical, psychological, and economic costs of early pregnancy loss. Lancet 397:1658–1667",
  url: "https://doi.org/10.1016/S0140-6736(21)00682-6",
};
const OHUMA_2023: Source = {
  title: "WHO Global Health Observatory, preterm birth rate (per 100 live births), 2020 — national estimates from Ohuma EO et al. (2023), Lancet 402:1261–1271",
  url: "https://www.who.int/data/gho/data/indicators/indicator-details/GHO/preterm-birth-rate",
};
const IGME_STILLBIRTH: Source = {
  title: "WHO Global Health Observatory, stillbirth rate (per 1000 total births) — UN Inter-agency Group for Child Mortality Estimation",
  url: "https://www.who.int/data/gho/data/indicators/indicator-details/GHO/stillbirth-rate-(per-1000-total-births)",
};
const WB_MATERNAL: Source = {
  title: "World Bank / WHO, UNICEF, UNFPA, World Bank Group and UNDESA/Population Division — maternal mortality ratio (SH.STA.MMRT)",
  url: "https://data.worldbank.org/indicator/SH.STA.MMRT",
};
const WB_NEONATAL: Source = {
  title: "World Bank / UN IGME — neonatal mortality rate, deaths in the first 28 days per 1,000 live births (SH.DYN.NMRT)",
  url: "https://data.worldbank.org/indicator/SH.DYN.NMRT",
};
const WB_UNDER5: Source = {
  title: "World Bank / UN IGME — under-5 mortality rate per 1,000 live births (SH.DYN.MORT)",
  url: "https://data.worldbank.org/indicator/SH.DYN.MORT",
};
const MORRIS_2002: Source = {
  title: "Morris JK, Mutton DE, Alberman E (2002) Revised estimates of the maternal age specific live birth prevalence of Down's syndrome. J Med Screen 9(1):2–6",
  url: "https://doi.org/10.1136/jms.9.1.2",
};

// ---------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

interface GhoRow {
  SpatialDimType?: string;
  SpatialDim?: string;
  TimeDim?: number;
  NumericValue?: number | null;
  Dim1?: string | null;
}

/** Latest country value per ISO3 from a WHO GHO indicator. */
async function ghoLatest(indicator: string, dim1?: string): Promise<Map<string, { value: number; year: number }>> {
  const body = (await getJson(`${GHO}/${indicator}`)) as { value: GhoRow[] };
  const out = new Map<string, { value: number; year: number }>();
  for (const r of body.value) {
    if (r.SpatialDimType !== "COUNTRY" || !r.SpatialDim || r.NumericValue == null || r.TimeDim == null) continue;
    if (dim1 && r.Dim1 !== dim1) continue;
    const prev = out.get(r.SpatialDim);
    if (!prev || r.TimeDim > prev.year) out.set(r.SpatialDim, { value: r.NumericValue, year: r.TimeDim });
  }
  return out;
}

interface WbRow {
  countryiso3code: string;
  date: string;
  value: number | null;
}

/** Most recent non-empty value per country from a World Bank indicator. */
async function wbLatest(indicator: string): Promise<Map<string, { value: number; year: number }>> {
  const body = (await getJson(`${WB}/country/all/indicator/${indicator}?format=json&mrnev=1&per_page=400`)) as [
    unknown,
    WbRow[],
  ];
  const out = new Map<string, { value: number; year: number }>();
  for (const r of body[1] ?? []) {
    if (!r.countryiso3code || r.countryiso3code.length !== 3 || r.value == null) continue;
    out.set(r.countryiso3code, { value: r.value, year: Number(r.date) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Mother's age (vendored: the UN's own download is 83 MB)
// ---------------------------------------------------------------------------

/** The five-year bands the UN publishes, merged into the ones the game shows. */
const BANDS: { label: string; from: number; to: number; groups: string[] }[] = [
  { label: "under 20", from: 10, to: 19, groups: ["10-14", "15-19"] },
  { label: "20–24", from: 20, to: 24, groups: ["20-24"] },
  { label: "25–29", from: 25, to: 29, groups: ["25-29"] },
  { label: "30–34", from: 30, to: 34, groups: ["30-34"] },
  { label: "35–39", from: 35, to: 39, groups: ["35-39"] },
  { label: "40 or over", from: 40, to: 49, groups: ["40-44", "45-49", "50-54"] },
];

/** Midpoint of each band, for the maternal-age risk curves. */
const BAND_MID: Record<string, number> = {
  "under 20": 18,
  "20–24": 22,
  "25–29": 27,
  "30–34": 32,
  "35–39": 37,
  "40 or over": 42,
};

/**
 * Rounds the shares for the JSON file, then puts the rounding error back into the
 * largest band, so every country's shares still add up to exactly 1.
 */
function tidy(shares: number[]): number[] {
  const out = shares.map((v) => Number(v.toFixed(5)));
  let big = 0;
  for (let i = 1; i < out.length; i++) if (out[i]! > out[big]!) big = i;
  const drift = out.reduce((s, v) => s + v, 0) - 1;
  out[big] = Number((out[big]! - drift).toFixed(10));
  return out;
}

function readMotherAge(countries: Country[], log: string[]) {
  const text = readFileSync(join(import.meta.dirname, "sources", "mother-age-wpp2024.csv"), "utf8");
  const lines = text.split(/\r?\n/).filter((l) => l && !l.startsWith("#"));
  const header = text
    .split(/\r?\n/)
    .find((l) => l.startsWith("# iso3,"))!
    .slice(7)
    .split(",");

  const byIso = new Map<string, number[]>();
  for (const line of lines) {
    const parts = line.split(",");
    const iso3 = parts[0];
    const births = parts.slice(1).map(Number);
    // Merge the UN's five-year groups into the game's bands, as shares of all births.
    const merged = BANDS.map((b) => b.groups.reduce((s, g) => s + (births[header.indexOf(g)] ?? 0), 0));
    const total = merged.reduce((s, v) => s + v, 0);
    if (total > 0) byIso.set(iso3, merged.map((v) => v / total));
  }

  // The world shares, births-weighted, as the fallback for places the UN leaves out.
  const world = new Array(BANDS.length).fill(0) as number[];
  let worldWeight = 0;
  for (const c of countries) {
    const shares = byIso.get(c.iso3);
    if (!shares) continue;
    shares.forEach((v, i) => (world[i] += v * c.births));
    worldWeight += c.births;
  }
  for (let i = 0; i < world.length; i++) world[i] /= worldWeight;

  const countriesOut: Record<string, number[]> = {};
  for (const c of countries) {
    const shares = byIso.get(c.iso3);
    if (shares) countriesOut[c.iso3] = tidy(shares);
    else log.push(`Mother's age: ${c.iso3} ${c.name} is not in the UN table, using the world shares`);
  }

  const bands: AgeBand[] = BANDS.map((b) => ({ label: b.label, from: b.from, to: b.to, midpoint: BAND_MID[b.label]! }));
  return { bands, countries: countriesOut, global: tidy(world) };
}

// ---------------------------------------------------------------------------
// Down syndrome by the mother's age
// ---------------------------------------------------------------------------

/**
 * Morris 2002's logit-logistic fit: the chance a live birth has Down syndrome at a
 * given maternal age, **in the absence of antenatal screening and termination**.
 * The game has no screening model, so this is the rate it uses.
 */
export function downSyndromeRisk(age: number): number {
  return 1 / (1 + Math.exp(7.33 - 4.211 / (1 + Math.exp(-0.282 * (age - 37.23)))));
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

/** Turns per-country values into a Stat, with a WHO-region average as the fallback. */
function statFrom(
  countries: Country[],
  values: Map<string, { value: number; year: number }>,
  who: Map<string, string>,
  scale: (v: number) => number,
  globalNote: string,
  label: string,
  log: string[],
): { stat: Stat; years: number[] } {
  // Region averages, weighted by births, from the countries that do have a figure.
  const pooled = new Map<string, { sum: number; weight: number }>();
  let worldSum = 0;
  let worldWeight = 0;
  for (const c of countries) {
    const v = values.get(c.iso3);
    if (!v) continue;
    const rate = scale(v.value);
    worldSum += rate * c.births;
    worldWeight += c.births;
    const region = who.get(c.iso3);
    if (!region) continue;
    const acc = pooled.get(region) ?? { sum: 0, weight: 0 };
    acc.sum += rate * c.births;
    acc.weight += c.births;
    pooled.set(region, acc);
  }

  const stat: Stat = { global: worldSum / worldWeight, countries: {}, regions: {}, globalNote };
  const years: number[] = [];
  for (const c of countries) {
    const v = values.get(c.iso3);
    if (v) {
      stat.countries![c.iso3] = scale(v.value);
      years.push(v.year);
      continue;
    }
    const region = who.get(c.iso3);
    const acc = region === undefined ? undefined : pooled.get(region);
    if (region !== undefined && acc && acc.weight > 0) stat.regions![c.iso3] = { rate: acc.sum / acc.weight, region };
    else log.push(`${label}: ${c.iso3} ${c.name} has no figure and no region average, using the world figure`);
  }
  return { stat, years };
}

const WHO_REGION_NAME: Record<string, string> = {
  AFR: "Africa",
  AMR: "the Americas",
  EMR: "the Eastern Mediterranean",
  EUR: "Europe",
  SEAR: "South-East Asia",
  WPR: "the Western Pacific",
};

export async function risksFile(countries: Country[], who: Map<string, string>, log: string[]): Promise<RisksFile> {
  const [preterm, stillbirth, maternal, neonatal, underFive] = await Promise.all([
    ghoLatest("PRETERMBIRTH_RATE"),
    ghoLatest("WHOSIS_000014", "SEX_BTSX"),
    wbLatest("SH.STA.MMRT"),
    wbLatest("SH.DYN.NMRT"),
    wbLatest("SH.DYN.MORT"),
  ]);

  // Region keys become readable names once the averages are built.
  const named = new Map([...who].map(([iso3, r]) => [iso3, WHO_REGION_NAME[r] ?? r]));

  const mk = (
    id: RiskId,
    values: Map<string, { value: number; year: number }>,
    scale: (v: number) => number,
    rest: { name: string; per: string; info: string; globalNote: string; quality: Quality; source: Source },
  ): RiskStat => {
    const { stat, years } = statFrom(countries, values, named, scale, rest.globalNote, rest.name, log);
    return {
      id,
      name: rest.name,
      per: rest.per,
      stat,
      info: rest.info,
      year: years.length ? `${Math.min(...years)}–${Math.max(...years)}` : "—",
      quality: rest.quality,
      source: rest.source,
    };
  };

  const risks: RiskStat[] = [
    mk("preterm", preterm, (v) => v / 100, {
      name: "Born early",
      per: "live births",
      info: "Born before 37 weeks. Most babies born a few weeks early do well; the earlier the birth, the more care is needed, and that care is not available everywhere. Being born early raises the risk in the first month.",
      globalNote: "worldwide, 2020",
      quality: "estimate",
      source: OHUMA_2023,
    }),
    mk("stillbirth", stillbirth, (v) => v / 1000, {
      name: "Stillbirth",
      per: "total births",
      info: "A baby who dies before or during birth, from 28 weeks of pregnancy. Most stillbirths happen in places with little care during labour, and most could be prevented by it.",
      globalNote: "worldwide, UN IGME",
      quality: "solid",
      source: IGME_STILLBIRTH,
    }),
    mk("maternalDeath", maternal, (v) => v / 100_000, {
      name: "The mother dies",
      per: "live births",
      info: "A death during pregnancy, birth or the weeks after it. Almost all are preventable with skilled care, and the gap between the safest and least safe countries is larger than for any other health measure.",
      globalNote: "worldwide, modelled estimates",
      quality: "solid",
      source: WB_MATERNAL,
    }),
    mk("neonatalDeath", neonatal, (v) => v / 1000, {
      name: "Dies in the first 28 days",
      per: "live births",
      info: "Most deaths in the first month come from being born early, from problems during birth, or from infections — and most of those are preventable with care at birth and in the days after.",
      globalNote: "worldwide, UN IGME",
      quality: "solid",
      source: WB_NEONATAL,
    }),
    mk("underFive", underFive, (v) => v / 1000, {
      name: "Dies before age 5",
      per: "live births",
      info: "Deaths before a fifth birthday, counting the first month. After the newborn weeks the main causes are pneumonia, diarrhoea and malaria, all of which are treatable.",
      globalNote: "worldwide, UN IGME",
      quality: "solid",
      source: WB_UNDER5,
    }),
  ];

  return {
    note: "Hyper-realistic mode only. Rates are per pregnancy, per birth or per live birth as each source defines them; `per` says which. The under-5 rate includes the first month, so the stage subtracts the newborn risk before rolling. Losses are never part of the rarity score.",
    motherAge: readMotherAge(countries, log),
    motherAgeSource: WPP_2024,
    pregnancyLoss: {
      rate: 0.153,
      info: "A miscarriage: a pregnancy that ends before the baby could survive outside the womb. It is common, it is almost never anyone's fault, and most people who have one go on to have a child later.",
      year: 2021,
      quality: "solid",
      source: QUENBY_2021,
    },
    downSyndrome: {
      byBand: Object.fromEntries(BANDS.map((b) => [b.label, downSyndromeRisk(BAND_MID[b.label]!)])),
      info: "An extra copy of chromosome 21. The chance rises with the mother's age, which is why it waited for this mode. People with Down syndrome live full lives, and life expectancy has risen from about 25 years in 1983 to around 60 today.",
      year: 2002,
      quality: "solid",
      source: MORRIS_2002,
    },
    risks,
    modifiers: {
      // Ohuma 2023 and the UN IGME cause-of-death work both put preterm birth behind
      // roughly a third of newborn deaths, at a few times the risk of a term birth.
      pretermNeonatal: 3,
      note: "Being born early multiplies the risk in the first 28 days. The country's rate already averages preterm and term babies together, so the stage scales the two sides to keep the country's overall rate unchanged.",
    },
  };
}

export function risksSummary(r: RisksFile) {
  console.log("\nHyper-realistic risks:");
  for (const x of r.risks) {
    const n = Object.keys(x.stat.countries ?? {}).length;
    const reg = Object.keys(x.stat.regions ?? {}).length;
    console.log(
      `  ${x.id.padEnd(14)} [${x.quality}] world ${(x.stat.global * 100).toFixed(2)}% of ${x.per.padEnd(12)} · ${n} own figure, ${reg} regional`,
    );
  }
  console.log(`  pregnancyLoss  [${r.pregnancyLoss.quality}] ${(r.pregnancyLoss.rate * 100).toFixed(1)}% of recognised pregnancies`);
  const ds = Object.entries(r.downSyndrome.byBand).map(([b, p]) => `${b} 1 in ${Math.round(1 / p)}`);
  console.log(`  Down syndrome by mother's age: ${ds.join(", ")}`);
  const shares = r.motherAge.global.map((v, i) => `${r.motherAge.bands[i].label} ${(v * 100).toFixed(0)}%`);
  console.log(`  Mother's age worldwide: ${shares.join(", ")}`);
}
