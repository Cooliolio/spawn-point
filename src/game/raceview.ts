/**
 * Impossible mode on screen: draws the race from race.ts on a canvas and feeds it
 * input. Mouse: steer by hovering, hold the button to sprint. Touch: drag to steer,
 * hold the Sprint button. Keys: ↑/↓ (or W/S) to steer, Space or Shift to sprint.
 */
import type { Sfx } from "../audio/sfx.ts";
import { h } from "../anim/dom.ts";
import {
  acidY,
  createCourse,
  FORK,
  initRace,
  RACE,
  RESULT_TEXT,
  SECTIONS,
  stepRace,
  tunnel,
  type Course,
  type RaceInput,
  type RaceResult,
  type RaceState,
} from "./race.ts";

export interface RaceOutcome {
  result: RaceResult;
  /** Seconds from the start signal. */
  time: number;
}

const HUD = 46;
const STEP = 1 / 120;
const YOU = "#fbbf24";
const LEADER = "#f87171";
const FLESH = "#3b1622";
const FLESH_EDGE = "#7a2f45";

interface Extra {
  x: number;
  y: number;
  speed: number;
  phase: number;
  /** Race time at which this one gives up and drifts. */
  tires: number;
}

/** Visible outer walls at x (the tubes after the fork share the outer bounds). */
function outer(x: number): { top: number; bottom: number } {
  return x >= FORK.x ? { top: 20, bottom: 280 } : tunnel(x);
}

export class RaceGame {
  readonly done: Promise<RaceOutcome>;
  private resolve!: (o: RaceOutcome) => void;

  private course: Course;
  private s: RaceState;
  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private overlay: HTMLElement;
  private sprintBtn: HTMLButtonElement;
  private root: HTMLElement;

  private phase: "ready" | "countdown" | "racing" | "over" = "ready";
  private countdown = 0;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private W = 0;
  private H = 0;
  private scale = 1;
  private shake = 0;
  private banner: { text: string; tip: string; t: number } | null = null;
  private extras: Extra[] = [];
  private wasBoosting = false;

  // Input
  private pointerY: number | null = null;
  private mouseDown = false;
  private sprintHeld = false;
  private keys = new Set<string>();

