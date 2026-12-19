import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { loadGameData, loadRisks } from "../src/data/load.ts";
import type { GameData } from "../src/data/types.ts";
import { rarestLife, rarestPossible } from "../src/engine/rarity.ts";
import { bestFor, recordBest, type BestByMode } from "../src/game/best.ts";
import { MODES, stagesForMode } from "../src/modes.ts";
import { createStages } from "../src/stages/index.ts";

let data: GameData;

beforeAll(async () => {
  const dir = join(import.meta.dirname, "..", "public", "data");
  const read = async (f: string) => JSON.parse(await readFile(join(dir, f), "utf8"));
  data = { ...(await loadGameData(read)), risks: await loadRisks(read) };
});

describe("rarest possible life as a card", () => {
  for (const mode of MODES.filter((m) => m.input === "roll" && m.ready)) {
    it(`${mode.id}: the rarest life replays to the rarest score, one result per stage`, () => {
      const stages = stagesForMode(mode, createStages(data));
      const rarest = rarestPossible(stages);
      const life = rarestLife(stages, rarest);
      expect(life.results.map((r) => r.stageId)).toEqual(stages.map((s) => s.id));
      for (const r of life.results) expect(r.label.length).toBeGreaterThan(0);
      expect(life.log10Odds).toBeCloseTo(rarest.log10Odds, 6);
      expect(life.state.country).toBeTruthy();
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
