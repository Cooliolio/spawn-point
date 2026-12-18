import type { RarityHint } from "../engine/types.ts";

/**
 * Generated sound effects (Web Audio, no files). The AudioContext is created on the
 * first user gesture via unlock(); before that, and while muted, every call is a no-op.
 */
export class Sfx {
  muted = false;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  unlock(): void {
    if (typeof AudioContext === "undefined") return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.3;
      this.out.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private live(): AudioContext | null {
    return !this.muted && this.ctx && this.ctx.state === "running" ? this.ctx : null;
  }

  private tone(
    freq: number,
    dur: number,
    { type = "sine", gain = 0.4, at = 0, slideTo, attack = 0.005 }: {
      type?: OscillatorType;
      gain?: number;
      at?: number;
      slideTo?: number;
      attack?: number;
    } = {},
  ): void {
    const ctx = this.live();
    if (!ctx || !this.out) return;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Roulette / calendar tick. pitch ~0.5–1.5. */
  tick(pitch = 1): void {
    this.tone(900 * pitch, 0.035, { type: "square", gain: 0.08 });
  }

  /** Filtered noise sweep. */
  whoosh(dur = 0.6, from = 300, to = 2400): void {
    const ctx = this.live();
    if (!ctx || !this.out || !this.noise) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(from, t);
    bp.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.out);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  pop(): void {
    this.tone(700, 0.14, { slideTo: 220, gain: 0.35 });
  }

  thud(): void {
    this.tone(120, 0.3, { slideTo: 45, gain: 0.7 });
  }

  /** Short arpeggio; longer and brighter for rarer results. */
  reveal(hint: RarityHint = "common"): void {
    const notes: Record<RarityHint, number[]> = {
      common: [660, 880],
      rare: [523, 659, 784],
      epic: [523, 659, 784, 1047],
      legendary: [523, 659, 784, 1047, 1319],
    };
    const seq = notes[hint];
    const step = hint === "legendary" ? 0.09 : 0.07;
    seq.forEach((f, i) => this.tone(f, 0.35, { type: "triangle", gain: 0.22, at: i * step }));
    if (hint === "epic" || hint === "legendary") {
      // Sustained chord under the arpeggio.
      const end = seq.length * step;
      for (const f of [523, 659, 784]) this.tone(f, hint === "legendary" ? 1.6 : 0.9, { type: "sine", gain: 0.1, at: end, attack: 0.05 });
    }
  }

  sparkle(): void {
    for (let i = 0; i < 6; i++) this.tone(1800 + Math.random() * 1600, 0.08, { type: "sine", gain: 0.06, at: i * 0.05 });
  }
}
