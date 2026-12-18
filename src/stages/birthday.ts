import { defineStage } from "../engine/stage.ts";
import type { Birthday, Outcome } from "../engine/types.ts";

const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const CYCLE = 4 * 365 + 1; // 1,461 days in a 4-year cycle

/** Every calendar date appears 4 times in a 4-year cycle, except Feb 29 (once). */
const OUTCOMES: Outcome<Birthday>[] = MONTH_DAYS.flatMap((days, m) =>
  Array.from({ length: days }, (_, d) => ({
    value: { month: m + 1, day: d + 1 },
    probability: (m === 1 && d === 28 ? 1 : 4) / CYCLE,
  })),
);

export const isLeapDay = (b: Birthday) => b.month === 2 && b.day === 29;
export const formatBirthday = (b: Birthday) => `${b.day} ${MONTH_NAMES[b.month - 1]}`;

export const birthdayStage = defineStage<Birthday>({
  id: "birthday",
  chapter: "birth",
  key: "birthday",
  dependsOn: [],
  outcomes: () => OUTCOMES,
  describe: ({ value }) =>
    isLeapDay(value)
      ? {
          label: "Born on 29 February",
          rarityHint: "legendary",
          info: "A leap day. Only 1 in 1,461 days is a 29 February, so you get a real birthday once every four years.",
        }
      : { label: `Born on ${formatBirthday(value)}`, rarityHint: "common" },
});
