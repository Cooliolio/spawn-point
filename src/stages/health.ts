import { getStat } from "../data/stat.ts";
import type { HealthCondition, HealthConditionId, HealthFile, Scope } from "../data/types.ts";
import { defineStage } from "../engine/stage.ts";
import type { CardLine, LifeState, Outcome } from "../engine/types.ts";

/** "1 in 1,060" / "1 in 73" for small rates. */
export function oneIn(p: number): string {
  return `1 in ${Math.round(1 / p).toLocaleString("en")}`;
}

/** Shorter names where the card's first column is too narrow. */
const CARD_LABEL: Partial<Record<HealthConditionId, string>> = { ntd: "Neural tube", hypothyroid: "Thyroid" };

/** How many condition rows fit on the card before the summary line. */
const MAX_ROWS = 4;

/** Where a condition's rate comes from, in words. */
export function scopeText(c: HealthCondition, state: LifeState): { rate: number; scope: Scope; where: string } {
  const country = state.country;
  const { rate, scope, region } = getStat(c.stat, country?.iso3);
  const where =
    scope === "country"
      ? `in ${country!.name}`
      : scope === "region"
        ? `in ${region} (regional estimate)`
        : `worldwide${c.stat.globalNote && !c.stat.globalNote.startsWith("worldwide") ? ` (${c.stat.globalNote})` : ""}`;
  return { rate, scope, where };
}

/**
 * Conditions present at birth, Normal mode. Each condition is rolled independently
 * at its rate for the country (country → region → world), so the stage's outcomes
 * are every combination of them. Shown neutrally and never scored.
 */
export function createHealthStage(file: HealthFile) {
  const conditions = file.conditions;
  const cache = new Map<string, Outcome<HealthConditionId[]>[]>();

  const outcomesFor = (state: LifeState): Outcome<HealthConditionId[]>[] => {
    const key = state.country?.iso3 ?? "";
    let list = cache.get(key);
    if (list) return list;
    const rates = conditions.map((c) => getStat(c.stat, state.country?.iso3).rate);
    list = [];
    for (let mask = 0; mask < 1 << conditions.length; mask++) {
      let p = 1;
      const ids: HealthConditionId[] = [];
      conditions.forEach((c, i) => {
        const has = (mask >> i) & 1;
        p *= has ? rates[i] : 1 - rates[i];
        if (has) ids.push(c.id);
      });
      if (p > 0) list.push({ value: ids, probability: p });
    }
    cache.set(key, list);
    return list;
  };

  /**
   * The card has room for a handful of rows, not every condition. Anything found
   * comes first, then the ones most common where this baby was born (so the card
   * still says something about the place), then one line for the rest. The full
   * list with every rate stays in the stage's info text.
   */
  const details = (value: HealthConditionId[], state: LifeState): CardLine[] => {
    const row = (c: (typeof conditions)[number]): CardLine => {
      const found = value.includes(c.id);
      const rate = scopeText(c, state).rate;
      // A few places record no cases at all (e.g. sickle cell in parts of Europe).
      return { label: CARD_LABEL[c.id] ?? c.short, value: found ? "Yes" : "No", note: rate > 0 ? oneIn(rate) : "almost never", marked: found };
    };
    const found = conditions.filter((c) => value.includes(c.id));
    const rest = conditions
      .filter((c) => !value.includes(c.id))
      .sort((a, b) => scopeText(b, state).rate - scopeText(a, state).rate);
    const shown = [...found, ...rest.slice(0, Math.max(0, MAX_ROWS - found.length))];
    const hidden = conditions.length - shown.length;
    const lines = shown.map(row);
    if (hidden > 0) {
      // "No" already sits under the "You" column, so the note would only repeat it.
      lines.push({ label: `${hidden} more checked`, value: "No", note: "" });
    }
    return lines;
  };

  return defineStage<HealthConditionId[]>({
    id: "health",
    chapter: "birth",
    key: "health",
    kind: "health",
    dependsOn: ["country"],
    outcomes: outcomesFor,
    describe: ({ value }, state) => {
      if (value.length === 0) {
        return {
          label: "No conditions found at birth",
          info: `Checked for: ${conditions.map((c) => c.short.toLowerCase()).join(", ")}. About ${Math.round(
            (1 - outcomesFor(state)[0].probability) * 1000,
          )} in 1,000 babies ${state.country ? `in ${state.country.name}` : "worldwide"} are born with at least one of these.`,
          details: details(value, state),
        };
      }
      const found = conditions.filter((c) => value.includes(c.id));
      return {
        label: found.map((c) => c.name).join(" · "),
        short: found.map((c) => c.short).join(", "),
        info: found
          .map((c) => {
            const { rate, where } = scopeText(c, state);
            return `${c.name}: about ${oneIn(rate)} babies ${where} (${c.year}). ${c.info}`;
          })
          .join("\n\n"),
        sources: found.map((c) => c.source),
        details: details(value, state),
      };
    },
  });
}

/** Colour vision deficiency (all types), by sex. Normal mode; never scored. */
export function createColourVisionStage(file: HealthFile) {
  const cv = file.colourVision;
  return defineStage<boolean>({
    id: "colourVision",
    chapter: "birth",
    key: "colourVision",
    kind: "health",
    dependsOn: ["sex"],
    outcomes: (state) => {
      const p = state.sex === "male" ? cv.male : state.sex === "female" ? cv.female : (cv.male + cv.female) / 2;
      return [
        { value: false, probability: 1 - p },
        { value: true, probability: p },
      ];
    },
    describe: ({ value }, state) => {
      const share = state.sex === "female" ? cv.female : state.sex === "male" ? cv.male : (cv.male + cv.female) / 2;
      const who = state.sex === "female" ? "girls" : state.sex === "male" ? "boys" : "babies";
      // Named after the condition, like the other health lines: "Colour blindness · No · 1 in 156 girls".
      const details: CardLine[] = [{ label: "Colour blindness", value: value ? "Yes" : "No", note: `${oneIn(share)} ${who}`, marked: value }];
      return value
        ? {
            details,
            label: "Colour vision deficiency",
            info: `About ${(state.sex === "female" ? cv.female * 100 : cv.male * 100).toFixed(state.sex === "female" ? 2 : 1)}% of ${
              state.sex === "female" ? "girls" : "boys"
            } worldwide. ${cv.info}`,
            sources: [cv.source],
          }
        : { label: "Typical colour vision", details };
    },
  });
}
