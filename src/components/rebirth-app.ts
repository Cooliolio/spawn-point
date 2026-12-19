import { css, html, LitElement, nothing } from "lit";

import { createAnimators } from "../anim/index.ts";
import type { AnimContext, Animator, StageAnimation } from "../anim/context.ts";
import { Fx } from "../anim/fx.ts";
import { companionsFor } from "../anim/companions.ts";
import { animateLifeCard, attachTilt, buildLifeCard, lifeSummary } from "../anim/lifecard.ts";
import { animStyles, cardStyles, frameFitStyles, frameStyles, handStyles } from "../anim/styles.ts";
import { RESULT_TEXT, type RaceResult } from "../game/race.ts";
import { RaceGame, type RaceOutcome } from "../game/raceview.ts";
import { loadRaceStats, recordRace, type RaceStats } from "../game/stats.ts";
import { bestFor, loadBests, recordBest, type Best, type BestByMode } from "../game/best.ts";
import { ENDED_NOTE, ENDED_TITLE, loadHyperChoice, saveHyperChoice, type HyperChoice } from "../game/hyper.ts";
import { raceStyles } from "../game/styles.ts";
import { Sfx } from "../audio/sfx.ts";
import { fetchFromPublic, loadGameData, loadRisks, loadTiers } from "../data/load.ts";
import type { GameData, Source } from "../data/types.ts";
import { runLife, type Life } from "../engine/pipeline.ts";
import { formatChance, formatOneIn, formatScore, rarestLife, rarestPossible, type RarestLife } from "../engine/rarity.ts";
import { randomSeed, URL_SEED_PATTERN } from "../engine/rng.ts";
import { tierFor, type Tier, type TiersFile } from "../engine/tiers.ts";
import type { Stage } from "../engine/types.ts";
import { loadSettings, prefersReducedMotion, saveSettings, SPEEDS, TIME_SCALE, type Settings, type Speed } from "../settings.ts";
import { createStages, gameVersion } from "../stages/index.ts";
import "./rarity-calculator.ts";
import { DEFAULT_MODE, MODES, playableMode, stagesForMode, type ModeConfig, type ModeId } from "../modes.ts";

/** "lost": the sperm race was lost in Impossible mode, so this life was never born. */
type Phase = "loading" | "idle" | "playing" | "lost" | "done";

/** `#seed=abc123` (Arcade) or `#seed=abc123&mode=normal`. */
function readHash(): { seed: string | null; mode: string | null } {
  const params = new URLSearchParams(location.hash.slice(1));
  const seed = params.get("seed")?.toLowerCase() ?? null;
  return { seed: seed && URL_SEED_PATTERN.test(seed) ? seed : null, mode: params.get("mode") };
}

function hashFor(seed: string, mode: ModeId): string {
  if (mode === "calculator") return "#mode=calculator"; // answers, not a seed
  return mode === DEFAULT_MODE ? `#seed=${seed}` : `#seed=${seed}&mode=${mode}`;
}

const hashParams = () => new URLSearchParams(location.hash.slice(1));

/**
 * App shell: runs each stage's animation in order, then the life card.
 * Results are added to the list below the stage as each one finishes.
 */
/** How long a finished stage stays on screen at Normal speed before moving on by itself. */
const HOLD_SECONDS = 6;

export class RebirthApp extends LitElement {
  static properties = {
    life: { state: true },
    phase: { state: true },
    calcParams: { state: true },
    batch: { state: true },
    batchSize: { state: true },
    revealed: { state: true },
    settings: { state: true },
    error: { state: true },
    shareStatus: { state: true },
    raceStats: { state: true },
    lostRace: { state: true },
    mode: { state: true },
    hold: { state: true },
    bests: { state: true },
    newBest: { state: true },
    hyper: { state: true },
    noteFor: { state: true },
  };

  mode: ModeConfig = playableMode(null);
  /** Every stage; `stages` is the current mode's subset. */
  private allStages: Stage[] = [];

  life: Life | null = null;
  phase: Phase = "loading";
  /** The URL hash, handed to the calculator (a shared result lives there). */
  calcParams = new URLSearchParams();
  /** The seed to go back to when leaving the calculator. */
  private lastSeed: string | null = null;
  /** Several lives rolled at once, rarest first, shown as a grid of cards. */
  batch: { lives: Life[]; cards: HTMLElement[] } | null = null;
  batchSize = 10;
  /** How many stage results are shown in the list. */
  revealed = 0;
  settings: Settings = loadSettings();
  error: string | null = null;
  /** Feedback after Copy link / Share. */
  shareStatus: string | null = null;
  raceStats: RaceStats = loadRaceStats();
  /** Personal best per mode (watched lives only). */
  bests: BestByMode = loadBests();
  /** The life just finished beat the old best. */
  newBest = false;
  /** What the player agreed to see in Hyper-realistic mode. */
  hyper: HyperChoice = loadHyperChoice();
  /** A mode whose content note is open, waiting for the player to accept it. */
  noteFor: ModeConfig | null = null;
  /** The race that was just lost (phase "lost"). */
  lostRace: RaceOutcome | null = null;
  /** A won race for the current life: its card gets the Impossible mark. */
  private raced: { seed: string; time: number } | null = null;
  /** Attempts at the current life's race in this visit. */
  private attempts = 0;
  private raceGame: RaceGame | null = null;

  private data: GameData | null = null;
  private stages: Stage[] = [];
  private animators: Record<string, Animator> = {};
  private rarest: RarestLife | null = null;
  private tiers: TiersFile | null = null;

  private sfx = new Sfx();
  private ctx: AnimContext | null = null;
  /** Bumped to cancel a running sequence. */
  private gen = 0;
  private current: StageAnimation | null = null;
  private skipAll = false;
  /** Between stages at Normal speed: seconds left before moving on by itself. */
  hold: { total: number; left: number } | null = null;
  /** Ends the current hold (a click, Space, the countdown, skipping or cancelling). */
  private endHold: (() => void) | null = null;

  constructor() {
    super();
    this.sfx.muted = this.settings.muted;
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener("hashchange", this.onHashChange);
    window.addEventListener("keydown", this.onKey);
    void this.init();
  }

  disconnectedCallback() {
    window.removeEventListener("hashchange", this.onHashChange);
    window.removeEventListener("keydown", this.onKey);
    this.cancel();
    super.disconnectedCallback();
  }

  private get animEl() {
    return this.renderRoot.querySelector<HTMLElement>(".anim")!;
  }

  private get tier(): Tier | null {
    const t = this.modeTiers;
    return this.life && t ? tierFor(this.life.log10Odds, t.thresholds) : null;
  }

  private get modeTiers() {
    // An old-format tiers.json has no `modes`: treat it as missing (the meta line says to re-simulate).
    return this.tiers?.modes?.[this.mode.id] ?? null;
  }

  /** Impossible mode only applies to modes that roll the sperm race. */
  private get racing() {
    return this.settings.impossible && this.mode.race;
  }

  private get instant() {
    return this.settings.speed === "instant" || this.skipAll;
  }

  private async init() {
    try {
      const read = fetchFromPublic();
      [this.data, this.tiers] = await Promise.all([loadGameData(read), loadTiers(read)]);
      this.allStages = createStages(this.data);
      this.animators = createAnimators(this.data);
      await this.updateComplete;
      const root = this.renderRoot;
      const fx = new Fx(
        root.querySelector<HTMLElement>(".dim")!,
        root.querySelector<HTMLElement>(".stage")!,
        root.querySelector<HTMLCanvasElement>(".particles")!,
        () => this.ctx?.reducedMotion ?? prefersReducedMotion(),
      );
      this.ctx = { sfx: this.sfx, fx, reducedMotion: prefersReducedMotion(), skipping: false };

      const hash = readHash();
      const wanted = playableMode(hash.mode ?? this.settings.mode);
      // A shared link can open straight into a mode behind a content note: show the
      // note first, and sit in the default mode until it is accepted.
      if (wanted.contentNote && !(this.hyper.accepted && (await this.ensureRisks(wanted)))) {
        this.lastSeed = hash.seed ?? randomSeed();
        this.useMode(playableMode(DEFAULT_MODE));
        this.noteFor = wanted;
        history.replaceState(null, "", hashFor(this.lastSeed, this.mode.id));
        this.load(this.lastSeed);
        return;
      }
      this.useMode(wanted);
      if (this.calculating) {
        // Keep a shared calculator link as it is.
        if (hash.mode !== "calculator") history.replaceState(null, "", hashFor("", this.mode.id));
        this.calcParams = hashParams();
        this.phase = "idle";
        return;
      }
      const seed = hash.seed ?? randomSeed();
      history.replaceState(null, "", hashFor(seed, this.mode.id));
      this.load(seed);
    } catch (err) {
      this.error = String(err);
    }
  }

