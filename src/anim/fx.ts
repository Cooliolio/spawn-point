import { gsap } from "gsap";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  gravity: number;
  shape: "dot" | "confetti" | "coin";
}

/**
 * Screen-wide effects: dim overlay, screen shake and a particle layer.
 * Visual randomness uses Math.random, never the game RNG.
 */
export class Fx {
  private particles: Particle[] = [];
  private running = false;
  private last = 0;
  private g: CanvasRenderingContext2D;

  constructor(
    private dimEl: HTMLElement,
    private shakeEl: HTMLElement,
    private canvas: HTMLCanvasElement,
    private reduced: () => boolean,
  ) {
    this.g = canvas.getContext("2d")!;
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  private resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  dim(tl: gsap.core.Timeline, at: gsap.Position, amount = 0.6) {
    tl.to(this.dimEl, { opacity: amount, duration: 0.4, ease: "power1.out" }, at);
  }

  undim(tl: gsap.core.Timeline, at: gsap.Position) {
    tl.to(this.dimEl, { opacity: 0, duration: 0.5, ease: "power1.inOut" }, at);
  }

  shake(tl: gsap.core.Timeline, at: gsap.Position, strength = 8) {
    if (this.reduced()) return;
    const s = strength;
    tl.to(
      this.shakeEl,
      {
        keyframes: { x: [0, s, -s, s * 0.6, -s * 0.6, s * 0.3, 0], y: [0, -s * 0.5, s * 0.5, -s * 0.3, s * 0.3, 0, 0] },
        duration: 0.45,
        ease: "none",
      },
      at,
    );
  }

  /** Particle burst from the centre of an element. */
  burstAt(el: Element, { count = 60, colors = ["#ffffff"], power = 1 }: { count?: number; colors?: string[]; power?: number } = {}) {
    const r = el.getBoundingClientRect();
    this.burst(r.left + r.width / 2, r.top + r.height / 2, { count, colors, power });
  }

  burst(x: number, y: number, { count = 60, colors = ["#ffffff"], power = 1 }) {
    const n = this.reduced() ? Math.round(count / 3) : count;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (2 + Math.random() * 7) * power;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 2,
        life: 0.8 + Math.random() * 0.9,
        age: 0,
        size: 2 + Math.random() * 3.5,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.4,
        gravity: 0.18,
        shape: Math.random() < 0.4 ? "confetti" : "dot",
      });
    }
    this.start();
  }

  /** Confetti falling from the top of the screen. */
  shower({
    count = 160,
    colors = ["#ffffff"],
    shape = "confetti",
  }: { count?: number; colors?: string[]; shape?: "confetti" | "coin" } = {}) {
    const n = this.reduced() ? Math.round(count / 4) : count;
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: Math.random() * window.innerWidth,
        y: -20 - Math.random() * window.innerHeight * 0.6,
        vx: (Math.random() - 0.5) * 1.5,
        vy: 2 + Math.random() * 3,
        life: 3 + Math.random() * 1.5,
        age: 0,
        size: shape === "coin" ? 9 + Math.random() * 6 : 3 + Math.random() * 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.3,
        gravity: shape === "coin" ? 0.05 : 0.02,
        shape,
      });
    }
    this.start();
  }

  reset() {
    this.particles = [];
    gsap.killTweensOf([this.dimEl, this.shakeEl]);
    gsap.set(this.dimEl, { opacity: 0 });
    gsap.set(this.shakeEl, { x: 0, y: 0 });
    this.g.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }

  private start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    gsap.ticker.add(this.tick);
  }

  private tick = () => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const f = dt * 60; // velocities are per 60 fps frame
    const g = this.g;
    g.clearRect(0, 0, window.innerWidth, window.innerHeight);
    this.particles = this.particles.filter((p) => (p.age += dt) < p.life);
    for (const p of this.particles) {
      p.vy += p.gravity * f;
      p.vx *= 0.985;
      p.x += p.vx * f;
      p.y += p.vy * f;
      p.rot += p.vr * f;
      g.globalAlpha = Math.max(0, 1 - p.age / p.life);
      g.fillStyle = p.color;
      if (p.shape === "dot") {
        g.beginPath();
        g.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
        g.fill();
      } else if (p.shape === "coin") {
        // A spinning coin: an ellipse that narrows and widens, with a darker rim.
        const rx = Math.max(0.8, (p.size / 2) * Math.abs(Math.cos(p.rot)));
        g.beginPath();
        g.ellipse(p.x, p.y, rx, p.size / 2, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "rgba(146, 64, 14, 0.8)";
        g.lineWidth = 1;
        g.stroke();
      } else {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        g.restore();
      }
    }
    g.globalAlpha = 1;
    if (this.particles.length === 0) {
      this.running = false;
      gsap.ticker.remove(this.tick);
    }
  };
}
