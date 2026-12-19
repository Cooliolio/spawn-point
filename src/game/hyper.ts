import { ALL_RISKS, type RiskOptions } from "../stages/risks.ts";

/**
 * What the player agreed to see in Hyper-realistic mode, kept in localStorage.
 * `accepted` is set once they pass the content note; the two switches stay
 * editable afterwards.
 */
export interface HyperChoice extends RiskOptions {
  accepted: boolean;
}

const KEY = "rebirth.hyper.v1";

export const HYPER_DEFAULT: HyperChoice = { accepted: false, ...ALL_RISKS };

export function loadHyperChoice(): HyperChoice {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<HyperChoice> | null;
    if (!s) return HYPER_DEFAULT;
    return {
      accepted: s.accepted === true,
      pregnancyLoss: typeof s.pregnancyLoss === "boolean" ? s.pregnancyLoss : true,
      childDeath: typeof s.childDeath === "boolean" ? s.childDeath : true,
    };
  } catch {
    return HYPER_DEFAULT;
  }
}

export function saveHyperChoice(c: HyperChoice): HyperChoice {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    // Storage disabled: the choice just won't persist.
  }
  return c;
}

/** The stage that ended a life, in words for the memorial card. */
export const ENDED_TITLE: Record<string, string> = {
  pregnancyLoss: "This pregnancy ended in miscarriage",
  stillbirth: "This baby was stillborn",
  newborn: "This life ended in its first month",
  ageFive: "This life ended before its fifth birthday",
};

/**
 * The fallback line under the title, for the rare case where the stage itself has
 * no text. Never graphic, never blaming.
 */
export const ENDED_NOTE: Record<string, string> = {
  pregnancyLoss:
    "Miscarriage is common and is almost never anyone's fault. Most people who have one go on to have a child later.",
  stillbirth: "Most stillbirths happen where there is little care during labour, and most of those could be prevented by it.",
  newborn: "Most newborn deaths come from being born early, from problems during birth, or from infections. Most are preventable.",
  ageFive: "After the first month the main causes are pneumonia, diarrhoea and malaria. All three can be treated.",
};