  /** Shows a life ready to watch (or straight away in Instant mode). */
  private load(seed: string) {
    this.cancel();
    this.batch = null;
    this.life = runLife(seed, this.stages);
    this.resetRace();
    this.revealed = 0;
    this.animEl.replaceChildren();
    if (this.settings.speed === "instant") this.start();
    else this.phase = "idle";
  }

  /**
   * Hyper-realistic mode needs risks.json, which is only fetched when it is first
   * entered. Returns false if the fetch failed, leaving the current mode alone.
   */
  private async ensureRisks(mode: ModeConfig): Promise<boolean> {
    if (!mode.contentNote || !this.data || this.data.risks) return true;
    try {
      this.data = { ...this.data, risks: await loadRisks(fetchFromPublic()) };
      this.rebuildStages();
      return true;
    } catch (err) {
      this.error = `Could not load the hyper-realistic data: ${err}`;
      return false;
    }
  }

  /**
   * Rebuilds every stage: after risks.json arrives, or when its switches change.
   * The animators go with them, since the hyper-realistic ones only exist once
   * risks.json is loaded.
   */
  private rebuildStages() {
    if (!this.data) return;
    this.allStages = createStages(this.data, this.hyper);
    this.animators = createAnimators(this.data);
    this.useMode(this.mode);
  }

  /** The player accepted the content note, with whatever switches they chose. */
  private acceptNote = async () => {
    const mode = this.noteFor;
    this.noteFor = null;
    if (!mode) return;
    this.hyper = saveHyperChoice({ ...this.hyper, accepted: true });
    if (!(await this.ensureRisks(mode))) return;
    this.rebuildStages();
    this.settings = { ...this.settings, mode: mode.id };
    saveSettings(this.settings);
    this.useMode(mode);
    const seed = this.life?.seed ?? this.lastSeed ?? randomSeed();
    history.replaceState(null, "", hashFor(seed, mode.id));
    this.load(seed);
  };

  /** Turns one group of risks on or off, and replays the current life without it. */
  private setRisk(key: "pregnancyLoss" | "childDeath", on: boolean) {
    this.hyper = saveHyperChoice({ ...this.hyper, [key]: on });
    if (!this.data?.risks) return;
    this.rebuildStages();
    if (this.life) this.load(this.life.seed);
  }

  /** Switches the stage set, rarest life and tiers to a mode. */
  private useMode(mode: ModeConfig) {
    this.mode = mode;
    this.stages = stagesForMode(mode, this.allStages);
    this.rarest = rarestPossible(this.stages);
  }

  /** Your best in this mode and game version, or null. */
  private get best(): Best | null {
    return this.data ? bestFor(this.bests, this.mode.id, gameVersion(this.data)) : null;
  }

  /** Saves a life watched to the end as the new best, if it beats the old one. */
  private recordFinished(life: Life) {
    if (!this.data || this.mode.input !== "roll" || life.endedAt) return;
    const next = recordBest(this.bests, this.mode.id, gameVersion(this.data), life);
    this.newBest = next !== this.bests;
    this.bests = next;
  }

  /** The "How rare am I?" calculator: the player picks answers instead of rolling. */
  private get calculating() {
    return this.mode.input === "pick";
  }

  /** Leaves the rolled game for the calculator (keeping the last seed for coming back). */
  private enterCalculator() {
    this.cancel();
    this.batch = null;
    this.lastSeed = this.life?.seed ?? this.lastSeed;
    this.life = null;
    this.revealed = 0;
    this.animEl.replaceChildren();
    this.phase = "idle";
    this.calcParams = hashParams();
  }

  private onHashChange = () => {
    if (!this.data) return;
    const { seed, mode } = readHash();
    const next = playableMode(mode);
    if (next.input === "pick") {
      if (!this.calculating) this.useMode(next);
      this.enterCalculator();
      return;
    }
    if (!seed || (seed === this.life?.seed && next.id === this.mode.id)) return;
    this.useMode(next);
    this.load(seed);
  };

  /**
   * Picks a mode and replays the current seed in it. Stages roll from their own
   * streams, so the rolls both modes share come out the same.
   */
  private async setMode(id: ModeId) {
    const mode = playableMode(id);
    if (mode.id === this.mode.id || !this.data) return;
    // A mode with a content note asks first, every session until it is accepted.
    if (mode.contentNote && !this.hyper.accepted) {
      this.noteFor = mode;
      return;
    }
    if (!(await this.ensureRisks(mode))) return;
    this.settings = { ...this.settings, mode: mode.id };
    saveSettings(this.settings);
    this.useMode(mode);
    if (this.calculating) {
      history.replaceState(null, "", hashFor("", mode.id));
      this.enterCalculator();
      return;
    }
    const seed = this.life?.seed ?? this.lastSeed ?? randomSeed();
    history.replaceState(null, "", hashFor(seed, mode.id));
    this.load(seed);
  }

  private onKey = (e: KeyboardEvent) => {
    // The race reads its own keys (Space sprints, Esc gives up).
    if (this.raceGame) return;
    if (this.phase === "playing" && (e.key === " " || e.key === "Escape")) {
      e.preventDefault();
      if (e.key === "Escape") this.skipAllNow();
      else this.skip();
    }
  };

  /** Back to the start screen with a fresh life waiting, at any speed. */
  private goHome = (e?: Event) => {
    e?.preventDefault();
    if (!this.data) return;
    if (this.calculating) {
      // The calculator has no start screen: go back to the default rolled mode.
      const mode = playableMode(DEFAULT_MODE);
      this.settings = { ...this.settings, mode: mode.id };
      saveSettings(this.settings);
      this.useMode(mode);
    }
    const seed = randomSeed();
    history.pushState(null, "", hashFor(seed, this.mode.id));
    this.cancel();
    this.batch = null;
    this.life = runLife(seed, this.stages);
    this.resetRace();
    this.revealed = 0;
    this.animEl.replaceChildren();
    this.phase = "idle";
    window.scrollTo({ top: 0 });
  };

  /** True while the start screen (the "Be born" hero) is showing. */
  private get atHome() {
    return this.phase === "idle" && !!this.life && !this.batch && !this.calculating;
  }

  private reborn() {
    if (!this.data) return;
    this.sfx.unlock();
    const seed = randomSeed();
    history.pushState(null, "", hashFor(seed, this.mode.id));
    this.cancel();
    this.batch = null;
    this.life = runLife(seed, this.stages);
    this.resetRace();
    this.start();
  }

