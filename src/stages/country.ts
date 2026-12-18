import { worldBirths, yearSlot } from "../data/history.ts";
import type { CountriesFile, Country, HistoryFile } from "../data/types.ts";
import { defineStage, hintFor } from "../engine/stage.ts";
import type { LifeState, Outcome } from "../engine/types.ts";

/**
 * Weighted by share of the world's births, not population. With a birth year (the
 * calculator) and history loaded, uses that year's births instead of today's.
 */
export function createCountryStage(file: CountriesFile, history?: HistoryFile) {
  const total = file.countries.reduce((s, c) => s + c.births, 0);
  const today: Outcome<Country>[] = file.countries.map((c) => ({ value: c, probability: c.births / total }));
  const byYear = new Map<number, Outcome<Country>[]>();

  const outcomesFor = (state: LifeState): Outcome<Country>[] => {
    if (state.birthYear === undefined || !history) return today;
    const { i, year } = yearSlot(history, state.birthYear);
    let list = byYear.get(year);
    if (!list) {
      const world = worldBirths(history, year);
      list = file.countries.map((c) => ({ value: c, probability: history.births[c.iso3][i] / world }));
      byYear.set(year, list);
    }
    return list;
  };

  return defineStage<Country>({
    id: "country",
    chapter: "birth",
    key: "country",
    dependsOn: ["birthYear"],
    outcomes: outcomesFor,
    describe: ({ value, probability }, state) => {
      const share = `${(probability * 100).toPrecision(2)}% of the world's births`;
      if (state.birthYear !== undefined && history) {
        const { i, year, clamped } = yearSlot(history, state.birthYear);
        const n = Math.round(history.births[value.iso3][i]);
        return {
          label: `Born in ${value.name}`,
          rarityHint: hintFor(probability),
          info: `About ${n.toLocaleString("en")} babies were born in ${value.name} in ${year}, ${share}.${clamped ? ` (Data ${year === history.from ? "starts" : "ends"} in ${year}: figures are for ${year}.)` : ""}`,
          sources: history.sources,
        };
      }
      return {
        label: `Born in ${value.name}`,
        rarityHint: hintFor(probability),
        info: `About ${value.births.toLocaleString("en")} babies are born in ${value.name} each year, ${share}.`,
        sources: [file.sources.population, file.sources.birthRate],
      };
    },
  });
}
