import { describe, expect, it } from "vitest";

import { botInput } from "../src/game/bot.ts";
import { createCourse, initRace, RACE, stepRace, type Course, type RaceInput, type RaceState } from "../src/game/race.ts";

function play(course: Course, pilot: (s: RaceState) => RaceInput): RaceState {
  const s = initRace(course);
  while (!s.result && s.t < 120) stepRace(course, s, pilot(s), 1 / 60);
  return s;
}

describe("impossible mode race", () => {
  it("builds the same course from the same seed", () => {
    expect(createCourse("k3j9x2")).toEqual(createCourse("k3j9x2"));
    expect(createCourse("k3j9x2")).not.toEqual(createCourse("k3j9x3"));
  });

  it("can be won on every course (the bot proves it)", () => {
    for (let i = 0; i < 60; i++) {
      const course = createCourse(`t${i}`);
      const s = play(course, (st) => botInput(course, st));
      expect(s.result, `seed t${i}`).toBe("won");
      // ...but not by much: the leader is close behind even for a perfect player.
      expect(s.leaderX).toBeGreaterThan(RACE.length - 1200);
    }
  });

  it("is lost if you just drift", () => {
    for (let i = 0; i < 20; i++) {
      const course = createCourse(`d${i}`);
      expect(play(course, () => ({ targetY: null, dy: 0, boost: false })).result).not.toBe("won");
    }
  });

  it("is lost without sprinting, even when steering perfectly", () => {
    for (let i = 0; i < 20; i++) {
      const course = createCourse(`n${i}`);
      const s = play(course, (st) => ({ ...botInput(course, st), boost: false }));
      expect(s.result).toBe("beaten");
    }
  });

  it("is lost in the wrong tube", () => {
    const course = createCourse("t1");
    const wrong = { ...course, eggTop: !course.eggTop };
    // The bot heads for the tube in `wrong`; the real course has the egg in the other one.
    const s = initRace(course);
    while (!s.result && s.t < 120) stepRace(course, s, botInput(wrong, s), 1 / 60);
    expect(s.result).toBe("wrong-tube");
  });
});
