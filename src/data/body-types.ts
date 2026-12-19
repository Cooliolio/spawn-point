import type { Quality, Source, Stat } from "./types.ts";

/** Mean adult height in centimetres, per country, for each sex. */
export interface HeightFile {
  /** Mean height at 19, by ISO3; `[boys, girls]`. */
  countries: Record<string, [number, number]>;
  /** Births-weighted world means, for countries the source leaves out. */
  global: [number, number];
  /**
   * Spread of adult height within one country and sex, in centimetres. The source
   * publishes means, not distributions, so this is an assumption from the
   * literature rather than a measurement — which is why height is an estimate.
   */
  sd: [number, number];
  /** Heights are rolled in bands this many centimetres wide. */
  band: number;
  info: string;
  year: number | string;
  quality: Quality;
  source: Source;
}

/** Share of births attended by someone with midwifery training. */
export interface BirthSettingFile {
  stat: Stat;
  info: string;
  year: number | string;
  quality: Quality;
  source: Source;
}

/** Children per family, from which the number of siblings is modelled. */
export interface SiblingsFile {
  /** Total fertility rate by ISO3: children per woman. */
  countries: Record<string, number>;
  global: number;
  /** The most children the model will put in one family. */
  cap: number;
  info: string;
  /** How the family-size model works, in plain words, for the info card. */
  model: string;
  year: number | string;
  quality: Quality;
  source: Source;
}

export interface HandednessFile {
  /** Chance of being left-handed. */
  left: number;
  info: string;
  year: number | string;
  quality: Quality;
  source: Source;
}

export interface BodyFile {
  note: string;
  height: HeightFile;
  handedness: HandednessFile;
  siblings: SiblingsFile;
  birthSetting: BirthSettingFile;
}
