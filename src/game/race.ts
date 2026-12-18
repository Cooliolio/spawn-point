/**
 * Impossible mode: the sperm race as a playable game. Pure rules, no drawing, so it
 * can be tested with a bot. All randomness comes from a separate RNG seeded with
 * `${seed}:race`, never the game RNG, so playing never changes the life.
 */
import { createRng, type Rng } from "../engine/rng.ts";

export const RACE = {
  length: 9000,
  /** World height; y = 0 is the top of the play area. */
  height: 300,
  playerR: 7,
  baseSpeed: 230,
  boostSpeed: 390,
  /** Max vertical speed when steering. */
  steerSpeed: 340,
  /** Stamina is 0..1. */
  staminaDrain: 0.38,
  staminaRegen: 0.16,
  acidSlow: 0.55,
  acidDrain: 0.25,
  stunTime: 0.35,
  cellR: 22,
  cellChase: 95,
  cellSight: 170,
  /** The pack leader you must beat to the egg (px/s). Tuned with the bot test. */
  leaderSpeed: 270,
  /** Leader starts this many px behind you, so the first seconds feel like a race. */
  leaderStart: -200,
  wallWidth: 16,
  eggR: 34,
} as const;

export const SECTIONS = [
  { id: "acid", name: "Acid zone", from: 0, to: 2500, tip: "Acid slows you down. Swim around the green clouds." },
  { id: "mucus", name: "Cervical mucus", from: 2500, to: 5000, tip: "Find the gaps in the mucus walls." },
  { id: "immune", name: "Immune patrol", from: 5000, to: 7400, tip: "White blood cells. One touch and you're out." },
  { id: "fork", name: "Fallopian tubes", from: 7400, to: RACE.length, tip: "Only one tube has the egg. Follow the warmth." },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];

export const FORK = { x: 7800, dividerTop: 130, dividerBottom: 170, deadEnd: RACE.length - 150 };

export interface AcidCloud {
  x: number;
  y: number;
  r: number;
  /** Vertical drift amplitude and phase. */
  amp: number;
  phase: number;
}
export interface Wall {
  x: number;
  gapY: number;
  gapH: number;
}
export interface Cell {
  x: number;
  y: number;
  amp: number;
  period: number;
  phase: number;
}
export interface Course {
  acid: AcidCloud[];
  walls: Wall[];
  cells: Cell[];
  /** Which tube holds the egg. */
  eggTop: boolean;
}

export type RaceResult = "won" | "eaten" | "beaten" | "wrong-tube" | "gave-up";

export interface RaceState {
  t: number;
  x: number;
  y: number;
  stamina: number;
  boosting: boolean;
  inAcid: boolean;
  stunnedUntil: number;
  leaderX: number;
  /** Live white blood cell positions. */
  cells: { x: number; y: number }[];
  /** Which tube the player entered (null before the fork). */
  tube: "top" | "bottom" | null;
  result: RaceResult | null;
  /** Events since the last step, for sounds and effects. */
  events: ("bump" | "eaten" | "won" | "beaten" | "wrong-tube" | "section")[];
  section: SectionId;
}

export interface RaceInput {
  /** Pointer target in world y, or null when steering with keys. */
  targetY: number | null;
  /** Key steering: -1 up, 1 down. */
  dy: number;
  boost: boolean;
}

const between = (rng: Rng, a: number, b: number) => a + rng.next() * (b - a);

/** Tunnel walls (top, bottom) at x. Narrower through the cervix. */
export function tunnel(x: number): { top: number; bottom: number } {
  // Narrows into the cervix over 150 px and widens again after it.
  const k = x < 2350 ? 0 : x < 2500 ? (x - 2350) / 150 : x < 5000 ? 1 : x < 5150 ? 1 - (x - 5000) / 150 : 0;
  return { top: 10 + 30 * k, bottom: 290 - 30 * k };
}

export function sectionAt(x: number): SectionId {
  for (const s of SECTIONS) if (x < s.to) return s.id;
  return "fork";
}

export function createCourse(seed: string): Course {
  const rng = createRng(`${seed}:race`);

  const acid: AcidCloud[] = [];
  for (let x = 350; x < 2350; x += between(rng, 130, 190)) {
    acid.push({ x, y: between(rng, 40, 260), r: between(rng, 38, 62), amp: between(rng, 10, 40), phase: between(rng, 0, Math.PI * 2) });
  }

  const walls: Wall[] = [];
  let prevGap = 150;
  for (let x = 2700; x < 4900; x += 300) {
    // Gaps jump around, but never further than you can steer between two walls.
    const gapH = between(rng, 78, 96);
    const lo = Math.max(40 + gapH / 2 + 4, prevGap - 120);
    const hi = Math.min(260 - gapH / 2 - 4, prevGap + 120);
    const gapY = between(rng, lo, hi);
    walls.push({ x, gapY, gapH });
    prevGap = gapY;
  }

  const cells: Cell[] = [];
  for (let x = 5250; x < 7300; x += between(rng, 240, 330)) {
    cells.push({ x, y: between(rng, 50, 250), amp: between(rng, 30, 80), period: between(rng, 1.8, 3.2), phase: between(rng, 0, Math.PI * 2) });
  }

  return { acid, walls, cells, eggTop: rng.next() < 0.5 };
}

