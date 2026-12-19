import type { GameData } from "../data/types.ts";
import type { Stage } from "../engine/types.ts";
import { birthdayStage } from "./birthday.ts";
import { createCountryStage } from "./country.ts";
import { createColourVisionStage, createHealthStage } from "./health.ts";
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

/** Every stage, in game order. Modes pick and order the ones they use (see modes.ts). */
export function createStages(data: GameData): Stage[] {
  return [
    spermStage,
    createCountryStage(data.countries, data.history),
    createSexStage(data.countries, data.history),
    createVariationStage(data.variations),
    createTwinsStage(data.twins),
    birthdayStage,
    createWealthStage(data.wealth),
    createHealthStage(data.health),
    createColourVisionStage(data.health),
    createTraitsStage(data.traits),
  ] as Stage[];
}

export function gameVersion(data: GameData): string {
  return `${ENGINE_VERSION}+${data.dataVersion}`;
}
