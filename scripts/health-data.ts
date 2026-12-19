/**
 * Builds health.json: conditions present at birth, for Normal mode.
 *
 * Each figure is a chance per live birth, resolved per country as country → region →
 * global (see src/data/stat.ts). Every number here was checked against the source
 * it cites; where no sound figure exists for a condition, the condition is left out
 * rather than guessed (Down syndrome is waiting for the mother's-age model).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Country, HealthCondition, HealthFile, Scope, Source, Stat } from "../src/data/types.ts";

/** UN M49 placement of a country: sub-region ("Sub-Saharan Africa") and, where it has one, intermediate region ("Western Africa"). */
export interface M49Place {
  name: string;
  sub: string;
  intermediate: string;
}

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

const LIU_2019: Source = {
  title: "Liu Y et al. (2019) Global birth prevalence of congenital heart defects 1970–2017. Int J Epidemiol 48(2):455–463",
  url: "https://doi.org/10.1093/ije/dyz009",
};
const SALARI_2022: Source = {
  title: "Salari N et al. (2022) Global prevalence of cleft palate, cleft lip and cleft palate and lip. J Stomatol Oral Maxillofac Surg 123(2):110–120",
  url: "https://doi.org/10.1016/j.jormas.2021.05.008",
};
const BLENCOWE_2018: Source = {
  title: "Blencowe H et al. (2018) Estimates of global and regional prevalence of neural tube defects for 2015. Ann N Y Acad Sci 1414(1):31–46 (results dataset, LSHTM Data Compass)",
  url: "https://datacompass.lshtm.ac.uk/id/eprint/563/",
};
const PIEL_2013: Source = {
  title: "Piel FB et al. (2013) Global burden of sickle cell anaemia in children under five, 2010–2050. PLoS Med 10(7): e1001484, Table S2",
  url: "https://doi.org/10.1371/journal.pmed.1001484",
};
const BUTCHER_2019: Source = {
  title: "Butcher E et al. (2019) Prevalence of permanent childhood hearing loss detected at the universal newborn hearing screen. PLoS One 14(7): e0219600",
  url: "https://doi.org/10.1371/journal.pone.0219600",
};
const SMYTHE_2023: Source = {
  title: "Smythe T, Rotenberg S, Lavy C (2023) The global birth prevalence of clubfoot: a systematic review and meta-analysis. eClinicalMedicine 63:102178",
  url: "https://doi.org/10.1016/j.eclinm.2023.102178",
};
const MODELL_2008: Source = {
  title: "Modell B, Darlison M (2008) Global epidemiology of haemoglobin disorders and derived service indicators. Bull World Health Organ 86(6):480–487, Table 1",
  url: "https://doi.org/10.2471/BLT.06.036673",
};
const VANTROTSENBURG_2021: Source = {
  title:
    "van Trotsenburg P et al. (2021) Congenital Hypothyroidism: A 2020–2021 Consensus Guidelines Update — An ENDO-European Reference Network Initiative. Thyroid 31(3):387–419",
  url: "https://doi.org/10.1089/thy.2020.0333",
};
const CVD_2025: Source = {
  title: "Global prevalence of congenital color vision deficiency among children and adolescents, 1932–2022. Ophthalmology (2025)",
  url: "https://doi.org/10.1016/j.ophtha.2025.07.031",
};

// ---------------------------------------------------------------------------
// Neural tube defects: Blencowe 2018, NTD-affected live births per 10,000 live births
// ---------------------------------------------------------------------------

/**
 * "Regional average NTD livebirths per 10,000 livebirths" from NTD_results.xlsx (2015).
 * Live births only: the game rolls babies born alive. About half of all NTD-affected
 * pregnancies end in stillbirth or termination, which the overall rates include.
 */
const NTD_LIVE_PER_10K: Record<string, number> = {
  "Australasia and Oceania": 4.86,
  "Latin America and the Caribbean": 5.02,
  "Eastern Europe and Central Asia": 3.3,
  "Sub-Saharan Africa": 9.33,
  "East Asia": 4.57,
  "Northern Africa and Western Asia": 9.82,
  Europe: 2.04,
  "Southeast Asia": 9.05,
  "North America": 2.07,
  "Southern Asia": 19.01,
};
const NTD_WORLD_LIVE_PER_10K = 10.24;

