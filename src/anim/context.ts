import type { Sfx } from "../audio/sfx.ts";
import type { Life, StageOutcome } from "../engine/pipeline.ts";
import type { Fx } from "./fx.ts";

export interface AnimContext {
  sfx: Sfx;
  fx: Fx;
  reducedMotion: boolean;
  /**
   * True while a timeline is being fast-forwarded (skip). Side effects that can't be
   * "rewound" (sounds, particle bursts) check this and do nothing.
   */
  skipping: boolean;
}

export interface StageAnimation {
  /** Built paused; the shell plays it, scales it for speed, and fast-forwards it on skip. */
  tl: gsap.core.Timeline;
  /** Skipping jumps here first (e.g. the sperm race jumps to the flash) instead of the end. */
  skipTo?: string;
}

/**
 * Builds the DOM for one stage's reveal inside `el` and returns its timeline,
 * or null when the stage has nothing to show (e.g. not a twin).
 */
export type Animator = (el: HTMLElement, result: StageOutcome, life: Life, ctx: AnimContext) => StageAnimation | null;

/** Wraps a side effect so it does nothing while skipping. */
export function side(ctx: AnimContext, fn: () => void): () => void {
  return () => {
    if (!ctx.skipping) fn();
  };
}
