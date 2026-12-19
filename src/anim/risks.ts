import { gsap } from "gsap";

import type { AgeBand, RisksFile } from "../data/risk-types.ts";
import { formatChance } from "../engine/rarity.ts";
import { side, type Animator } from "./context.ts";
import { buildUp, hold, revealFx } from "./drama.ts";
import { h, svg } from "./dom.ts";

/**
 * Hyper-realistic mode's reveals.
 *
 * The risks share one picture: a track with a gate on it, and a dot that either
 * passes through or comes to rest. They are deliberately quiet — no sound, no
 * particles, no shake, no dimming, no rarity colours — the same treatment the
 * conditions at birth get. Only the mother's age is a scored roll, so it is the
 * only one here that gets the usual build-up.
 */

// ---------------------------------------------------------------------------
// The mother's age
// ---------------------------------------------------------------------------

/**
 * The country's births laid out by the mother's age, each band as wide as its
 * share, with a marker that slides along and settles on the one rolled. You can
 * see where the country sits before you see where you landed.
 */
export function createMotherAgeAnimator(file: RisksFile): Animator {
  const { bands, countries, global } = file.motherAge;
  return (el, result, life, ctx) => {
    const shares = (life.state.country && countries[life.state.country.iso3]) || global;
    const band = result.value as AgeBand;
    const index = bands.findIndex((b) => b.label === band.label);
    const hint = result.rarityHint ?? "common";

    const W = 300;
    const H = 96;
    const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "age-chart" });
    const left = 10;
    const usable = W - left * 2;

    // Each band is a column as wide as its share of the country's births.
    let x = left;
    const cols: { el: SVGRectElement; x: number; w: number }[] = [];
    shares.forEach((share, i) => {
      const w = Math.max(2, share * usable);
      const rect = svg("rect", {
        class: `age-band${i === index ? " is-hit" : ""}`,
        x,
        y: 26,
        width: w,
        height: 34,
        rx: 3,
      });
      root.append(rect);
      cols.push({ el: rect, x, w });
      x += w;
    });

    const hit = cols[index]!;
    const marker = svg("g", { class: "age-marker" });
    marker.append(
      svg("line", { x1: 0, y1: 18, x2: 0, y2: 66 }),
      svg("polygon", { points: "-5,12 5,12 0,20" }),
    );
    marker.setAttribute("transform", `translate(${left},0)`);
    root.append(marker);

    // The labels sit under their own band, not on an even grid: the bands are as
    // wide as their share, so an even grid would point at the wrong ones. A band
    // too narrow for its label is left unlabelled, unless it is the one rolled.
    bands.forEach((b, i) => {
      const col = cols[i]!;
      if (col.w < 26 && i !== index) return;
      const t = svg("text", {
        class: `age-tick${i === index ? " is-hit" : ""}`,
        x: col.x + col.w / 2,
        y: 76,
        "text-anchor": "middle",
      });
      t.textContent = b.label.replace("40 or over", "40+").replace("under 20", "<20").replace("–", "-");
      root.append(t);
    });
    const label = h(
      "div",
      "age-label",
      undefined,
      h("div", "big", result.label),
      h("div", "muted", `${formatChance(result.probability)} of births ${life.state.country ? `in ${life.state.country.name}` : "worldwide"}`),
    );
    el.append(h("div", "age", undefined, root as unknown as Node, label));

    const tl = gsap.timeline({ paused: true });
    tl.fromTo(cols.map((c) => c.el), { opacity: 0, scaleY: 0.4 }, { opacity: 1, scaleY: 1, duration: 0.4, stagger: 0.05, ease: "sine.out", transformOrigin: "50% 50%" });
    buildUp(tl, ctx, hint);
    // The marker runs the whole row once, then settles on the band that was rolled.
    tl.to(marker, { attr: { transform: `translate(${left + usable},0)` }, duration: 0.7, ease: "sine.inOut" }, ">");
    tl.to(marker, { attr: { transform: `translate(${hit.x + hit.w / 2},0)` }, duration: 0.6, ease: "back.out(1.4)" });
    tl.call(side(ctx, () => ctx.sfx.tick(0.6)), [], ">-0.1");
    tl.to(hit.el, { duration: 0.3, attr: { class: "age-band is-hit" } }, "<");
    revealFx(tl, ctx, hint, hit.el, ">-0.1");
    tl.fromTo(label, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4, ease: "sine.out" }, ">-0.2");
    hold(tl, ctx, hint);
    return { tl };
  };
}

