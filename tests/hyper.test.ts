import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { loadGameData, loadRisks } from "../src/data/load.ts";
import { companionsFor } from "../src/anim/companions.ts";
import { runLife } from "../src/engine/pipeline.ts";
import { playableMode, stagesForMode } from "../src/modes.ts";
import { createStages } from "../src/stages/index.ts";
import { ALL_RISKS } from "../src/stages/risks.ts";
import type { GameData } from "../src/data/types.ts";
import type { Stage } from "../src/engine/types.ts";

const dir = join(import.meta.dirname, "..", "public", "data");

let data: GameData;
let stages: Stage[];

beforeAll(async () => {
  const read = async (f: string) => JSON.parse(await readFile(join(dir, f), "utf8"));
  data = { ...(await loadGameData(read)), risks: await loadRisks(read) };
  stages = stagesForMode(playableMode("hyper"), createStages(data, ALL_RISKS));
});

/** One run of 20,000 lives, shared by the tests that measure how often things happen. */
function tally(all: Stage[]) {
  const ends: Record<string, number> = {};
  const n = 20_000;
  for (let i = 0; i < n; i++) {
    const life = runLife(`hyp${i}`, all);
    const k = life.endedAt ?? "survived";
    ends[k] = (ends[k] ?? 0) + 1;
  }
  return { n, ends };
}

