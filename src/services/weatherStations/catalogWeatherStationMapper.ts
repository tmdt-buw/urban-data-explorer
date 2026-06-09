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

type CatalogMeasurements = {
  temperature?: CatalogMeasurement;
  humidity?: CatalogMeasurement;
  air_pressure?: CatalogMeasurement;
  relative_air_pressure?: CatalogMeasurement;
  absolute_air_pressure?: CatalogMeasurement;
  [key: string]: CatalogMeasurement | undefined;
};

type CatalogEntry = {
  captured_at: string;
  measurements: CatalogMeasurements;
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

function getMeasurement(
  entry: CatalogEntry | undefined,
  keys: string[]
): CatalogMeasurement | undefined {
  for (const key of keys) {
    const measurement = entry?.measurements?.[key];
    if (measurement) return measurement;
  }
  return undefined;
}

function getPressureMeasurement(entry: CatalogEntry | undefined): CatalogMeasurement | undefined {
  return getMeasurement(entry, [
    "air_pressure",
    "relative_air_pressure",
    "absolute_air_pressure",
  ]);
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
  const latestTemperature = latestEntry?.measurements.temperature;
  const latestHumidity = latestEntry?.measurements.humidity;
  const latestPressure = getPressureMeasurement(latestEntry);

  const t = toNumber(latestTemperature?.state);
  const rh = toNumber(latestHumidity?.state);
  const p = toNumber(latestPressure?.state);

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
        unit: latestTemperature?.attributes?.unit_of_measurement ?? "\u00b0C",
        samplingIntervalSec: 60,
        validRange: { min: -30, max: 50 },
      },
      {
        channelId: `${params.stationId}-rh`,
        phenomenon: "relative_humidity",
        unit: latestHumidity?.attributes?.unit_of_measurement ?? "%",
        samplingIntervalSec: 60,
        validRange: { min: 0, max: 100 },
      },
      {
        channelId: `${params.stationId}-press`,
        phenomenon: "air_pressure",
        unit: latestPressure?.attributes?.unit_of_measurement ?? "hPa",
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

    observations: raw.entries.map((entry) => {
      const pressure = getPressureMeasurement(entry);

      return {
        stationId: params.stationId,
        timestamp: entry.captured_at,
        values: {
          air_temperature: toNumber(entry.measurements.temperature?.state),
          relative_humidity: toNumber(entry.measurements.humidity?.state),
          air_pressure: toNumber(pressure?.state),
        },
        qualityFlag: "OK",
        source: params.source ?? "REAL",
        model: {
          name: "semantic-data-catalog-json",
          version: "1.0",
        },
      };
    }),
  };
}
