import { gsap } from "gsap";

import type { Variation } from "../data/types.ts";
import { formatProbability } from "../engine/rarity.ts";
import { side, type Animator } from "./context.ts";
import { h, svg } from "./dom.ts";
import { banner, buildUp, hold, revealFx, slideInBanner } from "./drama.ts";

/**
 * Usually a quick "✓ Typical" tick. On a rare hit: the screen dims, a banner slides in,
 * a chromosome strip unzips to show e.g. XXY, then a short info card.
 */
export const animateVariation: Animator = (el, result, _life, ctx) => {
  const v = result.value as Variation | null;
  const tl = gsap.timeline({ paused: true });

  if (!v) {
    const check = svg("svg", { viewBox: "0 0 40 40", class: "check" });
    const path = svg("path", { d: "M9 21 l8 8 l15 -17", pathLength: 1 });
    check.append(path);
    const label = h("div", "big", result.label);
    el.append(h("div", "typical", undefined, check, label));
    tl.fromTo(path, { attr: { "stroke-dashoffset": 1 } }, { attr: { "stroke-dashoffset": 0 }, duration: 0.35, ease: "power2.out" }, 0.05);
    tl.fromTo(label, { opacity: 0, x: -8 }, { opacity: 1, x: 0, duration: 0.3 }, 0.15);
    tl.call(side(ctx, () => ctx.sfx.pop()), [], 0.1);
    tl.to({}, { duration: 0.5 });
    return { tl };
  }

  const hint = result.rarityHint ?? "rare";
  const ban = banner(hint);
  // Sex chromosomes from the karyotype ("47,XXY" → X X Y).
  const letters = v.karyotype ? [...(v.karyotype.split(",")[1] ?? "")] : [];
  const pills = letters.map((l) => h("div", `chromo ${l === "Y" ? "y" : "x"}`, l));
  const strip = h("div", "strip", undefined, ...pills);
  const zipTop = h("div", "zip top");
  const zipBottom = h("div", "zip bottom");
  const stripWrap = h("div", "strip-wrap", undefined, strip, zipTop, zipBottom);
  const name = h("div", "", undefined, h("div", "big", v.name), h("div", "muted", `${v.karyotype ?? ""}${v.karyotype ? " · " : ""}${formatProbability(result.probability)}`));
  const card = h("div", "info-card", undefined, h("p", "", v.info), h("a", "source", `Source: ${v.source.title}`));
  (card.lastChild as HTMLAnchorElement).href = v.source.url;
  (card.lastChild as HTMLAnchorElement).target = "_blank";
  (card.lastChild as HTMLAnchorElement).rel = "noopener";
  el.append(h("div", "variation", undefined, ban, ...(letters.length ? [stripWrap] : [h("div", "sparkle-icon", "✨")]), name, card));

  // The closed zipper (or a sparkle) is on screen from the start and pulses during the build-up.
  const teaser = letters.length ? stripWrap : el.querySelector<HTMLElement>(".sparkle-icon")!;
  tl.set([name, card], { opacity: 0 }, 0);
  if (letters.length) tl.set(pills, { opacity: 0, y: 6 }, 0);
  else tl.set(teaser, { opacity: 0.35 }, 0);
  tl.fromTo(teaser, { scale: 0.85 }, { scale: 1, duration: 0.3, ease: "back.out(2)" }, 0);
  buildUp(tl, ctx, hint, 0.2);
  const at = tl.duration();
  tl.to(teaser, { scale: 1.06, duration: 0.15, yoyo: true, repeat: Math.max(1, Math.round((at - 0.3) / 0.3)), ease: "sine.inOut" }, 0.3);
  slideInBanner(tl, ban, at);
  if (letters.length) {
    tl.to(zipTop, { yPercent: -100, opacity: 0, duration: 0.6, ease: "power2.in" }, at + 0.5);
    tl.to(zipBottom, { yPercent: 100, opacity: 0, duration: 0.6, ease: "power2.in" }, at + 0.5);
    tl.to(pills, { opacity: 1, y: 0, duration: 0.3, stagger: 0.12, ease: "back.out(2)" }, at + 0.7);
    tl.call(side(ctx, () => ctx.sfx.whoosh(0.5, 2000, 600)), [], at + 0.5);
  } else {
    tl.fromTo(teaser, { opacity: 0.35, rotation: -90 }, { opacity: 1, rotation: 0, duration: 0.5, ease: "back.out(2)" }, at + 0.2);
  }
  const reveal = at + 1.0;
  tl.fromTo(name, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.4 }, reveal);
  revealFx(tl, ctx, hint, name, reveal);
  tl.fromTo(card, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.4 }, reveal + 0.4);
  hold(tl, ctx, hint, 3); // time to read the card
  return { tl };
};
