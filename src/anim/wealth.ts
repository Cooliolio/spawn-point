import { gsap } from "gsap";

import type { WealthClass, WealthFile } from "../data/types.ts";
import { formatProbability } from "../engine/rarity.ts";
import { formatDollars } from "../stages/wealth.ts";
import { side, type Animator } from "./context.ts";
import { h } from "./dom.ts";
import { buildUp, hold, revealFx } from "./drama.ts";

const RUNG_COLORS: Record<string, string> = {
  extreme: "#ef4444",
  low: "#f97316",
  middle: "#eab308",
  upper: "#22c55e",
  top10: "#3b82f6",
  top1: "#f59e0b",
};

function rangeShort(c: WealthClass) {
  if (c.from == null) return `< ${formatDollars(c.to!)}`;
  if (c.to == null) return `${formatDollars(c.from)}+`;
  return `${formatDollars(c.from)}–${formatDollars(c.to)}`;
}

/**
 * A ladder from Extreme poverty (bottom) to Top 1% (top). Each rung shows how much of
 * your country lives there, next to the world's share. A marker climbs, wobbles
 * between rungs and settles; coins rain for the top classes.
 */
export function createWealthAnimator(file: WealthFile): Animator {
  return (el, result, life, ctx) => {
    const cls = result.value as WealthClass;
    const country = life.state.country!;
    const probs = file.countries[country.iso3].probs;
    const target = file.classes.findIndex((c) => c.id === cls.id);
    const hint = result.rarityHint ?? "common";
    const n = file.classes.length;

    const rungs = file.classes.map((c, i) => {
      const bar = h("span", "w-bar");
      bar.style.setProperty("--w", `${Math.max(probs[i] > 0 ? 1.5 : 0, probs[i] * 100)}%`);
      bar.style.setProperty("--c", RUNG_COLORS[c.id]);
      const world = h("span", "w-world");
      world.style.setProperty("--w", `${c.globalShare * 100}%`);
      const pctText = probs[i] === 0 ? "0%" : probs[i] < 0.01 ? "<1%" : `${Math.round(probs[i] * 100)}%`;
      return h(
        "li",
        `w-rung w-${c.id}`,
        undefined,
        h("span", "w-name", undefined, h("strong", "", c.name), h("small", "", `${rangeShort(c)} /day`)),
        h("span", "w-track", undefined, bar, world),
        h("span", "w-pct", pctText),
      );
    });
    // Top class first in the DOM, so the ladder reads bottom-up.
    const ladder = h("ol", "w-ladder", undefined, ...[...rungs].reverse());
    const marker = h("div", "w-marker", "👶");
    const legend = h(
      "div",
      "w-legend muted",
      undefined,
      h("span", "", `Bars: ${country.name}`),
      h("span", "w-legend-world", "Line: world"),
    );
    const label = h(
      "div",
      "w-label",
      undefined,
      h("div", "big", result.label),
      h("div", "muted", `${formatProbability(result.probability)} in ${country.name}`),
    );
    const box = h(
      "div",
      "wealth",
      undefined,
      h("div", "w-title muted", `Where does your family land? ${country.name}, ${file.year}`),
      h("div", "w-body", undefined, ladder, marker),
      legend,
      label,
    );
    el.append(box);

    // Rung i (0 = bottom) sits at y(i) inside .w-body, which positions the marker.
    // Measured when the tween starts, after layout.
    const y = (i: number) => rungs[i].offsetTop + rungs[i].offsetHeight / 2 - marker.offsetHeight / 2;

    const tl = gsap.timeline({ paused: true });
    tl.set(marker, { y: () => y(0), opacity: 0 }, 0);
    tl.set(label, { opacity: 0 }, 0);
    tl.set(rungs, { opacity: 0.35 }, 0);
    tl.from(box.querySelectorAll(".w-bar"), { scaleX: 0, duration: 0.6, stagger: 0.06, ease: "power2.out" }, 0.1);
    tl.to(marker, { opacity: 1, duration: 0.25 }, 0.4);

    // Climb past the target and wobble back, like a needle settling.
    const climbTo = Math.min(n - 1, target + (target < n - 1 ? 1 : 0));
    let t = 0.8;
    for (let i = 1; i <= climbTo; i++) {
      tl.to(marker, { y: () => y(i), duration: 0.28, ease: "power1.inOut" }, t);
      tl.call(side(ctx, () => ctx.sfx.tick(0.8 + i * 0.12)), [], t + 0.2);
      t += 0.3;
    }
    buildUp(tl, ctx, hint, t);
    t = Math.max(t, tl.duration());
    if (climbTo !== target) {
      tl.to(marker, { y: () => y(target) - 10, duration: 0.3, ease: "power2.inOut" }, t);
      tl.to(marker, { y: () => y(target) + 6, duration: 0.25, ease: "power2.inOut" }, t + 0.3);
      t += 0.55;
    }
    tl.to(marker, { y: () => y(target), duration: 0.3, ease: "back.out(3)" }, t);
    t += 0.3;
    tl.to(rungs[target], { opacity: 1, duration: 0.2 }, t);
    tl.call(() => rungs[target].classList.add("hit"), [], t);
    // Being born poor is rare in some countries, but it's no prize: reveal it quietly.
    const somber = cls.id === "extreme" || cls.id === "low";
    if (somber) tl.call(side(ctx, () => ctx.sfx.thud()), [], t);
    else {
      tl.call(side(ctx, () => ctx.sfx.pop()), [], t);
      revealFx(tl, ctx, hint, rungs[target], t);
    }
    if (cls.id === "top10" || cls.id === "top1") {
      tl.call(
        side(ctx, () => ctx.fx.shower({ count: cls.id === "top1" ? 140 : 60, colors: ["#fbbf24", "#f59e0b", "#fde68a"], shape: "coin" })),
        [],
        t,
      );
    }
    tl.fromTo(label, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35 }, t + 0.15);
    hold(tl, ctx, hint, 0.5);
    return { tl };
  };
}
