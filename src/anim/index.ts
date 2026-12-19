import type { GameData } from "../data/types.ts";
import { animateBirthday } from "./birthday.ts";
import {
  createBirthSettingAnimator,
  createHandednessAnimator,
  createHeightAnimator,
  createSiblingsAnimator,
} from "./body.ts";
import type { Animator } from "./context.ts";
import { createCountryAnimator } from "./country.ts";
import { animateColourVision, createHealthAnimator } from "./health.ts";
import {
  animateAgeFive,
  animateMotherSurvives,
  animateNewborn,
  animatePregnancyLoss,
  animatePreterm,
  animateStillbirth,
  createMotherAgeAnimator,
} from "./risks.ts";
import { animateSex } from "./sex.ts";
import { animateSperm } from "./sperm.ts";
import { animateTwins } from "./twins.ts";
import { animateVariation } from "./variation.ts";
import { createTraitsAnimator } from "./traits.ts";
import { createWealthAnimator } from "./wealth.ts";

/** One animator per stage id. Stages without one simply appear in the list. */
export function createAnimators(data: GameData): Record<string, Animator> {
  return {
    sperm: animateSperm,
    country: createCountryAnimator(data.countries.countries),
    sex: animateSex,
    variation: animateVariation,
    twins: animateTwins,
    birthday: animateBirthday,
    wealth: createWealthAnimator(data.wealth),
    health: createHealthAnimator(data.health),
    colourVision: animateColourVision,
    traits: createTraitsAnimator(data.traits),
    birthSetting: createBirthSettingAnimator(data.body),
    siblings: createSiblingsAnimator(data.body),
    handedness: createHandednessAnimator(data.body),
    height: createHeightAnimator(data.body),
    // Hyper-realistic mode only: these stages exist once risks.json is loaded.
    ...(data.risks
      ? {
          motherAge: createMotherAgeAnimator(data.risks),
          preterm: animatePreterm,
          pregnancyLoss: animatePregnancyLoss,
          stillbirth: animateStillbirth,
          motherSurvives: animateMotherSurvives,
          newborn: animateNewborn,
          ageFive: animateAgeFive,
        }
      : {}),
  };
}