  constructor(
    el: HTMLElement,
    seed: string,
    private sfx: Sfx,
    private reducedMotion: boolean,
    private attempt: number,
  ) {
    this.done = new Promise((r) => (this.resolve = r));
    this.course = createCourse(seed);
    this.s = initRace(this.course);
    for (let i = 0; i < 46; i++) {
      this.extras.push({
        x: -40 - Math.random() * 260,
        y: 30 + Math.random() * 240,
        speed: 170 + Math.random() * 90,
        phase: Math.random() * 10,
        tires: 3 + Math.random() * 22,
      });
    }

    this.canvas = h("canvas", "race-canvas") as HTMLCanvasElement;
    this.g = this.canvas.getContext("2d")!;
    this.sprintBtn = h("button", "race-sprint", "Sprint") as HTMLButtonElement;
    this.sprintBtn.type = "button";
    this.overlay = h("div", "race-overlay");
    this.root = h("div", "race", undefined, this.canvas, this.sprintBtn, this.overlay);
    el.append(this.root);
    this.showReady();

    this.canvas.addEventListener("pointermove", this.onPointer);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    this.sprintBtn.addEventListener("pointerdown", this.onSprintDown);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    window.addEventListener("resize", this.resize);
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Ends the race as a loss (Esc, or the app cancelling). */
  giveUp(): void {
    if (this.phase === "over") return;
    this.s.result = "gave-up";
    this.end();
  }

  /** Removes the race. If it was still running, it resolves as given up, silently. */
  destroy(): void {
    if (this.phase !== "over") {
      this.phase = "over";
      this.resolve({ result: "gave-up", time: this.s.t });
    }
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener("pointermove", this.onPointer);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("resize", this.resize);
    this.root.remove();
  }

  // ---- Screens -------------------------------------------------------------

  private showReady() {
    const start = h("button", "primary", "Start the race") as HTMLButtonElement;
    start.type = "button";
    start.addEventListener("click", (e) => {
      e.stopPropagation();
      this.begin();
    });
    const touch = matchMedia("(pointer: coarse)").matches;
    this.overlay.replaceChildren(
      h(
        "div",
        "race-card",
        undefined,
        h("div", "race-kicker", this.attempt > 1 ? `Impossible mode · attempt ${this.attempt}` : "Impossible mode"),
        h("div", "big", "Swim for your life"),
        h("p", "", "250 million start. Beat the leader to the egg, or this life is never born."),
        h(
          "ul",
          "race-help",
          undefined,
          h("li", "", touch ? "Drag to steer" : "Steer with the mouse or ↑ ↓"),
          h("li", "", touch ? "Hold Sprint to go faster" : "Hold the mouse button or Space to sprint"),
          h("li", "", "Sprinting uses stamina. It refills when you coast."),
        ),
        start,
        h("div", "muted small", "Esc gives up"),
      ),
    );
    start.focus({ preventScroll: true });
  }

  private begin() {
    if (this.phase !== "ready") return;
    this.sfx.unlock();
    this.overlay.replaceChildren();
    this.phase = "countdown";
    this.countdown = 3;
    this.sfx.tick(1);
  }

  private end() {
    if (this.phase === "over") return;
    this.phase = "over";
    const s = this.s;
    const won = s.result === "won";
    if (won) this.sfx.reveal("legendary");
    else this.sfx.thud();
    const text = won ? "You made it!" : RESULT_TEXT[s.result as Exclude<RaceResult, "won">];
    this.overlay.replaceChildren(
      h("div", `race-end ${won ? "won" : "lost"}`, undefined, h("div", "big", text), h("div", "muted", `${s.t.toFixed(1)} s`)),
    );
    const outcome = { result: s.result!, time: s.t };
    setTimeout(() => this.resolve(outcome), won ? 1600 : 1300);
  }

  // ---- Input ---------------------------------------------------------------

  private toWorldY(clientY: number): number {
    const r = this.canvas.getBoundingClientRect();
    return (clientY - r.top - HUD) / this.scale;
  }

  private onPointer = (e: PointerEvent) => {
    if (e.pointerType === "touch" && !(e.buttons & 1)) return;
    this.pointerY = this.toWorldY(e.clientY);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.pointerY = this.toWorldY(e.clientY);
    if (e.pointerType === "touch") {
      this.canvas.setPointerCapture(e.pointerId);
      if (this.phase === "ready") this.begin();
    } else {
      this.mouseDown = true;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerType !== "touch") this.mouseDown = false;
    if (e.target === this.sprintBtn || this.sprintHeld) this.sprintHeld = false;
  };

  private onSprintDown = (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    this.sprintHeld = true;
    if (this.phase === "ready") this.begin();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key;
    if (k === "Escape") {
      e.preventDefault();
      this.giveUp();
      return;
    }
    if (["ArrowUp", "ArrowDown", "w", "s", "W", "S", " ", "Shift"].includes(k)) {
      e.preventDefault();
      if (k === " " && this.phase === "ready") {
        this.begin();
        return;
      }
      this.keys.add(k.toLowerCase());
      if (k !== " " && k !== "Shift") this.pointerY = null;
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private onBlur = () => {
    this.keys.clear();
    this.mouseDown = false;
    this.sprintHeld = false;
  };

  private input(): RaceInput {
    const up = this.keys.has("arrowup") || this.keys.has("w");
    const down = this.keys.has("arrowdown") || this.keys.has("s");
    return {
      targetY: this.pointerY,
      dy: up === down ? 0 : up ? -1 : 1,
      boost: this.mouseDown || this.sprintHeld || this.keys.has(" ") || this.keys.has("shift"),
    };
  }

  // ---- Loop ----------------------------------------------------------------

  private resize = () => {
    const w = Math.max(280, this.root.clientWidth || 600);
    // Narrow screens zoom out, so you can still see what's coming.
    this.scale = Math.min(1.1, Math.max(0.6, w / 700));
    this.W = w;
    this.H = HUD + RACE.height * this.scale;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.W * dpr);
    this.canvas.height = Math.round(this.H * dpr);
    this.canvas.style.height = `${this.H}px`;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  };

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    // Long gaps (tab hidden) don't count: the race just waits.
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
    this.last = now;

    if (this.phase === "countdown") {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown);
      if (after !== before && after > 0) this.sfx.tick(1);
      if (this.countdown <= 0) {
        this.phase = "racing";
        this.sfx.tick(1.6);
        this.showBanner(0);
      }
    } else if (this.phase === "racing") {
      this.acc += dt;
      const input = this.input();
      while (this.acc >= STEP && this.phase === "racing") {
        this.acc -= STEP;
        stepRace(this.course, this.s, input, STEP);
        for (const ev of this.s.events) this.onEvent(ev);
        if (this.s.result) this.end();
      }
      if (this.s.boosting && !this.wasBoosting) this.sfx.whoosh(0.35, 500, 1600);
      this.wasBoosting = this.s.boosting;
    }

    if (this.phase === "racing" || this.phase === "countdown") {
      for (const e of this.extras) {
        if (this.phase !== "racing") break;
        const tired = this.s.t > e.tires;
        e.x += (tired ? e.speed * 0.25 : e.speed) * dt;
        e.y += Math.sin(this.s.t * 2 + e.phase) * 12 * dt;
      }
    }
    if (this.banner) this.banner.t += dt;
    this.shake = Math.max(0, this.shake - dt * 3);
    this.draw();
  };

