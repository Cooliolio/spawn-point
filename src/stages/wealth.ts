import type { WealthClass, WealthClassId, WealthFile } from "../data/types.ts";
import { defineStage, hintFor } from "../engine/stage.ts";

/** "$3.00", "$28", "$162": cents only below $10. */
export function formatDollars(x: number): string {
  return x < 10 ? `$${x.toFixed(2)}` : `$${Math.round(x)}`;
}

export function formatRange(c: WealthClass): string {
  if (c.from == null) return `under ${formatDollars(c.to!)} a day`;
  if (c.to == null) return `over ${formatDollars(c.from)} a day`;
  return `${formatDollars(c.from)}–${formatDollars(c.to)} a day`;
}

/** "born into extreme poverty", for summaries. */
export const WEALTH_PHRASE: Record<WealthClassId, string> = {
  extreme: "into extreme poverty",
  low: "into a low-income home",
  middle: "into a middle-income home",
  upper: "into an upper-middle-income home",
  top10: "into the global top 10%",
  top1: "into the global top 1%",
};

const pct = (p: number) => (p >= 0.1 ? `${Math.round(p * 100)}%` : p >= 0.01 ? `${(p * 100).toFixed(1)}%` : `${(p * 100).toFixed(2)}%`);

/**
 * Where your household lands in your country's income distribution, shown as a
 * global class. Rolled from PIP headcounts at the class lines.
 */
export function createWealthStage(file: WealthFile) {
  return defineStage<WealthClass>({
    id: "wealth",
    chapter: "circumstances",
    key: "wealth",
    dependsOn: ["country"],
    outcomes: (state) => {
      const w = file.countries[state.country!.iso3];
      return file.classes.map((c, i) => ({ value: c, probability: w.probs[i] })).filter((o) => o.probability > 0);
    },
    describe: ({ value: c, probability }, state) => {
      const country = state.country;
      if (!country) {
        return {
          label: c.name,
          rarityHint: hintFor(probability),
          info: `${formatRange(c)} per person, ${c.basis}. Worldwide, ${pct(c.globalShare)} of people live like this; the world's typical person lives on ${formatDollars(file.globalMedian)} a day. Dollars are adjusted for local prices (2021 PPP, ${file.year}).`,
          sources: [file.source],
        };
      }
      const w = file.countries[country.iso3];
      const lead =
        c.id === "extreme"
          ? `You were born into extreme poverty: ${formatRange(c)} per person, ${c.basis}.`
          : c.id === "top1" || c.id === "top10"
            ? `You were born into ${c.basis}: ${formatRange(c)} per person.`
            : `Your household lives on ${formatRange(c)} per person, ${c.basis}.`;
      const here = `In ${country.name}, ${pct(probability)} of people live like this; worldwide, ${pct(c.globalShare)}.`;
      const median = `The typical person in ${country.name} lives on ${formatDollars(w.median)} a day (${w.welfareType}); the world's typical person on ${formatDollars(file.globalMedian)}.`;
      const modelled = w.modelled ? ` ${country.name} has no recent household survey, so these are the World Bank's model estimates.` : "";
      return {
        label: c.name,
        rarityHint: hintFor(probability),
        info: `${lead} ${here} ${median} Dollars are adjusted for local prices (2021 PPP, ${file.year}).${modelled}`,
        sources: [file.source],
      };
    },
  });
}
