import { gsap } from "gsap";

import type { Variation, WealthClass } from "../data/types.ts";
import type { Life, StageOutcome } from "../engine/pipeline.ts";
import { formatChance, formatOneIn, rarityScore } from "../engine/rarity.ts";
import type { Tier } from "../engine/tiers.ts";
import type { Birthday, RarityHint } from "../engine/types.ts";
import { formatBirthday } from "../stages/birthday.ts";
import { WEALTH_PHRASE } from "../stages/wealth.ts";
import { buildCompanionCard, COMPANION_STAGES, companionsFor } from "./companions.ts";
import { side, type AnimContext, type StageAnimation } from "./context.ts";
import { flagEmoji, h, svg } from "./dom.ts";
import { buildUp, HINT_COLORS, revealFx } from "./drama.ts";
import { MAP_H, MAP_W, worldMap } from "./worldmap.ts";

export const TIER_HINT: Record<Tier, RarityHint> = {
  common: "common",
  uncommon: "common",
  rare: "rare",
  epic: "epic",
  legendary: "legendary",
};

/** Rarity symbol in the card's header, like a trading card's set mark. */
export const TIER_SYMBOL: Record<Tier, string> = {
  common: "●",
  uncommon: "◆",
  rare: "★",
  epic: "★★",
  legendary: "★★★",
};

/** A corner flourish (drawn for the top-left corner; CSS mirrors it for the others). */
function flourish(): SVGSVGElement {
  const root = svg("svg", { viewBox: "0 0 28 28", class: "flourish" });
  root.append(
    svg("path", { d: "M3 25 V12 C3 7 7 3 12 3 H25" }),
    svg("path", { d: "M8 25 C8 15 15 8 25 8", class: "thin" }),
    svg("path", { d: "M3 17 C6 17 8 15 8 12 C8 9 10 8 12 8", class: "thin" }),
    svg("circle", { cx: 8.5, cy: 8.5, r: 1.8 }),
  );
  return root;
}

/** The frame overlay: an inner gilt line and four corner ornaments (shown by tier in CSS). */
export function cardFrame(): HTMLElement {
  return h(
    "div",
    "card-frame",
    undefined,
    ...["tl", "tr", "bl", "br"].map((c) => h("span", `corner ${c}`, undefined, flourish())),
  );
}

export function lifeSummary(life: Life): string {
  const s = life.state;
  const noun = s.sex === "male" ? "boy" : s.sex === "female" ? "girl" : "baby";
  const who = [s.twin ? "A twin" : "A", noun].join(" ");
  const born = s.country || s.birthday ? " born" : "";
  const where = s.country ? ` in ${s.country.name}` : "";
  const when = s.birthday ? ` on ${formatBirthday(s.birthday)}` : "";
  const extra = s.variation ? `, with ${s.variation.name}` : "";
  const wealth = s.wealth ? `, ${WEALTH_PHRASE[s.wealth.id]}` : "";
  return `${who}${born}${where}${when}${wealth}${extra}.`;
}

/** Short label and value for one roll on the card. */
function cardRow(r: StageOutcome): [string, string] {
  switch (r.stageId) {
    case "sperm":
      return ["Sperm race", "Won"];
    case "country":
      return ["Country", (r.value as { name: string }).name];
    case "sex":
      return ["Sex", r.value === "male" ? "Boy" : "Girl"];
    case "variation": {
      const v = r.value as Variation | null;
      if (!v) return ["Variation", "Typical"];
      // Short form for the card: "Klinefelter (47,XXY)", "CAH".
      const short = v.id === "cah" ? "CAH (classic)" : v.id === "ais" ? "AIS (46,XY)" : v.name.replace(/ syndrome$/, "");
      return ["Variation", v.karyotype && !short.includes(v.karyotype) ? `${short} (${v.karyotype})` : short];
    }
    case "twins":
      return ["Twins", r.value ? "Twin" : "Single birth"];
    case "birthday":
      return ["Birthday", formatBirthday(r.value as Birthday)];
    case "wealth":
      return ["Wealth", (r.value as WealthClass).name];
    case "health": {
      const n = (r.value as unknown[]).length;
      return ["At birth", n === 0 ? "No conditions" : (r.short ?? r.label)];
    }
    case "colourVision":
      return ["Colour vision", r.value ? "Deficiency" : "Typical"];
    case "motherAge":
      return ["Mother's age", (r.value as { label: string }).label];
    default:
      return [r.stageId, r.label];
  }
}

