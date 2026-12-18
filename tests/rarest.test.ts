import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { loadGameData } from "../src/data/load.ts";
import type { GameData } from "../src/data/types.ts";
import { describeRarest, rarestPossible } from "../src/engine/rarity.ts";
import { bestFor, recordBest, type BestByMode } from "../src/game/best.ts";
import { MODES, stagesForMode } from "../src/modes.ts";
import { createStages } from "../src/stages/index.ts";

let data: GameData;

beforeAll(async () => {
  const dir = join(import.meta.dirname, "..", "public", "data");
  const read = async (f: string) => JSON.parse(await readFile(join(dir, f), "utf8"));
  data = await loadGameData(read);
});

describe("rarest possible life, described", () => {
  for (const mode of MODES.filter((m) => m.input === "roll" && m.ready)) {
    it(`${mode.id}: the steps multiply to the rarest score`, () => {
      const stages = stagesForMode(mode, createStages(data));
      const rarest = rarestPossible(stages);
      const steps = describeRarest(stages, rarest);
      expect(steps.length).toBeGreaterThan(2);
      for (const s of steps) expect(s.label.length).toBeGreaterThan(0);
      const sum = steps.reduce((t, s) => t + Math.log10(s.probability), 0);
      expect(sum).toBeCloseTo(rarest.log10Odds, 6);
      expect(steps.some((s) => s.stageId === "health" || s.stageId === "colourVision")).toBe(false);
    });
  }
});

describe("personal best", () => {
  it("keeps the rarest life per mode and drops other versions", () => {
    let b: BestByMode = {};
    b = recordBest(b, "arcade", "v1", { log10Odds: -10, seed: "a" });
    expect(bestFor(b, "arcade", "v1")?.seed).toBe("a");
    const same = recordBest(b, "arcade", "v1", { log10Odds: -9, seed: "b" });
    expect(same).toBe(b);
    b = recordBest(b, "arcade", "v1", { log10Odds: -12, seed: "c" });
    expect(bestFor(b, "arcade", "v1")?.seed).toBe("c");
    expect(bestFor(b, "normal", "v1")).toBeNull();
    expect(bestFor(b, "arcade", "v2")).toBeNull();
    b = recordBest(b, "arcade", "v2", { log10Odds: -3, seed: "d" });
    expect(bestFor(b, "arcade", "v2")?.seed).toBe("d");
  });
});
