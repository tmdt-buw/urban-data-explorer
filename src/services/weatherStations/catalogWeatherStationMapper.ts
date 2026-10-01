import type { WeatherStationModel } from "../../types/weatherStationModel";
import { weatherNumber } from "./weatherValues";

type CatalogMeasurement = {
  state: string;
  attributes?: { unit_of_measurement?: string };
  last_updated?: string;
};
export type CatalogWeatherStationFile = {
  profile?: string;
  updated_at?: string;
  truncated?: boolean;
  entries: { captured_at: string; measurements: Record<string, CatalogMeasurement | undefined> }[];
};
function pressure(measurement?: CatalogMeasurement): number | null {
  const value = weatherNumber(measurement?.state, 100, 120000);
  if (value === null) return null;
  const unit = measurement?.attributes?.unit_of_measurement;
  if (unit !== "hPa" && unit !== "mbar" && unit !== "Pa") return null;
  return weatherNumber(unit === "Pa" ? value / 100 : value, 300, 1100);
}
export function mapCatalogWeatherStationToModel(raw: CatalogWeatherStationFile, params: {
  stationId: string; name?: string; lat: number; lon: number; altM?: number;
  catalogUrl?: string; source?: "REAL";
}): WeatherStationModel {
  const observations: WeatherStationModel["observation"][] = raw.entries
    .filter(entry => Number.isFinite(Date.parse(entry.captured_at)) && entry.measurements)
    .map(entry => ({
      stationId: params.stationId, timestamp: entry.captured_at,
      values: {
        air_temperature: weatherNumber(entry.measurements.temperature?.state),
        relative_humidity: weatherNumber(entry.measurements.humidity?.state, 0, 100),
        // Only the explicitly relative reading has a known sea-level reference.
        air_pressure: pressure(entry.measurements.relative_air_pressure),
        reported_pressure: pressure(entry.measurements.absolute_air_pressure ?? entry.measurements.air_pressure),
      },
      qualityFlag: raw.truncated ? "SUSPECT" : "OK", source: "REAL",
      model: { name: "semantic-data-catalog-json", version: "2" },
    }));
  observations.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  if (!observations.length) throw new Error("No valid weather observations.");
  return {
    station: {
      stationId: params.stationId, name: params.name ?? raw.profile ?? params.stationId,
      location: { lat: params.lat, lon: params.lon, altM: params.altM }, status: "active",
      provider: "Private weather station", locationAccuracy: "configured", resolution: "instant",
      catalogUrl: params.catalogUrl,
      dataWarning: raw.truncated ? "Incomplete source file; complete observations only." : undefined,
    },
    channels: [], observation: observations[observations.length - 1], observations,
  };
}
