import type { Rng } from "./rng.ts";
import type { Chapter, LifeState, Outcome, OutcomeKind, RarityHint, Stage, StageResult, StateKey } from "./types.ts";

/**
 * Picks an outcome with a single uniform draw r ∈ [0, 1).
 * Works whether or not probabilities sum to exactly 1 (they are scaled by their total).
 */
export function pickWeighted<T>(outcomes: Outcome<T>[], r: number): Outcome<T> {
  if (outcomes.length === 0) throw new Error("pickWeighted: no outcomes");
  let total = 0;
  for (const o of outcomes) total += o.probability;
  let target = r * total;
  for (const o of outcomes) {
    target -= o.probability;
    if (target < 0) return o;
  }
  // Floating-point leftovers: fall back to the last outcome with non-zero weight.
  for (let i = outcomes.length - 1; i >= 0; i--) if (outcomes[i].probability > 0) return outcomes[i];
  return outcomes[outcomes.length - 1];
}

/**
 * A comparable key for an outcome value: countries by iso3, records with an id by id,
 * everything else by its JSON. Used to match a picked value to an outcome.
 */
export function valueKey(v: unknown): string {
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.iso3 === "string") return `iso3:${o.iso3}`;
    if (typeof o.id === "string") return `id:${o.id}`;
  }
  return JSON.stringify(v);
}

/** Default drama level from how likely the outcome was. Tuned once animations exist. */
export function hintFor(p: number): RarityHint {
  if (p >= 0.05) return "common";
  if (p >= 0.005) return "rare";
  if (p >= 0.0005) return "epic";
  return "legendary";
}

export interface StageSpec<T> {
  id: string;
  chapter: Chapter;
  key: StateKey;
  /** Defaults to neutral. Health and loss stages are shown but never scored. */
  kind?: OutcomeKind;
  skippable?: boolean;
  fixed?: boolean;
  dependsOn?: StateKey[];
  outcomes(state: LifeState): Outcome<T>[];
  describe(outcome: Outcome<T>, state: LifeState): Omit<StageResult<T>, "value" | "probability" | "kind">;
  /** True for an outcome that stops the life here (Hyper mode's losses). */
  endsRun?(outcome: Outcome<T>, state: LifeState): boolean;
}

/**
 * Builds a Stage whose roll() is derived from outcomes(), so the two can never disagree.
 * Every stage draws exactly one number from its own RNG stream, even fixed ones.
 */
export function defineStage<T>(spec: StageSpec<T>): Stage<T> {
  const kind = spec.kind ?? "neutral";
  const resultFor = (state: LifeState, o: Outcome<T>): StageResult<T> => ({
    value: o.value,
    probability: o.probability,
    kind,
    endsRun: spec.endsRun?.(o, state) ?? false,
    ...spec.describe(o, state),
  });
  return {
    resultFor,
    id: spec.id,
    chapter: spec.chapter,
    key: spec.key,
    kind,
    skippable: spec.skippable,
    fixed: spec.fixed,
    dependsOn: spec.dependsOn,
    canEndRun: spec.endsRun !== undefined,
    outcomes: spec.outcomes,
    roll(state: LifeState, rng: Rng): StageResult<T> {
      const r = rng.next();
      return resultFor(state, pickWeighted(spec.outcomes(state), r));
    },
  };
}