/** The paper's regions, matched to UN M49 sub-regions (our mapping; the paper uses UN sub-regions). */
const NTD_REGION_OF_SUB: Record<string, string> = {
  "Australia and New Zealand": "Australasia and Oceania",
  Melanesia: "Australasia and Oceania",
  Micronesia: "Australasia and Oceania",
  Polynesia: "Australasia and Oceania",
  "Latin America and the Caribbean": "Latin America and the Caribbean",
  "Eastern Europe": "Eastern Europe and Central Asia",
  "Central Asia": "Eastern Europe and Central Asia",
  "Sub-Saharan Africa": "Sub-Saharan Africa",
  "Eastern Asia": "East Asia",
  "Northern Africa": "Northern Africa and Western Asia",
  "Western Asia": "Northern Africa and Western Asia",
  "Northern Europe": "Europe",
  "Southern Europe": "Europe",
  "Western Europe": "Europe",
  "South-eastern Asia": "Southeast Asia",
  "Northern America": "North America",
  "Southern Asia": "Southern Asia",
};

// ---------------------------------------------------------------------------
// Sickle cell anaemia: Piel 2013, per country (vendored CSV)
// ---------------------------------------------------------------------------

/** Piel's 2010 UN names that don't match today's M49 or World Bank names. */
const PIEL_ALIASES: Record<string, string> = {
  "cape verde": "CPV",
  "czech republic": "CZE",
  "china hong kong sar": "HKG",
  "china macao sar": "MAC",
  "dem peoples republic of korea": "PRK",
  "republic of korea": "KOR",
  "libyan arab jamahiriya": "LBY",
  "micronesia fed states of": "FSM",
  "occupied palestinian territory": "PSE",
  "swaziland": "SWZ",
  "the former yugoslav republic of macedonia": "MKD",
  "turkey": "TUR",
  "united kingdom": "GBR",
  "united states of america": "USA",
  "united states virgin islands": "VIR",
  "republic of moldova": "MDA",
  "united republic of tanzania": "TZA",
  "venezuela bolivarian republic of": "VEN",
  "bolivia plurinational state of": "BOL",
  "iran islamic republic of": "IRN",
  "lao peoples democratic republic": "LAO",
  "viet nam": "VNM",
  "cote divoire": "CIV",
  "curacao": "CUW",
  "channel islands": "CHI",
  syria: "SYR",
  "tfyr macedonia": "MKD",
};
/** Former territories whose figure applies to each of their successors. */
const PIEL_SPLIT: Record<string, string[]> = {
  "netherlands antilles": ["CUW", "SXM", "BES"],
  // The 2010 table predates South Sudan's independence (2011).
  sudan: ["SDN", "SSD"],
};

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function readPiel(): { name: string; births: number; sca: number }[] {
  const text = readFileSync(join(import.meta.dirname, "sources", "sickle-cell-piel-2013.csv"), "utf8");
  return text
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("country,"))
    .map((l) => {
      // Names may be quoted (they can contain commas).
      const m = l.match(/^"?(.*?)"?,(\d+),(\d+)$/);
      if (!m) throw new Error(`Bad sickle cell row: ${l}`);
      return { name: m[1], births: Number(m[2]) * 1000, sca: Number(m[3]) };
    });
}

// ---------------------------------------------------------------------------
// WHO regions (vendored from the WHO Global Health Observatory)
// ---------------------------------------------------------------------------

/** Places the GHO list leaves out, each put in the region its territory belongs to. */
const WHO_REGION_EXTRA: Record<string, string> = {
  HKG: "WPR", // Hong Kong SAR, China
  MAC: "WPR", // Macao SAR, China
  XKX: "EUR", // Kosovo
  CHI: "EUR", // Channel Islands
  MAF: "AMR", // Saint Martin (French part)
};

const WHO_REGION_NAME: Record<string, string> = {
  AFR: "Africa",
  AMR: "the Americas",
  EMR: "the Eastern Mediterranean",
  EUR: "Europe",
  SEAR: "South-East Asia",
  WPR: "the Western Pacific",
};

