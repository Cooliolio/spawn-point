import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { loadGameData } from "../src/data/load.ts";
import { getStat } from "../src/data/stat.ts";
import type { GameData, HealthConditionId } from "../src/data/types.ts";
import { runLife } from "../src/engine/pipeline.ts";

import type { Outcome, Stage } from "../src/engine/types.ts";
import { playableMode, stagesForMode } from "../src/modes.ts";
import { createColourVisionStage, createHealthStage } from "../src/stages/health.ts";
import { createStages } from "../src/stages/index.ts";

let data: GameData;
let all: Stage[];
const country = (iso3: string) => data.countries.countries.find((c) => c.iso3 === iso3)!;

beforeAll(async () => {
  const dir = join(import.meta.dirname, "..", "public", "data");
  data = await loadGameData(async (f) => JSON.parse(await readFile(join(dir, f), "utf8")));
  all = createStages(data);
});

describe("health data", () => {
  it("every country gets a rate for every condition, from its own, regional or world figure", () => {
    for (const cond of data.health.conditions) {
      const cov = data.health.coverage[cond.id];
      expect(cov.country + cov.region + cov.global, cond.id).toBe(data.countries.countries.length);
      for (const c of data.countries.countries) {
        const { rate } = getStat(cond.stat, c.iso3);
        expect(rate, `${cond.id} ${c.iso3}`).toBeGreaterThanOrEqual(0);
        expect(rate, `${cond.id} ${c.iso3}`).toBeLessThan(0.03);
      }
    }
  });

  it("matches the sources: sickle cell 1 in ~73 in Nigeria (Piel 2013), NTD 19 per 10,000 in Southern Asia (Blencowe 2018)", () => {
    const sickle = data.health.conditions.find((c) => c.id === "sickle")!;
    expect(getStat(sickle.stat, "NGA")).toMatchObject({ scope: "country" });
    expect(1 / getStat(sickle.stat, "NGA").rate).toBeCloseTo(73, 0);
    const ntd = data.health.conditions.find((c) => c.id === "ntd")!;
    expect(getStat(ntd.stat, "IND")).toEqual({ rate: 19.01 / 10_000, scope: "region", region: "Southern Asia" });
    expect(getStat(ntd.stat, "BEL").region).toBe("Europe");
  });
});

describe("health stages", () => {
  it("outcomes are every combination of conditions, and add up to 1", () => {
    const stage = createHealthStage(data.health);
    for (const iso3 of ["NGA", "IND", "BEL", "KIR"]) {
      const outs = stage.outcomes({ country: country(iso3) }) as Outcome<HealthConditionId[]>[];
      expect(outs.reduce((s, o) => s + o.probability, 0)).toBeCloseTo(1, 12);
      expect(outs[0].value).toEqual([]);
    }
    // Kiribati has no sickle cell in the data: no combination with it is possible.
    const kir = stage.outcomes({ country: country("KIR") }) as Outcome<HealthConditionId[]>[];
    expect(kir.some((o) => o.value.includes("sickle"))).toBe(false);
  });

  it("the share of babies with a condition follows the rates over many lives (Nigeria)", () => {
    const stage = createHealthStage(data.health);
    const outs = stage.outcomes({ country: country("NGA") }) as Outcome<HealthConditionId[]>[];
    const pSickle = outs.filter((o) => o.value.includes("sickle")).reduce((s, o) => s + o.probability, 0);
    expect(pSickle).toBeCloseTo(getStat(data.health.conditions.find((c) => c.id === "sickle")!.stat, "NGA").rate, 12);
  });

  it("colour vision differs by sex", () => {
    const stage = createColourVisionStage(data.health);
    const p = (sex: "male" | "female") => (stage.outcomes({ sex }) as Outcome<boolean>[]).find((o) => o.value)!.probability;
    expect(p("male")).toBe(0.0438);
    expect(p("female")).toBe(0.0064);
  });

  it("Normal keeps Arcade's rolls identical, and never scores a health result", () => {
    const arcade = stagesForMode(playableMode("arcade"), all);
    const normal = stagesForMode(playableMode("normal"), all);
    const arcadeIds = new Set(arcade.map((s) => s.id));
    for (let i = 0; i < 100; i++) {
      const a = runLife(`h${i}`, arcade);
      const n = runLife(`h${i}`, normal);
      // Every stage the two modes share rolls the same way and scores the same.
      const shared = n.results.filter((r) => arcadeIds.has(r.stageId));
      expect(shared.map((r) => r.label)).toEqual(a.results.map((r) => r.label));
      expect(shared.reduce((t, r) => t + Math.log10(r.probability), 0)).toBeCloseTo(a.log10Odds, 10);
      // Normal adds scored traits of its own (height, handedness, siblings), so
      // its total is rarer than Arcade's for the same seed — never less rare.
      expect(n.log10Odds).toBeLessThan(a.log10Odds);
      // What it must never do is score a health result.
      for (const r of n.results) {
        if (r.kind === "health" || r.kind === "trait") {
          expect(n.results.filter((x) => x.stageId === r.stageId && x.kind === "neutral")).toHaveLength(0);
        }
      }
      expect(n.results.find((r) => r.stageId === "health")!.kind).toBe("health");
      expect(n.results.find((r) => r.stageId === "birthSetting")!.kind).toBe("health");
      // The score is exactly the neutral rolls and nothing else.
      const neutral = n.results.filter((r) => r.kind === "neutral");
      expect(n.log10Odds).toBeCloseTo(
        neutral.reduce((t, r) => t + Math.log10(r.probability), 0),
        10,
      );
    }
  });

  it("descriptions say where each figure comes from", () => {
    const stage = createHealthStage(data.health);
    const r = stage.resultFor({ country: country("IND") }, { value: ["ntd", "sickle"], probability: 0.001 });
    expect(r.info).toContain("Southern Asia (regional estimate)");
    expect(r.info).toContain("in India (2010)");
    expect(r.sources).toHaveLength(2);
    expect(stage.resultFor({ country: country("BEL") }, { value: [], probability: 0.98 }).label).toBe("No conditions found at birth");
  });
});
