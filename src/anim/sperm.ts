import { gsap } from "gsap";

import { formatProbability } from "../engine/rarity.ts";
import { side, type Animator } from "./context.ts";
import { h } from "./dom.ts";

interface Swimmer {
  y: number;
  x0: number;
  speed: number;
  phase: number;
  /** Progress (0..1) at which this swimmer runs out of steam and drops away. */
  drop: number;
}

const HEIGHT = 330;
const HUD = 70; // px reserved at the top for the counter and track
const MID = HUD + (HEIGHT - HUD) / 2;
const TRACK = 2600; // world length in px
const YOU = "#fbbf24";
const START_COUNT = 250_000_000;

/**
 * Canvas swarm heading for an egg. "You" is highlighted and the camera follows it;
 * the rest drop away, then a flash and the egg glows. Skip jumps to the flash.
 */
export const animateSperm: Animator = (el, result, _life, ctx) => {
  const canvas = h("canvas", "sperm-canvas");
  const caption = h(
    "div",
    "sperm-caption",
    undefined,
    h("div", "big", result.label),
    h("div", "muted", `${formatProbability(result.probability)} · counted even when you skip`),
  );
  // Heads-up display: what is happening, how many are left, how far to the egg.
  const intro = h(
    "div",
    "sperm-intro",
    undefined,
    h("div", "big", "250 million start."),
    h("div", "big", "Only one reaches the egg."),
  );
  const count = h("strong", "", START_COUNT.toLocaleString("en"));
  const counter = h("div", "sperm-counter", "Still swimming: ", count);
  const youDot = h("div", "sperm-track-you", "you");
  const track = h("div", "sperm-track", undefined, h("div", "sperm-track-line"), youDot, h("div", "sperm-track-egg", "egg"));
  const hud = h("div", "sperm-hud", undefined, counter, track);
  el.append(h("div", "sperm", undefined, canvas, hud, intro, caption));

  const width = Math.max(320, el.clientWidth);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * dpr;
  canvas.height = HEIGHT * dpr;
  canvas.style.height = `${HEIGHT}px`;
  const g = canvas.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const ink = getComputedStyle(el).color;

  const n = ctx.reducedMotion ? 90 : 240;
  const swarm: Swimmer[] = Array.from({ length: n }, () => ({
    y: HUD + 10 + Math.random() * (HEIGHT - HUD - 20),
    x0: -Math.random() * 700,
    speed: 0.7 + Math.random() * 0.35,
    phase: Math.random() * Math.PI * 2,
    drop: 0.2 + Math.random() * 0.65,
  }));
  const eggX = TRACK + 180;
  const eggR = 85;
  const youStart = -320;
  const youX = (p: number) => youStart + p * (eggX - eggR - 18 - youStart);
  const otherX = (s: Swimmer, p: number) => s.x0 + s.speed * (Math.min(p, s.drop) + Math.max(0, p - s.drop) * 0.2) * TRACK;

  const st = { p: 0, flash: 0, glow: 0, inside: 0 };

  /** Swimmers left: drops off steeply, reaching exactly 1 at the egg. */
  const remaining = (p: number) => (p >= 1 ? 1 : Math.max(2, Math.round(START_COUNT * (1 - p) ** 3)));
  function hudUpdate() {
    count.textContent = remaining(st.p).toLocaleString("en");
    youDot.style.left = `calc(${st.p} * (100% - 2.6rem))`;
  }

  function swimmer(x: number, y: number, t: number, phase: number, size: number) {
    // Head
    g.beginPath();
    g.ellipse(x, y, 5 * size, 3.4 * size, 0, 0, Math.PI * 2);
    g.fill();
    // Wiggling tail
    g.beginPath();
    g.moveTo(x - 4 * size, y);
    for (let i = 1; i <= 10; i++) {
      const tx = x - 4 * size - i * 3 * size;
      const ty = y + Math.sin(t * 14 + phase - i * 0.7) * i * 0.45 * size;
      g.lineTo(tx, ty);
    }
    g.stroke();
  }

  function render() {
    const t = performance.now() / 1000;
    const yx = youX(st.p);
    const cam = Math.min(Math.max(yx - width * 0.35, youStart - 100), eggX + eggR + 60 - width);
    g.clearRect(0, 0, width, HEIGHT);

    // Egg
    const ex = eggX - cam;
    if (ex - eggR < width + 40) {
      if (st.glow > 0) {
        // Fades out before the canvas edge so the glow never shows a hard border.
        const grad = g.createRadialGradient(ex, MID, eggR * 0.8, ex, MID, eggR * 1.5);
        grad.addColorStop(0, `rgba(251, 191, 36, ${0.6 * st.glow})`);
        grad.addColorStop(1, "rgba(251, 191, 36, 0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, width, HEIGHT);
      }
      g.globalAlpha = 1;
      g.fillStyle = "#fde7c8";
      g.beginPath();
      g.arc(ex, MID, eggR, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(251, 191, 36, 0.8)";
      g.lineWidth = 3;
      g.stroke();
    }

    // The swarm
    g.fillStyle = ink;
    g.strokeStyle = ink;
    g.lineWidth = 1.2;
    for (const s of swarm) {
      const x = otherX(s, st.p) - cam;
      if (x < -40 || x > width + 40) continue;
      const fade = st.p < s.drop ? 0.6 : Math.max(0, 0.6 - (st.p - s.drop) * 2.5);
      if (fade <= 0) continue;
      g.globalAlpha = fade;
      swimmer(x, s.y, t * s.speed, s.phase, 0.8);
    }

    // You
    // At the finish "you" swims into the egg and fades into it.
    g.globalAlpha = 1 - st.inside * 0.6;
    const x = yx - cam + st.inside * eggR * 0.55;
    const y = MID + Math.sin(st.p * 9) * 18 * (1 - st.p);
    g.shadowColor = YOU;
    g.shadowBlur = 14;
    g.fillStyle = YOU;
    g.strokeStyle = YOU;
    g.lineWidth = 2;
    swimmer(x, y, t * 1.2, 0, 1.4);
    g.shadowBlur = 0;
    // Ring + label so "you" stands out in the crowd.
    g.globalAlpha = 0.9 * (1 - st.inside);
    g.beginPath();
    g.arc(x - 6, y, 26, 0, Math.PI * 2);
    g.stroke();
    g.font = "700 13px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillText("YOU", x - 6, y - 34);
    g.globalAlpha = 1;
    hudUpdate();

    if (st.flash > 0) {
      g.fillStyle = `rgba(255, 255, 255, ${st.flash})`;
      g.fillRect(0, 0, width, HEIGHT);
    }
  }

  const tl = gsap.timeline({ paused: true });
  tl.call(render, [], 0);
  const go = 1.4; // after the intro title
  tl.fromTo(intro, { opacity: 0, scale: 0.95 }, { opacity: 1, scale: 1, duration: 0.35, ease: "power2.out" }, 0.05);
  tl.to(intro, { opacity: 0, duration: 0.3 }, go - 0.2);
  tl.fromTo(hud, { opacity: 0 }, { opacity: 1, duration: 0.3 }, go - 0.2);
  tl.call(side(ctx, () => ctx.sfx.whoosh(2.6, 200, 1400)), [], go);
  tl.to(st, { p: 1, duration: 3.6, ease: "power1.inOut", onUpdate: render }, go);
  tl.addLabel("flash");
  tl.call(
    side(ctx, () => {
      ctx.sfx.thud();
      ctx.sfx.reveal("rare");
    }),
    [],
    "flash",
  );
  tl.set(st, { p: 1 }, "flash");
  tl.set(intro, { opacity: 0 }, "flash");
  tl.to(hud, { opacity: 0, duration: 0.3 }, "flash+=0.2");
  // immediateRender: false, or the flash's start value would cover the whole race.
  tl.fromTo(st, { flash: ctx.reducedMotion ? 0.35 : 1 }, { flash: 0, duration: 0.7, ease: "power2.out", onUpdate: render, immediateRender: false }, "flash");
  tl.fromTo(st, { glow: 0 }, { glow: 1, duration: 1, ease: "power1.out", onUpdate: render, immediateRender: false }, "flash");
  tl.fromTo(st, { inside: 0 }, { inside: 1, duration: 0.8, ease: "power2.out", onUpdate: render, immediateRender: false }, "flash");
  tl.fromTo(caption, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out" }, "flash+=0.35");
  tl.to({}, { duration: 1.3 });

  return { tl, skipTo: "flash" };
};