export function readWhoRegions(): Map<string, string> {
  const text = readFileSync(join(import.meta.dirname, "sources", "who-regions.csv"), "utf8");
  const map = new Map(Object.entries(WHO_REGION_EXTRA));
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const [iso3, region] = line.split(",");
    if (iso3 && region) map.set(iso3, region);
  }
  return map;
}

/**
 * A stat whose figures are per WHO region, with a world figure as the fallback.
 * `perRegion` and `world` are rates per live birth.
 */
function byWhoRegion(
  countries: Country[],
  who: Map<string, string>,
  perRegion: Record<string, number>,
  world: number,
  globalNote: string,
  label: string,
  log: string[],
): Stat {
  const stat: Stat = { global: world, regions: {}, globalNote };
  for (const c of countries) {
    const region = who.get(c.iso3);
    // No WHO region at all is a gap worth reporting; a region the source gives no
    // figure for is expected (the world figure covers it), so it stays quiet.
    if (region === undefined) {
      log.push(`${label}: ${c.iso3} ${c.name} has no WHO region, using the world figure`);
      continue;
    }
    const rate = perRegion[region];
    if (rate === undefined) continue;
    stat.regions![c.iso3] = { rate, region: WHO_REGION_NAME[region] ?? region };
  }
  return stat;
}

// --- Clubfoot: Smythe 2023, pooled birth prevalence per 1,000 births.
// The paper reports pooled estimates for the two regions with the clearest signal.
// EMRO had no eligible studies and WPRO only China, so every other region keeps
// the global pooled figure rather than a number the paper does not give.
const CLUBFOOT_PER_1K: Record<string, number> = { SEAR: 1.8, AFR: 1.31 };
const CLUBFOOT_WORLD_PER_1K = 1.18;

// --- Thalassaemia: Modell & Darlison 2008, Table 1, "affected conceptions (per
// 1,000)", thalassaemias column. The table counts conceptions; the paper puts
// affected births at 2.55 per 1,000 against 2.73 conceptions for all haemoglobin
// disorders, so every figure here is scaled by that ratio to reach live births.
const THAL_CONCEPTIONS_PER_1K: Record<string, number> = {
  AFR: 0.07,
  AMR: 0.06,
  EMR: 0.7,
  EUR: 0.13,
  SEAR: 0.66,
  WPR: 0.76,
};
const THAL_WORLD_CONCEPTIONS_PER_1K = 0.46;
const THAL_BIRTHS_PER_CONCEPTION = 2.55 / 2.73;

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

