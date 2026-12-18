/**
 * Plays many courses with the bot and reports how often it wins and by how much.
 *   npx tsx scripts/tune-race.ts [courses]
 */
import { botInput } from "../src/game/bot.ts";
import { createCourse, initRace, RACE, stepRace } from "../src/game/race.ts";

const N = Number(process.argv[2] ?? 300);
const results: Record<string, number> = {};
const margins: number[] = [];
const times: number[] = [];
for (let i = 0; i < N; i++) {
  const course = createCourse(`tune${i}`);
  const s = initRace(course);
  while (!s.result && s.t < 120) stepRace(course, s, botInput(course, s), 1 / 60);
  const r = s.result ?? "timeout";
  results[r] = (results[r] ?? 0) + 1;
  if (r === "won") {
    times.push(s.t);
    // How many seconds before the leader the bot arrived.
    margins.push((RACE.length - RACE.eggR - s.leaderX) / RACE.leaderSpeed);
  }
}
const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
const pct = (a: number[], p: number) => sorted(a)[Math.floor((a.length - 1) * p)] ?? NaN;
console.log("results:", results);
console.log(`bot time:   median ${pct(times, 0.5).toFixed(1)} s  (min ${pct(times, 0).toFixed(1)}, max ${pct(times, 1).toFixed(1)})`);
console.log(`bot margin: median ${pct(margins, 0.5).toFixed(2)} s ahead of the leader  (min ${pct(margins, 0).toFixed(2)})`);
console.log(`leader time: ${((RACE.length - RACE.eggR - RACE.leaderStart) / RACE.leaderSpeed).toFixed(1)} s`);
