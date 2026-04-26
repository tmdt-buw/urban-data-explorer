import * as turf from "@turf/turf";
import type { Feature, MultiPolygon, Polygon } from "geojson";

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function findDistrictForCoordinates(
  lat: number,
  lng: number,
  geoData: any
): string | null {
  const point = turf.point([lng, lat]);

  for (const f of geoData.features) {
    if (["Polygon", "MultiPolygon"].includes(f.geometry.type)) {
      const polygon = f as Feature<Polygon | MultiPolygon>;
      if (turf.booleanPointInPolygon(point, polygon)) {
        return f.properties.NAME;
      }
    }
  }

  return null;
}
