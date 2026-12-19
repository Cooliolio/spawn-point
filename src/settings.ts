import { DEFAULT_MODE, playableMode, type ModeId } from "./modes.ts";

export type Speed = "normal" | "fast" | "instant";
export const SPEEDS: Speed[] = ["normal", "fast", "instant"];

export interface Settings {
  speed: Speed;
  muted: boolean;
  /** Impossible mode: you play the sperm race yourself. */
  impossible: boolean;
  /** Last game mode picked. A mode in a link wins over this. */
  mode: ModeId;
  /** Deal the companion cards (health, traits) beside the life card. On by default; never scored. */
  extraCards: boolean;
}

/** Timeline time scale per speed. Instant skips animations entirely. */
export const TIME_SCALE: Record<Exclude<Speed, "instant">, number> = { normal: 1, fast: 2.5 };

const KEY = "rebirth.settings.v1";

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Saved settings win; otherwise reduced-motion users start on Fast. */
export function loadSettings(): Settings {
  const defaults: Settings = { speed: prefersReducedMotion() ? "fast" : "normal", muted: false, impossible: false, mode: DEFAULT_MODE, extraCards: true };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Settings> | null;
    if (!saved) return defaults;
    return {
      speed: SPEEDS.includes(saved.speed as Speed) ? (saved.speed as Speed) : defaults.speed,
      muted: typeof saved.muted === "boolean" ? saved.muted : defaults.muted,
      impossible: typeof saved.impossible === "boolean" ? saved.impossible : defaults.impossible,
      mode: playableMode(saved.mode).id,
      extraCards: typeof saved.extraCards === "boolean" ? saved.extraCards : defaults.extraCards,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private mode or storage disabled: settings just won't persist.
  }
}
