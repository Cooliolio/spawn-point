import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { worldBirths } from "../src/data/history.ts";
import { loadGameData, loadHistory } from "../src/data/load.ts";
import type { Country, GameData } from "../src/data/types.ts";
import { evaluatePicks, ImpossiblePick, type Picks } from "../src/engine/evaluate.ts";
import { runLife } from "../src/engine/pipeline.ts";
import type { Stage } from "../src/engine/types.ts";
import { playableMode, stagesForMode } from "../src/modes.ts";
import { createStages } from "../src/stages/index.ts";
import { twinProbability } from "../src/stages/twins.ts";

let data: GameData;
let stages: Stage[];
const country = (iso3: string) => data.countries.countries.find((c) => c.iso3 === iso3)!;

beforeAll(async () => {
  const dir = join(import.meta.dirname, "..", "public", "data");
  const read = async (f: string) => JSON.parse(await readFile(join(dir, f), "utf8"));
  const base = await loadGameData(read);
  data = { ...base, history: await loadHistory(read) };
  stages = stagesForMode(playableMode("arcade"), createStages(data));
});

describe("calculator: scoring picks", () => {
  it("picking exactly what a rolled life got gives the same odds, row by row", () => {
    for (let i = 0; i < 100; i++) {
      const life = runLife(`c${i}`, stages);
      const picks: Picks = Object.fromEntries(life.results.map((r) => [r.stageId, r.value]));
      const ev = evaluatePicks(stages, picks);
      expect(ev.results.map((r) => r.probability)).toEqual(life.results.map((r) => expect.closeTo(r.probability, 12)));
      expect(ev.log10Odds).toBeCloseTo(life.log10Odds, 10);
      expect(ev.skipped).toEqual([]);
    }
  });

  it("a skipped country makes later odds the birth-weighted world average", () => {
    const ev = evaluatePicks(stages, { sperm: "won", twins: true });
    const expected = data.countries.countries.reduce(
      (s, c) => s + c.weight * twinProbability(data.twins.rates[c.twinRegion]),
      0,
    );
    expect(ev.results.find((r) => r.stageId === "twins")!.probability).toBeCloseTo(expected, 12);
    expect(ev.skipped).toContain("country");
  });

  it("sums through chains of skipped stages (variation needs sex, sex needs country)", () => {
    const kf = data.variations.conditions.find((v) => v.id === "klinefelter")!;
    const ev = evaluatePicks(stages, { variation: kf });
    const pMale = data.countries.countries.reduce((s, c) => s + c.weight * (c.sexRatio / (1 + c.sexRatio)), 0);
    expect(ev.results[0].probability).toBeCloseTo(pMale * kf.rate, 12);
  });

  it("rows multiply to the joint chance, and only fixed stages are left out of the headcount odds", () => {
    const ev = evaluatePicks(stages, { sperm: "won", country: country("BEL"), sex: "female", birthday: { month: 2, day: 29 } });
    const sum = ev.results.reduce((s, r) => s + Math.log10(r.probability), 0);
    expect(ev.log10Odds).toBeCloseTo(sum, 12);
    expect(ev.log10Traits).toBeCloseTo(sum - Math.log10(1 / 250_000_000), 10);
  });

  it("rejects a pick that can't happen", () => {
    const turner = data.variations.conditions.find((v) => v.id === "turner")!;
    expect(() => evaluatePicks(stages, { sex: "male", variation: turner })).toThrow(ImpossiblePick);
  });

  it("accepts a country object that isn't the stage's own copy (matched by iso3)", () => {
    const copy: Country = JSON.parse(JSON.stringify(country("JPN")));
    const ev = evaluatePicks(stages, { country: copy });
    expect(ev.results[0].probability).toBeCloseTo(country("JPN").weight, 12);
    expect(ev.state.country).toBe(country("JPN"));
  });
});

describe("calculator: birth year", () => {
  it("uses that year's share of births: China was ~14% in 1994, ~7% in 2023", () => {
    const at = (y: number) => evaluatePicks(stages, { country: country("CHN") }, { birthYear: y }).results[0].probability;
    expect(at(1994)).toBeGreaterThan(0.13);
    expect(at(1994)).toBeLessThan(0.16);
    expect(at(2023)).toBeLessThan(0.08);
  });

  it("uses that year's sex ratio", () => {
    const pBoy = (y: number) =>
      evaluatePicks(stages, { country: country("CHN"), sex: "male" }, { birthYear: y }).results[1].probability;
    const r = data.history!.sexRatio.CHN[2005 - data.history!.from];
    expect(pBoy(2005)).toBeCloseTo(r / (1 + r), 12);
  });

  it("clamps years outside the data and says so", () => {
    const h = data.history!;
    const early = evaluatePicks(stages, { country: country("IND") }, { birthYear: 1900 }).results[0];
    expect(early.probability).toBeCloseTo(h.births.IND[0] / worldBirths(h, h.from), 12);
    expect(early.info).toContain(`Data starts in ${h.from}`);
  });

  it("leaves rolled lives alone (no birth year)", () => {
    const life = runLife("k3j9x2", stages);
    const without = stagesForMode(playableMode("arcade"), createStages({ ...data, history: undefined }));
    expect(runLife("k3j9x2", without).log10Odds).toBe(life.log10Odds);
  });
});
