/**
 * Builds traits.json: yes/no traits you are born with that are not health
 * conditions — being a carrier, or a visible feature like hair colour.
 *
 * Every trait carries a quality badge, so a commonly repeated figure is never
 * shown as if it were measured:
 *   solid     large studies or official statistics
 *   estimate  reasonable studies, but regional or with gaps
 *   rough     a commonly repeated figure with no strong source
 */
import type { Country, Scope, Source, Stat, Trait, TraitsFile } from "../src/data/types.ts";
import type { M49Place } from "./health-data.ts";

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

const PIEL_2013: Source = {
  title: "Piel FB et al. (2013) Global burden of sickle cell anaemia in children under five, 2010–2050. PLoS Med 10(7): e1001484, Table S2",
  url: "https://doi.org/10.1371/journal.pmed.1001484",
};
const NATGEO_REDHEADS: Source = {
  title: "National Geographic, \"Redheads aren't going extinct. Here's why.\" — surveys the published estimates and the disagreement between them",
  url: "https://www.nationalgeographic.com/science/article/redheads-arent-going-extinct-heres-why",
};

// ---------------------------------------------------------------------------
// Sickle cell trait: derived from the sickle cell anaemia rate
// ---------------------------------------------------------------------------

/**
 * One copy of the sickle haemoglobin gene. Sickle cell anaemia needs two copies,
 * so under Hardy–Weinberg the anaemia rate at birth is q² and the carrier rate is
 * 2q(1 − q). Piel's own model works the other way round, from carrier frequency to
 * affected births, so inverting it keeps the two figures consistent with each other.
 */
export function carrierFromDisease(disease: number): number {
  const q = Math.sqrt(disease);
  return 2 * q * (1 - q);
}

function carrierStat(sickle: Stat): Stat {
  const out: Stat = {
    global: carrierFromDisease(sickle.global),
    countries: {},
    regions: {},
    globalNote: "worldwide, 2010",
  };
  for (const [iso3, rate] of Object.entries(sickle.countries ?? {})) out.countries![iso3] = carrierFromDisease(rate);
  for (const [iso3, r] of Object.entries(sickle.regions ?? {})) {
    out.regions![iso3] = { rate: carrierFromDisease(r.rate), region: r.region };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Red hair: rough regional estimates
// ---------------------------------------------------------------------------

/**
 * No country counts hair colour, so there is no measured per-country figure. The
 * numbers below are the midpoints of the ranges that get quoted for each part of
 * the world, and they are marked "rough" in the game for exactly that reason.
 * Published estimates disagree widely: Scotland alone is put anywhere from 5% to
 * 14% depending on the survey (see the National Geographic review).
 */
const RED_HAIR_BY_SUBREGION: Record<string, number> = {
  "Northern Europe": 0.06,
  "Western Europe": 0.03,
  "Eastern Europe": 0.02,
  "Southern Europe": 0.015,
  "Northern America": 0.03,
  "Australia and New Zealand": 0.03,
};
/** The two places every estimate agrees are the highest. */
const RED_HAIR_BY_COUNTRY: Record<string, number> = { IRL: 0.1, GBR: 0.06 };
const RED_HAIR_WORLD = 0.01;

function redHairStat(countries: Country[], m49: Map<string, M49Place>, log: string[]): Stat {
  const stat: Stat = { global: RED_HAIR_WORLD, countries: {}, regions: {}, globalNote: "a commonly quoted world figure of 1–2%" };
  for (const c of countries) {
    const own = RED_HAIR_BY_COUNTRY[c.iso3];
    if (own !== undefined) {
      stat.countries![c.iso3] = own;
      continue;
    }
    const sub = m49.get(c.iso3)?.sub;
    if (!sub) {
      log.push(`Red hair: ${c.iso3} ${c.name} has no M49 sub-region, using the world figure`);
      continue;
    }
    const rate = RED_HAIR_BY_SUBREGION[sub];
    if (rate !== undefined) stat.regions![c.iso3] = { rate, region: sub };
  }
  return stat;
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

export function traitsFile(countries: Country[], m49: Map<string, M49Place>, sickle: Stat, log: string[]): TraitsFile {
  const traits: Trait[] = [
    {
      id: "sickleTrait",
      name: "Sickle cell trait",
      short: "Sickle cell trait",
      yes: "Carrier",
      no: "No",
      stat: carrierStat(sickle),
      info:
        "One copy of the sickle haemoglobin gene, inherited from one parent. It is not the illness, which needs two copies, and carriers are usually healthy. One copy gives real protection against malaria, which is why the gene became common where malaria was. It matters for family planning: two carriers can have a child with sickle cell anaemia.",
      year: 2010,
      quality: "solid",
      source: PIEL_2013,
    },
    {
      id: "redHair",
      name: "Red hair",
      short: "Red hair",
      yes: "Red",
      no: "Not red",
      stat: redHairStat(countries, m49, log),
      info:
        "Red hair comes mostly from two copies of a variant of the MC1R gene, which also brings pale skin and freckles and makes sunburn easier. Far more people carry one copy than have red hair themselves. No country counts hair colour, so every figure here is an approximation.",
      year: "no survey year",
      quality: "rough",
      source: NATGEO_REDHEADS,
    },
  ];

  const coverage: TraitsFile["coverage"] = {};
  for (const t of traits) {
    const c: Record<Scope, number> = { country: 0, region: 0, global: 0 };
    for (const k of countries) {
      if (t.stat.countries?.[k.iso3] !== undefined) c.country++;
      else if (t.stat.regions?.[k.iso3]) c.region++;
      else c.global++;
    }
    coverage[t.id] = c;
  }

  return {
    note: "Traits you are born with that are not health conditions. Shown on their own card and never part of the rarity score. Each carries a quality badge: solid, estimate or rough.",
    traits,
    coverage,
  };
}

export function traitsSummary(t: TraitsFile) {
  console.log("\nTraits (chance per birth):");
  for (const tr of t.traits) {
    const cov = t.coverage[tr.id];
    console.log(
      `  ${tr.id.padEnd(12)} [${tr.quality}] world ${(tr.stat.global * 100).toFixed(2)}% · countries: ${cov.country} own figure, ${cov.region} regional, ${cov.global} world`,
    );
  }
  const sc = t.traits.find((x) => x.id === "sickleTrait")!.stat;
  const top = Object.entries(sc.countries ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`);
  console.log(`  Sickle cell trait, highest: ${top.join(", ")}`);
}