// ---------------------------------------------------------------------------
// Born early
// ---------------------------------------------------------------------------

/**
 * A pregnancy laid out in weeks, with 37 marked. The roll only says which side of
 * that line the birth fell on, so the side lights up rather than a single week:
 * claiming an exact week would be inventing a number the data never gave.
 */
export const animatePreterm: Animator = (el, result, life) => {
  const W = 300;
  const root = svg("svg", { viewBox: `0 0 ${W} 86`, class: "weeks-chart" });
  const left = 16;
  const right = W - 16;
  const span = right - left;
  // Weeks 24 to 42, with the line at 37.
  const at = (week: number) => left + ((week - 24) / 18) * span;
  const line37 = at(37);

  root.append(svg("line", { class: "weeks-axis", x1: left, y1: 52, x2: right, y2: 52 }));
  const early = result.value === true;
  const zoneEarly = svg("rect", {
    class: `weeks-zone is-early${early ? " is-hit" : ""}`,
    x: left,
    y: 32,
    width: line37 - left,
    height: 20,
    rx: 3,
  });
  const zoneTerm = svg("rect", {
    class: `weeks-zone is-term${early ? "" : " is-hit"}`,
    x: line37,
    y: 32,
    width: right - line37,
    height: 20,
    rx: 3,
  });
  root.append(zoneEarly, zoneTerm);
  root.append(svg("line", { class: "weeks-mark", x1: line37, y1: 24, x2: line37, y2: 60 }));
  for (const w of [24, 28, 32, 37, 42]) {
    const t = svg("text", { class: "weeks-tick", x: at(w), y: 74, "text-anchor": "middle" });
    t.textContent = String(w);
    root.append(t);
  }
  // Which side of the line this birth fell on, named under its own zone.
  for (const [zoneX, zoneW, text] of [
    [left, line37 - left, "born early"],
    [line37, right - line37, "full term"],
  ] as [number, number, string][]) {
    const t = svg("text", { class: "weeks-zone-label", x: zoneX + zoneW / 2, y: 46, "text-anchor": "middle" });
    t.textContent = text;
    root.append(t);
  }
  const caption = svg("text", { class: "weeks-cap", x: line37, y: 16, "text-anchor": "middle" });
  caption.textContent = "37 weeks";
  root.append(caption);

  const zone = early ? zoneEarly : zoneTerm;
  const label = h(
    "div",
    "weeks-label",
    undefined,
    h("div", "big", result.label),
    h("div", "muted", `${formatChance(result.probability)} of babies ${life.state.country ? `in ${life.state.country.name}` : "worldwide"}`),
  );
  el.append(h("div", "weeks", undefined, root as unknown as Node, label));

  const tl = gsap.timeline({ paused: true });
  tl.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.4, ease: "sine.out" });
  tl.fromTo(zone, { opacity: 0.15 }, { opacity: 1, duration: 0.6, ease: "sine.out" }, ">");
  tl.fromTo(label, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.4, ease: "sine.out" }, ">-0.2");
  // Longer when born early: there is something to read.
  tl.to({}, { duration: early ? 1.8 : 0.7 });
  return { tl };
};

// ---------------------------------------------------------------------------
// The risks: one track, one gate
// ---------------------------------------------------------------------------

interface GateOptions {
  /** What the gate is, in a few words: "Birth", "The first month". */
  gate: string;
  /** True when this result is the bad one, whatever the stage's value means. */
  stopped: (value: unknown) => boolean;
}

