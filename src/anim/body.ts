import { gsap } from "gsap";

import type { BodyFile } from "../data/body-types.ts";
import { getStat } from "../data/stat.ts";
import { formatChance } from "../engine/rarity.ts";
import type { Family, HeightBand } from "../stages/body.ts";
import { side, type Animator } from "./context.ts";
import { buildUp, hold, revealFx } from "./drama.ts";
import { h, svg } from "./dom.ts";

/** "1.78 m", the way the cards write it. */
const metres = (cm: number) => `${(cm / 100).toFixed(2)} m`;

// ---------------------------------------------------------------------------
// Height
// ---------------------------------------------------------------------------

/**
 * A column rising against a ruler, with the country's average marked across it.
 * The point of the picture is the comparison: a number on its own says nothing,
 * but 1.78 m against an average of 1.66 m says a lot.
 */
export function createHeightAnimator(file: BodyFile): Animator {
  return (el, result, life, ctx) => {
    const band = result.value as HeightBand;
    const girl = life.state.sex === "female";
    const pair = life.state.country ? file.height.countries[life.state.country.iso3] : undefined;
    const means = pair ?? file.height.global;
    const mean = girl ? means[1] : means[0];
    const sd = girl ? file.height.sd[1] : file.height.sd[0];
    const cm = band.tail === "short" ? band.from - 1 : band.tail === "tall" ? band.from + 1 : band.from + band.width / 2;
    const hint = result.rarityHint ?? "common";

    const W = 300;
    const H = 170;
    const top = 22;
    const floor = 146;
    // The ruler spans a little more than the whole plausible range.
    const lo = mean - 3.6 * sd;
    const hi = mean + 3.6 * sd;
    const y = (v: number) => floor - ((v - lo) / (hi - lo)) * (floor - top);

    const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "height-chart" });
    root.append(svg("line", { class: "height-floor", x1: 40, y1: floor, x2: W - 40, y2: floor }));

    // Ticks every 10 cm, labelled.
    for (let v = Math.ceil(lo / 10) * 10; v <= hi; v += 10) {
      root.append(svg("line", { class: "height-tick", x1: 112, y1: y(v), x2: 124, y2: y(v) }));
      const t = svg("text", { class: "height-tick-label", x: 108, y: y(v) + 3, "text-anchor": "end" });
      t.textContent = metres(v);
      root.append(t);
    }

    const BAR_W = 34;
    const barX = 133;
    const bar = svg("rect", { class: "height-bar", x: barX, y: floor, width: BAR_W, height: 0, rx: 6 });
    root.append(bar);

    const avg = svg("g", { class: "height-avg" });
    avg.append(svg("line", { x1: barX - 18, y1: y(mean), x2: W - 8, y2: y(mean) }));
    // Anchored at the right edge, or a long country average runs off the chart.
    const avgLabel = svg("text", { class: "height-avg-label", x: W - 8, y: y(mean) - 5, "text-anchor": "end" });
    avgLabel.textContent = `average ${metres(mean)}`;
    avg.append(avgLabel);
    root.append(avg);

    const label = h(
      "div",
      "height-label",
      undefined,
      h("div", "big", result.label),
      h("div", "muted", `${formatChance(result.probability)} of ${girl ? "women" : "men"} ${life.state.country ? `in ${life.state.country.name}` : "worldwide"}`),
    );
    el.append(h("div", "height", undefined, root as unknown as Node, label));

    const tl = gsap.timeline({ paused: true });
    tl.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "sine.out" });
    tl.fromTo(avg, { opacity: 0 }, { opacity: 1, duration: 0.4, ease: "sine.out" }, ">");
    buildUp(tl, ctx, hint);
    // The column grows up to the height that was rolled.
    const topY = y(cm);
    tl.to(bar, { attr: { y: topY, height: floor - topY }, duration: 1.0, ease: "power2.out" }, ">");
    tl.call(side(ctx, () => ctx.sfx.tick(0.5)), [], ">-0.1");
    revealFx(tl, ctx, hint, bar, ">-0.05");
    tl.fromTo(label, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4, ease: "sine.out" }, ">-0.2");
    hold(tl, ctx, hint);
    return { tl };
  };
}

// ---------------------------------------------------------------------------
// Handedness
// ---------------------------------------------------------------------------

/**
 * A plain open hand seen palm-out, thumb on the right: that is a LEFT hand, the
 * way your own left hand looks held up facing you. `flip` mirrors it to a right
 * one, which puts the two thumbs together in the middle.
 */
function handShape(flip: boolean): SVGGElement {
  const g = svg("g", { class: `hand-shape${flip ? " is-flipped" : ""}` });
  const palm = svg("rect", { class: "hand-palm", x: 18, y: 34, width: 40, height: 40, rx: 10 });
  g.append(palm);
  // Four fingers of slightly different lengths, and a thumb off to the side.
  const lengths = [20, 26, 24, 18];
  lengths.forEach((len, i) => {
    const x = 25 + i * 9;
    g.append(svg("line", { class: "hand-finger", x1: x, y1: 38, x2: x, y2: 38 - len }));
  });
  g.append(svg("line", { class: "hand-finger is-thumb", x1: 56, y1: 48, x2: 72, y2: 38 }));
  if (flip) g.setAttribute("transform", "translate(80,0) scale(-1,1)");
  return g;
}

