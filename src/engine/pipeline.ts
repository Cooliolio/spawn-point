import { createRng } from "./rng.ts";
import type { LifeState, Stage, StageResult } from "./types.ts";

export interface StageOutcome extends StageResult {
  stageId: string;
  chapter: Stage["chapter"];
  skippable?: boolean;
}

export interface Life {
  seed: string;
  state: LifeState;
  results: StageOutcome[];
  /**
   * log10 of the joint probability of the neutral results (≤ 0): the scored odds.
   * Health and loss results never count. Kept in log space so tiny odds never underflow.
   */
  log10Odds: number;
  /** Set when a stage ended the life early: the stage that did (Hyper mode). */
  endedAt?: string;
}

/** The random stream for one stage of one life. */
export function stageRng(seed: string, stageId: string) {
  return createRng(`${seed}/${stageId}`);
}

/**
 * Runs the stages in order. Each stage draws from its own stream, seeded from the
 * life's seed and the stage id, so a stage's roll doesn't depend on which other
 * stages ran before it: the same seed gives the same country in every mode, and
 * adding a stage never changes the others.
 */
export function runLife(seed: string, stages: Stage[]): Life {
  const state: LifeState = {};
  const results: StageOutcome[] = [];
  let log10Odds = 0;

  for (const stage of stages) {
    const result = stage.roll(state, stageRng(seed, stage.id));
    if (!(result.probability > 0 && result.probability <= 1)) {
      throw new Error(`Stage ${stage.id} returned probability ${result.probability}`);
    }
    (state as Record<string, unknown>)[stage.key] = result.value;
    if (result.kind === "neutral") log10Odds += Math.log10(result.probability);
    results.push({ ...result, stageId: stage.id, chapter: stage.chapter, skippable: stage.skippable });
    // A loss ends the life here: later stages never happen, so they never roll.
    if (result.endsRun) return { seed, state, results, log10Odds, endedAt: stage.id };
  }

  return { seed, state, results, log10Odds };
}
