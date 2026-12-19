import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { loadGameData, loadRisks, loadTiers } from "../src/data/load.ts";
import { displayedScore, thresholdsFromScores, tierFor, TIERS } from "../src/engine/tiers.ts";
import { MODES } from "../src/modes.ts";
import { gameVersion } from "../src/stages/index.ts";

const dir = join(import.meta.dirname, "..", "public", "data");
const read = async (f: string) => JSON.parse(await readFile(join(dir, f), "utf8"));

describe("tiers", () => {
  const thresholds = { uncommon: 13, rare: 13.6, epic: 14.2, legendary: 15 };

  it("assigns tiers by the displayed (one-decimal) score", () => {
    expect(tierFor(-12.9, thresholds)).toBe("common");
    expect(tierFor(-12.96, thresholds)).toBe("uncommon"); // shows as 13.0
    expect(tierFor(-13.6, thresholds)).toBe("rare");
    expect(tierFor(-14.24, thresholds)).toBe("epic");
    expect(tierFor(-15, thresholds)).toBe("legendary");
    expect(tierFor(-30, thresholds)).toBe("legendary");
    expect(displayedScore(-12.96)).toBe(13);
  });

  it("sets thresholds at 50 / 80 / 95 / 99 percentiles", () => {
    const scores = Array.from({ length: 1000 }, (_, i) => i / 10); // 0.0 … 99.9
    expect(thresholdsFromScores(scores)).toEqual({ uncommon: 50, rare: 80, epic: 95, legendary: 99 });
  });

  it("tiers.json is up to date with the engine and data (else: npm run simulate)", async () => {
    const [base, tiers] = await Promise.all([loadGameData(read), loadTiers(read)]);
    const data = { ...base, risks: await loadRisks(read) };
    expect(tiers.gameVersion, "tiers.json is stale: run `npm run simulate`").toBe(gameVersion(data));
    for (const mode of MODES.filter((m) => m.ready && m.input === "roll")) {
      const m = tiers.modes[mode.id];
      expect(m, `no tiers for ${mode.id}: run npm run simulate`).toBeDefined();
      const t = m.thresholds;
      expect(t.uncommon).toBeLessThan(t.rare);
      expect(t.rare).toBeLessThan(t.epic);
      expect(t.epic).toBeLessThan(t.legendary);
      const total = TIERS.reduce((s, k) => s + m.shares[k], 0);
      expect(total).toBeCloseTo(1, 3);
    }
  });
});