/** The country's outline (neighbours faint) with a pin at the capital. */
function cardArt(life: Life, id: string): SVGSVGElement {
  const map = worldMap();
  // No country (left out in the calculator): the whole world, nothing highlighted.
  const c = life.state.country;
  const shape = c ? map.shapeFor(c) : undefined;
  const pt = c ? map.pointFor(c) : null;

  // Frame the main landmass at a 2:1 aspect; tiny places get a small window around the pin.
  let cx = pt?.[0] ?? MAP_W / 2;
  let cy = pt?.[1] ?? MAP_H / 2;
  let w = c ? 40 : MAP_W;
  if (shape) {
    const [[x0, y0], [x1, y1]] = shape.mainBounds;
    cx = (x0 + x1) / 2;
    cy = (y0 + y1) / 2;
    w = Math.max(40, Math.max(x1 - x0, (y1 - y0) * 2) * 1.5);
  }
  const hgt = w / 2;
  const root = svg("svg", { viewBox: `${cx - w / 2} ${cy - hgt / 2} ${w} ${hgt}`, class: "card-art", preserveAspectRatio: "xMidYMid slice" });

  const defs = svg("defs");
  const grad = svg("linearGradient", { id, x1: 0, y1: 0, x2: 1, y2: 1 });
  grad.append(svg("stop", { offset: "0%", class: "art-stop-a" }), svg("stop", { offset: "100%", class: "art-stop-b" }));
  defs.append(grad);
  root.append(defs);

  const neighbours = svg("g", { class: "art-land" });
  for (const s of map.shapes) {
    if (shape && s.key === shape.key) continue;
    neighbours.append(svg("path", { d: s.d }));
  }
  root.append(neighbours);
  if (shape) root.append(svg("path", { d: shape.d, class: "art-country", fill: `url(#${id})` }));
  if (pt) {
    const r = w / 70;
    root.append(svg("circle", { cx: pt[0], cy: pt[1], r: r * 2.4, class: "art-pin-ring" }), svg("circle", { cx: pt[0], cy: pt[1], r, class: "art-pin" }));
  }
  return root;
}

export interface LifeCard {
  /** Outer wrapper: the fly-in moves this. */
  el: HTMLElement;
  tilt: HTMLElement;
  /** Holds both faces; the flip rotates this. */
  inner: HTMLElement;
  front: HTMLElement;
  scoreEl: HTMLElement;
  glow: HTMLElement;
}

export interface CardOptions {
  /** Set when the sperm race was won in Impossible mode: the winning time in seconds. */
  racedTime?: number;
  /** Shown after "No." in the header instead of the seed. */
  cardNo?: string;
  /** A small line under the rows, e.g. "2 not included" (calculator). */
  note?: string;
  /** Deal the companion cards beside the life card (the player can turn them off). */
  extraCards?: boolean;
}

export function buildLifeCard(life: Life, tier: Tier | null, opts: CardOptions = {}): LifeCard {
  const t = tier ?? "common";
  const score = rarityScore(life.log10Odds);
  const country = life.state.country;

  const header = h(
    "div",
    "card-header",
    undefined,
    h("span", "card-tier", undefined, h("span", "card-sym", TIER_SYMBOL[t]), document.createTextNode(t)),
    h("span", "card-no", `No. ${opts.cardNo ?? life.seed}`),
  );
  const art = h("div", "card-art-wrap", undefined, cardArt(life, `art-${life.seed}`));
  if (country) art.append(h("span", "card-flag", flagEmoji(country.iso2)));
  if (life.state.twin) art.append(h("span", "card-x2", "×2"));
  if (opts.racedTime != null) art.append(h("span", "card-raced", "Impossible"));

  const sub: string[] = [];
  if (life.state.sex) sub.push(life.state.sex === "male" ? "Boy" : "Girl");
  const year = life.state.birthYear;
  if (life.state.birthday) sub.push(`born ${formatBirthday(life.state.birthday)}${year !== undefined ? ` ${year}` : ""}`);
  else if (year !== undefined) sub.push(`born ${year}`);
  if (life.state.twin) sub.push("twin");
  const title = h(
    "div",
    "card-title",
    undefined,
    h("div", "card-name", country?.name ?? "Somewhere on Earth"),
    h("div", "card-sub", sub.join(" · ") || "\u00a0"),
  );

  const rows = h(
    "ul",
    "card-rows",
    undefined,
    // Health and other companion-card results live on their own cards.
    ...life.results.filter((r) => r.kind === "neutral" && !COMPANION_STAGES.has(r.stageId)).map((r) => {
      const [k, v0] = cardRow(r);
      const raced = r.stageId === "sperm" && opts.racedTime != null;
      const v = raced ? `Swam it · ${opts.racedTime!.toFixed(1)} s` : v0;
      const hint = raced ? "legendary" : r.stageId === "sperm" ? "common" : (r.rarityHint ?? "common");
      const li = h("li", `hint-${hint}`, undefined, h("span", "k", k), h("span", "v", v), h("span", "p", formatChance(r.probability)));
      li.title = `${k}: ${v}`;
      return li;
    }),
  );

  if (opts.note) rows.append(h("li", "card-skipped", opts.note));
  /*
   * The card keeps a fixed, card-shaped height, and the rows are the part that
   * gives way when there is too much. Rather than clip the last one in half,
   * a crowded card (Hyper rolls eight) tightens its row spacing to fit.
   */
  if (rows.children.length >= 8) rows.classList.add("is-dense");

  const scoreEl = h("span", "", score.toFixed(1));
  const footer = h(
    "div",
    "card-footer",
    undefined,
    h("div", "", undefined, h("div", "card-odds", formatOneIn(life.log10Odds)), h("div", "card-label", "chance of this life")),
    h("div", "card-score", undefined, h("div", "card-label", "Rarity"), scoreEl),
  );

  const front = h(
    "div",
    "card-face card-front",
    undefined,
    header,
    art,
    title,
    rows,
    footer,
    h("div", "grain"),
    cardFrame(),
    h("div", "foil"),
    h("div", "sparkle"),
    h("div", "glare"),
  );
  const back = h(
    "div",
    "card-face card-back",
    undefined,
    h("div", "back-rings"),
    h("div", "grain"),
    h("div", "back-logo", undefined, h("div", "back-title", "SPAWN POINT"), h("div", "back-sub", "a new life")),
  );
  const inner = h("div", "card-inner", undefined, front, back);
  const glow = h("div", "card-glow");
  const tilt = h("div", "card-tilt", undefined, glow, inner);
  const el = h("div", `life-card tier-${t}`, undefined, tilt);
  return { el, tilt, inner, front, scoreEl, glow };
}

