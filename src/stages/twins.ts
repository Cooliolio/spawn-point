import type { TwinsFile } from "../data/types.ts";
import { defineStage, hintFor } from "../engine/stage.ts";

/** Chance that a newborn is a twin, from twin deliveries per 1,000 deliveries (t). */
export function twinProbability(t: number): number {
  return (2 * t) / (1000 + t);
}

export function createTwinsStage(file: TwinsFile) {
  return defineStage<boolean>({
    id: "twins",
    chapter: "birth",
    key: "twin",
    dependsOn: ["country"],
    outcomes: (state) => {
      const p = twinProbability(file.rates[state.country!.twinRegion]);
      return [
        { value: false, probability: 1 - p },
        { value: true, probability: p },
      ];
    },
    describe: ({ value, probability }, state) => {
      if (!value) return { label: "Single birth", rarityHint: "common" };
      const region = state.country?.twinRegion;
      return {
        label: "You have a twin",
        rarityHint: hintFor(probability),
        info: region
          ? `In ${region}, there are about ${file.rates[region]} twin deliveries per 1,000 deliveries (2010–2015).`
          : `Worldwide, there are about ${file.world} twin deliveries per 1,000 deliveries (2010–2015).`,
        sources: [file.source],
      };
    },
  });
}
