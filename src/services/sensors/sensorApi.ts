import type { DistrictWeatherMapping, SensorMarker, SensorReading } from "../../types/sensor";
import { fetchPublicMonitoringResource } from "../publicCache/publicMonitoringCache";
import {
  normalizeName,
  findDistrictForCoordinates,
  type DistrictGeoData,
} from "./sensorGeo";
import {
  detectSensorType,
  extractAllSensorValues,
  extractSensorCoordinates,
} from "./sensorParser";

export type SolidSensorLoadResult = {
  districtWeather: DistrictWeatherMapping;
  sensors: SensorMarker[];
};

type SolidSensorLoadOptions = {
  concurrency?: number;
  timeoutMs?: number;
};

type ParsedSensor = SensorMarker & {
  districtKey: string | null;
};

function normalizeUrls(fileUrl: string | string[]) {
  return Array.isArray(fileUrl) ? fileUrl : [fileUrl];
}

async function fetchJsonWithTimeout(url: string, timeoutMs: number): Promise<unknown | null> {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchPublicMonitoringResource(url, { signal: controller.signal });
    if (!res.ok) return null;
    return res.json();
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  }

  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return results;
}

function readingTime(reading: SensorReading) {
  const time = new Date(reading.time).getTime();
  return Number.isFinite(time) ? time : 0;
}

function addDistrictWeather(
  mapping: DistrictWeatherMapping,
  sensor: ParsedSensor
) {
  if (!sensor.districtKey) return;

  const currentHistory = mapping[sensor.districtKey]?.history ?? [];
  const history = [...currentHistory, ...sensor.history].sort(
    (a, b) => readingTime(a) - readingTime(b)
  );
  const latestReading = history.at(-1);

  if (!latestReading) return;

  mapping[sensor.districtKey] = {
    latest: {
      temperature: latestReading.temperature,
      humidity: latestReading.humidity,
    },
    history,
  };
}

async function loadSensor(
  url: string,
  geoData: DistrictGeoData,
  timeoutMs: number
): Promise<ParsedSensor | null> {
  try {
    const sensorData = await fetchJsonWithTimeout(url, timeoutMs);
    if (!sensorData) return null;

    const sensorArray = Array.isArray(sensorData) ? sensorData : [sensorData];
    if (sensorArray.length === 0) return null;

    const first = sensorArray[0];
    const coordinates = extractSensorCoordinates(first);
    if (!coordinates) return null;

    const { lat, lng } = coordinates;
    const foundDistrict = findDistrictForCoordinates(lat, lng, geoData);
    const history = extractAllSensorValues(sensorArray);
    const latest = history.at(-1);
    if (!latest) return null;

    const sensorType = detectSensorType(first);

    return {
      id: url,
      lat,
      lng,
      district: foundDistrict,
      districtKey: foundDistrict ? normalizeName(foundDistrict) : null,
      history,
      latest,
      sensorType,
    };
  } catch (e) {
    console.error("loadSensor error for", url, e);
    return null;
  }
}

export async function fetchSolidSensorData(
  fileUrl: string | string[],
  geoData: DistrictGeoData,
  options: SolidSensorLoadOptions = {}
): Promise<SolidSensorLoadResult> {
  const urls = normalizeUrls(fileUrl);
  const concurrency = options.concurrency ?? 6;
  const timeoutMs = options.timeoutMs ?? 15_000;

  const parsedSensors = await mapWithConcurrency(urls, concurrency, (url) =>
    loadSensor(url, geoData, timeoutMs)
  );

  const sensors = parsedSensors.filter((sensor): sensor is ParsedSensor => sensor !== null);
  const districtWeather: DistrictWeatherMapping = {};

  for (const sensor of sensors) {
    addDistrictWeather(districtWeather, sensor);
  }

  return { districtWeather, sensors };
}

export async function fetchWeatherStations(
  fileUrl: string | string[],
  geoData: DistrictGeoData
): Promise<DistrictWeatherMapping> {
  const result = await fetchSolidSensorData(fileUrl, geoData);
  return result.districtWeather;
}

export async function fetchSensorsWithDistricts(
  fileUrl: string | string[],
  geoData: DistrictGeoData
): Promise<SensorMarker[]> {
  const result = await fetchSolidSensorData(fileUrl, geoData);
  return result.sensors;
}

export async function fetchWeatherReportFromSensor(url: string): Promise<SensorReading | null> {
  try {
    const res = await fetchPublicMonitoringResource(url);
    if (!res.ok) return null;

    const sensorData = await res.json();
    const sensorArray = Array.isArray(sensorData) ? sensorData : [sensorData];
    if (sensorArray.length === 0) return null;

    const history = extractAllSensorValues(sensorArray);
    return history.at(-1) || null;
  } catch (e) {
    console.error("fetchWeatherReportFromSensor error", e);
    return null;
  }
}
