import type { LifeState, Outcome, Stage, StateKey } from "./types.ts";

/** Rarity score = −log10(odds). 1 in a trillion → 12.0. */
export function rarityScore(log10Odds: number): number {
  return -log10Odds;
}

export function formatScore(log10Odds: number): string {
  return rarityScore(log10Odds).toFixed(1);
}

const NAMES: [number, string][] = [
  [33, "decillion"],
  [30, "nonillion"],
  [27, "octillion"],
  [24, "septillion"],
  [21, "sextillion"],
  [18, "quintillion"],
  [15, "quadrillion"],
  [12, "trillion"],
  [9, "billion"],
  [6, "million"],
];

/** "1 in 4.1 trillion", "1 in 2,345", "1 in 1.9". Input is log10 of the probability. */
export function formatOneIn(log10Odds: number): string {
  const e = -log10Odds; // 1 in 10^e
  if (e < 1) return `1 in ${(10 ** e).toFixed(2).replace(/\.?0+$/, "")}`;
  if (e < 6) return `1 in ${Math.round(10 ** e).toLocaleString("en")}`;
  if (e >= 36) return `1 in 10^${e.toFixed(1)}`;
  for (const [exp, name] of NAMES) {
    if (e >= exp) {
      const mantissa = 10 ** (e - exp);
      const digits = mantissa >= 100 ? 0 : 1;
      return `1 in ${mantissa.toFixed(digits)} ${name}`;
    }
  }
  return `1 in 10^${e.toFixed(1)}`;
}

export function formatProbability(p: number): string {
  return formatOneIn(Math.log10(p));
}

/** Likely outcomes read better as a percentage ("99.7%"), unlikely ones as "1 in N". */
export function formatChance(p: number): string {
  if (p >= 0.1) return `${(p * 100).toFixed(p >= 0.995 ? 2 : 1)}%`;
  return formatProbability(p);
}

// ---------------------------------------------------------------------------
// Rarest possible life
// ---------------------------------------------------------------------------

export interface RarestLife {
  log10Odds: number;
  /** The outcome picked at each stage, in stage order. */
  path: { stageId: string; outcome: Outcome<unknown> }[];
}

function keyPart(v: unknown): unknown {
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.iso3 === "string") return o.iso3;
    if (typeof o.id === "string") return o.id;
  }
  return v;
}

/**
 * Exact minimum joint probability over the dependency chain.
 *
 * Stages depend on earlier results (sex on country, variation on sex …), so taking
 * each stage's minimum independently is wrong. This searches every path, memoising
 * on the state keys that the remaining stages declare in `dependsOn`.
 */
export function rarestPossible(stages: Stage[]): RarestLife {
  // For each index i, the keys that stages i..end may read. null = "anything".
  const needed: (StateKey[] | null)[] = new Array(stages.length + 1);
  needed[stages.length] = [];
  for (let i = stages.length - 1; i >= 0; i--) {
    const own = stages[i].dependsOn;
    const rest = needed[i + 1];
    needed[i] = own && rest ? [...new Set([...own, ...rest])].sort() : null;
  }

  const memo = new Map<string, RarestLife>();

  const search = (i: number, state: LifeState): RarestLife => {
    if (i === stages.length) return { log10Odds: 0, path: [] };
    const keys = needed[i] ?? (Object.keys(state).sort() as StateKey[]);
    const memoKey = `${i}|${JSON.stringify(keys.map((k) => [k, keyPart(state[k])]))}`;
    const hit = memo.get(memoKey);
    if (hit) return hit;

    const stage = stages[i];
    let best: RarestLife | null = null;
    for (const outcome of stage.outcomes(state)) {
      if (!(outcome.probability > 0)) continue; // impossible outcomes can't happen
      const next = { ...state, [stage.key]: outcome.value };
      const rest = search(i + 1, next);
      // Only neutral stages are scored; others still shape later stages' odds.
      const own = stage.kind === "neutral" ? Math.log10(outcome.probability) : 0;
      const total = own + rest.log10Odds;
      if (best === null || total < best.log10Odds) {
        best = { log10Odds: total, path: [{ stageId: stage.id, outcome }, ...rest.path] };
      }
    }
    if (!best) throw new Error(`Stage ${stage.id} has no possible outcomes`);
    memo.set(memoKey, best);
    return best;
  };

  return search(0, {});
}

/** One scored step of the rarest life, ready to show: "Born in Tuvalu · 1 in 120,000". */
export interface RarestStep {
  stageId: string;
  label: string;
  probability: number;
}

/**
 * The rarest life as readable steps. Replays the path through each stage's
 * `resultFor`, so labels match what a rolled life would show. Unscored stages
 * (health) are left out: they never change the score.
 */
export function describeRarest(stages: Stage[], rarest: RarestLife): RarestStep[] {
  const byId = new Map(stages.map((s) => [s.id, s]));
  let state: LifeState = {};
  const steps: RarestStep[] = [];
  for (const { stageId, outcome } of rarest.path) {
    const stage = byId.get(stageId);
    if (!stage) continue;
    const result = stage.resultFor(state, outcome);
    if (stage.kind === "neutral" && result.kind === "neutral") {
      steps.push({ stageId, label: result.short ?? result.label, probability: outcome.probability });
    }
    state = { ...state, [stage.key]: outcome.value };
  }
  return steps;
}
