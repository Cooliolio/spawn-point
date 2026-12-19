/**
 * Simulates many lives and sets the tier thresholds at percentiles → public/data/tiers.json
 *
 *   npm run simulate            # 100,000 lives
 *   npm run simulate -- 500000  # more lives
 *
 * Re-run whenever stages or data change (a test fails until you do).
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { loadGameData, loadRisks } from "../src/data/load.ts";
import { runLife } from "../src/engine/pipeline.ts";
import { formatOneIn } from "../src/engine/rarity.ts";
import { createRng } from "../src/engine/rng.ts";
import { displayedScore, thresholdsFromScores, tierFor, TIER_TARGETS, TIERS, type ModeTiers, type Tier, type TiersFile } from "../src/engine/tiers.ts";
import type { Stage } from "../src/engine/types.ts";
import { MODES, stagesForMode } from "../src/modes.ts";
import { createStages, gameVersion } from "../src/stages/index.ts";

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "data");
const LIVES = Number(process.argv[2] ?? 100_000);

/** Seeds come from their own fixed RNG, so the output is reproducible. */
function* seeds(n: number) {
  const rng = createRng("tier-simulation");
  for (let i = 0; i < n; i++) {
    let s = "";
    for (let j = 0; j < 6; j++) s += "0123456789abcdefghijklmnopqrstuvwxyz"[Math.floor(rng.next() * 36)];
    yield s;
  }
}

async function main() {
  if (!Number.isInteger(LIVES) || LIVES < 1000) throw new Error(`Need at least 1,000 lives, got ${process.argv[2]}`);
  const read = async (f: string) => JSON.parse(await readFile(join(DATA_DIR, f), "utf8"));
  // Hyper-realistic mode needs risks.json, which the game only loads on demand.
  const data = { ...(await loadGameData(read)), risks: await loadRisks(read) };
  const all = createStages(data);

  const modes: Record<string, ModeTiers> = {};
  for (const mode of MODES.filter((m) => m.ready && m.input === "roll")) {
    console.log(`\n=== ${mode.name} (${mode.id}) ===`);
    modes[mode.id] = simulateMode(stagesForMode(mode, all));
  }

  const file: TiersFile = { gameVersion: gameVersion(data), generatedAt: new Date().toISOString(), lives: LIVES, modes };
  await writeFile(join(DATA_DIR, "tiers.json"), JSON.stringify(file, null, 1) + "\n");
  console.log(`\nWrote tiers.json for ${Object.keys(modes).join(", ")}  (game version ${file.gameVersion})`);
}

function simulateMode(stages: Stage[]): ModeTiers {
  const t0 = performance.now();
  const scores: number[] = [];
  /** Per life: which stages gave a non-common roll (for the "what makes a tier" table). */
  const notable: string[][] = [];
  let maxLife = { seed: "", log10Odds: 0 };
  for (const seed of seeds(LIVES)) {
    const life = runLife(seed, stages);
    scores.push(displayedScore(life.log10Odds));
    notable.push(life.results.filter((r) => r.kind === "neutral" && r.rarityHint && r.rarityHint !== "common").map((r) => r.stageId));
    if (life.log10Odds < maxLife.log10Odds) maxLife = { seed, log10Odds: life.log10Odds };
  }
  const ms = performance.now() - t0;

  const thresholds = thresholdsFromScores(scores);
  const shares = Object.fromEntries(TIERS.map((t) => [t, 0])) as Record<Tier, number>;
  for (const s of scores) shares[tierFor(-s, thresholds)] += 1 / LIVES;

  const sorted = [...scores].sort((a, b) => a - b);
  const pct = (p: number) => sorted[Math.min(LIVES - 1, Math.floor(LIVES * p))];
  const percentiles = Object.fromEntries([0, 0.01, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99, 0.999].map((p) => [`p${p * 100}`, pct(p)]));
  percentiles.max = sorted[LIVES - 1];

  // Sampling check: thresholds from each half should agree.
  const half = Math.floor(LIVES / 2);
  const a = thresholdsFromScores(scores.slice(0, half));
  const b = thresholdsFromScores(scores.slice(half));

  console.log(`Simulated ${LIVES.toLocaleString("en")} lives in ${(ms / 1000).toFixed(1)} s\n`);
  console.log("Tier        min score   target   actual   half A / half B");
  for (const t of TIERS) {
    const min = t === "common" ? "—" : String(thresholds[t]);
    const halves = t === "common" ? "" : `${a[t]} / ${b[t]}`;
    console.log(
      `${t.padEnd(11)} ${min.padStart(9)}   ${(TIER_TARGETS[t] * 100).toFixed(0).padStart(5)}%   ${(shares[t] * 100).toFixed(1).padStart(5)}%   ${halves}`,
    );
  }

  console.log("\nScore distribution:");
  const lo = Math.floor(sorted[0]);
  const hi = Math.ceil(sorted[LIVES - 1]);
  const bins = new Array(hi - lo + 1).fill(0);
  for (const s of scores) bins[Math.floor(s) - lo]++;
  const peak = Math.max(...bins);
  bins.forEach((n, i) => {
    if (n) console.log(`  ${String(lo + i).padStart(2)}–${lo + i + 1}  ${"█".repeat(Math.ceil((n / peak) * 40)).padEnd(40)} ${((n / LIVES) * 100).toFixed(2)}%`);
  });
  console.log("\nShare of lives in each tier with a non-common roll in that stage:");
  const stageIds = stages.map((s) => s.id).filter((id) => notable.some((n) => n.includes(id)));
  console.log(`  ${"".padEnd(11)}${stageIds.map((id) => id.padStart(11)).join("")}`);
  for (const t of TIERS) {
    const idx = scores.map((s, i) => (tierFor(-s, thresholds) === t ? i : -1)).filter((i) => i >= 0);
    const cells = stageIds.map((id) => {
      const share = idx.filter((i) => notable[i].includes(id)).length / idx.length;
      return `${(share * 100).toFixed(0)}%`.padStart(11);
    });
    console.log(`  ${t.padEnd(11)}${cells.join("")}`);
  }

  console.log(`\nRarest simulated life: seed ${maxLife.seed}, ${formatOneIn(maxLife.log10Odds)} (score ${(-maxLife.log10Odds).toFixed(1)})`);

  return {
    thresholds,
    shares: Object.fromEntries(TIERS.map((t) => [t, Math.round(shares[t] * 10000) / 10000])) as Record<Tier, number>,
    percentiles,
  };
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
