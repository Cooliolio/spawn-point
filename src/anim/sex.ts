import { gsap } from "gsap";

import { formatChance } from "../engine/rarity.ts";
import { side, type Animator } from "./context.ts";
import { h } from "./dom.ts";
import { hold, revealFx } from "./drama.ts";

const COLORS = { male: "#22d3ee", female: "#fb923c" };

/** Two orbs circle each other, spiral in and merge into the result with a colour burst. */
export const animateSex: Animator = (el, result, _life, ctx) => {
  const sex = result.value as "male" | "female";
  const a = h("div", "orb a");
  const b = h("div", "orb b");
  const orbit = h("div", "orbit", undefined, a, b);
  const symbol = h("div", `sex-symbol ${sex}`, sex === "male" ? "♂" : "♀");
  const label = h("div", "", undefined, h("div", "big", result.label), h("div", "muted", formatChance(result.probability)));
  const info = result.info ? h("p", "stage-info", result.info) : null;
  el.append(h("div", "sex", undefined, h("div", "orbit-wrap", undefined, orbit, symbol), label, ...(info ? [info] : [])));

  const tl = gsap.timeline({ paused: true });
  const spin = 1.5;
  tl.call(side(ctx, () => ctx.sfx.whoosh(spin, 300, 2000)), [], 0);
  tl.fromTo(orbit, { rotation: 0 }, { rotation: 1080, duration: spin, ease: "power2.in" }, 0);
  tl.fromTo(a, { x: -70 }, { x: 0, duration: spin, ease: "power2.in" }, 0);
  tl.fromTo(b, { x: 70 }, { x: 0, duration: spin, ease: "power2.in" }, 0);
  tl.to([a, b], { scale: 0, opacity: 0, duration: 0.15 }, spin);
  tl.fromTo(symbol, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: "back.out(2.5)" }, spin);
  tl.call(
    side(ctx, () => {
      ctx.sfx.pop();
      ctx.fx.burstAt(symbol, { count: 40, colors: [COLORS[sex], "#ffffff"] });
    }),
    [],
    spin,
  );
  revealFx(tl, ctx, "common", symbol, spin + 0.05);
  tl.fromTo(label, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35 }, spin + 0.15);
  if (info) tl.fromTo(info, { opacity: 0 }, { opacity: 1, duration: 0.4 }, spin + 0.5);
  hold(tl, ctx, "common", info ? 2 : 0);
  return { tl };
};
