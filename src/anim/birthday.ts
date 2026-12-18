import { gsap } from "gsap";

import type { Birthday } from "../engine/types.ts";
import { formatProbability } from "../engine/rarity.ts";
import { side, type Animator } from "./context.ts";
import { h } from "./dom.ts";
import { BUILD_UP, hold, revealFx } from "./drama.ts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function randomDate(): Birthday {
  const month = 1 + Math.floor(Math.random() * 12);
  return { month, day: 1 + Math.floor(Math.random() * DAYS[month - 1]) };
}

/** Calendar pages flip fast, then slow down. 29 February gets a gold shimmer. */
export const animateBirthday: Animator = (el, result, _life, ctx) => {
  const date = result.value as Birthday;
  const hint = result.rarityHint ?? "common";
  const leap = date.month === 2 && date.day === 29;

  const month = h("div", "cal-month");
  const day = h("div", "cal-day");
  const page = h("div", "cal-page", undefined, month, day);
  const label = h("div", "", undefined, h("div", "big", result.label), h("div", "muted", formatProbability(result.probability)));
  const info = leap && result.info ? h("p", "stage-info", result.info) : null;
  el.append(h("div", "birthday", undefined, h("div", "calendar", undefined, page), label, ...(info ? [info] : [])));

  const show = (d: Birthday) => {
    month.textContent = MONTHS[d.month - 1];
    day.textContent = String(d.day);
  };

  const tl = gsap.timeline({ paused: true });
  const n = leap ? 22 : 13;
  let t = 0.05;
  for (let i = 0; i < n; i++) {
    const last = i === n - 1;
    const d = last ? date : randomDate();
    const gap = 0.045 + 0.3 * (i / n) ** 2.4 * (leap ? 1.4 : 1);
    tl.call(() => show(d), [], t);
    tl.call(side(ctx, () => ctx.sfx.tick(1.1 - (0.4 * i) / n)), [], t);
    tl.fromTo(page, { rotationX: -80 }, { rotationX: 0, duration: Math.max(0.05, gap * 0.9), ease: "power2.out" }, t);
    if (leap && BUILD_UP[hint] && i === Math.floor(n * 0.5)) ctx.fx.dim(tl, t, 0.7);
    t += gap;
  }
  if (leap) {
    tl.call(() => page.classList.add("gold"), [], t);
    tl.fromTo(page, { backgroundPosition: "-200% 0" }, { backgroundPosition: "200% 0", duration: 1.6, repeat: 1, ease: "none" }, t);
  }
  revealFx(tl, ctx, hint, page, t);
  tl.fromTo(label, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35 }, t + 0.1);
  if (info) tl.fromTo(info, { opacity: 0 }, { opacity: 1, duration: 0.4 }, t + 0.5);
  hold(tl, ctx, hint, leap ? 1.5 : 0);
  return { tl };
};
