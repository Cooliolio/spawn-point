import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { loadGameData, loadRisks } from "../src/data/load.ts";
import type { GameData, Sex } from "../src/data/types.ts";
import { runLife } from "../src/engine/pipeline.ts";
import { formatOneIn, rarestPossible } from "../src/engine/rarity.ts";
import { createRng, randomSeed, SEED_PATTERN } from "../src/engine/rng.ts";
import { defineStage, pickWeighted } from "../src/engine/stage.ts";
import type { LifeState, Outcome, Stage } from "../src/engine/types.ts";
import { createStages } from "../src/stages/index.ts";

let data: GameData;
let stages: Stage[];

beforeAll(async () => {
  const dir = join(import.meta.dirname, "..", "public", "data");
  const read = async (f: string) => JSON.parse(await readFile(join(dir, f), "utf8"));
  data = { ...(await loadGameData(read)), risks: await loadRisks(read) };
  stages = createStages(data);
});

describe("rng", () => {
  it("is deterministic per seed and differs between seeds", () => {
    const a = createRng("abc123");
    const b = createRng("abc123");
    const c = createRng("abc124");
    const sa = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(sa);
    expect(Array.from({ length: 5 }, () => c.next())).not.toEqual(sa);
  });

  it("stays in [0, 1) and looks roughly uniform", () => {
    const rng = createRng("uniform");
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 100_000; i++) {
      const x = rng.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      buckets[Math.floor(x * 10)]++;
    }
    for (const n of buckets) expect(Math.abs(n - 10_000)).toBeLessThan(500);
  });

  it("makes 6-character base36 seeds", () => {
    for (let i = 0; i < 50; i++) expect(randomSeed()).toMatch(SEED_PATTERN);
  });
});

describe("pickWeighted", () => {
  const o: Outcome<string>[] = [
    { value: "a", probability: 0.2 },
    { value: "b", probability: 0.5 },
    { value: "c", probability: 0.3 },
  ];
  it("maps r onto cumulative ranges", () => {
    expect(pickWeighted(o, 0).value).toBe("a");
    expect(pickWeighted(o, 0.199).value).toBe("a");
    expect(pickWeighted(o, 0.2).value).toBe("b");
    expect(pickWeighted(o, 0.69).value).toBe("b");
    expect(pickWeighted(o, 0.71).value).toBe("c");
    expect(pickWeighted(o, 0.9999999999).value).toBe("c");
  });
  it("never picks a zero-probability outcome", () => {
    const z = [{ value: "x", probability: 1 }, { value: "y", probability: 0 }];
    expect(pickWeighted(z, 0.9999999999).value).toBe("x");
  });
});

describe("pipeline", () => {
  it("replays the same life from the same seed", () => {
    for (const seed of ["k3j9x2", "000000", "zzzzzz"]) {
      const a = runLife(seed, stages);
      const b = runLife(seed, createStages(data));
      expect(b.results.map((r) => r.label)).toEqual(a.results.map((r) => r.label));
      expect(b.log10Odds).toBe(a.log10Odds);
    }
  });

  it("runs every stage once, in order, and multiplies the odds", () => {
    const life = runLife("k3j9x2", stages);
    expect(life.results.map((r) => r.stageId)).toEqual(stages.map((s) => s.id));
    // Only neutral results are scored (health results are shown, not counted).
    const product = life.results.filter((r) => r.kind === "neutral").reduce((s, r) => s + Math.log10(r.probability), 0);
    expect(life.log10Odds).toBeCloseTo(product, 10);
    // The sperm race always counts: every life is at least 1 in 250M.
    expect(-life.log10Odds).toBeGreaterThan(8.39);
  });

  it("produces different lives for different seeds", () => {
    const labels = new Set(Array.from({ length: 50 }, (_, i) => runLife(`s${i}`, stages).results[1].label));
    expect(labels.size).toBeGreaterThan(10);
  });
});