  /**
   * Rolls several lives at once and shows them all as cards, rarest first. Instant:
   * no stage animations. Not offered in Impossible mode, where every life needs its race.
   */
  private rollMany() {
    if (!this.data) return;
    this.cancel();
    this.lastSeed = this.life?.seed ?? this.lastSeed;
    this.life = null;
    this.revealed = 0;
    this.animEl.replaceChildren();
    this.phase = "idle";
    const lives = Array.from({ length: this.batchSize }, () => runLife(randomSeed(), this.stages)).sort(
      (a, b) => a.log10Odds - b.log10Odds,
    );
    const thresholds = this.modeTiers?.thresholds;
    const cards = lives.map((life) => {
      const card = buildLifeCard(life, thresholds ? tierFor(life.log10Odds, thresholds) : null);
      const button = document.createElement("button");
      button.className = "batch-card";
      button.title = `Open life ${life.seed}`;
      button.append(card.el);
      // The grid shows life cards only; a badge says how many more cards the hand has.
      const more = companionsFor(life, { extraCards: this.settings.extraCards });
      if (more.length) {
        const badge = document.createElement("span");
        badge.className = "batch-more";
        badge.textContent = `+${more.map((c) => c.spec.name.toLowerCase()).join(", ")}`;
        badge.title = `This life also has a ${more.map((c) => c.spec.name.toLowerCase()).join(" and a ")} card`;
        button.append(badge);
      }
      button.addEventListener("click", () => this.openFromBatch(life.seed));
      return button;
    });
    this.batch = { lives, cards };
    this.sfx.unlock();
    this.updateComplete.then(() => {
      if (!this.ctx?.reducedMotion) gsap.fromTo(cards, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.03, ease: "power2.out" });
      this.sfx.pop();
    });
  }

  /** Opens one life from the grid as a normal life, ready to watch. */
  private openFromBatch(seed: string) {
    history.pushState(null, "", hashFor(seed, this.mode.id));
    this.load(seed);
    window.scrollTo({ top: 0 });
  }

  private renderBatch(b: NonNullable<RebirthApp["batch"]>) {
    const thresholds = this.modeTiers?.thresholds;
    const counts = new Map<Tier, number>();
    if (thresholds) for (const l of b.lives) {
      const t = tierFor(l.log10Odds, thresholds);
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    const order: Tier[] = ["legendary", "epic", "rare", "uncommon", "common"];
    return html`<div class="batch">
      <p class="batch-summary">
        ${b.lives.length} lives · rarest ${formatScore(b.lives[0].log10Odds)}
        ${order
          .filter((t) => counts.get(t))
          .map((t) => html` · <span class="tier ${t}">${counts.get(t)} ${t}</span>`)}
      </p>
      <div class="batch-grid">${b.cards}</div>
      <p class="muted batch-hint">Click a card to watch that life.</p>
    </div>`;
  }

  private resetRace() {
    this.raced = null;
    this.attempts = 0;
    this.lostRace = null;
  }

  /** Raced lives get the Impossible mark; a replay of one doesn't make you race again. */
  private get racedTime(): number | undefined {
    return this.raced && this.raced.seed === this.life?.seed ? this.raced.time : undefined;
  }

  private watch() {
    this.sfx.unlock();
    this.start();
  }

  private start() {
    if (!this.life || !this.ctx) return;
    this.cancel();
    this.skipAll = false;
    this.revealed = 0;
    this.lostRace = null;
    this.phase = "playing";
    this.ctx.reducedMotion = prefersReducedMotion();
    (this.renderRoot as ShadowRoot).activeElement instanceof HTMLElement &&
      ((this.renderRoot as ShadowRoot).activeElement as HTMLElement).blur();
    void this.sequence(this.gen);
  }

  private async sequence(gen: number) {
    const life = this.life!;
    const ctx = this.ctx!;
    for (let i = 0; i < life.results.length; i++) {
      const r = life.results[i];
      if (r.stageId === "sperm" && this.racing && this.racedTime === undefined) {
        const outcome = await this.race(gen);
        if (gen !== this.gen) return;
        if (outcome.result !== "won") {
          this.lostRace = outcome;
          this.phase = "lost";
          return;
        }
        this.raced = { seed: life.seed, time: outcome.time };
        this.revealed = i + 1;
        continue;
      }
      const animate = this.animators[r.stageId];
      let played = false;
      if (!this.instant && animate) {
        this.animEl.replaceChildren();
        const anim = animate(this.animEl, r, life, ctx);
        if (anim) {
          await this.run(anim);
          played = true;
        }
      }
      if (gen !== this.gen) return;
      this.revealed = i + 1;
      // At Normal speed, each stage stays on screen until a click or the countdown.
      if (played && !this.instant && this.settings.speed === "normal") {
        await this.waitForNext(gen);
        if (gen !== this.gen) return;
      }
    }

    this.animEl.replaceChildren();
    // A life that ended early gets a quiet memorial, never a card or a score.
    if (life.endedAt) {
      if (gen !== this.gen) return;
      this.phase = "done";
      return;
    }
    const card = animateLifeCard(this.animEl, life, this.tier, ctx, this.cardOptions);
    if (this.instant) this.finish(card);
    else await this.run(card);
    if (gen !== this.gen) return;
    this.recordFinished(life);
    this.phase = "done";
  }

  /** Holds a finished stage on screen for HOLD_SECONDS, or until the player moves on. */
  private waitForNext(gen: number): Promise<void> {
    return new Promise((resolve) => {
      const started = performance.now();
      const timer = window.setInterval(() => {
        const left = Math.ceil(HOLD_SECONDS - (performance.now() - started) / 1000);
        if (left <= 0 || gen !== this.gen) end();
        else if (this.hold && left !== this.hold.left) this.hold = { total: HOLD_SECONDS, left };
      }, 200);
      const end = () => {
        window.clearInterval(timer);
        if (this.endHold === end) {
          this.endHold = null;
          this.hold = null;
        }
        resolve();
      };
      this.endHold = end;
      this.hold = { total: HOLD_SECONDS, left: HOLD_SECONDS };
    });
  }

  /** Plays the sperm race in Impossible mode. Cancelled races don't count. */
  private async race(gen: number): Promise<RaceOutcome> {
    this.animEl.replaceChildren();
    this.attempts++;
    const game = new RaceGame(this.animEl, this.life!.seed, this.sfx, this.ctx!.reducedMotion, this.attempts);
    this.raceGame = game;
    this.requestUpdate();
    const outcome = await game.done;
    if (this.raceGame === game) {
      game.destroy();
      this.raceGame = null;
    }
    // Giving up counts as a loss; a race cut short by Be reborn doesn't count.
    if (gen === this.gen) this.raceStats = recordRace(this.raceStats, outcome.result === "won", outcome.time);
    return outcome;
  }

  private giveUp() {
    this.raceGame?.giveUp();
  }

  private tryAgain() {
    this.sfx.unlock();
    this.start();
  }

  private get cardOptions() {
    return { racedTime: this.racedTime, extraCards: this.settings.extraCards };
  }

  /** True when this life has results that live on a companion card. */
  private get hasExtras() {
    return !!this.life?.results.some((r) => r.kind !== "neutral");
  }

  /** Deals or removes the companion cards, rebuilding the finished hand in place. */
  private toggleExtraCards() {
    this.settings = { ...this.settings, extraCards: !this.settings.extraCards };
    saveSettings(this.settings);
    if (this.phase !== "done" || !this.life || !this.ctx) return;
    this.animEl.replaceChildren();
    this.finish(animateLifeCard(this.animEl, this.life, this.tier, this.ctx, this.cardOptions));
  }

  private toggleImpossible() {
    this.settings = { ...this.settings, impossible: !this.settings.impossible };
    saveSettings(this.settings);
    // Switching it off after a lost race lets you watch the life the easy way.
    if (this.phase === "lost" && !this.settings.impossible) this.phase = "idle";
  }

  private run(anim: StageAnimation): Promise<void> {
    this.current = anim;
    anim.tl.timeScale(TIME_SCALE[this.settings.speed === "instant" ? "fast" : this.settings.speed]);
    return new Promise((resolve) => {
      anim.tl.eventCallback("onComplete", () => {
        if (this.current === anim) this.current = null;
        resolve();
      });
      anim.tl.play(0);
    });
  }

  /** Jumps a timeline to its end without sounds or particles. */
  private finish(anim: StageAnimation) {
    const ctx = this.ctx!;
    ctx.skipping = true;
    anim.tl.progress(1);
    ctx.skipping = false;
  }

  /** Skips the current stage (the sperm race first jumps to its flash). */
  private skip() {
    if (this.endHold) return this.endHold();
    const anim = this.current;
    if (!anim || !this.ctx) return;
    const label = anim.skipTo ? anim.tl.labels[anim.skipTo] : undefined;
    if (label !== undefined && anim.tl.time() < label) {
      this.ctx.skipping = true;
      anim.tl.seek(label, false);
      this.ctx.skipping = false;
    } else {
      this.finish(anim);
    }
  }

  private skipAllNow() {
    this.skipAll = true;
    this.endHold?.();
    if (this.current) this.finish(this.current);
  }

  /** Stops a running sequence and clears effects. */
  private cancel() {
    this.gen++;
    this.endHold?.();
    if (this.raceGame) {
      this.raceGame.destroy();
      this.raceGame = null;
    }
    const anim = this.current;
    this.current = null;
    if (anim) this.finish(anim);
    this.ctx?.fx.reset();
  }

  /** The life's replay link: the seed is the whole life. */
  private shareUrl(): string {
    return `${location.origin}${location.pathname}${hashFor(this.life!.seed, this.mode.id)}`;
  }

  private shareText(): string {
    const life = this.life!;
    const tier = this.tier;
    const tierText = tier ? ` (${tier[0].toUpperCase()}${tier.slice(1)})` : "";
    const raced = this.racedTime !== undefined ? " I swam the sperm race myself in Impossible mode." : "";
    return `${lifeSummary(life)} ${formatOneIn(life.log10Odds)} · Rarity ${formatScore(life.log10Odds)}${tierText}.${raced} Can you beat it?`;
  }

  private flash(status: string) {
    this.shareStatus = status;
    clearTimeout(this.statusTimer);
    this.statusTimer = setTimeout(() => (this.shareStatus = null), 2500);
  }
  private statusTimer: ReturnType<typeof setTimeout> | undefined;

  private async copyLink() {
    try {
      await navigator.clipboard.writeText(this.shareUrl());
      this.flash("Link copied ✓");
    } catch {
      // Clipboard blocked: show the link so it can be copied by hand.
      this.flash(this.shareUrl());
    }
  }

  private async share() {
    try {
      await navigator.share({ title: "Spawn Point", text: this.shareText(), url: this.shareUrl() });
    } catch {
      // Cancelled by the user, or not allowed: nothing to do.
    }
  }

  private onStageClick(e: Event) {
    if (this.phase !== "playing" || this.raceGame) return;
    if ((e.target as Element).closest("a")) return;
    this.skip();
  }

  private setSpeed(speed: Speed) {
    this.settings = { ...this.settings, speed };
    saveSettings(this.settings);
    if (this.phase !== "playing") return;
    if (speed === "instant") this.skipAllNow();
    else this.current?.tl.timeScale(TIME_SCALE[speed]);
    if (speed !== "normal") this.endHold?.();
  }

  private toggleMute() {
    this.settings = { ...this.settings, muted: !this.settings.muted };
    saveSettings(this.settings);
    this.sfx.muted = this.settings.muted;
    if (!this.settings.muted) this.sfx.unlock();
  }

  static styles = [
    animStyles,
    cardStyles,
    handStyles,
    frameStyles,
    frameFitStyles,
    raceStyles,
    css`
      [hidden] {
        display: none !important;
      }
      .many {
        display: inline-flex;
        align-items: stretch;
      }
      .many > button {
        border-top-right-radius: 0;
        border-bottom-right-radius: 0;
      }
      .many select {
        font: inherit;
        font-size: 0.85rem;
        padding: 0 0.3rem;
        border: 1px solid color-mix(in srgb, CanvasText 30%, transparent);
        border-left: 0;
        border-radius: 0 0.5rem 0.5rem 0;
        background: transparent;
        color: inherit;
      }
      .batch {
        margin: 1rem 0;
      }
      .batch-summary {
        margin: 0 0 0.75rem;
        font-size: 0.9rem;
      }
      .batch-summary .tier {
        text-transform: capitalize;
      }
      .batch-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
        gap: 0.75rem;
      }
      .batch-card {
        all: unset;
        cursor: pointer;
        border-radius: 14px;
        display: block;
      }
      .batch-card:focus-visible {
        outline: 2px solid CanvasText;
        outline-offset: 3px;
      }
      .batch-card {
        position: relative;
      }
      .batch-more {
        position: absolute;
        right: 0.35rem;
        bottom: -0.45rem;
        padding: 0.05rem 0.45rem;
        border-radius: 999px;
        background: #1b232b;
        border: 1px solid #94b4c466;
        color: #cfe1ea;
        font-size: 0.65rem;
        font-weight: 600;
      }
      .batch-card .life-card {
        width: 300px;
        zoom: 0.56;
        transition: transform 0.15s;
      }
      .batch-card:hover .life-card {
        transform: translateY(-4px);
      }
      .batch-hint {
        font-size: 0.8rem;
        text-align: center;
      }
      :host {
        display: block;
        max-width: 46rem;
        margin: 0 auto;
        padding: 2rem 1.25rem 4rem;
      }
      .masthead {
        display: flex;
        justify-content: center;
        margin: 0.5rem 0 0.35rem;
      }
      .home-link {
        display: flex;
        align-items: center;
        gap: 0.7rem;
        text-decoration: none;
        border-radius: 0.75rem;
        transition: transform 0.2s;
      }
      .home-link:hover {
        transform: scale(1.03);
      }
      .home-link:focus-visible {
        outline: 2px solid #fbbf24;
        outline-offset: 4px;
      }
      .mark {
        width: 2.4rem;
        height: 2.4rem;
        flex: none;
        filter: drop-shadow(0 0 10px rgba(251, 191, 36, 0.45));
      }
      h1 {
        margin: 0;
        font-size: clamp(1.9rem, 7vw, 2.75rem);
        font-weight: 900;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        line-height: 1.1;
        /* A slow gold shimmer across the letters. */
        background: linear-gradient(100deg, #f59e0b 0%, #fbbf24 35%, #fef3c7 50%, #fbbf24 65%, #f59e0b 100%);
        background-size: 250% 100%;
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        animation: shimmer 7s ease-in-out infinite;
      }
      @keyframes shimmer {
        0%, 100% { background-position: 100% 0; }
        50% { background-position: 0% 0; }
      }
      .sub {
        margin: 0 0 1.5rem;
        text-align: center;
        color: #d1d5db;
      }
      .dim {
        position: fixed;
        inset: 0;
        background: #000;
        opacity: 0;
        pointer-events: none;
        z-index: 1;
      }
      .particles {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100vh;
        pointer-events: none;
        z-index: 3;
      }
      .controls {
        display: flex;
        gap: 0.75rem;
        align-items: center;
        flex-wrap: wrap;
        margin-bottom: 1rem;
      }
      .spacer {
        flex: 1;
      }
      button {
        font: inherit;
        cursor: pointer;
      }
      .primary {
        font-weight: 700;
        padding: 0.6rem 1.2rem;
        border-radius: 0.5rem;
        border: 1px solid #f59e0b;
        background: linear-gradient(#fcd34d, #f59e0b);
        color: #1f1300;
        box-shadow: 0 4px 18px rgba(245, 158, 11, 0.25);
        transition: transform 0.12s, box-shadow 0.12s, filter 0.12s;
      }
      .primary:hover:not(:disabled) {
        filter: brightness(1.08);
        box-shadow: 0 6px 24px rgba(245, 158, 11, 0.4);
      }
      .primary:active:not(:disabled) {
        transform: translateY(1px) scale(0.98);
      }
      .primary:disabled {
        opacity: 0.5;
        cursor: default;
      }
      .secondary {
        padding: 0.6rem 1rem;
        border-radius: 0.5rem;
        border: 1px solid color-mix(in srgb, CanvasText 30%, transparent);
        background: transparent;
        color: inherit;
      }
      .segmented {
        display: inline-flex;
        border: 1px solid color-mix(in srgb, CanvasText 30%, transparent);
        border-radius: 0.5rem;
        overflow: hidden;
      }
      .segmented button {
        padding: 0.35rem 0.7rem;
        border: 0;
        background: transparent;
        color: inherit;
        font-size: 0.85rem;
      }
      .segmented button[aria-pressed="true"] {
        background: color-mix(in srgb, CanvasText 15%, transparent);
        font-weight: 600;
      }
      .icon {
        padding: 0.35rem 0.6rem;
        border-radius: 0.5rem;
        border: 1px solid color-mix(in srgb, CanvasText 30%, transparent);
        background: transparent;
        color: inherit;
      }
      .stage {
        position: relative;
        z-index: 2;
        min-height: 360px;
        display: grid;
        place-items: center;
        padding: 1rem;
        border-radius: 1rem;
        background: rgba(17, 19, 24, 0.85);
        border: 1px solid rgba(251, 191, 36, 0.16);
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.35);
        overflow: hidden;
      }
      .stage.idle,
      .stage.loading {
        min-height: 430px;
        background: radial-gradient(circle at 50% 38%, #1f2937, #0b0c10 75%);
      }
      /* The start screen. */
      .hero {
        grid-template-rows: auto auto;
        gap: 0.25rem;
        align-content: center;
      }
      .spawn {
        position: relative;
        height: 230px;
        display: grid;
        place-items: center;
      }
      .spawn::before {
        content: "";
        position: absolute;
        left: 50%;
        top: 50%;
        width: 900px;
        height: 900px;
        margin: -450px 0 0 -450px;
        background: repeating-radial-gradient(circle, transparent 0 29px, rgba(251, 191, 36, 0.07) 29px 30px);
        -webkit-mask: radial-gradient(circle, #000 20%, transparent 60%);
        mask: radial-gradient(circle, #000 20%, transparent 60%);
        pointer-events: none;
      }
      .ripple {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 420px;
        height: 420px;
        margin: -210px 0 0 -210px;
        border-radius: 50%;
        border: 1.5px solid rgba(251, 191, 36, 0.55);
        opacity: 0;
        animation: ripple 6s linear infinite;
      }
      .ripple:nth-child(2) { animation-delay: -2s; }
      .ripple:nth-child(3) { animation-delay: -4s; }
      @keyframes ripple {
        from { transform: scale(0.12); opacity: 0.9; }
        to { transform: scale(1); opacity: 0; }
      }
      .spawn-dot {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 14px;
        height: 14px;
        margin: -7px 0 0 -7px;
        border-radius: 50%;
        background: #fbbf24;
        box-shadow: 0 0 14px 3px rgba(251, 191, 36, 0.7);
        animation: beat 2s ease-in-out infinite;
      }
      @keyframes beat {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.35); }
      }
      .fan {
        position: relative;
        width: 104px;
        height: 163px;
      }
      .mini {
        position: absolute;
        inset: 0;
        border-radius: 11px;
        border: 3px solid;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.5);
        transition: transform 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.3);
      }
      .mini.rare {
        border-color: #3b82f6;
        background: linear-gradient(#3b82f6 0 20px, #15171c 20px);
        transform: translateX(-50px) rotate(-15deg);
      }
      .mini.epic {
        border-color: #a855f7;
        background: linear-gradient(#a855f7 0 20px, #15171c 20px);
        transform: translateX(50px) rotate(15deg);
      }
      .mini.front {
        border-color: #f59e0b;
        background:
          repeating-radial-gradient(circle, transparent 0 9px, rgba(251, 191, 36, 0.22) 9px 10px),
          radial-gradient(circle at 50% 45%, #1f2937, #0b0c10);
        box-shadow: 0 0 36px rgba(245, 158, 11, 0.55), 0 10px 26px rgba(0, 0, 0, 0.5);
        animation: float 4s ease-in-out infinite;
      }
      @keyframes float {
        0%, 100% { translate: 0 0; }
        50% { translate: 0 -7px; }
      }
      .hero:hover .mini.rare { transform: translateX(-66px) rotate(-21deg); }
      .hero:hover .mini.epic { transform: translateX(66px) rotate(21deg); }
      .hero-text {
        position: relative;
        display: grid;
        justify-items: center;
        gap: 0.7rem;
      }
      .kicker {
        font-size: 0.8rem;
        font-weight: 600;
        letter-spacing: 0.22em;
        text-transform: uppercase;
        color: #fbbf24;
      }
      .hero-go {
        font-size: 1.25rem;
        padding: 0.8rem 2.4rem;
        border-radius: 999px;
        animation: glow 2.6s ease-in-out infinite;
      }
      @keyframes glow {
        0%, 100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.45), 0 6px 24px rgba(245, 158, 11, 0.35); }
        50% { box-shadow: 0 0 0 10px rgba(251, 191, 36, 0), 0 6px 30px rgba(245, 158, 11, 0.55); }
      }
      .hero-seed {
        font-size: 0.8rem;
        opacity: 0.55;
      }
      /* Rarest possible target under the start button. */
      .target {
        position: relative;
        width: min(100%, 26rem);
        margin: 1.1rem auto 0;
        display: grid;
        gap: 0.4rem;
        font-size: 0.85rem;
        text-align: left;
      }
      .target-row {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
      }
      .target-row strong {
        color: #fbbf24;
        font-variant-numeric: tabular-nums;
      }
      .target-bar {
        height: 6px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.08);
        overflow: hidden;
      }
      .target-bar span {
        display: block;
        height: 100%;
        border-radius: inherit;
        background: linear-gradient(90deg, #f59e0b, #fde68a);
        box-shadow: 0 0 10px rgba(251, 191, 36, 0.6);
      }
      .target-note {
        font-size: 0.78rem;
      }
      .target-note a {
        color: #fbbf24;
      }
      .target-note .linklike {
        color: #fbbf24;
        font-size: inherit;
      }
      .rarest-dialog {
        border: none;
        padding: 1.5rem 1rem;
        background: transparent;
        color: #e5e7eb;
        max-width: 100vw;
        max-height: 100dvh;
        overflow: auto;
        text-align: center;
      }
      .rarest-dialog[open] {
        display: grid;
        justify-items: center;
        gap: 1rem;
      }
      .rarest-dialog::backdrop {
        background: rgba(5, 6, 9, 0.82);
        backdrop-filter: blur(4px);
      }
      .rarest-dialog p {
        margin: 0;
        max-width: 22rem;
        font-size: 0.85rem;
      }
      .rarest-dialog form {
        margin: 0;
      }
      .rarest-card {
        perspective: 1200px;
      }
      .rarest-card .life-card {
        width: min(300px, 86vw);
        margin: 0 auto;
      }
      /* Hyper-realistic: content note, risk switches and the memorial. */
      .risk-switches {
        display: flex;
        gap: 0.5rem;
        justify-content: center;
        flex-wrap: wrap;
        margin: -0.4rem 0 0.9rem;
      }
      .chip {
        font-size: 0.78rem;
        padding: 0.25rem 0.7rem;
        border-radius: 999px;
        border: 1px solid rgba(148, 180, 196, 0.35);
        background: transparent;
        color: #9ca3af;
      }
      .chip[aria-pressed="true"] {
        color: #cfe1ea;
        border-color: rgba(148, 180, 196, 0.8);
        background: rgba(148, 180, 196, 0.12);
      }
      .note-backdrop {
        position: fixed;
        inset: 0;
        z-index: 20;
        display: grid;
        place-items: center;
        padding: 1rem;
        background: rgba(5, 6, 9, 0.82);
        backdrop-filter: blur(4px);
      }
      .note {
        max-width: 30rem;
        display: grid;
        gap: 0.8rem;
        padding: 1.5rem;
        border-radius: 1rem;
        background: #11131a;
        border: 1px solid rgba(148, 180, 196, 0.3);
        box-shadow: 0 24px 70px rgba(0, 0, 0, 0.6);
        text-align: left;
      }
      .note h2 {
        margin: 0;
        font-size: 1.25rem;
        color: #cfe1ea;
      }
      .note p {
        margin: 0;
        font-size: 0.9rem;
        line-height: 1.5;
      }
      .risk-row {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        font-size: 0.9rem;
        cursor: pointer;
      }
      .note .buttons {
        display: flex;
        gap: 0.6rem;
        justify-content: flex-end;
        margin-top: 0.3rem;
      }
      .memorial {
        display: grid;
        justify-items: center;
        gap: 0.7rem;
        max-width: 28rem;
        margin: 2rem auto;
        text-align: center;
      }
      .memorial-mark {
        width: 3.5rem;
        height: 3.5rem;
      }
      .memorial-title {
        font-size: 1.3rem;
        font-weight: 700;
        color: #cfe1ea;
      }
      .memorial-where {
        font-size: 0.85rem;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: #94b4c4;
      }
      .memorial p {
        margin: 0;
        font-size: 0.88rem;
        line-height: 1.55;
      }
      .memorial .buttons {
        display: flex;
        gap: 0.6rem;
        margin-top: 0.4rem;
      }
      .new-best {
        margin-left: 0.5rem;
        padding: 0.1rem 0.55rem;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 700;
        color: #0b0c10;
        background: linear-gradient(90deg, #f59e0b, #fde68a);
      }
      @media (prefers-reduced-motion: reduce) {
        h1,
        .ripple,
        .spawn-dot,
        .mini.front,
        .hero-go {
          animation: none;
        }
        .ripple:nth-child(1) { opacity: 0.35; transform: scale(0.45); }
        .ripple:nth-child(2) { opacity: 0.2; transform: scale(0.75); }
        .ripple:nth-child(3) { display: none; }
        .mini { transition: none; }
      }
      @media (max-width: 30rem) {
        .stage.idle,
        .stage.loading { min-height: 380px; }
        .spawn { height: 200px; }
        .fan { transform: scale(0.85); }
      }
      .stage.playing {
        cursor: pointer;
      }
      .hold {
        position: absolute;
        left: 50%;
        bottom: 0.85rem;
        z-index: 4;
        transform: translateX(-50%);
        display: grid;
        gap: 0.35rem;
        padding: 0.4rem 0.9rem 0.45rem;
        border-radius: 999px;
        background: rgba(11, 12, 16, 0.78);
        border: 1px solid rgba(251, 191, 36, 0.3);
        font-size: 0.8rem;
        white-space: nowrap;
        pointer-events: none;
        animation: hold-in 0.3s ease-out;
      }
      .hold strong {
        color: #fbbf24;
      }
      .hold-bar {
        display: block;
        height: 3px;
        border-radius: 3px;
        background: rgba(251, 191, 36, 0.18);
        overflow: hidden;
      }
      .hold-bar i {
        display: block;
        height: 100%;
        background: #fbbf24;
        transform-origin: left;
        animation: hold-bar linear forwards;
      }
      @keyframes hold-bar {
        from { transform: scaleX(1); }
        to { transform: scaleX(0); }
      }
      @keyframes hold-in {
        from { opacity: 0; transform: translate(-50%, 6px); }
      }
      @media (prefers-reduced-motion: reduce) {
        .hold { animation: none; }
      }
      .anim {
        width: 100%;
        display: grid;
        place-items: center;
      }
      .intro {
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
        gap: 0.75rem;
        text-align: center;
      }
      .skipbar {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        margin: 0.5rem 0.25rem 1rem;
        font-size: 0.8rem;
        opacity: 0.6;
        min-height: 1.4rem;
      }
      .share {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
      }
      .secondary.small {
        padding: 0.3rem 0.7rem;
        font-size: 0.85rem;
      }
      .share-status {
        font-size: 0.85rem;
        word-break: break-all;
      }
      .skipbar:has(.share) {
        opacity: 1;
        align-items: center;
      }
      .linklike {
        border: 0;
        background: none;
        color: inherit;
        text-decoration: underline;
        padding: 0;
        font-size: inherit;
      }
      code {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      }
      ol {
        list-style: none;
        margin: 0;
        padding: 0;
        border-top: 1px solid color-mix(in srgb, CanvasText 15%, transparent);
      }
      li {
        padding: 0.75rem 0;
        border-bottom: 1px solid color-mix(in srgb, CanvasText 15%, transparent);
        animation: row-in 0.3s ease-out;
      }
      @keyframes row-in {
        from {
          opacity: 0;
          transform: translateY(-4px);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        li {
          animation: none;
        }
      }
      .row {
        display: grid;
        grid-template-columns: 7rem 1fr auto;
        gap: 0.75rem;
        align-items: baseline;
      }
      .stage-id {
        font-size: 0.8rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        opacity: 0.6;
      }
      .label {
        font-weight: 600;
      }
      .odds {
        font-variant-numeric: tabular-nums;
        text-align: right;
        white-space: nowrap;
      }
      .hint {
        display: inline-block;
        margin-left: 0.5rem;
        padding: 0 0.4rem;
        border-radius: 0.25rem;
        font-size: 0.7rem;
        font-weight: 600;
        text-transform: uppercase;
        vertical-align: middle;
      }
      .hint.rare { background: #2563eb22; color: #3b82f6; }
      .hint.epic { background: #9333ea22; color: #a855f7; }
      .hint.legendary { background: #d9770622; color: #f59e0b; }
      .hint.unscored {
        background: color-mix(in srgb, CanvasText 8%, transparent);
        color: color-mix(in srgb, CanvasText 60%, transparent);
        text-transform: none;
        font-weight: 500;
      }
      .modes {
        display: flex;
        justify-content: center;
        flex-wrap: wrap;
        gap: 0.4rem;
        margin-bottom: 0.4rem;
      }
      .mode {
        padding: 0.35rem 0.8rem;
        border-radius: 999px;
        border: 1px solid color-mix(in srgb, CanvasText 25%, transparent);
        background: transparent;
        color: inherit;
        font-size: 0.85rem;
      }
      .mode[aria-pressed="true"] {
        background: #fbbf24;
        color: #1f1300;
        border-color: #fbbf24;
        font-weight: 700;
      }
      .mode:disabled {
        cursor: not-allowed;
        opacity: 0.5;
      }
      .soon {
        margin-left: 0.35rem;
        font-size: 0.65rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
      .mode-blurb {
        margin: 0 0 1.25rem;
        text-align: center;
        font-size: 0.8rem;
        opacity: 0.6;
      }
      .info {
        margin: 0.35rem 0 0 7.75rem;
        font-size: 0.9rem;
        opacity: 0.8;
        white-space: pre-line;
      }
      .info a {
        color: inherit;
      }
      .total {
        margin-top: 1.5rem;
        font-size: 1.25rem;
        font-weight: 700;
      }
      .tier {
        display: inline-block;
        margin-right: 0.5rem;
        padding: 0.1rem 0.6rem;
        border-radius: 0.35rem;
        font-size: 0.85rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        vertical-align: middle;
        border: 1px solid currentColor;
      }
      .common { color: #9ca3af; }
      .uncommon { color: #22c55e; }
      .tier.rare, .tier-badge.rare { color: #3b82f6; }
      .tier.epic, .tier-badge.epic { color: #a855f7; }
      .tier.legendary, .tier-badge.legendary { color: #f59e0b; }
      .meta {
        margin-top: 2rem;
        font-size: 0.85rem;
        opacity: 0.6;
      }
      @media (max-width: 34rem) {
        .row { grid-template-columns: 1fr auto; }
        .stage-id { grid-column: 1 / -1; }
        .info { margin-left: 0; }
      }
    `,
  ];

  private renderSources(sources?: Source[]) {
    if (!sources?.length) return nothing;
    return html` Source:
      ${sources.map((s, i) => html`${i ? "; " : ""}<a href=${s.url} target="_blank" rel="noopener">${s.title}</a>`)}`;
  }

  private renderModes() {
    return html`<div class="modes" role="group" aria-label="Game mode">
        ${MODES.map(
          (m) => html`<button
            class="mode"
            aria-pressed=${m.id === this.mode.id}
            ?disabled=${!m.ready}
            title=${m.ready ? m.blurb : `${m.blurb} Coming soon.`}
            @click=${() => this.setMode(m.id)}
          >
            ${m.name}${m.ready ? nothing : html`<span class="soon">soon</span>`}
          </button>`,
        )}
      </div>
      <p class="mode-blurb">${this.mode.blurb}</p>
      ${this.mode.contentNote && this.hyper.accepted
        ? html`<div class="risk-switches" role="group" aria-label="What this mode rolls">
            ${(
              [
                ["pregnancyLoss", "Miscarriage"],
                ["childDeath", "Stillbirth and child death"],
              ] as const
            ).map(
              ([key, label]) => html`<button
                class="chip"
                aria-pressed=${this.hyper[key]}
                @click=${() => this.setRisk(key, !this.hyper[key])}
                title=${this.hyper[key] ? `Leave ${label.toLowerCase()} out` : `Include ${label.toLowerCase()}`}
              >
                ${this.hyper[key] ? "✓" : "✕"} ${label}
              </button>`,
            )}
          </div>`
        : nothing}`;
  }

  private renderControls() {
    const { speed, muted } = this.settings;
    return html`<div class="controls">
      ${this.atHome || this.phase === "loading"
        ? nothing
        : html`<button class="icon home" @click=${this.goHome} title="Back to the start screen" aria-label="Back to the start screen">
            ← Start
          </button>`}
      <button
        class=${this.phase === "idle" && this.life ? "secondary" : "primary"}
        @click=${this.reborn}
        ?disabled=${!this.data}
        title="Roll a new random life"
      >
        Be reborn
      </button>
      <span class="many" title=${this.racing ? "Not in Impossible mode: every life there needs its own race." : "Roll several lives at once"}>
        <button class="secondary" @click=${this.rollMany} ?disabled=${!this.data || this.racing}>Roll ×${this.batchSize}</button>
        <select
          aria-label="How many lives"
          .value=${String(this.batchSize)}
          ?disabled=${this.racing}
          @change=${(e: Event) => (this.batchSize = Number((e.target as HTMLSelectElement).value))}
        >
          ${[10, 25, 50].map((n) => html`<option value=${n} ?selected=${n === this.batchSize}>${n}</option>`)}
        </select>
      </span>
      ${this.life && this.phase === "done"
        ? html`<button class="secondary" @click=${this.watch}>Replay</button>`
        : nothing}
      <span class="spacer"></span>
      ${this.mode.race
        ? html`<button
            class="icon mode-toggle"
            aria-pressed=${this.settings.impossible}
            @click=${this.toggleImpossible}
            title="Play the sperm race yourself. Lose it and the life is never born."
          >
            Impossible mode
          </button>`
        : nothing}
      <div class="segmented" role="group" aria-label="Animation speed">
        ${SPEEDS.map(
          (s) => html`<button aria-pressed=${speed === s} @click=${() => this.setSpeed(s)}>
            ${s[0].toUpperCase() + s.slice(1)}
          </button>`,
        )}
      </div>
      <button class="icon" @click=${this.toggleMute} aria-pressed=${muted} title=${muted ? "Unmute" : "Mute"}>
        ${muted ? "🔇" : "🔊"}
      </button>
    </div>`;
  }

  /** The small gold target beside the title (same drawing as the site icon). */
  private renderSpawnMark() {
    return html`<svg class="mark" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="22" fill="none" stroke="#fbbf24" stroke-width="3.5" opacity="0.35" />
      <circle cx="32" cy="32" r="14" fill="none" stroke="#fbbf24" stroke-width="3.5" opacity="0.7" />
      <circle cx="32" cy="32" r="6.5" fill="#fbbf24" />
    </svg>`;
  }

  /** Rings rippling out from a spawn point, with three life cards fanned over it. */
  private renderSpawn(cards: boolean) {
    return html`<div class="spawn" aria-hidden="true">
      <span class="ripple"></span><span class="ripple"></span><span class="ripple"></span>
      ${cards
        ? html`<div class="fan">
            <div class="mini rare"></div>
            <div class="mini epic"></div>
            <div class="mini front"><span class="spawn-dot"></span></div>
          </div>`
        : html`<span class="spawn-dot"></span>`}
    </div>`;
  }

  /** The start screen: a life is ready and waiting to be born. */
  private renderHero(seed: string) {
    return html`<div class="intro hero">
      ${this.renderSpawn(true)}
      <div class="hero-text">
        <div class="kicker">${this.racing ? "Win the race to be born" : "Your next life is ready"}</div>
        <button class="primary hero-go" @click=${this.watch}>▶ Be born</button>
        <div class="muted hero-seed">Life <code>${seed}</code></div>
      </div>
      ${this.renderTarget()}
    </div>`;
  }

  /** The rarest possible life as a target, with your best so far. */
  private renderTarget() {
    const rarest = this.rarest;
    if (!rarest) return nothing;
    const best = this.best;
    const max = -rarest.log10Odds;
    const pct = best ? Math.min(100, Math.max(2, (-best.log10Odds / max) * 100)) : 0;
    return html`<div class="target">
      <div class="target-row">
        <span>Your best <strong>${best ? formatScore(best.log10Odds) : "–"}</strong></span>
        <span>Rarest possible <strong>${formatScore(rarest.log10Odds)}</strong></span>
      </div>
      <div class="target-bar" role="img" aria-label=${best
        ? `Your best is ${formatScore(best.log10Odds)} of a possible ${formatScore(rarest.log10Odds)}`
        : `No best yet. Rarest possible is ${formatScore(rarest.log10Odds)}`}>
        <span style="width: ${pct}%"></span>
      </div>
      <div class="target-note muted">
        ${best
          ? html`<a href=${hashFor(best.seed, this.mode.id)}>Replay your best</a> · `
          : html`Watch a life to the end to set your best · `}
        <button class="linklike" @click=${this.showRarest}>See the rarest life</button>
      </div>
    </div>`;
  }

  /** Opens the rarest possible life as a card, in a dialog above the page. */
  private showRarest() {
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>(".rarest-dialog");
    const slot = dialog?.querySelector<HTMLElement>(".rarest-card");
    if (!dialog || !slot || !this.rarest) return;
    const life = rarestLife(this.stages, this.rarest);
    const thresholds = this.modeTiers?.thresholds;
    const card = buildLifeCard(life, thresholds ? tierFor(life.log10Odds, thresholds) : null, { cardNo: "Rarest" });
    attachTilt(card, prefersReducedMotion());
    slot.replaceChildren(card.el);
    dialog.showModal();
    if (!prefersReducedMotion()) gsap.fromTo(card.el, { opacity: 0, y: 30, scale: 0.92 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: "back.out(1.6)" });
  }

  private renderRarestDialog() {
    return html`<dialog
      class="rarest-dialog"
      aria-label="The rarest possible life"
      @click=${(e: Event) => {
        // A click on the backdrop (the dialog itself, not its contents) closes it.
        if (e.target === e.currentTarget) (e.currentTarget as HTMLDialogElement).close();
      }}
    >
      <div class="kicker">The rarest possible life · ${this.mode.name}</div>
      <div class="rarest-card"></div>
      <p class="muted">Every roll lands on its least likely result, given the rolls before it.</p>
      <form method="dialog"><button class="secondary">Close</button></form>
    </dialog>`;
  }

  /**
   * The content note for Hyper-realistic mode, with the two switches. It appears
   * before the mode is entered, and the choice is remembered.
   */
  private renderContentNote(mode: ModeConfig) {
    return html`<div class="note-backdrop">
      <div class="note" role="dialog" aria-modal="true" aria-labelledby="note-title">
        <h2 id="note-title">${mode.name}</h2>
        <p>
          This mode rolls what a pregnancy and a small child really face: miscarriage, stillbirth, a mother who does not
          survive the birth, and death in the first month or before age five. It uses real rates for the country you are
          born in.
        </p>
        <p class="muted">
          These are shown plainly, with no sound, no colours and no score. Some of them may be close to home. You can
          leave either group out now, or change it later.
        </p>
        <label class="risk-row">
          <input
            type="checkbox"
            .checked=${this.hyper.pregnancyLoss}
            @change=${(e: Event) => (this.hyper = { ...this.hyper, pregnancyLoss: (e.target as HTMLInputElement).checked })}
          />
          <span>Include miscarriage</span>
        </label>
        <label class="risk-row">
          <input
            type="checkbox"
            .checked=${this.hyper.childDeath}
            @change=${(e: Event) => (this.hyper = { ...this.hyper, childDeath: (e.target as HTMLInputElement).checked })}
          />
          <span>Include stillbirth and the death of a child</span>
        </label>
        <div class="buttons">
          <button class="secondary" @click=${() => (this.noteFor = null)}>Not now</button>
          <button class="primary" @click=${this.acceptNote}>Enter ${mode.name}</button>
        </div>
      </div>
    </div>`;
  }

  /** A life that ended early: a quiet card with the facts, and no score. */
  private renderMemorial(life: Life) {
    const ended = life.endedAt!;
    const result = life.results.find((r) => r.stageId === ended);
    const country = life.state.country;
    return html`<div class="memorial">
      <svg class="memorial-mark" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="22" fill="none" stroke="#94b4c4" stroke-width="2" opacity="0.35" />
        <circle cx="32" cy="32" r="13" fill="none" stroke="#94b4c4" stroke-width="2" opacity="0.6" />
      </svg>
      <div class="memorial-title">${ENDED_TITLE[ended] ?? result?.label}</div>
      ${country ? html`<div class="memorial-where">${country.name}</div>` : nothing}
      <p>${result?.info || ENDED_NOTE[ended] || ""}</p>
      <div class="buttons">
        <button class="primary" @click=${this.reborn}>Be reborn</button>
        <button class="secondary" @click=${this.goHome}>Back to start</button>
      </div>
    </div>`;
  }

  private renderLost(o: RaceOutcome) {
    const { wins, attempts } = this.raceStats;
    return html`<div class="intro lost-screen">
      <div class="kicker">Impossible mode</div>
      <div class="big">This life was never born</div>
      <div>${RESULT_TEXT[o.result as Exclude<RaceResult, "won">]} (${o.time.toFixed(1)} s)</div>
      <div class="muted">Attempt ${this.attempts} at this life · won ${wins} of ${attempts} races overall</div>
      <div class="buttons">
        <button class="primary" @click=${this.tryAgain}>Try again</button>
        <button class="secondary" @click=${this.reborn}>Be reborn</button>
      </div>
      <button class="linklike" @click=${this.toggleImpossible}>Turn off Impossible mode and watch this life</button>
    </div>`;
  }

  render() {
    const { life, phase, tiers, modeTiers } = this;
    const tier = this.tier;
    const tiersStale = tiers && this.data && tiers.gameVersion !== gameVersion(this.data);

    return html`
      <div class="dim"></div>
      <canvas class="particles"></canvas>

      <header class="masthead">
        <a class="home-link" href="/" @click=${this.goHome} title="Back to the start screen">
          ${this.renderSpawnMark()}
          <h1>Spawn Point</h1>
        </a>
      </header>
      <p class="sub">Be born again as anyone on Earth. Every roll uses real-world odds.</p>
      ${this.error ? html`<p>Could not load the game data: ${this.error}</p>` : nothing}
      ${this.renderModes()}
      ${this.calculating && this.data
        ? html`<rarity-calculator
            .data=${this.data}
            .thresholds=${this.tiers?.modes?.arcade?.thresholds ?? null}
            .params=${this.calcParams}
          ></rarity-calculator>`
        : nothing}
      <div class="rolled" ?hidden=${this.calculating}>
      ${this.renderControls()}

      ${this.batch ? this.renderBatch(this.batch) : nothing}
      <div class="stage ${phase}" ?hidden=${!!this.batch} @click=${this.onStageClick}>
        <div class="anim"></div>
        ${phase === "loading"
          ? html`<div class="intro hero">${this.renderSpawn(false)}<div class="kicker">Loading…</div></div>`
          : nothing}
        ${phase === "idle" && life ? this.renderHero(life.seed) : nothing}
        ${phase === "done" && life?.endedAt ? this.renderMemorial(life) : nothing}
        ${phase === "lost" && life && this.lostRace ? this.renderLost(this.lostRace) : nothing}
        ${this.hold
          ? html`<div class="hold" role="status">
              <span>Next in ${this.hold.left} s · <strong>click to continue</strong></span>
              <span class="hold-bar"><i style="animation-duration: ${this.hold.total}s"></i></span>
            </div>`
          : nothing}
      </div>
      <div class="skipbar" ?hidden=${!!this.batch}>
        ${phase === "playing" && this.raceGame
          ? html`<span>Impossible mode: no skipping</span>
              <button class="linklike" @click=${this.giveUp}>Give up (Esc)</button>`
          : phase === "playing"
          ? html`<span>${this.hold ? "Click the stage or press Space for the next stage" : "Click the stage or press Space to skip"}</span>
              <button class="linklike" @click=${this.skipAllNow}>Skip to the end (Esc)</button>`
          : life && phase === "done"
            ? html`<div class="share">
                <button class="secondary small" @click=${this.copyLink}>🔗 Copy link</button>
                ${this.hasExtras
                  ? html`<button
                      class="secondary small"
                      aria-pressed=${this.settings.extraCards}
                      @click=${this.toggleExtraCards}
                      title="Health and trait results are never scored. Choose whether their cards are dealt."
                    >
                      ${this.settings.extraCards ? "Hide extra cards" : "Show extra cards"}
                    </button>`
                  : nothing}
                ${"share" in navigator
                  ? html`<button class="secondary small" @click=${this.share}>Share…</button>`
                  : nothing}
                <span class="share-status" role="status">${this.shareStatus ?? ""}</span>
              </div>
              <span>Seed <code>${life.seed}</code></span>`
            : life
              ? html`<span>Seed <code>${life.seed}</code></span>`
              : nothing}
      </div>

      ${life
        ? html`<ol>
            ${life.results.slice(0, this.revealed).map(
              (r) => html`<li>
                <div class="row">
                  <span class="stage-id">${r.stageId.replace(/([A-Z])/g, " $1")}</span>
                  <span class="label"
                    >${r.label}${r.kind !== "neutral"
                      ? html`<span class="hint unscored" title="Health and loss results are shown but never scored">not scored</span>`
                      : r.rarityHint && r.rarityHint !== "common"
                        ? html`<span class="hint ${r.rarityHint}">${r.rarityHint}</span>`
                        : nothing}</span
                  >
                  <span class="odds">${formatChance(r.probability)}</span>
                </div>
                ${r.stageId === "sperm" && this.racedTime !== undefined
                  ? html`<p class="info"><strong>You swam it yourself</strong> in Impossible mode, in ${this.racedTime.toFixed(1)} s.</p>`
                  : r.info || r.sources?.length
                    ? html`<p class="info">${r.info ?? ""}${this.renderSources(r.sources)}</p>`
                    : nothing}
              </li>`,
            )}
          </ol>`
        : nothing}
      ${life && phase === "done" && !life.endedAt
        ? html`<p class="total">
            ${tier ? html`<span class="tier ${tier}">${tier}</span>` : nothing}
            ${formatOneIn(life.log10Odds)} · Rarity ${formatScore(life.log10Odds)}
            ${this.newBest ? html`<span class="new-best">New personal best</span>` : nothing}
          </p>`
        : nothing}

      </div>

      ${this.noteFor ? this.renderContentNote(this.noteFor) : nothing}
      ${this.renderRarestDialog()}
      <p class="meta" ?hidden=${this.calculating}>
        ${this.rarest
          ? html`Rarest possible: ${formatOneIn(this.rarest.log10Odds)} (Rarity ${formatScore(this.rarest.log10Odds)})<br />`
          : nothing}
        ${modeTiers
          ? html`${this.mode.name} tiers: uncommon ${modeTiers.thresholds.uncommon}, rare ${modeTiers.thresholds.rare},
              epic ${modeTiers.thresholds.epic}, legendary ${modeTiers.thresholds.legendary}+${tiersStale
                ? html` <strong>(out of date: run npm run simulate)</strong>`
                : nothing}<br />`
          : tiers
            ? html`<strong>No tiers for ${this.mode.name} yet: run npm run simulate</strong><br />`
            : nothing}
        ${this.raceStats.attempts
          ? html`Impossible mode: won ${this.raceStats.wins} of ${this.raceStats.attempts}
              ${this.raceStats.best !== null ? html` · best ${this.raceStats.best.toFixed(1)} s` : nothing}<br />`
          : nothing}
        ${this.data ? html`Game version <code>${gameVersion(this.data)}</code>` : nothing}
      </p>
    `;
  }
}

customElements.define("rebirth-app", RebirthApp);
