/**
 * A simple autopilot for the race. Used by tests to prove every course can be won,
 * and to tune how close the leader is. It sees the whole course, so it's a
 * stand-in for a very good player, not an average one.
 */
import { acidY, FORK, RACE, tubeBounds, tunnel, type Course, type RaceInput, type RaceState } from "./race.ts";

export function botInput(course: Course, s: RaceState): RaceInput {
  const R = RACE;
  const ahead = s.x + 320;
  const bounds = s.tube ? tubeBounds(s.tube) : (() => {
    const a = tunnel(s.x);
    const b = tunnel(Math.min(ahead, s.x + 120));
    return { top: Math.max(a.top, b.top), bottom: Math.min(a.bottom, b.bottom) };
  })();

  const nextWall = course.walls.find((w) => w.x + R.wallWidth > s.x);
  const tubeCenter = course.eggTop ? (20 + FORK.dividerTop) / 2 : (FORK.dividerBottom + 280) / 2;

  let best = s.y;
  let bestScore = -Infinity;
  for (let y = bounds.top + R.playerR + 2; y <= bounds.bottom - R.playerR - 2; y += 4) {
    let score = -Math.abs(y - s.y) * 0.4;

    if (nextWall && nextWall.x - s.x < 340) {
      const off = Math.abs(y - nextWall.gapY);
      score -= off * 3;
      if (off > nextWall.gapH / 2 - R.playerR - 6) score -= 2000;
    }
    for (const c of s.cells) {
      const dx = c.x - s.x;
      if (dx < -40 || dx > 320) continue;
      const w = (1 - Math.max(0, dx) / 340) ** 2;
      const d = Math.abs(y - c.y);
      if (d < 95) score -= (95 - d) * 40 * w;
      // Never cut across a cell that is close: it chases, so crossing its path is fatal.
      const crosses = (c.y - s.y) * (c.y - y) < 0;
      if (crosses && dx > -30 && dx < 170) score -= 5000;
      // Prefer the side with more room to keep running away.
      const room = c.y > y ? y - bounds.top : bounds.bottom - y;
      if (dx < 200 && room < 30) score -= (30 - room) * 20 * w;
    }
    for (const a of course.acid) {
      const dx = a.x - s.x;
      if (dx < -a.r || dx > 220) continue;
      const d = Math.abs(y - acidY(a, s.t + Math.max(0, dx) / R.baseSpeed));
      if (d < a.r + 12) score -= (a.r + 12 - d) * 4;
    }
    if (!s.tube && s.x > FORK.x - 700) score -= Math.abs(y - tubeCenter) * 8;

    if (score > bestScore) [bestScore, best] = [score, y];
  }

  // Don't sprint into a wall you aren't lined up with yet.
  const misaligned = nextWall && nextWall.x - s.x < 160 && Math.abs(s.y - nextWall.gapY) > nextWall.gapH / 2 - R.playerR - 4;
  return { targetY: best, dy: 0, boost: !misaligned };
}
