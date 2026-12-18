import type { HistoryFile } from "./types.ts";

/** Index into the history arrays for a year, clamped to the covered range. */
export function yearSlot(h: HistoryFile, year: number): { i: number; year: number; clamped: boolean } {
  const y = Math.min(h.to, Math.max(h.from, Math.round(year)));
  return { i: y - h.from, year: y, clamped: y !== Math.round(year) };
}

/** All births in the game's countries in a year. */
export function worldBirths(h: HistoryFile, year: number): number {
  const { i } = yearSlot(h, year);
  let total = 0;
  for (const series of Object.values(h.births)) total += series[i];
  return total;
}