export function healthFile(countries: Country[], m49: Map<string, M49Place>, log: string[]): HealthFile {
  const coverage: HealthFile["coverage"] = {};
  const tally = (id: string, stat: Stat) => {
    const c: Record<Scope, number> = { country: 0, region: 0, global: 0 };
    for (const k of countries) {
      if (stat.countries?.[k.iso3] !== undefined) c.country++;
      else if (stat.regions?.[k.iso3]) c.region++;
      else c.global++;
    }
    coverage[id] = c;
  };

  // --- Neural tube defects: regional
  const ntd: Stat = { global: NTD_WORLD_LIVE_PER_10K / 10_000, regions: {}, globalNote: "worldwide, 2015" };
  for (const c of countries) {
    const place = m49.get(c.iso3);
    const region = place ? NTD_REGION_OF_SUB[place.sub] : undefined;
    if (!region) {
      log.push(`NTD: ${c.iso3} ${c.name} has no region (M49 sub-region "${place?.sub ?? "none"}"), using the world figure`);
      continue;
    }
    ntd.regions![c.iso3] = { rate: NTD_LIVE_PER_10K[region] / 10_000, region };
  }

  // --- Sickle cell anaemia: per country, else the M49 (intermediate) region's pooled rate
  const piel = readPiel();
  const byName = new Map<string, string>();
  for (const [iso3, p] of m49) byName.set(norm(p.name), iso3);
  for (const c of countries) byName.set(norm(c.name), c.iso3);
  for (const [alias, iso3] of Object.entries(PIEL_ALIASES)) byName.set(alias, iso3);
  const pielByIso = new Map<string, { births: number; sca: number }>();
  const unmatched: string[] = [];
  for (const row of piel) {
    const split = PIEL_SPLIT[norm(row.name)];
    const iso3 = byName.get(norm(row.name));
    // A split territory's rate carries over to each successor (pooled once, under CUW).
    if (split) for (const s of split) pielByIso.set(s, { births: row.births, sca: row.sca });
    else if (iso3) pielByIso.set(iso3, row);
    else unmatched.push(row.name);
  }
  if (unmatched.length) log.push(`Sickle cell: Piel rows not matched to a country: ${unmatched.join(", ")}`);
  const worldBirths = piel.reduce((s, r) => s + r.births, 0);
  const worldSca = piel.reduce((s, r) => s + r.sca, 0);
  const sickle: Stat = { global: worldSca / worldBirths, countries: {}, regions: {}, globalNote: "worldwide, 2010" };
  // Pooled rates for the finer (intermediate) region and the sub-region, from the countries in the table.
  const areasOf = (iso3: string) => {
    const p = m49.get(iso3);
    return p ? [p.intermediate, p.sub].filter(Boolean) : [];
  };
  const pooled = new Map<string, { births: number; sca: number }>();
  for (const [iso3, row] of pielByIso) {
    if (iso3 === "SXM" || iso3 === "BES" || iso3 === "SSD") continue; // counted once, under CUW / SDN
    for (const area of areasOf(iso3)) {
      const acc = pooled.get(area) ?? { births: 0, sca: 0 };
      acc.births += row.births;
      acc.sca += row.sca;
      pooled.set(area, acc);
    }
  }
  for (const c of countries) {
    const row = pielByIso.get(c.iso3);
    // Tiny places round to 0 thousand births in the table: no usable rate of their own.
    if (row && row.births > 0) {
      sickle.countries![c.iso3] = row.sca / row.births;
      continue;
    }
    const area = areasOf(c.iso3).find((a) => (pooled.get(a)?.births ?? 0) > 0);
    if (area) {
      const p = pooled.get(area)!;
      sickle.regions![c.iso3] = { rate: p.sca / p.births, region: area };
    } else log.push(`Sickle cell: ${c.iso3} ${c.name} uses the world figure`);
  }

  // --- Clubfoot and thalassaemia: per WHO region
  const who = readWhoRegions();
  const clubfoot = byWhoRegion(
    countries,
    who,
    Object.fromEntries(Object.entries(CLUBFOOT_PER_1K).map(([k, v]) => [k, v / 1000])),
    CLUBFOOT_WORLD_PER_1K / 1000,
    "worldwide, studies from 2012–2023",
    "Clubfoot",
    log,
  );
  const thal = byWhoRegion(
    countries,
    who,
    Object.fromEntries(
      Object.entries(THAL_CONCEPTIONS_PER_1K).map(([k, v]) => [k, (v * THAL_BIRTHS_PER_CONCEPTION) / 1000]),
    ),
    (THAL_WORLD_CONCEPTIONS_PER_1K * THAL_BIRTHS_PER_CONCEPTION) / 1000,
    "worldwide, 2003 demography",
    "Thalassaemia",
    log,
  );

  const conditions: HealthCondition[] = [
    {
      id: "chd",
      name: "Congenital heart defect",
      short: "Heart defect",
      stat: { global: 9.41 / 1000, globalNote: "worldwide, 2010–2017" },
      info: "A difference in how the heart or its main vessels formed. It is the most common condition present at birth. Most are mild: small holes between the heart's chambers often close on their own, and many others are repaired with surgery.",
      year: "2010–2017",
      quality: "solid",
      source: LIU_2019,
    },
    {
      id: "cleft",
      name: "Cleft lip and/or palate",
      short: "Cleft lip/palate",
      // 0.30 (lip) + 0.33 (palate) + 0.45 (lip and palate) per 1,000 live births.
      stat: { global: (0.3 + 0.33 + 0.45) / 1000, globalNote: "worldwide, studies from 2000–2020" },
      info: "A gap in the upper lip, the roof of the mouth, or both, from parts of the face not joining before birth. Surgery in the first year or so usually repairs it; how soon depends on access to care.",
      year: "2000–2020",
      quality: "solid",
      source: SALARI_2022,
    },
    {
      id: "ntd",
      name: "Neural tube defect (e.g. spina bifida)",
      short: "Neural tube defect",
      stat: ntd,
      info: "The spine or skull doesn't close fully in the first month of pregnancy; spina bifida is the most common form. Many cases can be prevented by enough folic acid around conception, which is why many countries add it to flour. Rates are much higher where that isn't done.",
      year: 2015,
      quality: "solid",
      source: BLENCOWE_2018,
    },
    {
      id: "sickle",
      name: "Sickle cell anaemia",
      short: "Sickle cell",
      stat: sickle,
      info: "An inherited blood condition (two copies of the sickle haemoglobin gene) that makes red blood cells stiff and curved. The gene is common where malaria was, because one copy protects against it. Newborn screening, antibiotics and vaccines let most children with it grow up.",
      year: 2010,
      quality: "solid",
      source: PIEL_2013,
    },
    {
      id: "hearing",
      name: "Permanent hearing loss in both ears",
      short: "Hearing loss",
      stat: { global: 1.1 / 1000, globalNote: "screening programmes in very highly developed countries" },
      info: "Hearing loss of 26 dB or more in both ears, found at newborn screening. Found early, hearing aids, cochlear implants or sign language from the first months support language. The figure comes from countries that screen every newborn; elsewhere many cases are found later or not at all.",
      year: 2019,
      quality: "estimate",
      source: BUTCHER_2019,
    },
    {
      id: "clubfoot",
      name: "Clubfoot",
      short: "Clubfoot",
      stat: clubfoot,
      info: "One or both feet are turned inward and downward at birth, because the tendons on the inside of the leg are short. The Ponseti method, a few weeks of gentle stretching and casts followed by a brace, straightens over 90% of feet without major surgery. Most children then walk, run and play normally.",
      year: "2012–2023",
      quality: "solid",
      source: SMYTHE_2023,
    },
    {
      id: "thalassaemia",
      name: "Thalassaemia (severe form)",
      short: "Thalassaemia",
      stat: thal,
      info: "An inherited condition in which the body makes too little normal haemoglobin, so the blood carries less oxygen. Like sickle cell, the genes behind it are common where malaria was, because one copy protects against it. The severe forms need regular blood transfusions; with good care most children reach adulthood.",
      year: 2008,
      quality: "estimate",
      source: MODELL_2008,
    },
    {
      id: "hypothyroid",
      name: "Congenital hypothyroidism",
      short: "Underactive thyroid",
      stat: { global: 1 / 2500, globalNote: "newborn screening programmes, 1 in 3,000 to 1 in 2,000" },
      info: "The thyroid gland makes too little hormone from birth. A heel-prick blood test in the first days finds it, and a daily tablet of the missing hormone lets a baby grow and develop normally. Without that test it is easy to miss, and many countries do not screen every newborn.",
      year: 2021,
      quality: "estimate",
      source: VANTROTSENBURG_2021,
    },
  ];
  for (const c of conditions) tally(c.id, c.stat);

  return {
    note: "Chance per live birth. Conditions are rolled independently of each other, though in reality some occur together. Down syndrome is left out until the mother's age is modelled: its rate at birth depends on it, and on how many pregnancies are screened, which varies hugely by country. Clubfoot and thalassaemia are placed by WHO region, using the WHO Global Health Observatory country list.",
    conditions,
    colourVision: {
      male: 0.0438,
      female: 0.0064,
      info: "Some colours, most often reds and greens, are harder to tell apart. It is inherited, mostly on the X chromosome, which is why it is far more common in boys. Most people adapt without noticing much.",
      source: CVD_2025,
    },
    coverage,
  };
}

export function healthSummary(h: HealthFile) {
  console.log("\nHealth conditions (per live birth):");
  for (const c of h.conditions) {
    const cov = h.coverage[c.id];
    console.log(
      `  ${c.id.padEnd(8)} world ${(c.stat.global * 1000).toFixed(2)}/1,000 · countries: ${cov.country} own figure, ${cov.region} regional, ${cov.global} world`,
    );
  }
  const s = h.conditions.find((c) => c.id === "sickle")!.stat;
  const top = Object.entries(s.countries ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k, v]) => `${k} 1 in ${Math.round(1 / v)}`);
  console.log(`  Sickle cell, highest: ${top.join(", ")}`);
}
