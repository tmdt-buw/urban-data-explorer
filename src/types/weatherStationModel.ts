import type {StationPresence} from "./catalogStation";
// src/types/weatherStationModel.ts
export type WeatherStationModel = {
  /** Some catalog history files for the displayed window could not be read. */
  historyIncomplete?: boolean;
  station: {
    catalogStation?: StationPresence;
    stationId: string;
    kind?: "weather" | "water";
    name: string;
    location: { lat: number; lon: number; altM?: number };
    status: "active" | "inactive";
    provider?: string;
    catalogUrl?: string;
    locationAccuracy?: "reported" | "approximate" | "configured";
    resolution?: "instant" | "daily";
    dataWarning?: string;
  };

  channels: Array<{
    channelId: string;
    phenomenon:
      | "air_temperature"
      | "relative_humidity"
      | "air_pressure"
      | "wind_speed"
      | "nitrogen_dioxide"
      | "european_aqi"
      | "us_aqi"
      | "uv_index"
      | "sound_level"; // ✅ NEU
    unit: string;
    samplingIntervalSec: number;
    validRange: { min: number; max: number };
  }>;

  observation: {
    stationId: string;
    timestamp: string; // ISO
    location?: { lat: number; lon: number };
    locationAccuracy?: "reported" | "approximate";
    values: {
      air_temperature: number | null;
      relative_humidity: number | null;
      /** Sea-level pressure only, in hPa. Unknown/station pressure is kept separately. */
      air_pressure: number | null;
      reported_pressure?: number | null;
      wind_speed?: number | null;
      wind_direction?: number | null;
      precipitation?: number | null;
      water_level?: number | null;
      discharge?: number | null;
      water_temperature?: number | null;

      wind_speed_10m?: number; // km/h
      nitrogen_dioxide?: number; // µg/m³
      european_aqi?: number; // AQI
      us_aqi?: number; // AQI
      uv_index?: number; // 0..11+

      sound_level_db?: number;
    };
    precipitationIntervalSeconds?: number;
    qualityFlag: "OK" | "SUSPECT" | "MISSING";
    source: "REAL";
    model: { name: string; version: string };
  };

  period?: { resolution: "hour" | "day"; time: number; latestMeasurement?: string };
  observations?: WeatherStationModel["observation"][];
};
