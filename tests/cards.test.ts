import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { COMPANION_STAGES, companionsFor } from "../src/anim/companions.ts";
import { loadGameData } from "../src/data/load.ts";
import type { GameData, HealthConditionId } from "../src/data/types.ts";
import { runLife } from "../src/engine/pipeline.ts";
import type { Stage } from "../src/engine/types.ts";
import { playableMode, stagesForMode } from "../src/modes.ts";
import { createStages } from "../src/stages/index.ts";

let data: GameData;
let all: Stage[];

beforeAll(async () => {
  const dir = join(import.meta.dirname, "..", "public", "data");
  data = await loadGameData(async (f) => JSON.parse(await readFile(join(dir, f), "utf8")));
  all = createStages(data);
});

describe("the hand of cards", () => {
  it("Arcade lives are a hand of one: no companion cards", () => {
    const stages = stagesForMode(playableMode("arcade"), all);
    for (let i = 0; i < 50; i++) expect(companionsFor(runLife(`a${i}`, stages), { healthCard: true })).toEqual([]);
  });

  it("Normal lives get a health card with the health and colour vision results, unless the player turns it off", () => {
    const stages = stagesForMode(playableMode("normal"), all);
    const life = runLife("n1", stages);
    const hand = companionsFor(life, { healthCard: true });
    expect(hand.map((c) => c.spec.id)).toEqual(["health"]);
    expect(hand[0].results.map((r) => r.stageId)).toEqual(["health", "colourVision"]);
    expect(companionsFor(life, { healthCard: false })).toEqual([]);
  });

  it("health and colour vision never appear among the life card's stages", () => {
    expect([...COMPANION_STAGES].sort()).toEqual(["colourVision", "health"]);
  });

  it("the health card lists every condition checked, marking exactly the ones found", () => {
    const stages = stagesForMode(playableMode("normal"), all);
    let sawFound = false;
    for (let i = 0; i < 3000; i++) {
      const life = runLife(`n${i}`, stages);
      const health = life.results.find((r) => r.stageId === "health")!;
      const found = health.value as HealthConditionId[];
      const lines = health.details!;
      expect(lines).toHaveLength(data.health.conditions.length);
      data.health.conditions.forEach((c, j) => {
        const has = found.includes(c.id);
        expect(lines[j]).toMatchObject({ value: has ? "Yes" : "No", marked: has });
      });
      for (const l of lines) expect(l.note).toMatch(/^(1 in [\d,]+|almost never)$/);
      if (found.length) sawFound = true;
      const cv = life.results.find((r) => r.stageId === "colourVision")!;
      expect(cv.details).toEqual([
        expect.objectContaining({ label: "Colour blindness", value: cv.value ? "Yes" : "No", marked: cv.value }),
      ]);
      expect(cv.details![0].note).toMatch(/^1 in \d+ (boys|girls|babies)$/);
    }
    expect(sawFound).toBe(true);
  });
});
