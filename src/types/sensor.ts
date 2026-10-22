import type {StationPresence} from "./catalogStation";
export type SensorReading = {
  time: string;
  temperature: number;
  humidity: number;
  temperaturesByDepth: number[];
  moistureByDepth: number[];
  waterColumnByDepth: number[];
  tensionByDepth: number[];

  pressure?: number;
  windSpeed?: number;
  no2?: number;
  europeanAqi?: number;
  usAqi?: number;
  uvIndex?: number;
};

export type SensorMarker = {
  catalogStation?: StationPresence;
  id: string;
  lat: number;
  lng: number;
  district: string | null;
  history: SensorReading[];
  latest: SensorReading;
  sensorType: "plant" | "weather" | "unknown";
};

export type DistrictWeatherMapping = Record<
  string,
  {
    latest: { temperature: number; humidity: number };
    history: SensorReading[];
  }
>;