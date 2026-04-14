import type { FeatureCollection, Geometry } from "geojson";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import type { BezirkProps } from "../../types/geo";
import { generateLocalWeatherStationsFromGeoData } from "../../scripts/generate-local-weather.browser";

export async function generateLocalWeatherStations(
  geoData: FeatureCollection<Geometry, BezirkProps>
): Promise<WeatherStationModel[]> {
  return generateLocalWeatherStationsFromGeoData(geoData);
}