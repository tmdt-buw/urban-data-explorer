import type { SensorReading, SensorMarker } from "../../types/sensor";
import type {
  SoilSensorDepthValue,
  SoilSensorModel,
  SoilSensorObservation,
} from "../../types/soilSensorModel";
import type { WeatherStationModel } from "../../types/weatherStationModel";

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null;
}

export function isSoilSensorModel(entry: unknown): entry is SoilSensorModel {
  return isRecord(entry) && entry.datasetType === "soil_sensor_observations";
}

export function isWeatherStationModel(entry: unknown): entry is WeatherStationModel {
  return isRecord(entry) && isRecord(entry.station) && isRecord(entry.observation);
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function firstNonZero(values: number[]): number {
  return values.find((value) => Number.isFinite(value) && value !== 0) ?? 0;
}

function depthValuesToArray(values: SoilSensorDepthValue[] | undefined): number[] {
  return (values ?? []).map((entry) => numberValue(entry.value) ?? 0);
}

function soilObservationToReading(observation: SoilSensorObservation): SensorReading {
  const temperaturesByDepth = depthValuesToArray(observation.values.soil_temperature);
  const moistureByDepth = depthValuesToArray(observation.values.soil_moisture);

  return {
    time: observation.timestamp,
    temperature: firstNonZero(temperaturesByDepth),
    humidity: firstNonZero(moistureByDepth),
    temperaturesByDepth,
    moistureByDepth,
    waterColumnByDepth: depthValuesToArray(observation.values.soil_water_column),
    tensionByDepth: depthValuesToArray(observation.values.soil_water_tension),
  };
}

function weatherObservationToReading(
  observation: WeatherStationModel["observation"]
): SensorReading {
  return {
    time: observation.timestamp,
    temperature: numberValue(observation.values.air_temperature) ?? 0,
    humidity: numberValue(observation.values.relative_humidity) ?? 0,
    pressure: numberValue(observation.values.air_pressure) ?? undefined,
    windSpeed: numberValue(observation.values.wind_speed_10m) ?? undefined,
    no2: numberValue(observation.values.nitrogen_dioxide) ?? undefined,
    europeanAqi: numberValue(observation.values.european_aqi) ?? undefined,
    usAqi: numberValue(observation.values.us_aqi) ?? undefined,
    uvIndex: numberValue(observation.values.uv_index) ?? undefined,
    temperaturesByDepth: [],
    moistureByDepth: [],
    waterColumnByDepth: [],
    tensionByDepth: [],
  };
}

export function extractSensorCoordinates(entry: unknown): { lat: number; lng: number } | null {
  if (isSoilSensorModel(entry)) {
    const { lat, lon } = entry.sensor.location;
    return { lat, lng: lon };
  }

  if (isWeatherStationModel(entry)) {
    const { lat, lon } = entry.station.location;
    return { lat, lng: lon };
  }

  if (!isRecord(entry) || !isRecord(entry.location)) {
    return null;
  }

  const coordinates = entry.location.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return null;
  }

  const [lng, lat] = coordinates;
  if (typeof lat !== "number" || typeof lng !== "number") {
    return null;
  }

  return { lat, lng };
}

export function detectSensorType(entry: unknown): SensorMarker["sensorType"] {
  if (isSoilSensorModel(entry)) {
    return "plant";
  }

  if (isWeatherStationModel(entry)) {
    return "weather";
  }

  if (!isRecord(entry)) {
    return "unknown";
  }

  if (entry.type === "IOPlant" || Object.keys(entry).some((k) => k.startsWith("soil"))) {
    return "plant";
  }

  if (entry.type === "WeatherStation") {
    return "weather";
  }

  return "unknown";
}

export function extractAllSensorValues(sensorArray: unknown[]): SensorReading[] {
  const result: SensorReading[] = [];

  for (const entry of sensorArray) {
    if (isSoilSensorModel(entry)) {
      const observations = entry.observations?.length
        ? entry.observations
        : entry.observation
        ? [entry.observation]
        : [];

      result.push(...observations.map(soilObservationToReading));
      continue;
    }

    if (isWeatherStationModel(entry)) {
      const observations = entry.observations?.length
        ? entry.observations
        : [entry.observation];

      result.push(...observations.map(weatherObservationToReading));
      continue;
    }

    if (!isRecord(entry)) {
      continue;
    }

    const time =
      entry.timeStamp ||
      entry[
        "https://context.udsp.wuppertal.de/smartdatamodels-fields.jsonld#/definitions/dateObserved"
      ];

    const temperaturesByDepth: number[] = [];
    const moistureByDepth: number[] = [];
    const waterColumnByDepth: number[] = [];
    const tensionByDepth: number[] = [];

    let temperature = 0;
    let humidity = 0;

    for (let i = 1; i <= 8; i++) {
      const tKey = `temperatureAtDepth_${i}`;
      const hKey = `soilMoisture_Percent_${i}`;
      const wKey = `soilWaterColumn_dm_${i}`;
      const pKey = `soilWaterTension_pF_${i}`;

      const tVal = numberValue(entry[tKey]);
      const hVal = numberValue(entry[hKey]);
      const wVal = numberValue(entry[wKey]);
      const pVal = numberValue(entry[pKey]);

      temperaturesByDepth.push(tVal ?? 0);
      moistureByDepth.push(hVal ?? 0);
      waterColumnByDepth.push(wVal ?? 0);
      tensionByDepth.push(pVal ?? 0);

      if (temperature === 0 && tVal != null && tVal !== 0) {
        temperature = tVal;
      }

      if (humidity === 0 && hVal != null && hVal !== 0) {
        humidity = hVal;
      }
    }

    result.push({
      time: typeof time === "string" ? time : "",
      temperature,
      humidity,
      temperaturesByDepth,
      moistureByDepth,
      waterColumnByDepth,
      tensionByDepth,
    });
  }

  return result.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
}
