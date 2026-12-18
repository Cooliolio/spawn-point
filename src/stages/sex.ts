import { yearSlot } from "../data/history.ts";
import type { CountriesFile, Country, HistoryFile, Sex } from "../data/types.ts";
import { defineStage } from "../engine/stage.ts";
import type { LifeState } from "../engine/types.ts";

/** A ratio this high in a country with this many births is not small-sample noise. */
const NOTABLE_RATIO = 1.1;
const NOTABLE_MIN_BIRTHS = 100_000;

export function createSexStage(file: CountriesFile, history?: HistoryFile) {
  const sources = [file.sources.sexRatio];
  /** Boys per girl at birth: that year's in the calculator, today's otherwise. */
  const ratio = (c: Country, state: LifeState) =>
    state.birthYear !== undefined && history ? history.sexRatio[c.iso3][yearSlot(history, state.birthYear).i] : c.sexRatio;

  return defineStage<Sex>({
    id: "sex",
    chapter: "birth",
    key: "sex",
    dependsOn: ["country", "birthYear"],
    outcomes: (state) => {
      const r = ratio(state.country!, state);
      const pMale = r / (1 + r);
      return [
        { value: "male", probability: pMale },
        { value: "female", probability: 1 - pMale },
      ];
    },
    describe: ({ value }, state) => {
      const label = value === "male" ? "Boy" : "Girl";
      const c = state.country;
      // No country (skipped in the calculator): the world average, no country note.
      if (!c) return { label, rarityHint: "common", sources };
      const r = ratio(c, state);
      const notable = r >= NOTABLE_RATIO && c.births >= NOTABLE_MIN_BIRTHS;
      const when = state.birthYear !== undefined ? ` in ${state.birthYear}` : "";
      return {
        label,
        rarityHint: "common",
        info: notable
          ? `In ${c.name}${when}, about ${Math.round(r * 100)} boys were born for every 100 girls. The natural ratio is about 105; the gap is widely attributed to sex selection.`
          : undefined,
        sources,
      };
    },
  });
}
