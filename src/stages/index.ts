import type { GameData } from "../data/types.ts";
import type { Stage } from "../engine/types.ts";
import { birthdayStage } from "./birthday.ts";
import { createCountryStage } from "./country.ts";
import {
  createBirthSettingStage,
  createHandednessStage,
  createHeightStage,
  createSiblingsStage,
} from "./body.ts";
import { createColourVisionStage, createHealthStage } from "./health.ts";
import {
  ALL_RISKS,
  createAgeFiveStage,
  createMotherAgeStage,
  createMotherSurvivesStage,
  createNewbornStage,
  createPregnancyLossStage,
  createPretermStage,
  createStillbirthStage,
  type RiskOptions,
} from "./risks.ts";
import { createSexStage } from "./sex.ts";
import { spermStage } from "./sperm.ts";
import { createTraitsStage } from "./traits.ts";
import { createTwinsStage } from "./twins.ts";
import { createVariationStage } from "./variation.ts";
import { createWealthStage } from "./wealth.ts";

/**
 * Bump when a change alters existing lives (how a stage rolls, or how seeds map to
 * rolls). Adding a stage no longer does: each stage has its own random stream.
 */
export const ENGINE_VERSION = "3";

/**
 * Every stage, in game order. Modes pick and order the ones they use (see modes.ts).
 * The Hyper-realistic ones only exist once risks.json is loaded, which happens when
 * the player enters that mode.
 */
export function createStages(data: GameData, risks: RiskOptions = ALL_RISKS): Stage[] {
  const hyper = data.risks
    ? ([
        createMotherAgeStage(data.risks),
        createPregnancyLossStage(data.risks, risks),
        createPretermStage(data.risks),
        createStillbirthStage(data.risks, risks),
        createMotherSurvivesStage(data.risks),
        createNewbornStage(data.risks, risks),
        createAgeFiveStage(data.risks, risks),
      ] as Stage[])
    : [];
  return [
    spermStage,
    createCountryStage(data.countries, data.history),
    createSexStage(data.countries, data.history),
    createVariationStage(data.variations),
    createTwinsStage(data.twins),
    birthdayStage,
    createWealthStage(data.wealth),
    createHealthStage(data.health, data.risks),
    createColourVisionStage(data.health),
    createTraitsStage(data.traits),
    createBirthSettingStage(data.body),
    createSiblingsStage(data.body),
    createHandednessStage(data.body),
    createHeightStage(data.body),
    ...hyper,
  ] as Stage[];
}

export function gameVersion(data: GameData): string {
  return `${ENGINE_VERSION}+${data.dataVersion}`;
}
