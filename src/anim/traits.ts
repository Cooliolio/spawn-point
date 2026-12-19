import { gsap } from "gsap";

import type { TraitsFile } from "../data/types.ts";
import { getStat } from "../data/stat.ts";
import { formatChance } from "../engine/rarity.ts";
import type { Animator } from "./context.ts";
import { h, svg } from "./dom.ts";

/**
 * Traits you are born with. Silent when none are carried, the way colour vision
 * is: most lives carry none, and a reveal for "nothing happened" would only slow
 * the game down. When one is carried, a helix draws itself and the trait fades in
 * with its rate — calm, like the conditions at birth, and never scored.
 */
export function createTraitsAnimator(file: TraitsFile): Animator {
  return (el, result, life) => {
    const ids = result.value as string[];
    if (ids.length === 0) return null;
    const carried = file.traits.filter((t) => ids.includes(t.id));

    const W = 260;
    const root = svg("svg", { viewBox: `0 0 ${W} 90`, class: "helix-chart" });
    const X0 = 18;
    const X1 = W - 18;
    const AMP = 20;
    const TURNS = 2;
    const at = (t: number, phase: number) => ({
      x: X0 + t * (X1 - X0),
      y: 45 + AMP * Math.sin(2 * Math.PI * TURNS * t + phase),
    });
    const strand = (phase: number) => {
      const pts: string[] = [];
      for (let i = 0; i <= 60; i++) {
        const p = at(i / 60, phase);
        pts.push(`${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
      }
      return svg("path", { class: "helix-strand", d: pts.join(" ") });
    };
    const strands = [strand(0), strand(Math.PI)];
    const rungs: SVGLineElement[] = [];
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const a = at(t, 0);
      const b = at(t, Math.PI);
      rungs.push(svg("line", { class: "helix-rung", x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
    }
    root.append(...strands, ...rungs);

    const items = carried.map((t) => {
      const { rate } = getStat(t.stat, life.state.country?.iso3);
      return h(
        "div",
        "trait-item",
        undefined,
        h("div", "trait-name", t.name),
        h("div", "trait-rate", `${formatChance(rate)} of babies ${life.state.country ? `in ${life.state.country.name}` : "worldwide"}`),
        h("p", "trait-lead", t.info.split(". ")[0].replace(/\.$/, "") + "."),
      );
    });
    el.append(h("div", "traits card-calm", undefined, h("div", "traits-art", undefined, root as unknown as Node), ...items));

    const tl = gsap.timeline({ paused: true });
    // The strands draw themselves, then the rungs appear between them.
    for (const s of strands) {
      const len = s.getTotalLength?.() ?? 400;
      s.style.strokeDasharray = String(len);
      s.style.strokeDashoffset = String(len);
      tl.to(s, { strokeDashoffset: 0, duration: 1.1, ease: "sine.inOut" }, 0);
    }
    tl.fromTo(rungs, { opacity: 0 }, { opacity: 1, duration: 0.5, stagger: 0.05, ease: "sine.out" }, 0.5);
    items.forEach((it, i) => {
      tl.fromTo(it, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.7, ease: "sine.out" }, 1.1 + i * 0.6);
    });
    // Time to read: about 2.5 s per trait.
    tl.to({}, { duration: 1.2 + 2.5 * items.length });
    return { tl };
  };
}
