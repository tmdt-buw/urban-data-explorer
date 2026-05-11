import * as turf from "@turf/turf";
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon } from "geojson";

export type DistrictGeoData = FeatureCollection<Geometry, { NAME?: string }>;

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function findDistrictForCoordinates(
  lat: number,
  lng: number,
  geoData: DistrictGeoData
): string | null {
  const point = turf.point([lng, lat]);

  for (const f of geoData.features) {
    if (["Polygon", "MultiPolygon"].includes(f.geometry.type)) {
      const polygon = f as Feature<Polygon | MultiPolygon, { NAME?: string }>;
      if (turf.booleanPointInPolygon(point, polygon)) {
        return f.properties.NAME ?? null;
      }
    }
  }

  return null;
}