export function acidY(c: AcidCloud, t: number): number {
  return c.y + Math.sin(t * 0.8 + c.phase) * c.amp;
}

export function initRace(course: Course): RaceState {
  return {
    t: 0,
    x: 0,
    y: RACE.height / 2,
    stamina: 1,
    boosting: false,
    inAcid: false,
    stunnedUntil: 0,
    leaderX: RACE.leaderStart,
    cells: course.cells.map((c) => ({ x: c.x, y: c.y })),
    tube: null,
    result: null,
    events: [],
    section: "acid",
  };
}

/** Advances the race by dt seconds. */
export function stepRace(course: Course, s: RaceState, input: RaceInput, dt: number): void {
  s.events = [];
  if (s.result) return;
  s.t += dt;
  const R = RACE;

  // Steering
  const { top, bottom } = s.tube ? tubeBounds(s.tube) : tunnel(s.x);
  if (input.dy) s.y += Math.sign(input.dy) * R.steerSpeed * dt;
  else if (input.targetY != null) {
    const d = input.targetY - s.y;
    s.y += Math.sign(d) * Math.min(Math.abs(d), R.steerSpeed * dt);
  }
  s.y = Math.min(bottom - R.playerR, Math.max(top + R.playerR, s.y));

  // Acid
  s.inAcid = course.acid.some((c) => Math.hypot(c.x - s.x, acidY(c, s.t) - s.y) < c.r);

  // Stamina and speed
  s.boosting = input.boost && s.stamina > 0.02;
  if (s.boosting) s.stamina = Math.max(0, s.stamina - R.staminaDrain * dt);
  else s.stamina = Math.min(1, s.stamina + R.staminaRegen * dt);
  if (s.inAcid) s.stamina = Math.max(0, s.stamina - R.acidDrain * dt);
  let v: number = s.boosting ? R.boostSpeed : R.baseSpeed;
  if (s.inAcid) v *= R.acidSlow;
  if (s.t < s.stunnedUntil) v = 0;
  const prevX = s.x;
  s.x += v * dt;

  // Mucus walls: bump back if you hit one outside its gap.
  for (const w of course.walls) {
    const front = w.x - R.playerR;
    if (prevX <= front && s.x > front) {
      if (Math.abs(s.y - w.gapY) > w.gapH / 2 - R.playerR) {
        s.x = front - 1;
        s.stunnedUntil = s.t + R.stunTime;
        s.events.push("bump");
      }
    }
  }

  // The fork: the divider's front face blocks you; past it, you're in a tube.
  if (prevX < FORK.x && s.x >= FORK.x) {
    if (s.y > FORK.dividerTop - R.playerR && s.y < FORK.dividerBottom + R.playerR) {
      s.x = FORK.x - 1;
      s.stunnedUntil = s.t + R.stunTime;
      s.events.push("bump");
    } else {
      s.tube = s.y < FORK.dividerTop ? "top" : "bottom";
    }
  }

  // White blood cells patrol, and chase you when you get close.
  course.cells.forEach((c, i) => {
    const cell = s.cells[i];
    const near = Math.abs(cell.x - s.x) < R.cellSight;
    if (near) {
      const dx = s.x - cell.x;
      const dy = s.y - cell.y;
      const d = Math.hypot(dx, dy) || 1;
      cell.x += (dx / d) * R.cellChase * dt;
      cell.y += (dy / d) * R.cellChase * dt;
    } else {
      const home = c.y + Math.sin((s.t / c.period) * Math.PI * 2 + c.phase) * c.amp;
      cell.y += Math.sign(home - cell.y) * Math.min(Math.abs(home - cell.y), 60 * dt);
    }
    if (Math.hypot(cell.x - s.x, cell.y - s.y) < R.cellR + R.playerR - 2) {
      s.result = "eaten";
      s.events.push("eaten");
    }
  });
  if (s.result) return;

  // Leader
  s.leaderX += R.leaderSpeed * dt;

  // Finish
  const correct = course.eggTop ? "top" : "bottom";
  if (s.tube && s.tube !== correct && s.x >= FORK.deadEnd) {
    s.x = FORK.deadEnd;
    s.result = "wrong-tube";
    s.events.push("wrong-tube");
    return;
  }
  if (s.tube === correct && s.x >= R.length - R.eggR) {
    s.x = R.length - R.eggR;
    s.result = "won";
    s.events.push("won");
    return;
  }
  if (s.leaderX >= R.length - R.eggR) {
    s.result = "beaten";
    s.events.push("beaten");
    return;
  }

  const section = sectionAt(s.x);
  if (section !== s.section) {
    s.section = section;
    s.events.push("section");
  }
}

export function tubeBounds(tube: "top" | "bottom"): { top: number; bottom: number } {
  return tube === "top" ? { top: 20, bottom: FORK.dividerTop } : { top: FORK.dividerBottom, bottom: 280 };
}

export const RESULT_TEXT: Record<Exclude<RaceResult, "won">, string> = {
  eaten: "A white blood cell got you.",
  beaten: "Another sperm reached the egg first.",
  "wrong-tube": "Wrong tube. The egg was in the other one.",
  "gave-up": "You stopped swimming.",
};
