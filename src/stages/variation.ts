import type { Variation, VariationsFile } from "../data/types.ts";
import { defineStage, hintFor } from "../engine/stage.ts";
import type { Outcome } from "../engine/types.ts";

/** Named variations of sex characteristics, rolled within the sex already rolled. */
export function createVariationStage(file: VariationsFile) {
  const bySex = (sex: "male" | "female"): Outcome<Variation | null>[] => {
    const conditions = file.conditions.filter((c) => c.sex === sex || c.sex === "both");
    const none = 1 - conditions.reduce((s, c) => s + c.rate, 0);
    return [{ value: null, probability: none }, ...conditions.map((c) => ({ value: c, probability: c.rate }))];
  };
  const table = { male: bySex("male"), female: bySex("female") };

  return defineStage<Variation | null>({
    id: "variation",
    chapter: "birth",
    key: "variation",
    dependsOn: ["sex"],
    outcomes: (state) => table[state.sex!],
    describe: ({ value, probability }) =>
      value === null
        ? { label: "Typical sex characteristics", rarityHint: "common" }
        : {
            label: value.karyotype && value.karyotype !== value.name ? `${value.name} (${value.karyotype})` : value.name,
            rarityHint: hintFor(probability),
            info: `${value.info} About ${value.rateText}.`,
            sources: [value.source],
          },
  });
}
