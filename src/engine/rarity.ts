import type { Life, StageOutcome } from "./pipeline.ts";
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
    const outcomes = stage.outcomes(state);

    /*
     * If no later stage reads this stage's key and none of its outcomes can end the
     * life, then whatever it rolls, the rest of the life is the same. So there is
     * nothing to search: one outcome is best and the others cannot beat it. Taking
     * it saves enumerating every branch below — birthday alone has 366, health 2^9
     * — which is what makes a 17-stage mode searchable at all.
     *
     * Scored: the least likely outcome, which is what "rarest" means. Unscored: the
     * most likely one, because it adds nothing to the score and the rarest life
     * should read as an ordinary life with extraordinary rolls, not as a pile-up of
     * every condition at once.
     */
    const laterKeys = needed[i + 1];
    if (laterKeys !== null && !laterKeys.includes(stage.key) && !stage.canEndRun) {
      const rarest = stage.kind === "neutral";
      let pick: Outcome<unknown> | null = null;
      for (const o of outcomes) {
        if (!(o.probability > 0)) continue;
        if (pick === null || (rarest ? o.probability < pick.probability : o.probability > pick.probability)) pick = o;
      }
      if (!pick) throw new Error(`Stage ${stage.id} has no possible outcomes`);
      const rest = search(i + 1, { ...state, [stage.key]: pick.value });
      const only: RarestLife = {
        log10Odds: (rarest ? Math.log10(pick.probability) : 0) + rest.log10Odds,
        path: [{ stageId: stage.id, outcome: pick }, ...rest.path],
      };
      memo.set(memoKey, only);
      return only;
    }

    let best: RarestLife | null = null;
    for (const outcome of outcomes) {
      if (!(outcome.probability > 0)) continue; // impossible outcomes can't happen
      const next = { ...state, [stage.key]: outcome.value };
      // An outcome that ends the life (Hyper mode's losses) stops the search too:
      // the stages after it never roll, so they add nothing.
      const rest = stage.resultFor(state, outcome).endsRun ? { log10Odds: 0, path: [] } : search(i + 1, next);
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

/**
 * The rarest life as a full Life, so it can be shown as a normal life card.
 * Replays the path through each stage's `resultFor`, so labels match what a
 * rolled life would show. Its seed is "rarest": it is built, not rolled.
 */
export function rarestLife(stages: Stage[], rarest: RarestLife): Life {
  const byId = new Map(stages.map((s) => [s.id, s]));
  const state: LifeState = {};
  const results: StageOutcome[] = [];
  let log10Odds = 0;
  let endedAt: string | undefined;
  for (const { stageId, outcome } of rarest.path) {
    const stage = byId.get(stageId);
    if (!stage) continue;
    const result = stage.resultFor(state, outcome);
    (state as Record<string, unknown>)[stage.key] = outcome.value;
    if (result.kind === "neutral") log10Odds += Math.log10(result.probability);
    results.push({ ...result, stageId, chapter: stage.chapter, skippable: stage.skippable });
    if (result.endsRun) {
      endedAt = stageId;
      break;
    }
  }
  return { seed: "rarest", state, results, log10Odds, endedAt };
}
