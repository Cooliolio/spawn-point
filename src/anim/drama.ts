import type { RarityHint } from "../engine/types.ts";
import { side, type AnimContext } from "./context.ts";
import { h } from "./dom.ts";

/** The rarer the result, the bigger the build-up. */
export const BUILD_UP: Record<RarityHint, number> = { common: 0, rare: 0.6, epic: 1.2, legendary: 2.0 };
export const HOLD: Record<RarityHint, number> = { common: 0.7, rare: 1.1, epic: 1.5, legendary: 2.0 };

export const HINT_COLORS: Record<RarityHint, string[]> = {
  common: ["#e5e7eb", "#9ca3af"],
  rare: ["#60a5fa", "#93c5fd", "#ffffff"],
  epic: ["#c084fc", "#e879f9", "#ffffff"],
  legendary: ["#fbbf24", "#f59e0b", "#fde68a", "#ffffff"],
};

/** Dims the screen and plays an accelerating drum roll before a rare reveal. */
export function buildUp(tl: gsap.core.Timeline, ctx: AnimContext, hint: RarityHint, at: number = tl.duration()) {
  const d = BUILD_UP[hint];
  if (!d) return;
  ctx.fx.dim(tl, at, hint === "rare" ? 0.35 : 0.7);
  const n = Math.round(d * 10);
  for (let i = 0; i < n; i++) {
    const t = d * (1 - (1 - i / n) ** 1.8); // gaps shrink → accelerating
    tl.call(side(ctx, () => ctx.sfx.tick(0.45 + (0.4 * i) / n)), [], at + t);
  }
  tl.to({}, { duration: d }, at);
}

/** Sound, particles and (for epic+) screen shake at the moment of reveal. */
export function revealFx(tl: gsap.core.Timeline, ctx: AnimContext, hint: RarityHint, target: Element, at: gsap.Position = ">") {
  tl.call(
    side(ctx, () => {
      ctx.sfx.reveal(hint);
      if (hint !== "common") {
        const count = { rare: 30, epic: 70, legendary: 140 }[hint];
        ctx.fx.burstAt(target, { count, colors: HINT_COLORS[hint], power: hint === "legendary" ? 1.3 : 1 });
      }
      if (hint === "legendary") ctx.sfx.sparkle();
    }),
    [],
    at,
  );
  if (hint === "epic" || hint === "legendary") ctx.fx.shake(tl, at, hint === "legendary" ? 12 : 6);
}

/** Holds the result on screen, then lifts the dim if there was a build-up. */
export function hold(tl: gsap.core.Timeline, ctx: AnimContext, hint: RarityHint, extra = 0) {
  tl.to({}, { duration: HOLD[hint] + extra });
  if (BUILD_UP[hint]) ctx.fx.undim(tl, ">-0.3");
}

/** "✨ RARE" banner that slides in. */
export function banner(hint: RarityHint): HTMLElement {
  return h("div", `banner ${hint}`, `✨ ${hint.toUpperCase()}`);
}

export function slideInBanner(tl: gsap.core.Timeline, el: HTMLElement, at: gsap.Position = ">") {
  tl.fromTo(el, { xPercent: -60, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.35, ease: "power3.out" }, at);
}