export interface Hand {
  el: HTMLElement;
  /** Dealt in quietly after the life card: the companion column, if there is one. */
  extras: HTMLElement[];
  tabs: HTMLElement | null;
}

/**
 * The life card, with one companion card beside it.
 *
 * The page is capped at 46rem, which is two cards wide and no more, so the life
 * card holds the left and the companions share the right: every card stays full
 * size and legible, and the tabs swap which one is over there. On a phone the
 * two columns stack. Companions that are not in front stay in the DOM, stacked
 * in the same grid cell, so the column never changes height as you switch.
 */
export function buildHand(main: LifeCard, extras: { name: string; card: LifeCard }[], reduced: boolean): Hand {
  const mainCol = h("div", "hand-main", undefined, main.el);
  const el = h("div", extras.length ? "hand has-more" : "hand", undefined);

  if (!extras.length) {
    el.append(h("div", "hand-cards", undefined, mainCol));
    return { el, extras: [], tabs: null };
  }

  const slots = extras.map(({ card }) => h("div", "hand-slot", undefined, card.el));
  const side = h("div", "hand-side", undefined, ...slots);
  el.append(h("div", "hand-cards", undefined, mainCol, side));

  const tabs = h("div", "hand-tabs", undefined);
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "Cards beside this life");
  const tabButtons: HTMLButtonElement[] = [];
  const select = (front: number) => {
    slots.forEach((slot, i) => {
      slot.classList.toggle("is-shown", i === front);
      slot.setAttribute("aria-hidden", String(i !== front));
    });
    tabButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === front)));
  };
  extras.forEach(({ name }, i) => {
    const b = h("button", "hand-tab", name) as HTMLButtonElement;
    b.type = "button";
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      select(i);
    });
    tabButtons.push(b);
    tabs.append(b);
  });
  el.append(tabs);
  select(0);
  for (const { card } of extras) attachTilt(card, reduced);
  return { el, extras: [side], tabs };
}

/**
 * Tilts the card towards the pointer (or with the phone on mobile) and moves the
 * foil and glare with it. Off with reduced motion.
 */
export function attachTilt(card: LifeCard, reduced: boolean) {
  if (reduced) return;
  const { tilt, front } = card;
  const rx = gsap.quickTo(tilt, "rotationX", { duration: 0.5, ease: "power3" });
  const ry = gsap.quickTo(tilt, "rotationY", { duration: 0.5, ease: "power3" });
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const set = (px: number, py: number) => {
    rx((0.5 - py) * 16);
    ry((px - 0.5) * 20);
    front.style.setProperty("--mx", (px * 100).toFixed(1));
    front.style.setProperty("--my", (py * 100).toFixed(1));
  };

  tilt.addEventListener("pointermove", (e) => {
    const r = tilt.getBoundingClientRect();
    set(clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height));
  });
  tilt.addEventListener("pointerleave", () => set(0.5, 0.5));

  // Phones: tilt with the device. iOS needs permission, asked on the first tap.
  const onOrient = (e: DeviceOrientationEvent) => {
    if (!tilt.isConnected) return window.removeEventListener("deviceorientation", onOrient);
    if (e.gamma == null || e.beta == null) return;
    set(clamp(0.5 + e.gamma / 40), clamp(0.5 + (e.beta - 45) / 40));
  };
  const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  if (!DOE || !matchMedia("(pointer: coarse)").matches) return;
  if (typeof DOE.requestPermission === "function") {
    tilt.addEventListener(
      "click",
      () => {
        DOE.requestPermission!()
          .then((state) => state === "granted" && window.addEventListener("deviceorientation", onOrient))
          .catch(() => {});
      },
      { once: true },
    );
  } else {
    window.addEventListener("deviceorientation", onOrient);
  }
}

