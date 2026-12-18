/** Impossible mode record, kept in localStorage. */
export interface RaceStats {
  attempts: number;
  wins: number;
  /** Fastest winning time in seconds. */
  best: number | null;
}

const KEY = "rebirth.race.v1";

export function loadRaceStats(): RaceStats {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<RaceStats> | null;
    return {
      attempts: Number.isFinite(s?.attempts) ? s!.attempts! : 0,
      wins: Number.isFinite(s?.wins) ? s!.wins! : 0,
      best: typeof s?.best === "number" ? s.best : null,
    };
  } catch {
    return { attempts: 0, wins: 0, best: null };
  }
}

export function recordRace(stats: RaceStats, won: boolean, time: number): RaceStats {
  const next = {
    attempts: stats.attempts + 1,
    wins: stats.wins + (won ? 1 : 0),
    best: won && (stats.best === null || time < stats.best) ? time : stats.best,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage disabled: the record just won't persist.
  }
  return next;
}