  private onEvent(ev: RaceState["events"][number]) {
    if (ev === "bump") {
      this.sfx.thud();
      if (!this.reducedMotion) this.shake = 1;
    } else if (ev === "section") {
      this.sfx.tick(1.3);
      this.showBanner(SECTIONS.findIndex((x) => x.id === this.s.section));
    }
  }

  private showBanner(i: number) {
    const sec = SECTIONS[i];
    this.banner = { text: sec.name, tip: sec.tip, t: 0 };
  }

  // ---- Drawing -------------------------------------------------------------

  private draw() {
    const { g, W, H, scale } = this;
    const s = this.s;
    const viewW = W / scale;
    const camX = s.x - viewW * 0.22;
    const sx = (wx: number) => (wx - camX) * scale;
    const sy = (wy: number) => HUD + wy * scale;

    g.save();
    g.clearRect(0, 0, W, H);
    if (this.shake > 0) g.translate((Math.random() - 0.5) * 8 * this.shake, (Math.random() - 0.5) * 6 * this.shake);

    // Fluid
    g.fillStyle = "#170a10";
    g.fillRect(0, HUD, W, H - HUD);

    // Drifting specks for a sense of speed
    g.fillStyle = "rgba(255, 200, 210, 0.08)";
    for (let i = 0; i < 40; i++) {
      const wx = Math.floor(camX / 90) * 90 + i * 90 + ((i * 37) % 50);
      const wy = (i * 71) % 300;
      g.fillRect(sx(wx), sy(wy), 2, 2);
    }

    // The warm glow in the right tube: "follow the warmth".
    const glowStart = FORK.x - 900;
    if (camX + viewW > glowStart) {
      const k = Math.min(1, Math.max(0, (s.x - glowStart) / 900));
      const ey = this.course.eggTop ? 75 : 225;
      const grad = g.createRadialGradient(sx(RACE.length), sy(ey), 10, sx(RACE.length), sy(ey), 1100 * scale);
      grad.addColorStop(0, `rgba(251, 146, 60, ${0.3 * k + 0.08})`);
      grad.addColorStop(1, "rgba(251, 146, 60, 0)");
      g.fillStyle = grad;
      // Before the fork the warmth leaks out of the right tube; past it, only that tube glows.
      const forkX = Math.max(0, Math.min(W, sx(FORK.x)));
      g.fillRect(0, HUD, forkX, H - HUD);
      const [a, b] = this.course.eggTop ? [0, FORK.dividerTop] : [FORK.dividerBottom, RACE.height];
      g.fillRect(forkX, sy(a), W - forkX, (b - a) * scale);
    }

    // Acid clouds
    for (const c of this.course.acid) {
      const x = sx(c.x);
      if (x < -c.r * scale * 2 || x > W + c.r * scale * 2) continue;
      const y = sy(acidY(c, s.t));
      const r = c.r * scale;
      const grad = g.createRadialGradient(x, y, r * 0.2, x, y, r * 1.15);
      grad.addColorStop(0, "rgba(163, 230, 53, 0.45)");
      grad.addColorStop(0.75, "rgba(132, 204, 22, 0.22)");
      grad.addColorStop(1, "rgba(132, 204, 22, 0)");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r * 1.15, 0, Math.PI * 2);
      g.fill();
    }

