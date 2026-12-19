import type { CountriesFile, GameData, HealthFile, HistoryFile, TraitsFile, TwinsFile, VariationsFile, WealthFile } from "./types.ts";
import type { BodyFile } from "./body-types.ts";
import type { RisksFile } from "./risk-types.ts";
import type { TiersFile } from "../engine/tiers.ts";

/** Loads the generated JSON. `read` fetches in the browser and reads files in Node. */
export async function loadGameData(read: (file: string) => Promise<unknown>): Promise<GameData> {
  const [countries, variations, twins, wealth, health, traits, body, version] = await Promise.all([
    read("countries.json") as Promise<CountriesFile>,
    read("variations.json") as Promise<VariationsFile>,
    read("twins.json") as Promise<TwinsFile>,
    read("wealth.json") as Promise<WealthFile>,
    read("health.json") as Promise<HealthFile>,
    read("traits.json") as Promise<TraitsFile>,
    read("body.json") as Promise<BodyFile>,
    read("version.json") as Promise<{ dataVersion: string }>,
  ]);
  return { countries, variations, twins, wealth, health, traits, body, dataVersion: version.dataVersion };
}

export const fetchFromPublic = (base = `${import.meta.env?.BASE_URL ?? "/"}data/`) => async (file: string) => {
  const res = await fetch(base + file);
  if (!res.ok) throw new Error(`Failed to load ${file}: HTTP ${res.status}`);
  return res.json();
};

/** risks.json is only needed by Hyper-realistic mode, so it loads on demand. */
export async function loadRisks(read: (file: string) => Promise<unknown>): Promise<RisksFile> {
  return (await read("risks.json")) as RisksFile;
}

/** history.json is large and only the calculator needs it, so it loads on demand. */
export async function loadHistory(read: (file: string) => Promise<unknown>): Promise<HistoryFile> {
  return (await read("history.json")) as HistoryFile;
}

/** tiers.json is produced by `npm run simulate`, from the engine + data. */
export async function loadTiers(read: (file: string) => Promise<unknown>): Promise<TiersFile> {
  return (await read("tiers.json")) as TiersFile;
}
