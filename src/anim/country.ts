import { gsap } from "gsap";

import type { Country } from "../data/types.ts";
import { formatChance } from "../engine/rarity.ts";
import type { RarityHint } from "../engine/types.ts";
import { side, type Animator } from "./context.ts";
import { flagEmoji, h, svg } from "./dom.ts";
import { banner, BUILD_UP, hold, revealFx, slideInBanner } from "./drama.ts";
import { MAP_H, MAP_W, worldMap } from "./worldmap.ts";

const SLOTS: Record<RarityHint, number> = { common: 16, rare: 22, epic: 28, legendary: 34 };

/** Picks countries for the roulette slots: more slots for countries with more births. */
function slotPicker(countries: Country[]) {
  const cum: number[] = [];
  let total = 0;
  for (const c of countries) cum.push((total += c.births));
  return () => {
    const r = Math.random() * total; // visual randomness only
    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] > r) hi = mid;
      else lo = mid + 1;
    }
    return countries[lo];
  };
}

/**
 * Flat world-map roulette: ticks from country to country, slowing down, lands,
 * zooms in, then the flag and name drop in.
 */
export function createCountryAnimator(countries: Country[]): Animator {
  const pick = slotPicker(countries);

  return (el, result, _life, ctx) => {
    const target = result.value as Country;
    const hint = result.rarityHint ?? "common";
    const map = worldMap();

    const root = svg("svg", { viewBox: `0 0 ${MAP_W} ${MAP_H}`, class: "map" });
    const land = svg("g", { class: "land" });
    const paths = new Map<string, SVGPathElement>();
    for (const s of map.shapes) {
      const p = svg("path", { d: s.d });
      paths.set(s.key, p);
      land.append(p);
    }
    const marks = svg("g", { class: "marks" });
    root.append(land, marks);

    const ticker = h("div", "ticker", undefined, h("span", "flag"), h("span", "name"));
    const place = h(
      "div",
      "place",
      undefined,
      h("span", "flag big-flag", flagEmoji(target.iso2)),
      h("div", "", undefined, h("div", "big", target.name), h("div", "muted", formatChance(result.probability) + " of births")),
    );
    const ban = banner(hint);
    el.append(h("div", "country", undefined, root, ticker, place, ban));

    // One reusable marker for countries too small to draw at this scale.
    const dot = svg("circle", { r: 5, class: "dot", opacity: 0 });
    marks.append(dot);

    let lit: Element | null = null;
    const light = (c: Country, cls = "hl") => {
      lit?.classList.remove("hl", "target");
      dot.setAttribute("opacity", "0");
      const shape = map.shapeFor(c);
      if (shape) {
        lit = paths.get(shape.key) ?? null;
        lit?.classList.add(cls);
      } else {
        lit = null;
        const pt = map.pointFor(c);
        if (pt) {
          dot.setAttribute("cx", String(pt[0]));
          dot.setAttribute("cy", String(pt[1]));
          dot.setAttribute("opacity", "1");
        }
      }
      (ticker.firstChild as HTMLElement).textContent = flagEmoji(c.iso2);
      (ticker.lastChild as HTMLElement).textContent = c.name;
    };

    const tl = gsap.timeline({ paused: true });
    tl.set(root, { attr: { viewBox: `0 0 ${MAP_W} ${MAP_H}` } }, 0);

    // Roulette: gaps grow so the wheel visibly slows down.
    const n = SLOTS[hint];
    let t = 0.1;
    let prev: Country | null = null;
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      let c = last ? target : pick();
      while (!last && c === prev) c = pick();
      prev = c;
      const pitch = 0.8 + (0.6 * i) / n;
      tl.call(() => light(c), [], t);
      tl.call(side(ctx, () => ctx.sfx.tick(pitch)), [], t);
      if (BUILD_UP[hint] && i === Math.floor(n * 0.55)) ctx.fx.dim(tl, t, hint === "rare" ? 0.35 : 0.7);
      t += 0.05 + 0.34 * (i / n) ** 2.6;
    }
    const land_ = t;
    tl.call(() => light(target, "target"), [], land_);

    // Zoom towards the country (capital, or outline centre for places without one).
    const pt = map.pointFor(target);
    const shape = map.shapeFor(target);
    if (pt) {
      const w = Math.min(420, Math.max(110, shape ? Math.sqrt(shape.area) * 3.2 : 110));
      const hgt = (w * MAP_H) / MAP_W;
      const view = { x: 0, y: 0, w: MAP_W, h: MAP_H };
      const to = {
        x: Math.min(Math.max(pt[0] - w / 2, -w * 0.2), MAP_W - w * 0.8),
        y: Math.min(Math.max(pt[1] - hgt / 2, -hgt * 0.2), MAP_H - hgt * 0.8),
        w,
        h: hgt,
      };
      tl.to(
        view,
        {
          ...to,
          duration: 1.1,
          ease: "power2.inOut",
          onUpdate: () => root.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`),
        },
        land_ + 0.25,
      );
      tl.call(side(ctx, () => ctx.sfx.whoosh(0.9, 1600, 300)), [], land_ + 0.25);

      // Pin at the capital, sized for the zoomed-in view.
      const r = w / 90;
      const pin = svg("g", { class: "pin" });
      pin.append(
        svg("circle", { cx: pt[0], cy: pt[1], r: r * 2.6, class: "pulse" }),
        svg("circle", { cx: pt[0], cy: pt[1], r, class: "head" }),
      );
      marks.append(pin);
      tl.set(dot, { opacity: 0 }, land_ + 0.25);
      tl.fromTo(pin, { opacity: 0, y: -w / 12 }, { opacity: 1, y: 0, duration: 0.45, ease: "bounce.out" }, land_ + 1.1);
      tl.fromTo(
        pin.firstChild,
        { attr: { r: r }, opacity: 0.8 },
        { attr: { r: r * 4 }, opacity: 0, duration: 1.2, repeat: 1, ease: "power1.out" },
        land_ + 1.4,
      );
    }

    const reveal = land_ + 1.2;
    tl.to(ticker, { opacity: 0, duration: 0.2 }, reveal - 0.1);
    tl.fromTo(place, { opacity: 0, y: -36 }, { opacity: 1, y: 0, duration: 0.6, ease: "back.out(2)" }, reveal);
    if (hint !== "common") slideInBanner(tl, ban, reveal + 0.1);
    revealFx(tl, ctx, hint, place, reveal + 0.1);
    hold(tl, ctx, hint, 0.4);
    return { tl };
  };
}
