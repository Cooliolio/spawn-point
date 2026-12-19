import { getStat } from "../data/stat.ts";
import type { Quality, Trait, TraitsFile } from "../data/types.ts";
import { defineStage } from "../engine/stage.ts";
import type { CardLine, LifeState, Outcome } from "../engine/types.ts";
import { oneIn } from "./health.ts";

/** The badge shown beside a trait, so a rough figure never reads as a measured one. */
export const QUALITY_MARK: Record<Quality, string> = { solid: "✓", estimate: "~", rough: "?" };
export const QUALITY_TEXT: Record<Quality, string> = {
  solid: "Solid data: large studies or official statistics",
  estimate: "Estimate: reasonable studies, but regional or with gaps",
  rough: "Rough guess: a commonly repeated figure with no strong source",
};

/** "1 in 11" for the rare side, "9.1%" when it is common enough to read as a share. */
function howCommon(p: number): string {
  if (p <= 0) return "almost never";
  return p >= 0.1 ? `${(p * 100).toFixed(0)}%` : p >= 0.02 ? `${(p * 100).toFixed(1)}%` : oneIn(p);
}

function rateFor(trait: Trait, state: LifeState) {
  const country = state.country;
  const { rate, scope, region } = getStat(trait.stat, country?.iso3);
  const where =
    scope === "country" ? `in ${country!.name}` : scope === "region" ? `in ${region} (regional estimate)` : "worldwide";
  return { rate, where };
}

/**
 * Traits you are born with that are not health conditions: being a carrier, or a
 * visible feature like hair colour. Rolled independently of each other at the rate
 * for the country (country → region → world). Shown on their own card, never scored.
 */
export function createTraitsStage(file: TraitsFile) {
  const traits = file.traits;
  const cache = new Map<string, Outcome<string[]>[]>();

  const outcomesFor = (state: LifeState): Outcome<string[]>[] => {
    const key = state.country?.iso3 ?? "";
    let list = cache.get(key);
    if (list) return list;
    const rates = traits.map((t) => getStat(t.stat, state.country?.iso3).rate);
    list = [];
    for (let mask = 0; mask < 1 << traits.length; mask++) {
      let p = 1;
      const ids: string[] = [];
      traits.forEach((t, i) => {
        const has = (mask >> i) & 1;
        p *= has ? rates[i] : 1 - rates[i];
        if (has) ids.push(t.id);
      });
      if (p > 0) list.push({ value: ids, probability: p });
    }
    cache.set(key, list);
    return list;
  };

  // Every trait, carried or not, with how common it is where this baby was born.
  const details = (value: string[], state: LifeState): CardLine[] =>
    traits.map((t) => {
      const has = value.includes(t.id);
      const { rate } = rateFor(t, state);
      return {
        label: `${t.short} ${QUALITY_MARK[t.quality]}`,
        value: has ? t.yes : t.no,
        note: howCommon(rate),
        marked: has,
      };
    });

  return defineStage<string[]>({
    id: "traits",
    chapter: "traits",
    key: "traits",
    kind: "trait",
    dependsOn: ["country"],
    outcomes: outcomesFor,
    describe: ({ value }, state) => {
      const found = traits.filter((t) => value.includes(t.id));
      if (found.length === 0) {
        return { label: "No traits carried", short: "None of these", details: details(value, state) };
      }
      return {
        label: found.map((t) => t.name).join(" · "),
        short: found.map((t) => t.short).join(", "),
        info: found
          .map((t) => {
            const { rate, where } = rateFor(t, state);
            const quality = t.quality === "solid" ? "" : ` (${QUALITY_TEXT[t.quality].toLowerCase()})`;
            return `${t.name}: about ${howCommon(rate)} of babies ${where}${quality}. ${t.info}`;
          })
          .join("\n\n"),
        sources: found.map((t) => t.source),
        details: details(value, state),
      };
    },
  });
}
