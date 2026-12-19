import type { BodyFile } from "./body-types.ts";
import type { RisksFile } from "./risk-types.ts";
/** Shapes of the generated JSON files in public/data/. */

export interface Source {
  title: string;
  url: string;
}

export type TwinRegion = "Africa" | "Asia" | "Europe" | "North America" | "Oceania" | "South America";

export interface Country {
  iso3: string;
  iso2: string;
  /** UN M49 / ISO 3166-1 numeric code, e.g. "056". Matches world-atlas map ids. */
  m49: string | null;
  name: string;
  capital: { name: string; lat: number; lng: number } | null;
  wbRegion: string;
  twinRegion: TwinRegion;
  population: number;
  /** Crude birth rate, births per 1,000 people per year. */
  birthRate: number;
  births: number;
  weight: number;
  /** Male births per female birth. */
  sexRatio: number;
}

export interface CountriesFile {
  generatedAt: string;
  totalBirths: number;
  notes: string[];
  dropped: string[];
  sources: Record<string, Source & { years?: { min: number; max: number } }>;
  countries: Country[];
}

export type Sex = "male" | "female";

export interface Variation {
  id: string;
  name: string;
  karyotype: string | null;
  sex: Sex | "both";
  /** Probability within the given sex. */
  rate: number;
  rateText: string;
  info: string;
  source: Source;
}

export interface VariationsFile {
  note: string;
  conditions: Variation[];
}

export interface TwinsFile {
  unit: string;
  note: string;
  rates: Record<TwinRegion, number>;
  world: number;
  source: Source;
}

export type WealthClassId = "extreme" | "low" | "middle" | "upper" | "top10" | "top1";

export interface WealthClass {
  id: WealthClassId;
  name: string;
  /** Income or consumption per person per day, 2021 PPP dollars. null = open-ended. */
  from: number | null;
  to: number | null;
  /** Share of the world's population in this class. */
  globalShare: number;
  /** What the lower line is, e.g. "the World Bank's international poverty line". */
  basis: string;
}

export interface CountryWealth {
  /** Chance of each class, in WealthFile.classes order. */
  probs: number[];
  /** Median and mean income or consumption per person per day (2021 PPP $). */
  median: number;
  mean: number;
  welfareType: "income" | "consumption";
  /** True when the country has no household survey and the World Bank models it. */
  modelled: boolean;
}

export interface WealthFile {
  year: number;
  pppVersion: string;
  pipVersion: string;
  unit: string;
  note: string;
  globalMedian: number;
  classes: WealthClass[];
  countries: Record<string, CountryWealth>;
  source: Source;
}

/** Which level of data a figure came from. */
export type Scope = "country" | "region" | "global";

/**
 * One rate (probability per live birth). The build resolves every country to the
 * best level available: its own figure, else its region's, else the world's.
 */
export interface Stat {
  global: number;
  /** Countries with their own figure. */
  countries?: Record<string, number>;
  /** Countries without one, mapped to their region's estimate. */
  regions?: Record<string, { rate: number; region: string }>;
  /** What the global figure stands for, e.g. "birth-weighted world average, 2010". */
  globalNote?: string;
}

export type HealthConditionId =
  | "chd"
  | "cleft"
  | "ntd"
  | "sickle"
  | "hearing"
  | "clubfoot"
  | "thalassaemia"
  | "hypothyroid"
  /** Hyper-realistic mode only: its rate comes from the mother's age. */
  | "down";

/**
 * How good the figure behind a trait is. Shown on the card so a commonly repeated
 * number is never mistaken for a measured one.
 *   solid    large studies or official statistics
 *   estimate reasonable studies, but regional or with gaps
 *   rough    a commonly repeated figure with no strong source
 */
export type Quality = "solid" | "estimate" | "rough";

/** A condition present at birth, rolled independently of the others. */
export interface HealthCondition {
  id: HealthConditionId;
  name: string;
  /** Short form for the life card. */
  short: string;
  stat: Stat;
  /** Plain, neutral facts; the stage adds the rate and where it came from. */
  info: string;
  year: number | string;
  quality: Quality;
  source: Source;
}

export interface HealthFile {
  note: string;
  conditions: HealthCondition[];
  /** Colour vision deficiency, by sex (all types). */
  colourVision: { male: number; female: number; info: string; source: Source };
  /** Coverage: how many countries use each level, per condition. */
  coverage: Record<string, Record<Scope, number>>;
}

export type TraitId = "sickleTrait" | "redHair";

/**
 * A yes/no trait you are born with that is not a health condition: being a
 * carrier, or a visible feature like hair colour. Shown, never scored.
 */
export interface Trait {
  id: TraitId;
  name: string;
  /** Short form for the card's first column. */
  short: string;
  /** How the two outcomes read on the card, e.g. "Red" / "Not red". */
  yes: string;
  no: string;
  /** Chance of the "yes" outcome, per birth. */
  stat: Stat;
  info: string;
  year: number | string;
  quality: Quality;
  source: Source;
}

export interface TraitsFile {
  note: string;
  traits: Trait[];
  coverage: Record<string, Record<Scope, number>>;
}

/**
 * Births and sex ratio at birth by year, for the calculator's birth-year option.
 * Values are filled from the nearest year with data, so every entry is a number.
 */
export interface HistoryFile {
  /** First and last year covered; arrays are indexed by year - from. */
  from: number;
  to: number;
  births: Record<string, number[]>;
  sexRatio: Record<string, number[]>;
  notes: string[];
  sources: Source[];
}

export interface GameData {
  countries: CountriesFile;
  variations: VariationsFile;
  twins: TwinsFile;
  wealth: WealthFile;
  health: HealthFile;
  traits: TraitsFile;
  body: BodyFile;
  /** Loaded only by Hyper-realistic mode. */
  risks?: RisksFile;
  /** Loaded only for the calculator. */
  history?: HistoryFile;
  dataVersion: string;
}
