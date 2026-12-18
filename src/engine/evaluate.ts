/**
 * The calculator's engine: instead of rolling, the player picks values, and this
 * works out how likely those picks are with the same stages and data as the game.
 */
import type { StageOutcome } from "./pipeline.ts";
import { valueKey } from "./stage.ts";
import type { LifeState, Stage } from "./types.ts";

/** Picked value per stage id. A stage that isn't in here was skipped. */
export type Picks = Record<string, unknown>;

export interface Evaluation {
  state: LifeState;
  /** Picked stages only, in stage order. probability = chance given the picks before it. */
  results: StageOutcome[];
  /** Stage ids left out. */
  skipped: string[];
  /** log10 of the joint chance of the neutral picks: the scored odds. */
  log10Odds: number;
  /** log10 of the joint chance of every pick except fixed stages (the sperm race): for headcounts. */
  log10Traits: number;
}

export class ImpossiblePick extends Error {
  constructor(readonly stageId: string) {
    super(`The pick for ${stageId} is impossible given the earlier picks`);
  }
}

const depends = (stage: Stage, key: string) => !stage.dependsOn || stage.dependsOn.includes(key as never);

/**
 * Chance of every pick among stages[0..upto), given `base`. A skipped stage is summed
 * over its outcomes when a later pick depends on it (directly or through another
 * skipped stage); otherwise it doesn't matter and is passed over.
 */
function joint(stages: Stage[], picks: Picks, base: LifeState, upto: number): number {
  const needed = new Array<boolean>(upto).fill(false);
  for (let j = upto - 1; j >= 0; j--) {
    needed[j] = stages[j].id in picks || stages.slice(j + 1, upto).some((s, k) => needed[j + 1 + k] && depends(s, stages[j].key));
  }

  const rec = (i: number, state: LifeState): number => {
    if (i === upto) return 1;
    const stage = stages[i];
    if (!needed[i]) return rec(i + 1, state);
    const outcomes = stage.outcomes(state);
    if (stage.id in picks) {
      const key = valueKey(picks[stage.id]);
      const o = outcomes.find((x) => valueKey(x.value) === key);
      if (!o || !(o.probability > 0)) return 0;
      return o.probability * rec(i + 1, { ...state, [stage.key]: o.value });
    }
    let sum = 0;
    for (const o of outcomes) if (o.probability > 0) sum += o.probability * rec(i + 1, { ...state, [stage.key]: o.value });
    return sum;
  };
  return rec(0, base);
}

/**
 * Scores the picks. Each row's probability is conditional on the picks before it,
 * so the rows multiply to the joint chance: P(a, b, c) = P(a) · P(b | a) · P(c | a, b).
 * Throws ImpossiblePick if a pick can't happen (e.g. a variation for the other sex).
 */
export function evaluatePicks(stages: Stage[], picks: Picks, base: LifeState = {}): Evaluation {
  const state: LifeState = { ...base };
  const results: StageOutcome[] = [];
  const skipped: string[] = [];
  let prev = 1;
  let log10Odds = 0;
  let log10Traits = 0;

  stages.forEach((stage, k) => {
    if (!(stage.id in picks)) {
      skipped.push(stage.id);
      return;
    }
    const j = joint(stages, picks, base, k + 1);
    if (!(j > 0)) throw new ImpossiblePick(stage.id);
    const p = j / prev;
    prev = j;
    // Use the stage's own copy of the value (e.g. the Country object from the data).
    // Only possible when the stages it depends on aren't skipped.
    const key = valueKey(picks[stage.id]);
    const stageKeys = new Set(stages.map((s) => s.key as string));
    const depsKnown = (stage.dependsOn ?? []).every((d) => !stageKeys.has(d) || state[d] !== undefined);
    const own = (depsKnown ? stage.outcomes(state).find((o) => valueKey(o.value) === key)?.value : undefined) ?? picks[stage.id];
    const result = stage.resultFor(state, { value: own, probability: p });
    results.push({ ...result, stageId: stage.id, chapter: stage.chapter, skippable: stage.skippable });
    (state as Record<string, unknown>)[stage.key] = own;
    if (result.kind === "neutral") log10Odds += Math.log10(p);
    if (!stage.fixed) log10Traits += Math.log10(p);
  });

  return { state, results, skipped, log10Odds, log10Traits };
}
