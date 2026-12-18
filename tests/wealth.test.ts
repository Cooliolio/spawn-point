import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { loadGameData } from "../src/data/load.ts";
import type { GameData, WealthClass } from "../src/data/types.ts";
import { runLife } from "../src/engine/pipeline.ts";
import { pickWeighted } from "../src/engine/stage.ts";
import type { Outcome, Stage } from "../src/engine/types.ts";
import { playableMode, stagesForMode } from "../src/modes.ts";
import { createStages } from "../src/stages/index.ts";
import { formatDollars } from "../src/stages/wealth.ts";

let data: GameData;
let stages: Stage[];
let wealth: Stage;

beforeAll(async () => {
  const dir = join(import.meta.dirname, "..", "public", "data");
  data = await loadGameData(async (f) => JSON.parse(await readFile(join(dir, f), "utf8")));
  stages = stagesForMode(playableMode("arcade"), createStages(data));
  wealth = stages.find((s) => s.id === "wealth")!;
});

describe("wealth class", () => {
  it("has data for every country, and each country's classes sum to 1", () => {
    for (const c of data.countries.countries) {
      const w = data.wealth.countries[c.iso3];
      expect(w, c.iso3).toBeDefined();
      expect(w.probs).toHaveLength(data.wealth.classes.length);
      expect(w.probs.reduce((a, b) => a + b, 0), c.iso3).toBeCloseTo(1, 2);
    }
  });

  it("uses contiguous lines from the poverty line upwards, and world shares sum to 1", () => {
    const cls = data.wealth.classes;
    expect(cls[0].to).toBe(3);
    for (let i = 1; i < cls.length; i++) expect(cls[i].from).toBe(cls[i - 1].to);
    expect(cls.reduce((s, c) => s + c.globalShare, 0)).toBeCloseTo(1, 3);
  });

  it("never offers a class with zero chance", () => {
    for (const c of data.countries.countries) {
      const outs = wealth.outcomes({ country: c }) as Outcome<WealthClass>[];
      expect(outs.every((o) => o.probability > 0), c.iso3).toBe(true);
    }
  });

  it("is rolled last in Arcade, and adding it left earlier rolls of every seed unchanged", () => {
    expect(stages.at(-1)!.id).toBe("wealth");
    const without = stages.slice(0, -1);
    for (let i = 0; i < 50; i++) {
      const a = runLife(`w${i}`, stages);
      const b = runLife(`w${i}`, without);
      expect(a.results.slice(0, -1).map((r) => r.label)).toEqual(b.results.map((r) => r.label));
      expect(a.state.wealth).toBeDefined();
    }
  });

  it("matches the country's distribution over many lives (Nigeria)", () => {
    const ng = data.countries.countries.find((c) => c.iso3 === "NGA")!;
    const outs = wealth.outcomes({ country: ng }) as Outcome<WealthClass>[];
    const counts = new Map<string, number>();
    const N = 20000;
    for (let i = 0; i < N; i++) {
      const r = (i + 0.5) / N; // even spread of draws
      const o = pickWeighted(outs, r);
      counts.set(o.value.id, (counts.get(o.value.id) ?? 0) + 1);
    }
    expect(counts.get("extreme")! / N).toBeCloseTo(data.wealth.countries.NGA.probs[0], 2);
  });

  it("formats dollars with cents only below $10", () => {
    expect(formatDollars(3)).toBe("$3.00");
    expect(formatDollars(8.3)).toBe("$8.30");
    expect(formatDollars(162)).toBe("$162");
  });
});
