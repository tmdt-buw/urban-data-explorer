import type { FeatureCollection, Geometry } from "geojson";
import type { BezirkProps } from "../../types/geo";

export async function loadGeoJson(
  url: string
): Promise<FeatureCollection<Geometry, BezirkProps>> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`GeoJSON konnte nicht geladen werden: ${response.status}`);
  }

  return response.json();
}