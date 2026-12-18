import { gsap } from "gsap";

import type { HealthConditionId, HealthFile } from "../data/types.ts";
import { oneIn, scopeText } from "../stages/health.ts";
import type { Animator } from "./context.ts";
import { h } from "./dom.ts";

/**
 * Conditions at birth. Deliberately calm: no sound, no particles, no banner, no
 * rarity colours. A short quiet line when there's nothing to show; otherwise each
 * condition fades in on a muted card with its rate and one plain sentence.
 */
export function createHealthAnimator(file: HealthFile): Animator {
  return (el, result, life) => {
    const ids = result.value as HealthConditionId[];
    const tl = gsap.timeline({ paused: true });

    if (ids.length === 0) {
      const line = h("div", "health-quiet", result.label);
      el.append(h("div", "health", undefined, line));
      tl.fromTo(line, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "sine.out" });
      tl.to({}, { duration: 0.6 });
      return { tl };
    }

    const found = file.conditions.filter((c) => ids.includes(c.id));
    const items = found.map((c) => {
      const { rate, where } = scopeText(c, life.state);
      // The first sentence of the info is enough here; the list below has the rest.
      const lead = c.info.split(". ")[0].replace(/\.$/, "") + ".";
      return h(
        "div",
        "health-item",
        undefined,
        h("div", "health-name", c.name),
        h("div", "health-rate", `About ${oneIn(rate)} babies ${where}`),
        h("p", "health-lead", lead),
      );
    });
    const head = h("div", "health-head", "Present at birth");
    el.append(h("div", "health card-calm", undefined, head, ...items));

    tl.fromTo(head, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: "sine.out" });
    items.forEach((it, i) => {
      tl.fromTo(it, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.8, ease: "sine.out" }, 0.4 + i * 0.6);
    });
    // Time to read: about 2.5 s per condition.
    tl.to({}, { duration: 1.5 + 2.5 * items.length });
    return { tl };
  };
}

/** Machado, Oliveira & Fernandes (2009), deuteranopia (severity 1.0), applied in linear RGB. */
const DEUTAN = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881],
];
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** How a colour looks with deuteranopia (approximately). */
export function simulateDeutan(hex: string): string {
  const rgb = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const out = DEUTAN.map((row) => row.reduce((s, m, i) => s + m * rgb[i], 0));
  return `#${out.map((v) => Math.round(Math.min(1, Math.max(0, toSrgb(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Colour vision: nothing when typical. Otherwise the same swatches twice, the second
 * as simulated for deuteranopia (the strongest common form; many people have milder ones).
 */
export const animateColourVision: Animator = (el, result) => {
  if (!result.value) return null;
  const tl = gsap.timeline({ paused: true });
  const colours = ["#d33a2c", "#e98b2a", "#3f9b3a", "#2f6fc0"];
  const row = (cs: string[]) =>
    h(
      "div",
      "cv-row",
      undefined,
      ...cs.map((c) => {
        const s = h("span", "cv-swatch");
        s.style.background = c;
        return s;
      }),
    );
  const a = row(colours);
  const b = row(colours.map(simulateDeutan));
  const label = h(
    "div",
    "",
    undefined,
    h("div", "health-name", result.label),
    h("div", "health-rate", "Top: these colours. Below: roughly how they look with the strongest red–green form."),
  );
  el.append(h("div", "health card-calm", undefined, h("div", "cv", undefined, a, b), label));
  tl.fromTo(a, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: "sine.out" });
  tl.fromTo(b, { opacity: 0 }, { opacity: 1, duration: 1.2, ease: "sine.inOut" }, 0.9);
  tl.fromTo(label, { opacity: 0 }, { opacity: 1, duration: 0.6 }, 1.4);
  tl.to({}, { duration: 3 });
  return { tl };
};
