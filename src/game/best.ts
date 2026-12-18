/**
 * Personal best per mode, kept in localStorage. Only lives the player watched to
 * the end count. A best from another game version is dropped, because adding
 * stages or new data changes every score.
 */
export interface Best {
  log10Odds: number;
  seed: string;
  version: string;
}

export type BestByMode = Partial<Record<string, Best>>;

const KEY = "rebirth.best.v1";

function valid(b: unknown): b is Best {
  const o = b as Best | null;
  return !!o && Number.isFinite(o.log10Odds) && typeof o.seed === "string" && typeof o.version === "string";
}

export function loadBests(): BestByMode {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Record<string, unknown> | null;
    const out: BestByMode = {};
    if (raw && typeof raw === "object") for (const [mode, b] of Object.entries(raw)) if (valid(b)) out[mode] = b;
    return out;
  } catch {
    return {};
  }
}

/** The best for a mode in this game version, or null. */
export function bestFor(bests: BestByMode, mode: string, version: string): Best | null {
  const b = bests[mode];
  return b && b.version === version ? b : null;
}

/** Records a finished life. Returns the same object when it is not a new best. */
export function recordBest(bests: BestByMode, mode: string, version: string, life: { log10Odds: number; seed: string }): BestByMode {
  const old = bestFor(bests, mode, version);
  if (old && old.log10Odds <= life.log10Odds) return bests;
  const next = { ...bests, [mode]: { log10Odds: life.log10Odds, seed: life.seed, version } };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage disabled: the best just won't persist.
  }
  return next;
}
