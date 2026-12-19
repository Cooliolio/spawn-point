import type { Stage } from "./engine/types.ts";

export type ModeId = "arcade" | "normal" | "hyper" | "calculator";

/** A mode is a list of stages plus how they're played and presented. */
export interface ModeConfig {
  id: ModeId;
  name: string;
  blurb: string;
  /** Stage ids, in order. */
  stages: string[];
  /** roll: the game rolls each stage. pick: the player picks their own answers. */
  input: "roll" | "pick";
  leaderboard: boolean;
  /** Shows a content note before entering (hyper-realistic). */
  contentNote?: boolean;
  /** Whether Impossible mode (playing the sperm race) can be switched on. */
  race: boolean;
  /** False until the mode has its stages; the picker shows it as coming soon. */
  ready: boolean;
}

const ARCADE_STAGES = ["sperm", "country", "sex", "variation", "twins", "birthday", "wealth"];

export const MODES: ModeConfig[] = [
  {
    id: "arcade",
    name: "Arcade",
    blurb: "Fast, neutral rolls: country, sex, twins, birthday, wealth.",
    stages: ARCADE_STAGES,
    input: "roll",
    leaderboard: true,
    race: true,
    ready: true,
  },
  {
    id: "normal",
    name: "Normal",
    blurb: "Arcade plus the body and family you are born into, and the conditions and traits you carry. Health is shown neutrally and never scored.",
    stages: [...ARCADE_STAGES, "birthSetting", "siblings", "health", "colourVision", "traits", "handedness", "height"],
    input: "roll",
    leaderboard: true,
    race: true,
    ready: true,
  },
  {
    id: "hyper",
    name: "Hyper-realistic",
    blurb: "Everything a pregnancy and a small child really face, shown plainly. Behind a content note.",
    // The pregnancy arc runs first: anything that ends the life stops the rest.
    stages: [
      "sperm",
      "country",
      "motherAge",
      "pregnancyLoss",
      "preterm",
      "stillbirth",
      "motherSurvives",
      "sex",
      "variation",
      "twins",
      "birthday",
      "wealth",
      "birthSetting",
      "siblings",
      "health",
      "colourVision",
      "traits",
      "handedness",
      "height",
      "newborn",
      "ageFive",
    ],
    input: "roll",
    leaderboard: false,
    contentNote: true,
    race: true,
    ready: true,
  },
  {
    id: "calculator",
    name: "How rare am I?",
    blurb: "Pick your own answers and see how rare your life is. Stays in your browser.",
    stages: ARCADE_STAGES,
    input: "pick",
    leaderboard: false,
    race: false,
    ready: true,
  },
];

export const DEFAULT_MODE: ModeId = "arcade";

export function modeById(id: string | null | undefined): ModeConfig | undefined {
  return MODES.find((m) => m.id === id);
}

/** The mode to use for an id from a link or saved settings: unknown or unfinished modes fall back to Arcade. */
export function playableMode(id: string | null | undefined): ModeConfig {
  const m = modeById(id);
  return m && m.ready ? m : modeById(DEFAULT_MODE)!;
}

/** The mode's stages, in its order. Throws if a mode names a stage that doesn't exist. */
export function stagesForMode(mode: ModeConfig, all: Stage[]): Stage[] {
  return mode.stages.map((id) => {
    const s = all.find((x) => x.id === id);
    if (!s) throw new Error(`Mode ${mode.id} uses unknown stage "${id}"`);
    return s;
  });
}
