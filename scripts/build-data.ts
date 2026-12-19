/**
 * Downloads and cleans the source data for the game → public/data/*.json
 *
 *   npm run data
 *
 * Sources:
 *   - World Bank API (UN World Population Prospects): population, crude birth rate,
 *     sex ratio at birth, and country metadata (to filter out aggregates).
 *   - UN M49 standard: maps each country to the continent groups used by the
 *     twinning-rate paper.
 *   - Hand-checked literature values for variations and twinning (see VARIATIONS / TWINS).
 *   - World Bank Poverty and Inequality Platform (PIP): each country's income or
 *     consumption distribution, cut into global wealth classes (see wealthFile()).
 *   - UN World Population Prospects 2024, via Our World in Data: births and sex ratio
 *     at birth by year since 1950, for the calculator's birth-year option.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { healthFile, healthSummary, readWhoRegions, type M49Place } from "./health-data.ts";
import { traitsFile, traitsSummary } from "./traits-data.ts";
import { bodyFile, bodySummary } from "./body-data.ts";
import { risksFile, risksSummary } from "./risk-data.ts";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { BodyFile } from "../src/data/body-types.ts";
import type { RisksFile } from "../src/data/risk-types.ts";
import type {
  CountriesFile,
  Country,
  TwinRegion,
  HealthFile,
  TraitsFile,
  HistoryFile,
  TwinsFile,
  VariationsFile,
  WealthClass,
  WealthFile,
} from "../src/data/types.ts";

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "data");

const WB = "https://api.worldbank.org/v2";
const INDICATORS = {
  population: "SP.POP.TOTL",
  birthRate: "SP.DYN.CBRT.IN",
  sexRatio: "SP.POP.BRTH.MF",
} as const;
const M49_URL = "https://unstats.un.org/unsd/methodology/m49/overview/";

// ---------------------------------------------------------------------------
// Hand-checked literature values
// ---------------------------------------------------------------------------

const NIELSEN_1991 = {
  title:
    "Nielsen J, Wohlert M. Chromosome abnormalities found among 34,910 newborn children: results from a 13-year incidence study in Århus, Denmark. Hum Genet 1991;87(1):81-3.",
  url: "https://doi.org/10.1007/BF01213097",
};
const BERGLUND_2016 = {
  title:
    "Berglund A, et al. Incidence, Prevalence, Diagnostic Delay, and Clinical Presentation of Female 46,XY Disorders of Sex Development. J Clin Endocrinol Metab 2016;101(12):4532-40.",
  url: "https://doi.org/10.1210/jc.2016-2248",
};
const NAVARRO_2023 = {
  title:
    "Navarro-Zambrana AN, Sheets LR. Ethnic and National Differences in Congenital Adrenal Hyperplasia Incidence: A Systematic Review and Meta-Analysis. Horm Res Paediatr 2023;96(3):249-58.",
  url: "https://doi.org/10.1159/000526401",
};

const VARIATIONS: VariationsFile = {
  note:
    "Rates are within the sex already rolled (male or female as registered at birth). Conditions are treated as mutually exclusive. Rates for the sex chromosome conditions come from a newborn screening study that karyotyped every child, so they include the many people who are never diagnosed.",
  conditions: [
    {
      id: "klinefelter",
      name: "Klinefelter syndrome",
      karyotype: "47,XXY",
      sex: "male",
      rate: 1 / 576,
      rateText: "1 in 576 boys",
      info:
        "An extra X chromosome. Many people with it never find out; when it is noticed it is often because of fertility questions in adulthood. Most live ordinary lives.",
      source: NIELSEN_1991,
    },
    {
      id: "xyy",
      name: "47,XYY",
      karyotype: "47,XYY",
      sex: "male",
      rate: 1 / 851,
      rateText: "1 in 851 boys",
      info:
        "An extra Y chromosome. It usually causes no obvious signs, apart from being somewhat taller on average, and most people with it are never diagnosed.",
      source: NIELSEN_1991,
    },
    {
      id: "triple-x",
      name: "Triple X syndrome",
      karyotype: "47,XXX",
      sex: "female",
      rate: 1 / 947,
      rateText: "1 in 947 girls",
      info:
        "An extra X chromosome. Most people with it are never diagnosed and live ordinary lives; some are taller than average or have mild learning differences.",
      source: NIELSEN_1991,
    },
    {
      id: "turner",
      name: "Turner syndrome",
      karyotype: "45,X",
      sex: "female",
      rate: 1 / 1893,
      rateText: "1 in 1,893 girls",
      info:
        "One X chromosome instead of two (or part of one missing). It is usually diagnosed in childhood, often because of short stature, and is treated with growth and hormone therapy.",
      source: NIELSEN_1991,
    },
    {
      id: "ais",
      name: "Androgen insensitivity syndrome",
      karyotype: "46,XY",
      sex: "female",
      rate: 4.1 / 100_000,
      rateText: "4.1 per 100,000 girls",
      info:
        "XY chromosomes, but the body does not respond (or responds only partly) to androgens, so it develops along female lines. It is often found at puberty. Most people with it grow up and live as women.",
      source: BERGLUND_2016,
    },
    {
      id: "cah",
      name: "Congenital adrenal hyperplasia (classic)",
      karyotype: null,
      sex: "both",
      rate: 1 / 9498,
      rateText: "1 in 9,498 births",
      info:
        "An inherited condition of the adrenal glands, which make too little cortisol. Many countries screen every newborn for it, and it is managed with daily medication. Pooled rate from 58 studies in 31 countries; it varies a lot between populations.",
      source: NAVARRO_2023,
    },
  ],
};

const MONDEN_2021 = {
  title:
    "Monden C, Pison G, Smits J. Twin Peaks: more twinning in humans than ever before. Hum Reprod 2021;36(6):1666-73. Table 1, 2010–2015.",
  url: "https://doi.org/10.1093/humrep/deab029",
};

/** Twin deliveries per 1,000 deliveries, 2010–2015 (Monden et al. 2021, Table 1). */
const TWIN_RATES: Record<TwinRegion, number> = {
  Africa: 17.1,
  Asia: 9.2,
  Europe: 14.4,
  "North America": 16.9,
  Oceania: 14.8,
  "South America": 9.3,
};