    // Tunnel walls (drawn after the glow so the walls stay dark)
    const step = 6;
    g.fillStyle = FLESH;
    g.strokeStyle = FLESH_EDGE;
    g.lineWidth = 2;
    for (const side of ["top", "bottom"] as const) {
      g.beginPath();
      const edge = side === "top" ? HUD : H;
      g.moveTo(0, edge);
      for (let px = 0; px <= W + step; px += step) {
        const wx = camX + px / scale;
        const b = outer(wx)[side];
        const wobble = Math.sin(wx * 0.02) * 3 + Math.sin(wx * 0.007) * 3;
        g.lineTo(px, sy(side === "top" ? b - Math.abs(wobble) : b + Math.abs(wobble)));
      }
      g.lineTo(W, edge);
      g.closePath();
      g.fill();
      g.stroke();
    }

    // Mucus walls
    for (const w of this.course.walls) {
      const x = sx(w.x);
      const ww = RACE.wallWidth * scale;
      if (x < -ww || x > W + ww) continue;
      const { top, bottom } = tunnel(w.x);
      g.fillStyle = "rgba(253, 230, 138, 0.75)";
      g.strokeStyle = "rgba(254, 243, 199, 0.9)";
      g.lineWidth = 1.5;
      // Each piece runs a little into the tunnel wall so it looks rooted there.
      for (const [a, b] of [
        [top - 10, w.gapY - w.gapH / 2],
        [w.gapY + w.gapH / 2, bottom + 10],
      ]) {
        if (b <= a) continue;
        roundRect(g, x, sy(a), ww, (b - a) * scale, 6 * scale);
        g.fill();
        g.stroke();
      }
    }

    // The fork: a divider of tissue, the dead end, and the egg.
    if (camX + viewW > FORK.x - 20) {
      const x0 = sx(FORK.x);
      g.fillStyle = FLESH;
      g.strokeStyle = FLESH_EDGE;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x0, sy((FORK.dividerTop + FORK.dividerBottom) / 2));
      g.quadraticCurveTo(x0, sy(FORK.dividerTop), x0 + 30 * scale, sy(FORK.dividerTop));
      g.lineTo(sx(RACE.length + 400), sy(FORK.dividerTop));
      g.lineTo(sx(RACE.length + 400), sy(FORK.dividerBottom));
      g.lineTo(x0 + 30 * scale, sy(FORK.dividerBottom));
      g.quadraticCurveTo(x0, sy(FORK.dividerBottom), x0, sy((FORK.dividerTop + FORK.dividerBottom) / 2));
      g.fill();
      g.stroke();

      // Dead end in the wrong tube
      const wrongTop = !this.course.eggTop;
      const [a, b] = wrongTop ? [20, FORK.dividerTop] : [FORK.dividerBottom, 280];
      g.beginPath();
      g.moveTo(sx(FORK.deadEnd), sy(a));
      g.quadraticCurveTo(sx(FORK.deadEnd + 60), sy((a + b) / 2), sx(FORK.deadEnd), sy(b));
      g.lineTo(sx(RACE.length + 400), sy(b));
      g.lineTo(sx(RACE.length + 400), sy(a));
      g.closePath();
      g.fill();
      g.stroke();