/**
 * A dot travelling a track towards a gate. It passes through, or it stops.
 *
 * Nothing here celebrates or alarms: passing is brief, because it is what almost
 * always happens, and stopping is slow and quiet, with the rate and a plain line
 * to read. Both are silent.
 */
function createGateAnimator({ gate, stopped }: GateOptions): Animator {
  return (el, result) => {
    const stop = stopped(result.value);
    const W = 300;

    const root = svg("svg", { viewBox: `0 0 ${W} 72`, class: "gate-chart" });
    const x0 = 24;
    const xGate = 196;
    const x1 = W - 24;

    root.append(svg("line", { class: "gate-track", x1: x0, y1: 40, x2: x1, y2: 40 }));
    // Only drawn once the dot is through: the road taken.
    const past = svg("line", { class: "gate-track is-past", x1: xGate, y1: 40, x2: x1, y2: 40, opacity: 0 });
    root.append(past);
    // The gate is two bars with a gap; passing opens them, stopping closes them.
    // Each bar is anchored at its outer end; only the inner end moves, so opening
    // never reaches up into the caption.
    const top = svg("line", { class: `gate-bar${stop ? " is-shut" : ""}`, x1: xGate, y1: 14, x2: xGate, y2: 30 });
    const bottom = svg("line", { class: `gate-bar${stop ? " is-shut" : ""}`, x1: xGate, y1: 50, x2: xGate, y2: 66 });
    const dot = svg("circle", { class: "gate-dot", cx: x0, cy: 40, r: 4 });
    root.append(top, bottom, dot);
    const cap = svg("text", { class: "gate-cap", x: xGate, y: 8, "text-anchor": "middle" });
    cap.textContent = gate;
    root.append(cap);

    const label = h(
      "div",
      `gate-label${stop ? " is-stop" : ""}`,
      undefined,
      h("div", stop ? "big" : "mid", result.label),
      h("div", "muted", `${formatChance(result.probability)} chance of this`),
    );
    el.append(h("div", "gate", undefined, root as unknown as Node, label));

    const tl = gsap.timeline({ paused: true });
    tl.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "sine.out" });
    if (stop) {
      // Slows, comes to rest short of the gate, and the two bars close across it.
      tl.to(dot, { attr: { cx: xGate - 26 }, duration: 1.1, ease: "power2.out" }, ">");
      tl.to(top, { attr: { y2: 40 }, duration: 0.7, ease: "sine.inOut" }, "<0.4");
      tl.to(bottom, { attr: { y1: 40 }, duration: 0.7, ease: "sine.inOut" }, "<");
      tl.to(dot, { opacity: 0.35, duration: 0.8, ease: "sine.out" }, ">-0.2");
      tl.fromTo(label, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.6, ease: "sine.out" }, ">-0.3");
      tl.to({}, { duration: 2.2 });
    } else {
      // The bars draw back out of the way, and the dot runs on past them.
      tl.to(top, { attr: { y2: 22 }, duration: 0.4, ease: "sine.out" }, ">");
      tl.to(bottom, { attr: { y1: 58 }, duration: 0.4, ease: "sine.out" }, "<");
      tl.to(dot, { attr: { cx: x1 }, duration: 0.75, ease: "power1.inOut" }, "<0.1");
      tl.fromTo(past, { opacity: 0 }, { opacity: 1, duration: 0.5 }, "<");
      tl.fromTo(label, { opacity: 0 }, { opacity: 1, duration: 0.3 }, ">-0.3");
      tl.to({}, { duration: 0.5 });
    }
    return { tl };
  };
}

export const animatePregnancyLoss = createGateAnimator({ gate: "The pregnancy", stopped: (v) => v === true });
export const animateStillbirth = createGateAnimator({ gate: "Birth", stopped: (v) => v === true });
export const animateMotherSurvives = createGateAnimator({ gate: "Your mother", stopped: (v) => v === false });
export const animateNewborn = createGateAnimator({ gate: "The first month", stopped: (v) => v === false });
export const animateAgeFive = createGateAnimator({ gate: "The first five years", stopped: (v) => v === false });
