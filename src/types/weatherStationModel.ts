// src/types/weatherStationModel.ts
export type WeatherStationModel = {
  station: {
    stationId: string;
    name: string;
    location: { lat: number; lon: number; altM?: number };
    status: "active" | "inactive";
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
    values: {
      air_temperature: number;
      relative_humidity: number;
      air_pressure: number;

      wind_speed_10m?: number; // km/h
      nitrogen_dioxide?: number; // µg/m³
      european_aqi?: number; // AQI
      us_aqi?: number; // AQI
      uv_index?: number; // 0..11+

      sound_level_db?: number; // ✅ NEU: dB(A) (SIM)
    };
    qualityFlag: "SIMULATED" | "OK" | "SUSPECT" | "MISSING";
    source: "SIM" | "REAL";
    model: { name: string; version: string };
  };

  observations?: WeatherStationModel["observation"][];
};