      // Egg
      const ey = this.course.eggTop ? 75 : 225;
      const ex = sx(RACE.length);
      const er = RACE.eggR * scale;
      const halo = g.createRadialGradient(ex, sy(ey), er, ex, sy(ey), er * 2.2);
      halo.addColorStop(0, "rgba(253, 186, 116, 0.5)");
      halo.addColorStop(1, "rgba(253, 186, 116, 0)");
      g.fillStyle = halo;
      g.beginPath();
      g.arc(ex, sy(ey), er * 2.2, 0, Math.PI * 2);
      g.fill();
      const eg = g.createRadialGradient(ex, sy(ey), er * 0.2, ex, sy(ey), er);
      eg.addColorStop(0, "#fff7ed");
      eg.addColorStop(0.7, "#fde7c8");
      eg.addColorStop(1, "#fdba74");
      g.fillStyle = eg;
      g.beginPath();
      g.arc(ex, sy(ey), er, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(251, 191, 36, 0.7)";
      g.lineWidth = 3;
      g.stroke();
    }

    // The rest of the pack (decoration)
    for (const e of this.extras) {
      const x = sx(e.x);
      if (x < -20 || x > W + 20) continue;
      const tired = s.t > e.tires;
      swimmer(g, x, sy(e.y), scale, s.t * 14 + e.phase, `rgba(226, 232, 240, ${tired ? 0.18 : 0.45})`, 0.85);
    }

    // White blood cells
    s.cells.forEach((c, i) => {
      const x = sx(c.x);
      if (x < -60 || x > W + 60) return;
      const chasing = Math.abs(c.x - s.x) < RACE.cellSight;
      const r = RACE.cellR * scale;
      const wob = Math.sin(s.t * 5 + i) * 1.5 * scale;
      g.fillStyle = chasing ? "rgba(254, 226, 226, 0.95)" : "rgba(226, 232, 240, 0.9)";
      g.beginPath();
      g.ellipse(x, sy(c.y), r + wob, r - wob, s.t + i, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = chasing ? "#ef4444" : "#94a3b8";
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = chasing ? "#b91c1c" : "#6366f1";
      g.beginPath();
      g.arc(x + r * 0.2, sy(c.y) - r * 0.15, r * 0.38, 0, Math.PI * 2);
      g.fill();
    });

    // Leader
    const lx = sx(s.leaderX);
    if (lx > -30 && lx < W + 30) {
      const ly = sy(150 + Math.sin(s.t * 1.3) * 60);
      swimmer(g, lx, ly, scale, s.t * 16, LEADER, 1.1);
      g.fillStyle = LEADER;
      g.font = "600 10px system-ui, sans-serif";
      g.textAlign = "center";
      g.fillText("LEADER", lx, ly - 14 * scale);
    }

    // You
    const px = sx(s.x);
    const py = sy(s.y);
    if (s.inAcid) {
      g.strokeStyle = "rgba(163, 230, 53, 0.9)";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(px, py, 14 * scale, 0, Math.PI * 2);
      g.stroke();
    }
    if (s.boosting) {
      g.strokeStyle = "rgba(251, 191, 36, 0.5)";
      g.lineWidth = 2;
      for (let i = 1; i <= 3; i++) {
        g.beginPath();
        g.moveTo(px - (18 + i * 9) * scale, py + (i - 2) * 5 * scale);
        g.lineTo(px - (30 + i * 9) * scale, py + (i - 2) * 5 * scale);
        g.stroke();
      }
    }
    swimmer(g, px, py, scale, s.t * (s.boosting ? 30 : 18), YOU, 1.25);
    g.strokeStyle = "rgba(251, 191, 36, 0.6)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(px, py, (RACE.playerR + 5) * scale, 0, Math.PI * 2);
    g.stroke();

    g.restore();
    this.drawHud();
    this.drawBanner();
    this.drawCountdown();
  }

