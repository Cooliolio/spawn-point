import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { loadGameData, loadRisks } from "../src/data/load.ts";
import type { GameData } from "../src/data/types.ts";
import { runLife } from "../src/engine/pipeline.ts";
import { rarestPossible } from "../src/engine/rarity.ts";
import { defineStage } from "../src/engine/stage.ts";
import type { Stage } from "../src/engine/types.ts";
import { DEFAULT_MODE, MODES, playableMode, stagesForMode } from "../src/modes.ts";
import { createStages } from "../src/stages/index.ts";

let data: GameData;
let all: Stage[];

beforeAll(async () => {
  const dir = join(import.meta.dirname, "..", "public", "data");
  const read = async (f: string) => JSON.parse(await readFile(join(dir, f), "utf8"));
  data = { ...(await loadGameData(read)), risks: await loadRisks(read) };
  all = createStages(data);
});

/** A made-up health stage: 1 in 10 get a condition. Never scored. */
const healthStage = defineStage<boolean>({
  id: "test-health",
  chapter: "birth",
  key: "twin", // any key: the tests only read results
  kind: "health",
  outcomes: () => [
    { value: false, probability: 0.9 },
    { value: true, probability: 0.1 },
  ],
  describe: ({ value }) => ({ label: value ? "Condition" : "No condition" }),
});

describe("modes", () => {
  it("every mode names real stages, and Arcade is ready", () => {
    for (const m of MODES) expect(() => stagesForMode(m, all), m.id).not.toThrow();
    expect(playableMode(DEFAULT_MODE).id).toBe("arcade");
  });

  it("falls back to Arcade for unknown or unfinished modes", () => {
    expect(playableMode("nonsense").id).toBe("arcade");
    expect(playableMode(null).id).toBe("arcade");
    for (const m of MODES.filter((x) => !x.ready)) expect(playableMode(m.id).id).toBe("arcade");
  });

  it("the calculator is ready, picks instead of rolling, and has no race", () => {
    const calc = playableMode("calculator");
    expect(calc.id).toBe("calculator");
    expect(calc.input).toBe("pick");
    expect(calc.race).toBe(false);
  });

  it("only modes that roll the sperm race allow Impossible mode", () => {
    for (const m of MODES) if (m.race) expect(m.stages).toContain("sperm");
    expect(MODES.find((m) => m.id === "calculator")!.race).toBe(false);
  });
});

describe("scoring by kind", () => {
  it("Arcade's stages are all neutral; Normal adds the health stages, which aren't", () => {
    for (const s of stagesForMode(playableMode("arcade"), all)) expect(s.kind, s.id).toBe("neutral");
    const normal = stagesForMode(playableMode("normal"), all);
    expect(normal.filter((s) => s.kind !== "neutral").map((s) => s.id)).toEqual([
      "birthSetting",
      "health",
      "colourVision",
      "traits",
    ]);
  });

  it("health results are shown but don't change the score", () => {
    const arcade = stagesForMode(playableMode("arcade"), all);
    const withHealth = [...arcade.slice(0, 4), healthStage, ...arcade.slice(4)];
    for (let i = 0; i < 100; i++) {
      const a = runLife(`k${i}`, arcade);
      const b = runLife(`k${i}`, withHealth);
      expect(b.results).toHaveLength(a.results.length + 1);
      expect(b.results[4].kind).toBe("health");
      expect(b.log10Odds).toBe(a.log10Odds);
    }
  });

  it("the rarest possible life ignores health stages too", () => {
    const arcade = stagesForMode(playableMode("arcade"), all);
    const withHealth = [...arcade.slice(0, 4), healthStage, ...arcade.slice(4)];
    expect(rarestPossible(withHealth).log10Odds).toBeCloseTo(rarestPossible(arcade).log10Odds, 10);
  });
});

describe("one random stream per stage", () => {
  it("inserting or removing a stage leaves every other stage's roll unchanged", () => {
    const arcade = stagesForMode(playableMode("arcade"), all);
    const withHealth = [...arcade.slice(0, 2), healthStage, ...arcade.slice(2)];
    const noTwins = arcade.filter((s) => s.id !== "twins");
    for (let i = 0; i < 100; i++) {
      const base = runLife(`p${i}`, arcade);
      const labels = (l: ReturnType<typeof runLife>, ids: string[]) =>
        l.results.filter((r) => ids.includes(r.stageId)).map((r) => r.label);
      const ids = noTwins.map((s) => s.id);
      expect(labels(runLife(`p${i}`, withHealth), ids)).toEqual(labels(base, ids));
      expect(labels(runLife(`p${i}`, noTwins), ids)).toEqual(labels(base, ids));
    }
  });
});
