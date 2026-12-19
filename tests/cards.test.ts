import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { COMPANION_STAGES, companionsFor } from "../src/anim/companions.ts";
import { loadGameData, loadRisks } from "../src/data/load.ts";
import type { GameData, HealthConditionId } from "../src/data/types.ts";
import { runLife } from "../src/engine/pipeline.ts";
import type { Stage } from "../src/engine/types.ts";
import { playableMode, stagesForMode } from "../src/modes.ts";
import { createStages } from "../src/stages/index.ts";

let data: GameData;
let all: Stage[];

beforeAll(async () => {
  const dir = join(import.meta.dirname, "..", "public", "data");
  const read = async (f: string) => JSON.parse(await readFile(join(dir, f), "utf8"));
  data = { ...(await loadGameData(read)), risks: await loadRisks(read) };
  all = createStages(data);
});

describe("the hand of cards", () => {
  it("Arcade lives are a hand of one: no companion cards", () => {
    const stages = stagesForMode(playableMode("arcade"), all);
    for (let i = 0; i < 50; i++) expect(companionsFor(runLife(`a${i}`, stages), { extraCards: true })).toEqual([]);
  });

  it("Normal lives get a body, health and traits card, unless the player turns them off", () => {
    const stages = stagesForMode(playableMode("normal"), all);
    const life = runLife("n1", stages);
    const hand = companionsFor(life, { extraCards: true });
    expect(hand.map((c) => c.spec.id)).toEqual(["body", "health", "traits"]);
    // Each card collects its own stages, in the order they were rolled.
    expect(hand[0].results.map((r) => r.stageId)).toEqual(["birthSetting", "siblings", "handedness", "height"]);
    expect(hand[1].results.map((r) => r.stageId)).toEqual(["health", "colourVision"]);
    expect(hand[2].results.map((r) => r.stageId)).toEqual(["traits"]);
    // Every row on the body card carries a figure to compare yourself against.
    for (const line of hand[0].results.flatMap((r) => r.details ?? [])) {
      expect(line.note, line.label).toBeTruthy();
    }
    expect(companionsFor(life, { extraCards: false })).toEqual([]);
  });

  it("companion stages never appear among the life card's stages", () => {
    expect([...COMPANION_STAGES].sort()).toEqual([
      "ageFive",
      "birthSetting",
      "colourVision",
      "handedness",
      "health",
      "height",
      "motherSurvives",
      "newborn",
      "pregnancyLoss",
      "preterm",
      "siblings",
      "stillbirth",
      "traits",
    ]);
  });

  it("the traits card lists every trait, marking exactly the ones carried", () => {
    const stages = stagesForMode(playableMode("normal"), all);
    let sawCarried = false;
    for (let i = 0; i < 2000; i++) {
      const life = runLife(`t${i}`, stages);
      const traits = life.results.find((r) => r.stageId === "traits")!;
      const carried = traits.value as string[];
      const lines = traits.details!;
      expect(lines).toHaveLength(data.traits.traits.length);
      data.traits.traits.forEach((t, j) => {
        const has = carried.includes(t.id);
        expect(lines[j]).toMatchObject({ value: has ? t.yes : t.no, marked: has });
        // Every label ends in its quality badge, so a rough figure never reads as measured.
        expect(lines[j].label).toMatch(/ [✓~?]$/);
      });
      for (const l of lines) expect(l.note).toMatch(/^(\d+(\.\d)?%|1 in [\d,]+|almost never)$/);
      if (carried.length) sawCarried = true;
      // Traits are never scored, so they never change the odds.
      expect(traits.kind).toBe("trait");
    }
    expect(sawCarried).toBe(true);
  });

  it("the health card shows every condition found, then fills up to five rows", () => {
    const stages = stagesForMode(playableMode("normal"), all);
    let sawFound = false;
    for (let i = 0; i < 3000; i++) {
      const life = runLife(`n${i}`, stages);
      const health = life.results.find((r) => r.stageId === "health")!;
      const found = health.value as HealthConditionId[];
      const lines = health.details!;
      // Everything found is on the card, and the card never grows past five rows.
      expect(lines.length).toBeLessThanOrEqual(5);
      expect(lines.filter((l) => l.marked)).toHaveLength(found.length);
      for (const c of found) {
        expect(lines.some((l) => l.marked && l.value === "Yes")).toBe(true);
        expect(c.length).toBeGreaterThan(0);
      }
      // The rows that are not the summary line each carry a rate.
      const summary = lines.filter((l) => / more checked$/.test(l.label));
      expect(summary.length).toBeLessThanOrEqual(1);
      for (const l of lines.filter((l) => !/ more checked$/.test(l.label))) {
        expect(l.note).toMatch(/^(1 in [\d,]+|almost never)$/);
      }
      if (summary.length) expect(summary[0]).toMatchObject({ value: "No", note: "" });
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