// ---------------------------------------------------------------------------
// Wealth classes (World Bank PIP)
// ---------------------------------------------------------------------------

const PIP = "https://api.worldbank.org/pip/v1";
/** Latest year PIP reports as estimates rather than nowcasts (checked Dec 2026: 2025–26 are nowcasts). */
const WEALTH_YEAR = 2024;
/** World Bank lines, in 2021 PPP $ per person per day. */
const POVERTY_LINE = 3.0; // international poverty line (revised June 2025)
const UMIC_LINE = 8.3; // upper-middle-income poverty line
const PROSPERITY_LINE = 28; // prosperity standard used for the Prosperity Gap (SI.SPR.PGAP)

interface PipRow {
  country_code: string;
  reporting_level: string;
  welfare_type: "income" | "consumption";
  estimation_type: string;
  headcount: number;
  median: number;
  mean: number;
}

async function pipVersion(): Promise<string> {
  const versions = JSON.parse(await getText(`${PIP}/versions`)) as { version: string; ppp_version: string; identity: string }[];
  const v = versions.find((x) => x.ppp_version === "2021" && x.identity === "PROD");
  if (!v) throw new Error("No PIP version with 2021 PPPs");
  return v.version;
}

/** Share of the world below `line` $/day. */
async function worldHeadcount(version: string, line: number): Promise<number> {
  const url = `${PIP}/pip-grp?country=WLD&year=${WEALTH_YEAR}&povline=${line.toFixed(2)}&group_by=wb&format=json&version=${version}`;
  const [row] = JSON.parse(await getText(url)) as { headcount: number }[];
  return row.headcount;
}

