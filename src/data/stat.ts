import type { Scope, Stat } from "./types.ts";

/** A rate for a country, and which level of data it came from (country → region → global). */
export function getStat(stat: Stat, iso3: string | undefined): { rate: number; scope: Scope; region?: string } {
  if (iso3 && stat.countries?.[iso3] !== undefined) return { rate: stat.countries[iso3], scope: "country" };
  const r = iso3 ? stat.regions?.[iso3] : undefined;
  if (r) return { rate: r.rate, scope: "region", region: r.region };
  return { rate: stat.global, scope: "global" };
}