describe("hyper-realistic mode", () => {
  it("the pregnancy arc comes before anything that could be cut short by it", () => {
    const at = (id: string) => stages.findIndex((s) => s.id === id);
    expect(at("motherAge")).toBeGreaterThan(at("country"));
    // Everything that can end the life sits after the stages it must not pre-empt.
    expect(at("pregnancyLoss")).toBeLessThan(at("sex"));
    expect(at("stillbirth")).toBeLessThan(at("sex"));
    // Health needs the mother's age for Down syndrome; the newborn risk needs preterm.
    expect(at("health")).toBeGreaterThan(at("motherAge"));
    expect(at("newborn")).toBeGreaterThan(at("preterm"));
    expect(at("ageFive")).toBe(stages.length - 1);
  });

  it("losses are never scored, and a life that ends stops rolling", () => {
    for (let i = 0; i < 400; i++) {
      const life = runLife(`end${i}`, stages);
      for (const r of life.results) {
        if (r.kind !== "neutral") expect(r.probability, r.stageId).not.toBe(0);
      }
      if (!life.endedAt) {
        expect(life.results).toHaveLength(stages.length);
        continue;
      }
      // The ending stage is the last result there is.
      expect(life.results.at(-1)!.stageId).toBe(life.endedAt);
      expect(life.results.at(-1)!.endsRun).toBe(true);
      expect(life.results.filter((r) => r.endsRun)).toHaveLength(1);
      // A loss adds nothing to the score: only neutral stages do.
      const scored = life.results.filter((r) => r.kind === "neutral");
      const sum = scored.reduce((s, r) => s + Math.log10(r.probability), 0);
      expect(life.log10Odds).toBeCloseTo(sum, 10);
    }
  });

  it("how often each ending happens matches the published rates", () => {
    const { n, ends } = tally(stages);
    // Quenby 2021: 15.3% of recognised pregnancies end in miscarriage.
    expect((ends.pregnancyLoss ?? 0) / n).toBeCloseTo(0.153, 2);
    // UN IGME: about 1.4% of births worldwide are stillbirths, 1.7% of live births
    // die in the first month and 3.8% before five. Each is conditional on the ones
    // before it, so they come out a little lower than the headline figures.
    const born = 1 - (ends.pregnancyLoss ?? 0) / n;
    expect((ends.stillbirth ?? 0) / n / born).toBeCloseTo(0.014, 2);
    expect((ends.survived ?? 0) / n).toBeGreaterThan(0.7);
  });

  it("switching the risks off leaves the stages in place but always comes out safe", () => {
    const safe = stagesForMode(playableMode("hyper"), createStages(data, { pregnancyLoss: false, childDeath: false }));
    expect(safe.map((s) => s.id)).toEqual(stages.map((s) => s.id));
    for (let i = 0; i < 300; i++) expect(runLife(`safe${i}`, safe).endedAt).toBeUndefined();
    // The mother can still die: that is not one of the two switches, and it never
    // ends the player's own run.
    const mothers = Array.from({ length: 4000 }, (_, i) => runLife(`safe${i}`, safe)).filter(
      (l) => l.state.motherSurvives === false,
    );
    expect(mothers.length).toBeGreaterThan(0);
  });

  it("Down syndrome follows the mother's age, not the country", () => {
    const byBand = data.risks!.downSyndrome.byBand;
    // Morris 2002: about 1 in 1,440 at 20–24, rising to roughly 1 in 55 by 40+.
    expect(1 / byBand["20–24"]!).toBeGreaterThan(1000);
    expect(1 / byBand["40 or over"]!).toBeLessThan(80);
    for (let i = 1; i < 6; i++) {
      const bands = data.risks!.motherAge.bands;
      // The chance rises with every band from 20–24 upwards.
      if (i >= 2) expect(byBand[bands[i]!.label]!).toBeGreaterThan(byBand[bands[i - 1]!.label]!);
    }

    const health = stages.find((s) => s.id === "health")!;
    const bands = data.risks!.motherAge.bands;
    const country = data.countries.countries.find((c) => c.iso3 === "BEL")!;
    const chanceAt = (label: string) => {
      const motherAge = bands.find((b) => b.label === label)!;
      const found = health.outcomes({ country, motherAge }) as { value: string[]; probability: number }[];
      return found.filter((o) => o.value.includes("down")).reduce((s, o) => s + o.probability, 0);
    };
    // Same country, different mother: the chance moves with her age alone.
    expect(chanceAt("40 or over")).toBeGreaterThan(chanceAt("25–29") * 10);
    expect(chanceAt("25–29")).toBeCloseTo(byBand["25–29"]!, 6);
  });

  it("being born early multiplies the newborn risk but leaves the country's rate alone", () => {
    const newborn = stages.find((s) => s.id === "newborn")!;
    const country = data.countries.countries.find((c) => c.iso3 === "NGA")!;
    const dies = (preterm: boolean) =>
      (newborn.outcomes({ country, preterm }) as { value: boolean; probability: number }[]).find((o) => !o.value)!
        .probability;
    const share = data.risks!.risks.find((r) => r.id === "preterm")!.stat.countries!.NGA!;
    const published = data.risks!.risks.find((r) => r.id === "neonatalDeath")!.stat.countries!.NGA!;
    expect(dies(true)).toBeCloseTo(dies(false) * data.risks!.modifiers.pretermNeonatal, 10);
    // Blending the two sides back together returns the country's published rate.
    expect(share * dies(true) + (1 - share) * dies(false)).toBeCloseTo(published, 10);
  });

  it("the under-5 stage leaves out the first month, which this life already passed", () => {
    const ageFive = stages.find((s) => s.id === "ageFive")!;
    const country = data.countries.countries.find((c) => c.iso3 === "NGA")!;
    const under5 = data.risks!.risks.find((r) => r.id === "underFive")!.stat.countries!.NGA!;
    const first = data.risks!.risks.find((r) => r.id === "neonatalDeath")!.stat.countries!.NGA!;
    const dies = (ageFive.outcomes({ country }) as { value: boolean; probability: number }[]).find(
      (o) => !o.value,
    )!.probability;
    expect(dies).toBeLessThan(under5);
    // Surviving the first month and then the next five years gives the published rate.
    expect(1 - (1 - first) * (1 - dies)).toBeCloseTo(under5, 10);
  });

  it("the survival card shows one row per risk, and its headline is the real chance", () => {
    const seen = new Set<string>();
    let checked = 0;
    for (let i = 0; i < 500 && checked < 60; i++) {
      const life = runLife(`card${i}`, stages);
      if (life.endedAt) continue; // a life that ends early gets the memorial, not cards
      checked++;
      const cards = companionsFor(life);
      const card = cards.find((c) => c.spec.id === "survival");
      expect(card, "every surviving hyper life gets a survival card").toBeDefined();
      const rows = card!.results.flatMap((r) => r.details ?? []);
      expect(rows.map((l) => l.label)).toEqual([
        "Miscarriage",
        "Born early",
        "Stillbirth",
        "Mother dies",
        "Death in month 1",
        "Death before 5",
      ]);
      for (const l of rows) {
        expect(["Yes", "No"]).toContain(l.value);
        expect(l.note, l.label).toBeTruthy();
        // A row is only marked when it happened.
        expect(Boolean(l.marked), l.label).toBe(l.value === "Yes");
      }
      seen.add(card!.spec.title(card!.results, life));

      // The headline is the product of the four gates this life came through.
      const gates = ["pregnancyLoss", "stillbirth", "newborn", "ageFive"];
      const through = card!.results.filter((r) => gates.includes(r.stageId)).reduce((p, r) => p * r.probability, 1);
      const title = card!.spec.title(card!.results, life);
      const n = Number(title.match(/[\d.]+/)?.[0] ?? NaN);
      if (!Number.isNaN(n)) expect(n / (title.includes("in 100") ? 100 : 100)).toBeCloseTo(through, 1);
      expect(card!.spec.sub(card!.results, life)).toContain(life.state.country!.name);
    }
    expect(checked).toBeGreaterThan(20);
    // Different countries give different headline chances.
    expect(seen.size).toBeGreaterThan(3);
  });

  it("a risk left out says so on the card instead of showing a false rate", () => {
    const safe = stagesForMode(playableMode("hyper"), createStages(data, { pregnancyLoss: false, childDeath: true }));
    const life = runLife("off1", safe);
    const card = companionsFor(life).find((c) => c.spec.id === "survival")!;
    const rows = card.results.flatMap((r) => r.details ?? []);
    const miscarriage = rows.find((l) => l.label === "Miscarriage")!;
    expect(miscarriage.value).toBe("Left out");
    expect(miscarriage.note).toBe("");
    expect(card.spec.sub(card.results, life)).toContain("some risks left out");
    // The ones still in keep their real rates.
    expect(rows.find((l) => l.label === "Stillbirth")!.note).toBeTruthy();
  });

  it("every country has mother's-age shares that add up", () => {
    const { countries, global } = data.risks!.motherAge;
    expect(global.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 10);
    const all = Object.entries(countries);
    expect(all.length).toBeGreaterThan(180);
    for (const [iso3, shares] of all) {
      expect(shares, iso3).toHaveLength(global.length);
      expect(shares.reduce((s, v) => s + v, 0), iso3).toBeCloseTo(1, 10);
    }
  });
});
