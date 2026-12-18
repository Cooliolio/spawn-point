import { geoEqualEarth, geoPath } from "d3-geo";
import type { Feature, FeatureCollection, Geometry, Polygon } from "geojson";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/countries-110m.json";

import type { Country } from "../data/types.ts";

export const MAP_W = 960;
export const MAP_H = 470;

export type Bounds = [[number, number], [number, number]];

export interface MapShape {
  d: string;
  area: number;
  centroid: [number, number];
  /** Bounds of the largest polygon, so e.g. France isn't framed together with French Guiana. */
  mainBounds: Bounds;
}

export interface WorldMap {
  /** Every shape on the map (including places the game doesn't roll, e.g. Antarctica is removed). */
  shapes: { key: string; d: string }[];
  /** Map shape for a game country, by M49 code then by name. Small places have none at 1:110m. */
  shapeFor(c: Country): (MapShape & { key: string }) | null;
  /** Projected capital, or the shape's centroid. */
  pointFor(c: Country): [number, number] | null;
}

let cached: WorldMap | null = null;

/** Equal Earth projection of the 1:110m world map. Built once. */
export function worldMap(): WorldMap {
  if (cached) return cached;
  const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  const fc = feature(topo, topo.objects.countries) as FeatureCollection<Geometry, { name: string }>;
  const features = fc.features.filter((f) => f.id !== "010"); // drop Antarctica
  const projection = geoEqualEarth().fitExtent(
    [
      [8, 8],
      [MAP_W - 8, MAP_H - 8],
    ],
    { type: "FeatureCollection", features },
  );
  const path = geoPath(projection);

  const mainBounds = (f: Feature<Geometry>): Bounds => {
    if (f.geometry.type !== "MultiPolygon") return path.bounds(f) as Bounds;
    let best: Polygon | null = null;
    let bestArea = -1;
    for (const coordinates of f.geometry.coordinates) {
      const poly: Polygon = { type: "Polygon", coordinates };
      const a = path.area(poly);
      if (a > bestArea) [best, bestArea] = [poly, a];
    }
    return path.bounds(best!) as Bounds;
  };

  const byKey = new Map<string, MapShape & { key: string }>();
  const byName = new Map<string, MapShape & { key: string }>();
  const shapes: { key: string; d: string }[] = [];
  features.forEach((f: Feature<Geometry, { name: string }>, i) => {
    const d = path(f);
    if (!d) return;
    const key = f.id != null ? String(f.id) : `n${i}`;
    const shape = { key, d, area: path.area(f), centroid: path.centroid(f) as [number, number], mainBounds: mainBounds(f) };
    shapes.push({ key, d });
    if (f.id != null) byKey.set(String(f.id), shape);
    byName.set(f.properties.name.toLowerCase(), shape);
  });

  const shapeFor = (c: Country) => (c.m49 && byKey.get(c.m49)) || byName.get(c.name.toLowerCase()) || null;

  cached = {
    shapes,
    shapeFor,
    pointFor(c) {
      if (c.capital) {
        const p = projection([c.capital.lng, c.capital.lat]);
        if (p) return [p[0], p[1]];
      }
      return shapeFor(c)?.centroid ?? null;
    },
  };
  return cached;
}
