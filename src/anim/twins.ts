import { gsap } from "gsap";

import { formatProbability } from "../engine/rarity.ts";
import { side, type Animator } from "./context.ts";
import { h } from "./dom.ts";
import { buildUp, hold, revealFx } from "./drama.ts";

/** Silent when not hit. On a hit, the card splits in two with a "×2" stamp. */
export const animateTwins: Animator = (el, result, _life, ctx) => {
  if (!result.value) return null;
  const hint = result.rarityHint ?? "rare";
  const a = h("div", "baby", "👶");
  const b = h("div", "baby", "👶");
  const stamp = h("div", "stamp", "×2");
  const label = h("div", "", undefined, h("div", "big", result.label), h("div", "muted", formatProbability(result.probability)));
  el.append(h("div", "twins", undefined, h("div", "babies", undefined, b, a, stamp), label));

  const tl = gsap.timeline({ paused: true });
  buildUp(tl, ctx, hint);
  const at = tl.duration();
  tl.fromTo([a, b], { scale: 0.6, opacity: 0, x: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: "back.out(2)" }, at);
  tl.to(a, { x: 70, rotation: 6, duration: 0.5, ease: "power3.out" }, at + 0.55);
  tl.to(b, { x: -70, rotation: -6, duration: 0.5, ease: "power3.out" }, at + 0.55);
  tl.call(side(ctx, () => ctx.sfx.whoosh(0.4, 600, 2000)), [], at + 0.55);
  tl.fromTo(stamp, { scale: 3, opacity: 0, rotation: 8 }, { scale: 1, opacity: 1, rotation: -12, duration: 0.3, ease: "power4.in" }, at + 1.0);
  tl.call(side(ctx, () => ctx.sfx.thud()), [], at + 1.3);
  ctx.fx.shake(tl, at + 1.3, 5);
  revealFx(tl, ctx, hint, stamp, at + 1.3);
  tl.fromTo(label, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35 }, at + 1.4);
  hold(tl, ctx, hint);
  return { tl };
};
