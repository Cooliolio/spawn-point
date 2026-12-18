import { rarityScore } from "./rarity.ts";

export const TIERS = ["common", "uncommon", "rare", "epic", "legendary"] as const;
export type Tier = (typeof TIERS)[number];

/** Target share of lives in each tier. Thresholds are set from a simulation to hit these. */
export const TIER_TARGETS: Record<Tier, number> = {
  common: 0.5,
  uncommon: 0.3,
  rare: 0.15,
  epic: 0.04,
  legendary: 0.01,
};

/** Tier thresholds for one mode (modes have different stage sets, so different scores). */
export interface ModeTiers {
  /** Minimum displayed score (one decimal) for each tier above common. */
  thresholds: Record<Exclude<Tier, "common">, number>;
  /** Share of simulated lives that landed in each tier with these thresholds. */
  shares: Record<Tier, number>;
  percentiles: Record<string, number>;
}

export interface TiersFile {
  /** Must equal gameVersion(data); otherwise re-run `npm run simulate`. */
  gameVersion: string;
  generatedAt: string;
  lives: number;
  /** Per mode id, for every ready mode that rolls. */
  modes: Record<string, ModeTiers>;
}

/** The score as shown to the player. Tiers compare against this, so equal displays get equal tiers. */
export function displayedScore(log10Odds: number): number {
  return Math.round(rarityScore(log10Odds) * 10) / 10;
}

export function tierFor(log10Odds: number, thresholds: ModeTiers["thresholds"]): Tier {
  const s = displayedScore(log10Odds);
  if (s >= thresholds.legendary) return "legendary";
  if (s >= thresholds.epic) return "epic";
  if (s >= thresholds.rare) return "rare";
  if (s >= thresholds.uncommon) return "uncommon";
  return "common";
}

/**
 * Thresholds from a set of displayed scores: the lowest score in the top X% for each tier,
 * where X is the cumulative target (uncommon = top 50%, rare = top 20%, epic = top 5%,
 * legendary = top 1%).
 */
export function thresholdsFromScores(scores: number[]): ModeTiers["thresholds"] {
  const sorted = [...scores].sort((a, b) => a - b);
  const at = (topShare: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * (1 - topShare)))];
  const t = TIER_TARGETS;
  return {
    uncommon: at(t.uncommon + t.rare + t.epic + t.legendary),
    rare: at(t.rare + t.epic + t.legendary),
    epic: at(t.epic + t.legendary),
    legendary: at(t.legendary),
  };
}
