import type { WeatherStationModel } from "../../types/weatherStationModel";

type CatalogMeasurement = {
  entity_id: string;
  state: string;
  attributes?: {
    state_class?: string;
    unit_of_measurement?: string;
    device_class?: string;
    friendly_name?: string;
  };
  last_changed?: string;
  last_updated?: string;
};

type CatalogEntry = {
  captured_at: string;
  measurements: {
    temperature?: CatalogMeasurement;
    humidity?: CatalogMeasurement;
    air_pressure?: CatalogMeasurement;
  };
};

export type CatalogWeatherStationFile = {
  profile?: string;
  resource_path?: string;
  updated_at?: string;
  entries: CatalogEntry[];
};

function toNumber(value?: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function mapCatalogWeatherStationToModel(
  raw: CatalogWeatherStationFile,
  params: {
    stationId: string;
    name?: string;
    lat: number;
    lon: number;
    altM?: number;
    source?: "SIM" | "REAL";
  }
): WeatherStationModel {
  const latestEntry = raw.entries?.[raw.entries.length - 1];

  const t = toNumber(latestEntry?.measurements.temperature?.state);
  const rh = toNumber(latestEntry?.measurements.humidity?.state);
  const p = toNumber(latestEntry?.measurements.air_pressure?.state);

  return {
    station: {
      stationId: params.stationId,
      name: params.name ?? raw.profile ?? params.stationId,
      location: {
        lat: params.lat,
        lon: params.lon,
        altM: params.altM,
      },
      status: "active",
    },

    channels: [
      {
        channelId: `${params.stationId}-temp`,
        phenomenon: "air_temperature",
        unit:
          latestEntry?.measurements.temperature?.attributes?.unit_of_measurement ?? "°C",
        samplingIntervalSec: 60,
        validRange: { min: -30, max: 50 },
      },
      {
        channelId: `${params.stationId}-rh`,
        phenomenon: "relative_humidity",
        unit:
          latestEntry?.measurements.humidity?.attributes?.unit_of_measurement ?? "%",
        samplingIntervalSec: 60,
        validRange: { min: 0, max: 100 },
      },
      {
        channelId: `${params.stationId}-press`,
        phenomenon: "air_pressure",
        unit:
          latestEntry?.measurements.air_pressure?.attributes?.unit_of_measurement ?? "hPa",
        samplingIntervalSec: 60,
        validRange: { min: 850, max: 1100 },
      },
    ],

    observation: {
      stationId: params.stationId,
      timestamp: latestEntry?.captured_at ?? raw.updated_at ?? new Date().toISOString(),
      values: {
        air_temperature: t,
        relative_humidity: rh,
        air_pressure: p,
      },
      qualityFlag: "OK",
      source: params.source ?? "REAL",
      model: {
        name: "semantic-data-catalog-json",
        version: "1.0",
      },
    },

    observations: raw.entries.map((entry) => ({
      stationId: params.stationId,
      timestamp: entry.captured_at,
      values: {
        air_temperature: toNumber(entry.measurements.temperature?.state),
        relative_humidity: toNumber(entry.measurements.humidity?.state),
        air_pressure: toNumber(entry.measurements.air_pressure?.state),
      },
      qualityFlag: "OK",
      source: params.source ?? "REAL",
      model: {
        name: "semantic-data-catalog-json",
        version: "1.0",
      },
    })),
  };
}