  private drawHud() {
    const { g, W } = this;
    const s = this.s;
    g.fillStyle = "#0e0e12";
    g.fillRect(0, 0, W, HUD);
    g.textBaseline = "middle";

    // Section and time
    const sec = SECTIONS.find((x) => x.id === s.section)!;
    g.fillStyle = "#e5e7eb";
    g.font = "600 12px system-ui, sans-serif";
    g.textAlign = "left";
    g.fillText(sec.name, 12, 15);
    g.fillStyle = "#9ca3af";
    g.font = "12px ui-monospace, Menlo, monospace";
    g.textAlign = "right";
    g.fillText(`${s.t.toFixed(1)} s`, W - 12, 15);

    // Stamina (no label on narrow screens: there's no room)
    const narrow = W < 460;
    const bw = Math.min(140, W * 0.28);
    const bx = narrow ? W * 0.5 - bw / 2 + 10 : W / 2 - bw / 2;
    if (!narrow) {
      g.fillStyle = "#9ca3af";
      g.font = "600 10px system-ui, sans-serif";
      g.textAlign = "right";
      g.fillText("SPRINT", bx - 6, 15);
    }
    g.fillStyle = "#26262d";
    roundRect(g, bx, 10, bw, 10, 5);
    g.fill();
    g.fillStyle = s.stamina < 0.2 ? "#ef4444" : s.boosting ? "#fde047" : YOU;
    roundRect(g, bx, 10, Math.max(0, bw * s.stamina), 10, 5);
    g.fill();

    // Progress track: you, the leader, the egg
    const tx0 = 12;
    const tx1 = W - 26;
    const ty = 35;
    g.strokeStyle = "#3f3f46";
    g.setLineDash([4, 4]);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(tx0, ty);
    g.lineTo(tx1, ty);
    g.stroke();
    g.setLineDash([]);
    for (const sec2 of SECTIONS.slice(1)) {
      const x = tx0 + (tx1 - tx0) * (sec2.from / RACE.length);
      g.fillStyle = "#52525b";
      g.fillRect(x - 1, ty - 4, 2, 8);
    }
    g.fillStyle = "#fde7c8";
    g.beginPath();
    g.arc(tx1 + 10, ty, 6, 0, Math.PI * 2);
    g.fill();
    const at = (x: number) => tx0 + (tx1 - tx0) * Math.min(1, Math.max(0, x / RACE.length));
    g.fillStyle = LEADER;
    g.beginPath();
    g.arc(at(s.leaderX), ty, 4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = YOU;
    g.beginPath();
    g.arc(at(s.x), ty, 5, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#0e0e12";
    g.lineWidth = 1.5;
    g.stroke();
  }

  private drawBanner() {
    const b = this.banner;
    if (!b || b.t > 3.2) return;
    const { g, W } = this;
    const a = b.t < 0.25 ? b.t / 0.25 : b.t > 2.6 ? Math.max(0, (3.2 - b.t) / 0.6) : 1;
    g.save();
    g.globalAlpha = a;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "rgba(0, 0, 0, 0.55)";
    const y = HUD + 34;
    roundRect(g, W / 2 - Math.min(W - 20, 380) / 2, y - 22, Math.min(W - 20, 380), 46, 10);
    g.fill();
    g.fillStyle = "#fff";
    g.font = "700 15px system-ui, sans-serif";
    g.fillText(b.text, W / 2, y - 8);
    g.fillStyle = "#d1d5db";
    g.font = "12px system-ui, sans-serif";
    g.fillText(b.tip, W / 2, y + 10, W - 30);
    g.restore();
  }

  private drawCountdown() {
    if (this.phase !== "countdown") return;
    const { g, W, H } = this;
    const n = Math.ceil(this.countdown);
    const f = this.countdown - Math.floor(this.countdown);
    g.save();
    g.fillStyle = "rgba(0, 0, 0, 0.35)";
    g.fillRect(0, HUD, W, H - HUD);
    g.globalAlpha = Math.min(1, f * 2 + 0.2);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `800 ${Math.round(64 + (1 - f) * 20)}px system-ui, sans-serif`;
    g.fillText(String(n), W / 2, HUD + (H - HUD) / 2);
    g.restore();
  }
}

/** A sperm: an oval head and a wiggling tail, pointing right. */
function swimmer(g: CanvasRenderingContext2D, x: number, y: number, scale: number, phase: number, color: string, size: number) {
  const k = scale * size;
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 1.6 * k;
  g.beginPath();
  g.moveTo(x - 5 * k, y);
  for (let i = 1; i <= 10; i++) {
    const tx = x - 5 * k - i * 2.4 * k;
    const ty = y + Math.sin(phase - i * 0.7) * (0.6 + i * 0.35) * k;
    g.lineTo(tx, ty);
  }
  g.stroke();
  g.beginPath();
  g.ellipse(x, y, 6 * k, 4 * k, 0, 0, Math.PI * 2);
  g.fill();
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}