/**
 * The card flies in face-down, hovers while the build-up plays, flips, then the
 * tier glow lights up and the rarity score counts up.
 */
export function animateLifeCard(
  el: HTMLElement,
  life: Life,
  tier: Tier | null,
  ctx: AnimContext,
  opts: CardOptions = {},
): StageAnimation {
  const card = buildLifeCard(life, tier, opts);
  const extras = companionsFor(life, { extraCards: opts.extraCards }).map(({ spec, results }) => ({
    name: spec.tab ?? spec.name,
    card: buildCompanionCard(spec, results, life),
  }));
  const hand = buildHand(card, extras, ctx.reducedMotion);
  el.append(hand.el);
  attachTilt(card, ctx.reducedMotion);
  const hint = tier ? TIER_HINT[tier] : "common";
  const score = rarityScore(life.log10Odds);

  const tl = gsap.timeline({ paused: true });
  tl.set(card.inner, { rotationY: 180 }, 0);
  tl.set(card.glow, { opacity: 0 }, 0);
  if (hand.extras.length) tl.set([...hand.extras, hand.tabs], { opacity: 0 }, 0);
  tl.call(() => (card.scoreEl.textContent = "0.0"), [], 0);
  tl.call(side(ctx, () => ctx.sfx.whoosh(0.7, 400, 1800)), [], 0);
  tl.fromTo(
    card.el,
    { y: 320, rotation: -14, scale: 0.7, opacity: 0 },
    { y: 0, rotation: 0, scale: 1, opacity: 1, duration: 0.8, ease: "power3.out" },
    0,
  );
  const hover = tl.duration();
  buildUp(tl, ctx, hint, hover);
  // A gentle bob while waiting (more for rarer cards, since the build-up is longer).
  tl.to(card.el, { y: -8, duration: 0.35, yoyo: true, repeat: 1, ease: "sine.inOut" }, hover);

  const flip = tl.duration();
  tl.call(side(ctx, () => ctx.sfx.whoosh(0.4, 800, 2600)), [], flip);
  tl.to(card.inner, { rotationY: 0, duration: 0.7, ease: "back.out(1.4)" }, flip);
  const reveal = flip + 0.35;
  tl.fromTo(card.glow, { opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1, duration: 0.6, ease: "power2.out" }, reveal);
  revealFx(tl, ctx, hint, card.el, reveal);
  if (tier === "legendary") tl.call(side(ctx, () => ctx.fx.shower({ colors: HINT_COLORS.legendary })), [], reveal + 0.2);
  if (tier === "epic" || tier === "legendary") {
    tl.fromTo(card.front, { "--sheen": "-60%" }, { "--sheen": "160%", duration: 1.1, ease: "power2.inOut" }, reveal + 0.2);
  }

  // Score counts up on the card.
  const counter = { v: 0 };
  let lastWhole = 0;
  tl.fromTo(
    counter,
    { v: 0 },
    {
      v: score,
      duration: 1.2,
      ease: "power2.out",
      immediateRender: false,
      onUpdate: () => {
        card.scoreEl.textContent = counter.v.toFixed(1);
        const whole = Math.floor(counter.v);
        if (whole !== lastWhole && !ctx.skipping) ctx.sfx.tick(0.6 + whole / 40);
        lastWhole = whole;
      },
    },
    reveal + 0.1,
  );
  tl.call(() => (card.scoreEl.textContent = score.toFixed(1)), [], ">");
  if (hint !== "common") ctx.fx.undim(tl, ">");
  // Companion cards are dealt in quietly behind the life card: no sound, no effects.
  if (hand.extras.length) {
    tl.fromTo(
      hand.extras,
      { y: 200, rotation: 8, opacity: 0 },
      { y: 0, rotation: 0, opacity: 1, duration: 0.6, ease: "power3.out", stagger: 0.15 },
      ">+0.1",
    );
    tl.to(hand.tabs, { opacity: 1, duration: 0.3 }, ">-0.2");
  }
  tl.to({}, { duration: 0.4 });
  return { tl };
}