describe("stages", () => {
  /** States covering every branch that later stages depend on. */
  function sampleStates(): LifeState[] {
    const countries = [data.countries.countries[0], data.countries.countries.at(-1)!];
    const sexes: Sex[] = ["male", "female"];
    return countries.flatMap((country) => sexes.map((sex) => ({ sperm: "won" as const, country, sex })));
  }

  it("non-fixed stages have outcomes that sum to 1", () => {
    for (const stage of stages.filter((s) => !s.fixed)) {
      for (const state of sampleStates()) {
        const sum = stage.outcomes(state).reduce((s, o) => s + o.probability, 0);
        expect(sum, stage.id).toBeCloseTo(1, 10);
        for (const o of stage.outcomes(state)) {
          expect(o.probability, stage.id).toBeGreaterThan(0);
          expect(o.probability, stage.id).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("roll() returns an outcome listed by outcomes() with the same probability", () => {
    for (let i = 0; i < 200; i++) {
      const life = runLife(`chk${i}`, stages);
      const state: LifeState = {};
      // A life that ends early (Hyper mode) has a result only up to the stage that ended it.
      expect(life.results.length).toBe(life.endedAt ? stages.findIndex((x) => x.id === life.endedAt) + 1 : stages.length);
      for (const [j, stage] of stages.entries()) {
        const r = life.results[j];
        if (!r) break;
        const match = stage.outcomes(state).find((o) => o.value === r.value);
        expect(match, stage.id).toBeDefined();
        expect(match!.probability).toBe(r.probability);
        (state as Record<string, unknown>)[stage.key] = r.value;
      }
    }
  });

  it("birthday: Feb 29 is 1/1461 and other dates are 4/1461", () => {
    const b = stages.find((s) => s.id === "birthday")!.outcomes({}) as Outcome<{ month: number; day: number }>[];
    expect(b).toHaveLength(366);
    expect(b.find((o) => o.value.month === 2 && o.value.day === 29)!.probability).toBeCloseTo(1 / 1461, 15);
    expect(b.find((o) => o.value.month === 3 && o.value.day === 1)!.probability).toBeCloseTo(4 / 1461, 15);
  });

  it("sex follows the country's ratio", () => {
    const sex = stages.find((s) => s.id === "sex")!;
    const country = { ...data.countries.countries[0], sexRatio: 1.05 };
    const male = sex.outcomes({ country }).find((o) => o.value === "male")!;
    expect(male.probability).toBeCloseTo(1.05 / 2.05, 12);
  });

  it("variations only roll within the matching sex", () => {
    const v = stages.find((s) => s.id === "variation")!;
    const ids = (sex: Sex) =>
      v.outcomes({ sex }).map((o) => (o.value as { id: string } | null)?.id ?? "none");
    expect(ids("male")).toEqual(expect.arrayContaining(["none", "klinefelter", "xyy", "cah"]));
    expect(ids("male")).not.toContain("turner");
    expect(ids("female")).toEqual(expect.arrayContaining(["none", "triple-x", "turner", "ais", "cah"]));
    expect(ids("female")).not.toContain("klinefelter");
  });
});

describe("rarest possible life", () => {
  /** Tiny dataset where taking each stage's minimum independently is wrong. */
  function fakeStages(): Stage[] {
    const a = defineStage<string>({
      id: "a",
      chapter: "birth",
      key: "sperm",
      dependsOn: [],
      outcomes: () => [
        { value: "a1", probability: 0.4 }, // locally rarest…
        { value: "a2", probability: 0.6 },
      ],
      describe: ({ value }) => ({ label: value }),
    });
    const b = defineStage<boolean>({
      id: "b",
      chapter: "birth",
      key: "twin",
      dependsOn: ["sperm"],
      outcomes: (s) =>
        s.sperm === ("a1" as never)
          ? [{ value: true, probability: 0.5 }, { value: false, probability: 0.5 }]
          : [{ value: true, probability: 0.01 }, { value: false, probability: 0.99 }], // …but a2 unlocks 0.01
      describe: ({ value }) => ({ label: String(value) }),
    });
    const c = defineStage<string>({
      id: "c",
      chapter: "birth",
      key: "sex",
      dependsOn: [],
      outcomes: () => [{ value: "male", probability: 0.3 }, { value: "female", probability: 0.7 }],
      describe: ({ value }) => ({ label: value }),
    });
    return [a, b, c] as Stage[];
  }

  function bruteForce(list: Stage[], state: LifeState = {}, i = 0): number {
    if (i === list.length) return 1;
    return Math.min(
      ...list[i].outcomes(state).map((o) => o.probability * bruteForce(list, { ...state, [list[i].key]: o.value }, i + 1)),
    );
  }

  it("matches brute force and beats the greedy answer", () => {
    const list = fakeStages();
    const rarest = rarestPossible(list);
    expect(10 ** rarest.log10Odds).toBeCloseTo(bruteForce(list), 12);
    expect(10 ** rarest.log10Odds).toBeCloseTo(0.6 * 0.01 * 0.3, 12);
    expect(rarest.path.map((p) => p.outcome.value)).toEqual(["a2", true, "male"]);
    const greedy = 0.4 * 0.5 * 0.3;
    expect(10 ** rarest.log10Odds).toBeLessThan(greedy);
  });

  it("gives the same answer without dependsOn (no memoisation)", () => {
    const list = fakeStages().map((s) => ({ ...s, dependsOn: undefined }));
    expect(rarestPossible(list).log10Odds).toBeCloseTo(rarestPossible(fakeStages()).log10Odds, 12);
  });

  it("works on the real stages and is rarer than any rolled life", () => {
    const rarest = rarestPossible(stages);
    for (let i = 0; i < 500; i++) {
      expect(runLife(`r${i}`, stages).log10Odds).toBeGreaterThanOrEqual(rarest.log10Odds - 1e-9);
    }
  });
});

describe("formatOneIn", () => {
  it("formats small and huge odds", () => {
    expect(formatOneIn(Math.log10(1 / 1.9))).toBe("1 in 1.9");
    expect(formatOneIn(Math.log10(1 / 2345))).toBe("1 in 2,345");
    expect(formatOneIn(-12.6128)).toBe("1 in 4.1 trillion");
    expect(formatOneIn(-8.39794)).toBe("1 in 250 million");
    expect(formatOneIn(-40)).toBe("1 in 10^40.0");
  });
});