export function createHandednessAnimator(file: BodyFile): Animator {
  return (el, result, _life, ctx) => {
    const left = result.value === true;
    const hint = result.rarityHint ?? "common";
    const root = svg("svg", { viewBox: "0 0 240 100", class: "hands-chart" });
    const leftHand = svg("g", { class: `hands-side${left ? " is-hit" : ""}` });
    leftHand.append(handShape(false));
    leftHand.setAttribute("transform", "translate(20,8)");
    const rightHand = svg("g", { class: `hands-side${left ? "" : " is-hit"}` });
    rightHand.append(handShape(true));
    rightHand.setAttribute("transform", "translate(140,8)");
    root.append(leftHand, rightHand);

    const label = h(
      "div",
      "hands-label",
      undefined,
      h("div", "big", result.label),
      h("div", "muted", `${formatChance(file.handedness.left)} of people write with their left hand`),
    );
    el.append(h("div", "hands", undefined, root as unknown as Node, label));

    const tl = gsap.timeline({ paused: true });
    tl.fromTo([leftHand, rightHand], { opacity: 0, y: 6 }, { opacity: 0.35, y: 0, duration: 0.4, stagger: 0.1, ease: "sine.out" });
    buildUp(tl, ctx, hint);
    tl.to(left ? leftHand : rightHand, { opacity: 1, duration: 0.4, ease: "sine.out" }, ">");
    tl.call(side(ctx, () => ctx.sfx.tick(0.5)), [], ">-0.2");
    revealFx(tl, ctx, hint, left ? leftHand : rightHand, ">-0.1");
    tl.fromTo(label, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.4, ease: "sine.out" }, ">-0.1");
    hold(tl, ctx, hint);
    return { tl };
  };
}

// ---------------------------------------------------------------------------
// Siblings
// ---------------------------------------------------------------------------

/** A small standing figure, the same one the siblings row repeats. */
function figure(): SVGGElement {
  const g = svg("g", { class: "kid" });
  g.append(svg("circle", { class: "kid-head", cx: 0, cy: -16, r: 6 }), svg("path", { class: "kid-body", d: "M-8 8 Q-8 -7 0 -7 Q8 -7 8 8 Z" }));
  return g;
}

/** The children in the family, in order, with you picked out among them. */
export function createSiblingsAnimator(file: BodyFile): Animator {
  return (el, result, life, ctx) => {
    const { size, order } = result.value as Family;
    const hint = result.rarityHint ?? "common";
    const W = 300;
    const gap = Math.min(34, (W - 40) / size);
    const startX = W / 2 - ((size - 1) * gap) / 2;

    const root = svg("svg", { viewBox: `0 0 ${W} 64`, class: "kids-chart" });
    const kids: SVGGElement[] = [];
    for (let i = 1; i <= size; i++) {
      const g = figure();
      if (i === order) g.classList.add("is-you");
      g.setAttribute("transform", `translate(${startX + (i - 1) * gap},44)`);
      root.append(g);
      kids.push(g);
    }
    const you = kids[order - 1]!;

    const tfr = (life.state.country && file.siblings.countries[life.state.country.iso3]) || file.siblings.global;
    const label = h(
      "div",
      "kids-label",
      undefined,
      h("div", "big", result.label),
      h(
        "div",
        "muted",
        `${life.state.country ? `Families in ${life.state.country.name}` : "Families worldwide"} have ${tfr.toFixed(1)} children on average`,
      ),
    );
    el.append(h("div", "kids", undefined, root as unknown as Node, label));

    const tl = gsap.timeline({ paused: true });
    // The children arrive one by one, eldest first.
    tl.fromTo(kids, { opacity: 0, scale: 0.6, transformOrigin: "50% 100%" }, { opacity: 0.4, scale: 1, duration: 0.3, stagger: 0.18, ease: "back.out(1.6)" });
    buildUp(tl, ctx, hint);
    tl.to(you, { opacity: 1, duration: 0.4, ease: "sine.out" }, ">");
    tl.call(side(ctx, () => ctx.sfx.tick(0.5)), [], ">-0.2");
    revealFx(tl, ctx, hint, you, ">-0.1");
    tl.fromTo(label, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.4, ease: "sine.out" }, ">-0.1");
    hold(tl, ctx, hint);
    return { tl };
  };
}

// ---------------------------------------------------------------------------
// Who was there at the birth
// ---------------------------------------------------------------------------

/**
 * Silent when someone trained was there, which is most births: a reveal for the
 * ordinary case would only slow the game down. When nobody was, it is a plain
 * calm line with the country's figure — never scored, never dramatised.
 */
export function createBirthSettingAnimator(file: BodyFile): Animator {
  return (el, result, life) => {
    if (result.value === true) return null;
    const { rate } = getStat(file.birthSetting.stat, life.state.country?.iso3);
    const where = life.state.country ? `in ${life.state.country.name}` : "worldwide";
    const line = h("div", "health-quiet", result.label);
    const sub = h("div", "muted", `${(rate * 100).toFixed(0)}% of births ${where} have someone trained present`);
    el.append(h("div", "health", undefined, line, sub));

    const tl = gsap.timeline({ paused: true });
    tl.fromTo(line, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "sine.out" });
    tl.fromTo(sub, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "sine.out" }, ">-0.2");
    tl.to({}, { duration: 1.6 });
    return { tl };
  };
}
