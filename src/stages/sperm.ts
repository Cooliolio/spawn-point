import { defineStage } from "../engine/stage.ts";

/**
 * A game number, openly labelled as such: a few hundred million sperm per
 * ejaculation is the commonly quoted figure. Always counts, even when skipped.
 */
export const SPERM_ODDS = 1 / 250_000_000;

export const spermStage = defineStage<"won">({
  id: "sperm",
  chapter: "birth",
  key: "sperm",
  skippable: true,
  fixed: true,
  dependsOn: [],
  outcomes: () => [{ value: "won", probability: SPERM_ODDS }],
  describe: () => ({
    label: "You won the sperm race",
    rarityHint: "common",
    info: "Game number: roughly 250 million sperm start the race, and only one makes it. Every life gets this one.",
  }),
});
