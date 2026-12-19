import type { Family, HeightBand } from "../stages/body.ts";
import type { AgeBand } from "../data/risk-types.ts";
import type { Country, HealthConditionId, Sex, Source, Variation, WealthClass } from "../data/types.ts";
import type { Rng } from "./rng.ts";

export type RarityHint = "common" | "rare" | "epic" | "legendary";
export type Chapter = "birth" | "circumstances" | "traits" | "life";

/**
 * neutral: country, sex, twins, birthday, wealth … (scored)
 * health: conditions at birth, disabilities, illnesses survived (shown, never scored)
 * trait: body and genetic traits you are born with (shown, never scored)
 * loss: pregnancy loss, stillbirth, death of a child or mother (shown, never scored)
 */
export type OutcomeKind = "neutral" | "health" | "trait" | "loss";

export interface Birthday {
  month: number; // 1–12
  day: number; // 1–31
}

/** Built up as stages run, so later stages can depend on earlier ones. */
export interface LifeState {
  /**
   * Set only in the calculator: country shares, sex ratio and the calendar then use
   * that year. Rolled lives are born today and leave it unset.
   */
  birthYear?: number;
  sperm?: "won";
  country?: Country;
  sex?: Sex;
  /** null = no variation (typical). */
  variation?: Variation | null;
  twin?: boolean;
  birthday?: Birthday;
  /** Global wealth class of the household you're born into. */
  wealth?: WealthClass;
  /** Conditions present at birth (Normal mode); empty = none of them. */
  health?: HealthConditionId[];
  /** Colour vision deficiency (Normal mode). */
  colourVision?: boolean;
  /** Traits carried (Normal mode); empty = none of them. */
  traits?: string[];
  /** Hyper-realistic mode. */
  motherAge?: AgeBand;
  pregnancyLoss?: boolean;
  preterm?: boolean;
  stillbirth?: boolean;
  motherSurvives?: boolean;
  /** False = this life ended in its first 28 days. */
  newborn?: boolean;
  /** False = this life ended before its fifth birthday. */
  ageFive?: boolean;
  /** Body and family (Normal and Hyper). */
  height?: HeightBand;
  /** True = left-handed. */
  handedness?: boolean;
  siblings?: Family;
  /** True = someone trained was there at the birth. */
  birthSetting?: boolean;
}

export type StateKey = keyof LifeState;

export interface Outcome<T> {
  value: T;
  /** Chance of this outcome given earlier results (0..1). */
  probability: number;
}

/** One line on a companion card (health, and later body or circumstances). */
export interface CardLine {
  label: string;
  value: string;
  /** Small text on the right, e.g. how common it is: "1 in 106". */
  note?: string;
  /** Highlight the line (e.g. a condition that was found). */
  marked?: boolean;
}

export interface StageResult<T = unknown> extends Outcome<T> {
  label: string;
  /** Lines for a companion card, when the result belongs on one. */
  details?: CardLine[];
  /** Shorter form for the life card, when the label is too long. */
  short?: string;
  /** Only neutral results count toward the rarity score and leaderboards. */
  kind: OutcomeKind;
  /**
   * This life stops here: the stages after it never roll (Hyper mode's losses).
   * The result still shows, and the ones already rolled still count.
   */
  endsRun?: boolean;
  rarityHint?: RarityHint;
  /** Optional short explainer shown on a card. */
  info?: string;
  sources?: Source[];
}

export interface Stage<T = unknown> {
  id: string;
  chapter: Chapter;
  /** Where the value is stored in LifeState. */
  key: StateKey;
  /** Kind of every result this stage produces. Defaults to neutral. */
  kind: OutcomeKind;
  /** Skipping only skips the animation; the roll still happens and counts. */
  skippable?: boolean;
  /**
   * A fixed stage has outcomes that deliberately do not sum to 1 (e.g. "you won
   * the sperm race": 1 in 250M, with no other outcome in which you exist).
   */
  fixed?: boolean;
  /**
   * The LifeState keys this stage's outcomes depend on. Lets the rarest-possible
   * search memoise. Leave undefined to mean "may depend on anything".
   */
  dependsOn?: StateKey[];
  /** True if any outcome of this stage can end the life (Hyper mode's losses). */
  canEndRun: boolean;
  roll(state: LifeState, rng: Rng): StageResult<T>;
  outcomes(state: LifeState): Outcome<T>[];
  /** The full result for a given outcome: label, info, kind. Used by the calculator. */
  resultFor(state: LifeState, outcome: Outcome<T>): StageResult<T>;
}
