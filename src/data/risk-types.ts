import type { Quality, Source, Stat } from "./types.ts";

/** One band of the mother's age, as the card and the risk curves see it. */
export interface AgeBand {
  label: string;
  from: number;
  to: number;
  /** Age used for the maternal-age risk curves. */
  midpoint: number;
}

export type RiskId = "preterm" | "stillbirth" | "maternalDeath" | "neonatalDeath" | "underFive";

/** One risk, per country where the source has a figure. */
export interface RiskStat {
  id: RiskId;
  name: string;
  /** What the rate is out of: "live births", "total births". */
  per: string;
  stat: Stat;
  info: string;
  year: number | string;
  quality: Quality;
  source: Source;
}

export interface RisksFile {
  note: string;
  motherAge: {
    bands: AgeBand[];
    /** Share of the country's births in each band, in band order. */
    countries: Record<string, number[]>;
    global: number[];
  };
  motherAgeSource: Source;
  pregnancyLoss: { rate: number; info: string; year: number | string; quality: Quality; source: Source };
  downSyndrome: {
    /** Chance per live birth, by the mother's age band. */
    byBand: Record<string, number>;
    info: string;
    year: number | string;
    quality: Quality;
    source: Source;
  };
  risks: RiskStat[];
  modifiers: { pretermNeonatal: number; note: string };
}