/** The $/day line below which `share` of the world lives (bisection on a log scale). */
async function worldQuantile(version: string, share: number): Promise<number> {
  let lo = 1;
  let hi = 2000;
  for (let i = 0; i < 16; i++) {
    const mid = Math.sqrt(lo * hi);
    if ((await worldHeadcount(version, mid)) < share) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** iso3 → national row at `line`. Countries without a survey are modelled by PIP ("CMD estimation"). */
async function countryHeadcounts(version: string, line: number): Promise<Map<string, PipRow>> {
  const url = `${PIP}/pip?country=all&year=${WEALTH_YEAR}&povline=${line.toFixed(2)}&fill_gaps=true&format=json&version=${version}`;
  const rows = JSON.parse(await getText(url)) as PipRow[];
  const out = new Map<string, PipRow>();
  for (const r of rows) {
    if (r.reporting_level === "national" || !out.has(r.country_code)) out.set(r.country_code, r);
  }
  return out;
}

async function wealthFile(iso3s: string[], notes: string[]): Promise<WealthFile> {
  const version = await pipVersion();
  const median = await worldQuantile(version, 0.5);
  const top10 = Math.round(await worldQuantile(version, 0.9));
  const top1 = Math.round(await worldQuantile(version, 0.99));
  const lines = [POVERTY_LINE, UMIC_LINE, PROSPERITY_LINE, top10, top1];
  const world = await Promise.all(lines.map((l) => worldHeadcount(version, l)));
  const byLine = await Promise.all(lines.map((l) => countryHeadcounts(version, l)));

  const cum = [0, ...world, 1];
  const share = (i: number) => round(cum[i + 1] - cum[i], 4);
  const classes: WealthClass[] = [
    { id: "extreme", name: "Extreme poverty", from: null, to: POVERTY_LINE, globalShare: share(0), basis: "below the World Bank's international poverty line" },
    { id: "low", name: "Low income", from: POVERTY_LINE, to: UMIC_LINE, globalShare: share(1), basis: "below the World Bank's poverty line for upper-middle-income countries" },
    { id: "middle", name: "Middle", from: UMIC_LINE, to: PROSPERITY_LINE, globalShare: share(2), basis: "below the World Bank's prosperity standard" },
    { id: "upper", name: "Upper-middle", from: PROSPERITY_LINE, to: top10, globalShare: share(3), basis: "above the World Bank's prosperity standard" },
    { id: "top10", name: "Global top 10%", from: top10, to: top1, globalShare: share(4), basis: "the richest 10% of the world" },
    { id: "top1", name: "Global top 1%", from: top1, to: null, globalShare: share(5), basis: "the richest 1% of the world" },
  ];

  const countries: WealthFile["countries"] = {};
  for (const iso3 of iso3s) {
    const rows = byLine.map((m) => m.get(iso3));
    if (rows.some((r) => !r)) {
      notes.push(`${iso3}: no PIP data, no wealth class`);
      continue;
    }
    const h = [0, ...rows.map((r) => r!.headcount), 1];
    // PIP rounds headcounts to 4 decimals, so tiny differences are noise: clamp at 0.
    const probs = classes.map((_, i) => round(Math.max(0, h[i + 1] - h[i]), 4));
    const r = rows[0]!;
    countries[iso3] = {
      probs,
      median: round(r.median, 2),
      mean: round(r.mean, 2),
      welfareType: r.welfare_type,
      modelled: r.estimation_type === "CMD estimation",
    };
  }

  return {
    year: WEALTH_YEAR,
    pppVersion: "2021",
    pipVersion: version,
    unit: "income or consumption per person per day, 2021 PPP dollars",
    note:
      "Each country's household survey distribution (income in some countries, consumption in others) is cut at global lines. Top 10% and top 1% lines are the world's 90th and 99th percentiles in PIP for the same year. Surveys miss the very richest households, so the top classes are conservative. Newborns use their country's whole-population distribution.",
    globalMedian: round(median, 2),
    classes,
    countries,
    source: {
      title: `World Bank, Poverty and Inequality Platform (${WEALTH_YEAR}, 2021 PPP)`,
      url: "https://pip.worldbank.org/",
    },
  };
}

// ---------------------------------------------------------------------------
// Births and sex ratio by year (UN WPP 2024 via Our World in Data)
// ---------------------------------------------------------------------------

const OWID = "https://ourworldindata.org/grapher";
const WPP_BIRTHS = `${OWID}/number-of-births-per-year.csv?v=1&csvType=full&useColumnShortNames=true`;
const WPP_SRB = `${OWID}/sex-ratio-at-birth.csv?v=1&csvType=full&useColumnShortNames=true`;
/** World Bank codes that OWID writes differently. */
const OWID_CODE: Record<string, string> = { XKX: "OWID_KOS" };
/** World Bank places that OWID splits: the Channel Islands are Jersey + Guernsey. */
const OWID_PARTS: Record<string, string[]> = { CHI: ["JEY", "GGY"] };

/** Births summed over the parts; sex ratio weighted by births. */
function combineParts(
  births: Map<string, Map<number, number>>,
  srb: Map<string, Map<number, number>>,
  parts: string[],
): { b: Map<number, number>; r: Map<number, number> } {
  const b = new Map<number, number>();
  const r = new Map<number, number>();
  const years = new Set(parts.flatMap((p) => [...(births.get(p)?.keys() ?? [])]));
  for (const y of years) {
    if (!parts.every((p) => births.get(p)?.has(y))) continue;
    const total = parts.reduce((s, p) => s + births.get(p)!.get(y)!, 0);
    b.set(y, total);
    if (parts.every((p) => srb.get(p)?.has(y))) {
      r.set(y, parts.reduce((s, p) => s + srb.get(p)!.get(y)! * births.get(p)!.get(y)!, 0) / total);
    }
  }
  return { b, r };
}

/** Minimal CSV parser: handles quoted fields with commas and doubled quotes. */
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field || row.length) rows.push([...row, field]);
  const [head, ...body] = rows;
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

/** code → year → value, from an OWID grapher CSV column. */
async function owidSeries(url: string, column: string): Promise<Map<string, Map<number, number>>> {
  const out = new Map<string, Map<number, number>>();
  for (const r of parseCsv(await getText(url))) {
    const v = Number(r[column]);
    if (!r.code || r[column] === "" || !Number.isFinite(v)) continue;
    if (!out.has(r.code)) out.set(r.code, new Map());
    out.get(r.code)!.set(Number(r.year), v);
  }
  return out;
}

/** One value per year from..to, filled from the nearest year with data. */
function fillYears(series: Map<number, number> | undefined, from: number, to: number): number[] | null {
  if (!series || series.size === 0) return null;
  const years = [...series.keys()].sort((a, b) => a - b);
  return Array.from({ length: to - from + 1 }, (_, i) => {
    const y = from + i;
    if (series.has(y)) return series.get(y)!;
    const nearest = years.reduce((best, x) => (Math.abs(x - y) < Math.abs(best - y) ? x : best), years[0]);
    return series.get(nearest)!;
  });
}

async function historyFile(countries: Country[]): Promise<HistoryFile> {
  const births = await owidSeries(WPP_BIRTHS, "births__sex_all__age_all__variant_estimates");
  const srb = await owidSeries(WPP_SRB, "sex_ratio__sex_all__age_0__variant_estimates");
  const world = births.get("OWID_WRL")!;
  const from = Math.min(...world.keys());
  const to = Math.max(...world.keys());
  const notes: string[] = [];
  const out: HistoryFile = {
    from,
    to,
    births: {},
    sexRatio: {},
    notes,
    sources: [
      { title: "UN World Population Prospects 2024: number of births (via Our World in Data)", url: "https://ourworldindata.org/grapher/number-of-births-per-year" },
      { title: "UN World Population Prospects 2024: sex ratio at birth (via Our World in Data)", url: "https://ourworldindata.org/grapher/sex-ratio-at-birth" },
    ],
  };
  for (const c of countries) {
    const code = OWID_CODE[c.iso3] ?? c.iso3;
    const combined = OWID_PARTS[c.iso3] ? combineParts(births, srb, OWID_PARTS[c.iso3]) : null;
    const b = fillYears(combined?.b ?? births.get(code), from, to);
    const r = fillYears(combined?.r ?? srb.get(code), from, to);
    if (!b) notes.push(`${c.iso3} ${c.name}: no births history, using today's ${c.births} for every year`);
    if (!r) notes.push(`${c.iso3} ${c.name}: no sex-ratio history, using today's ${c.sexRatio}`);
    out.births[c.iso3] = (b ?? new Array(to - from + 1).fill(c.births)).map((x) => Math.round(x));
    out.sexRatio[c.iso3] = (r ? r.map((x) => x / 100) : new Array(to - from + 1).fill(c.sexRatio)).map((x) => round(x, 4));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Fetch helpers
// ---------------------------------------------------------------------------

async function getText(url: string, tries = 3): Promise<string> {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      if (i >= tries) throw new Error(`Failed to fetch ${url}: ${String(err)}`);
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

interface WbValue {
  countryiso3code: string;
  date: string;
  value: number | null;
}

async function wbIndicator(code: string): Promise<Map<string, { value: number; year: number }>> {
  const url = `${WB}/country/all/indicator/${code}?format=json&per_page=20000&mrnev=1`;
  const [, rows] = JSON.parse(await getText(url)) as [unknown, WbValue[]];
  const out = new Map<string, { value: number; year: number }>();
  for (const r of rows ?? []) {
    if (r.value != null && r.countryiso3code) {
      out.set(r.countryiso3code, { value: r.value, year: Number(r.date) });
    }
  }
  return out;
}

interface WbCountry {
  id: string;
  iso2Code: string;
  name: string;
  region: { id: string; value: string };
  capitalCity: string;
  longitude: string;
  latitude: string;
}

async function wbCountries(): Promise<WbCountry[]> {
  const [, rows] = JSON.parse(await getText(`${WB}/country?format=json&per_page=400`)) as [
    unknown,
    WbCountry[],
  ];
  // Aggregates (regions, income groups, …) have region.id "NA".
  return rows.filter((c) => c.region.id !== "NA");
}

/** iso3 → twinning region and M49 numeric code, from the UN M49 overview table (English version). */
async function m49Table(): Promise<Map<string, { twin: TwinRegion; code: string; place: M49Place }>> {
  const html = await getText(M49_URL);
  const start = html.indexOf("downloadTableEN\"");
  const end = html.indexOf("</table>", start);
  if (start < 0 || end < 0) throw new Error("M49 table not found; the page layout changed");
  const table = html.slice(start, end);
  const strip = (s: string) =>
    s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").trim();

  const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) =>
    [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => strip(c[1])),
  );
  const header = rows[0];
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`M49 column "${name}" not found`);
    return i;
  };
  const iRegion = col("Region Name");
  const iSub = col("Sub-region Name");
  const iIso3 = col("ISO-alpha3 Code");
  const iCode = col("M49 Code");
  const iInter = col("Intermediate Region Name");
  const iName = col("Country or Area");

  const out = new Map<string, { twin: TwinRegion; code: string; place: M49Place }>();
  for (const r of rows.slice(1)) {
    const iso3 = r[iIso3];
    if (!iso3) continue;
    const region = r[iRegion];
    let twin: TwinRegion | undefined;
    if (region === "Americas") {
      // The paper's "North America" is UN "Northern America" (≈4.3M deliveries/yr);
      // its "South America" is all of Latin America and the Caribbean (≈10.8M).
      twin = r[iSub] === "Northern America" ? "North America" : "South America";
    } else if (region === "Africa" || region === "Asia" || region === "Europe" || region === "Oceania") {
      twin = region;
    }
    const place = { name: r[iName], sub: r[iSub], intermediate: r[iInter] };
    if (twin) out.set(iso3, { twin, code: r[iCode], place });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

/** Places the World Bank lists that have no row in M49. */
const M49_FALLBACK: Record<string, TwinRegion> = {
  XKX: "Europe", // Kosovo
  CHI: "Europe", // Channel Islands
};

/** Main town for places the World Bank lists without capital coordinates (for the map pin). */
const CAPITAL_FALLBACK: Record<string, { name: string; lat: number; lng: number }> = {
  CHI: { name: "St Helier", lat: 49.186, lng: -2.106 },
  CUW: { name: "Willemstad", lat: 12.108, lng: -68.934 },
  GIB: { name: "Gibraltar", lat: 36.141, lng: -5.354 },
  MAF: { name: "Marigot", lat: 18.068, lng: -63.083 },
  SXM: { name: "Philipsburg", lat: 18.026, lng: -63.046 },
};

function weightedAverage(pairs: { value: number; weight: number }[]): number {
  const w = pairs.reduce((s, p) => s + p.weight, 0);
  return pairs.reduce((s, p) => s + p.value * p.weight, 0) / w;
}

/** Writes the data files and version.json; returns the data version (a hash of the contents). */
function writeFiles(files: Record<string, unknown>): string {
  mkdirSync(OUT_DIR, { recursive: true });
  const hash = createHash("sha256");
  for (const [name, data] of Object.entries(files)) {
    // Hash the content without the timestamp, so re-running on unchanged data keeps the hash.
    const { generatedAt: _ignored, ...stable } = data as { generatedAt?: string };
    hash.update(name).update(JSON.stringify(stable));
    // history.json is mostly long number arrays: keep it compact.
    const text = name === "history.json" ? JSON.stringify(data) : JSON.stringify(data, null, 1);
    writeFileSync(join(OUT_DIR, name), text + "\n");
  }
  const dataVersion = hash.digest("hex").slice(0, 10);
  writeFileSync(join(OUT_DIR, "version.json"), JSON.stringify({ dataVersion }, null, 1) + "\n");
  return dataVersion;
}

/** Places the World Bank lists that have no row in M49, placed by hand. */
const M49_PLACE_FALLBACK: Record<string, M49Place> = {
  XKX: { name: "Kosovo", sub: "Southern Europe", intermediate: "" },
  CHI: { name: "Channel Islands", sub: "Northern Europe", intermediate: "Channel Islands" },
};

function m49Places(m49: Map<string, { place: M49Place }>): Map<string, M49Place> {
  const out = new Map<string, M49Place>(Object.entries(M49_PLACE_FALLBACK));
  for (const [iso3, v] of m49) out.set(iso3, v.place);
  return out;
}

/** health.json and traits.json together: the traits reuse the sickle cell rates. */
async function buildHealth(countries: Country[], m49: Map<string, { place: M49Place }>) {
  const log: string[] = [];
  const places = m49Places(m49);
  const health = healthFile(countries, places, log);
  const sickle = health.conditions.find((c) => c.id === "sickle")!.stat;
  const traits = traitsFile(countries, places, sickle, log);
  const risks = await risksFile(countries, readWhoRegions(), log);
  return { health, traits, risks, log };
}

/**
 * `npm run data -- --only=history,health`: rebuilds just those files from the
 * country list on disk, without the World Bank APIs (handy when they're down).
 */
async function partialBuild(only: string[]) {
  const read = (f: string) => JSON.parse(readFileSync(join(OUT_DIR, f), "utf8"));
  const countriesFile = read("countries.json") as CountriesFile;
  const history = only.includes("history") ? await historyFile(countriesFile.countries) : (read("history.json") as HistoryFile);
  let health: HealthFile;
  let traits: TraitsFile;
  let risks: RisksFile;
  if (only.includes("health")) {
    const built = await buildHealth(countriesFile.countries, await m49Table());
    health = built.health;
    traits = built.traits;
    risks = built.risks;
    if (built.log.length) console.log(built.log.join("\n"));
  } else {
    health = read("health.json") as HealthFile;
    traits = read("traits.json") as TraitsFile;
    risks = read("risks.json") as RisksFile;
  }
  let body: BodyFile;
  if (only.includes("body")) {
    const log: string[] = [];
    body = await bodyFile(countriesFile.countries, log);
    if (log.length) console.log(log.join("\n"));
  } else {
    body = read("body.json") as BodyFile;
  }
  const dataVersion = writeFiles({
    "countries.json": countriesFile,
    "variations.json": read("variations.json"),
    "twins.json": read("twins.json"),
    "wealth.json": read("wealth.json"),
    "health.json": health,
    "traits.json": traits,
    "risks.json": risks,
    "body.json": body,
    "history.json": history,
  });
  if (only.includes("history")) historySummary(countriesFile, history);
  if (only.includes("body")) bodySummary(body);
  if (only.includes("health")) {
    healthSummary(health);
    traitsSummary(traits);
    risksSummary(risks);
  }
  console.log(`\nData version: ${dataVersion}`);
}

async function main() {
  const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");
  if (only) return partialBuild(only);
  console.log("Fetching World Bank and UN M49 data…");
  const [meta, pop, cbr, srb, m49] = await Promise.all([
    wbCountries(),
    wbIndicator(INDICATORS.population),
    wbIndicator(INDICATORS.birthRate),
    wbIndicator(INDICATORS.sexRatio),
    m49Table(),
  ]);

  const log: string[] = [];
  const dropped: string[] = [];

  // Regional fallbacks (World Bank regions) for missing birth rate / sex ratio.
  const byRegion = new Map<string, WbCountry[]>();
  for (const c of meta) byRegion.set(c.region.value, [...(byRegion.get(c.region.value) ?? []), c]);

  const regionalCbr = (region: string) =>
    weightedAverage(
      byRegion
        .get(region)!
        .filter((c) => pop.has(c.id) && cbr.has(c.id))
        .map((c) => ({ value: cbr.get(c.id)!.value, weight: pop.get(c.id)!.value })),
    );
  const regionalSrb = (region: string) =>
    weightedAverage(
      byRegion
        .get(region)!
        .filter((c) => pop.has(c.id) && cbr.has(c.id) && srb.has(c.id))
        .map((c) => ({
          value: srb.get(c.id)!.value,
          weight: (pop.get(c.id)!.value * cbr.get(c.id)!.value) / 1000,
        })),
    );

  const countries: Country[] = [];
  for (const c of meta) {
    const p = pop.get(c.id);
    if (!p) {
      dropped.push(`${c.id} ${c.name} (no population)`);
      continue;
    }
    let birthRate = cbr.get(c.id)?.value;
    if (birthRate == null) {
      birthRate = regionalCbr(c.region.value);
      log.push(`${c.id} ${c.name}: birth rate from ${c.region.value} average (${birthRate.toFixed(2)})`);
    }
    let sexRatio = srb.get(c.id)?.value;
    if (sexRatio == null) {
      sexRatio = regionalSrb(c.region.value);
      log.push(`${c.id} ${c.name}: sex ratio from ${c.region.value} average (${sexRatio.toFixed(3)})`);
    }
    let twinRegion = m49.get(c.id)?.twin;
    if (!twinRegion) {
      twinRegion = M49_FALLBACK[c.id];
      if (!twinRegion) {
        dropped.push(`${c.id} ${c.name} (no M49 region)`);
        continue;
      }
      log.push(`${c.id} ${c.name}: not in M49, twin region set to ${twinRegion}`);
    }
    const births = Math.round((p.value * birthRate) / 1000);
    if (births <= 0) {
      dropped.push(`${c.id} ${c.name} (0 births)`);
      continue;
    }
    const lat = parseFloat(c.latitude);
    const lng = parseFloat(c.longitude);
    const hasCapital = Number.isFinite(lat) && Number.isFinite(lng);
    const capital = hasCapital ? { name: c.capitalCity, lat, lng } : (CAPITAL_FALLBACK[c.id] ?? null);
    if (!hasCapital) log.push(`${c.id} ${c.name}: no capital coordinates${capital ? `, using ${capital.name}` : " (map uses the country outline)"}`);
    countries.push({
      iso3: c.id,
      iso2: c.iso2Code,
      m49: m49.get(c.id)?.code ?? null,
      name: c.name,
      capital,
      wbRegion: c.region.value,
      twinRegion,
      population: p.value,
      birthRate: round(birthRate, 3),
      births,
      weight: 0, // filled below
      sexRatio: round(sexRatio, 4),
    });
  }

  countries.sort((a, b) => b.births - a.births);
  const totalBirths = countries.reduce((s, c) => s + c.births, 0);
  for (const c of countries) c.weight = c.births / totalBirths;

  const years = (m: Map<string, { year: number }>) => {
    const ys = [...m.values()].map((v) => v.year);
    return { min: Math.min(...ys), max: Math.max(...ys) };
  };

  const countriesFile: CountriesFile = {
    generatedAt: new Date().toISOString(),
    totalBirths,
    notes: [
      "births ≈ population × crude birth rate / 1000 (latest year per indicator; population and birth rate may be one year apart).",
      "weight = births / totalBirths. The engine uses births directly, so weights are informational.",
      "sexRatio = male births per female birth. P(male) = r / (1 + r).",
      ...log,
    ],
    dropped,
    sources: {
      population: { title: `World Bank ${INDICATORS.population}`, url: `${WB}/indicator/${INDICATORS.population}`, years: years(pop) },
      birthRate: { title: `World Bank ${INDICATORS.birthRate}`, url: `${WB}/indicator/${INDICATORS.birthRate}`, years: years(cbr) },
      sexRatio: { title: `World Bank ${INDICATORS.sexRatio}`, url: `${WB}/indicator/${INDICATORS.sexRatio}`, years: years(srb) },
      regions: { title: "UN M49 standard country or area codes", url: M49_URL },
      capitals: { title: "World Bank country metadata (capital city coordinates)", url: `${WB}/country` },
    },
    countries,
  };

  const twinsFile: TwinsFile = {
    unit: "twin deliveries per 1,000 deliveries",
    note:
      "The engine converts this to the chance that a newborn is a twin: 2t / (1000 + t). Triplets and higher are ignored. Regional rates only for now; the paper's per-country table is in its supplementary material.",
    rates: TWIN_RATES,
    world: 12.0,
    source: MONDEN_2021,
  };

  const wealthNotes: string[] = [];
  const wealth = await wealthFile(
    countriesFile.countries.map((c) => c.iso3),
    wealthNotes,
  );
  if (wealthNotes.length) throw new Error(`Wealth data missing:\n${wealthNotes.join("\n")}`);

  const history = await historyFile(countriesFile.countries);
  const { health, traits, risks, log: healthLog } = await buildHealth(countriesFile.countries, m49);
  const bodyLog: string[] = [];
  const body = await bodyFile(countriesFile.countries, bodyLog);
  const dataVersion = writeFiles({
    "countries.json": countriesFile,
    "variations.json": VARIATIONS,
    "twins.json": twinsFile,
    "wealth.json": wealth,
    "health.json": health,
    "traits.json": traits,
    "risks.json": risks,
    "body.json": body,
    "history.json": history,
  });

  summary(countriesFile, twinsFile, dataVersion);
  wealthSummary(countriesFile, wealth);
  historySummary(countriesFile, history);
  if (healthLog.length) console.log(healthLog.join("\n"));
  healthSummary(health);
  traitsSummary(traits);
  risksSummary(risks);
  bodySummary(body);
  if (bodyLog.length) console.log(bodyLog.join("\n"));
}

function historySummary(cf: CountriesFile, h: HistoryFile) {
  const total = (y: number) => Object.values(h.births).reduce((s, b) => s + b[y - h.from], 0);
  console.log(`\nHistory ${h.from}–${h.to}: births in the game's countries ${total(h.from).toLocaleString("en")} (${h.from}), ${total(1994).toLocaleString("en")} (1994), ${total(h.to).toLocaleString("en")} (${h.to})`);
  const chn = (y: number) => ((h.births.CHN[y - h.from] / total(y)) * 100).toFixed(1);
  console.log(`China's share of births: ${chn(1994)}% in 1994, ${chn(h.to)}% in ${h.to}`);
  console.log(`History fallbacks (${h.notes.length}): ${h.notes.join("; ") || "none"}`);
  void cf;
}

function wealthSummary(cf: CountriesFile, w: WealthFile) {
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  console.log(`\nWealth classes (${w.year}, PIP ${w.pipVersion}); world median $${w.globalMedian}/day`);
  w.classes.forEach((c, i) => {
    const births = cf.countries.reduce((s, x) => s + w.countries[x.iso3].probs[i] * x.births, 0) / cf.totalBirths;
    const range = c.from == null ? `< $${c.to}` : c.to == null ? `≥ $${c.from}` : `$${c.from}–$${c.to}`;
    console.log(`  ${c.name.padEnd(16)} ${range.padEnd(12)} world ${pct(c.globalShare).padStart(6)}   newborns ${pct(births).padStart(6)}`);
  });
  const modelled = cf.countries.filter((c) => w.countries[c.iso3].modelled);
  console.log(`Modelled (no survey): ${modelled.length} countries, ${pct(modelled.reduce((s, c) => s + c.weight, 0))} of births`);
  const sums = cf.countries.map((c) => [c.iso3, w.countries[c.iso3].probs.reduce((a, b) => a + b, 0)] as const);
  const off = sums.filter(([, s]) => Math.abs(s - 1) > 0.002);
  console.log(`Class probabilities summing off 1 by > 0.002: ${off.map(([c, s]) => `${c} ${s.toFixed(4)}`).join(", ") || "none"}`);
}

function round(n: number, digits: number) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function summary(cf: CountriesFile, tf: TwinsFile, dataVersion: string) {
  const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
  console.log(`\nCountries: ${cf.countries.length}   total births/yr: ${cf.totalBirths.toLocaleString("en")}`);
  console.log(`Weights sum: ${cf.countries.reduce((s, c) => s + c.weight, 0).toFixed(12)}`);

  console.log("\nTop 10 by share of births:");
  for (const c of cf.countries.slice(0, 10)) {
    console.log(`  ${c.iso3}  ${c.name.padEnd(22)} ${pct(c.weight).padStart(7)}  ${c.births.toLocaleString("en").padStart(11)}`);
  }
  const worldSrb = cf.countries.reduce((s, c) => s + c.sexRatio * c.births, 0) / cf.totalBirths;
  const pMale = cf.countries.reduce((s, c) => s + (c.sexRatio / (1 + c.sexRatio)) * c.births, 0) / cf.totalBirths;
  console.log(`\nWorld sex ratio at birth (birth-weighted): ${(worldSrb * 100).toFixed(1)} boys per 100 girls  (P(male) = ${pMale.toFixed(4)})`);
  const high = cf.countries.filter((c) => c.sexRatio >= 1.1).map((c) => `${c.iso3} ${c.sexRatio}`);
  console.log(`Sex ratio ≥ 1.10: ${high.join(", ") || "none"}`);

  const pTwin = cf.countries.reduce((s, c) => {
    const t = tf.rates[c.twinRegion];
    return s + ((2 * t) / (1000 + t)) * c.births;
  }, 0) / cf.totalBirths;
  console.log(`World P(newborn is a twin): ${pct(pTwin)}`);
  const smallest = cf.countries[cf.countries.length - 1];
  console.log(`Rarest country: ${smallest.name} (${smallest.births} births, 1 in ${Math.round(1 / smallest.weight).toLocaleString("en")})`);

  console.log(`\nFallbacks / notes (${cf.notes.length - 3}):`);
  for (const n of cf.notes.slice(3)) console.log(`  ${n}`);
  console.log(`Dropped (${cf.dropped.length}): ${cf.dropped.join("; ") || "none"}`);
  console.log(`\nData version: ${dataVersion}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
