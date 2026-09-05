import type { BicycleSensorSource } from "../../config/bicycleSensors";
import { fetchPublicMonitoringResource } from "../publicCache/publicMonitoringCache";
import type {
  BicycleIntervalSummary,
  BicycleSensorMarker,
  BicycleSensorReading,
} from "../../types/bicycleSensor";
import {
  findDistrictForCoordinates,
  type DistrictGeoData,
} from "../sensors/sensorGeo";

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null;
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function fetchJsonWithTimeout(url: string, timeoutMs: number): Promise<unknown | null> {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchPublicMonitoringResource(url, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Bicycle sensor file could not be loaded: ${url} (${response.status})`);
    }

    return response.json();
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

function parseReading(entry: unknown): BicycleSensorReading | null {
  if (!isRecord(entry) || !isRecord(entry.data)) return null;

  const time = stringValue(entry.measured_at);
  if (!time || Number.isNaN(new Date(time).getTime())) return null;

  const leftCount = numberValue(entry.data.left_count_class0) ?? 0;
  const rightCount = numberValue(entry.data.right_count_class0) ?? 0;

  return {
    id: stringValue(entry.id),
    time,
    insertedAt: stringValue(entry.inserted_at),
    category: numberValue(entry.data.category),
    intervalLabel: stringValue(entry.data.interval_measure_end),
    leftCount,
    rightCount,
    totalCount: leftCount + rightCount,
    leftAverageSpeed: numberValue(entry.data.left_avg_class0),
    rightAverageSpeed: numberValue(entry.data.right_avg_class0),
    powerSupplyVoltage: numberValue(entry.data.power_supply_voltage),
  };
}

function intervalKey(reading: BicycleSensorReading) {
  const date = reading.time.slice(0, 10);
  return `${date}|${reading.intervalLabel || reading.time}`;
}

function aggregateIntervals(readings: BicycleSensorReading[]): BicycleIntervalSummary[] {
  const buckets = new Map<
    string,
    {
      time: string;
      intervalLabel: string;
      leftCount: number;
      rightCount: number;
      speedWeight: number;
      weightedSpeedTotal: number;
      voltageTotal: number;
      voltageCount: number;
      packetCount: number;
    }
  >();

  for (const reading of readings) {
    const key = intervalKey(reading);
    const current =
      buckets.get(key) ??
      {
        time: reading.time,
        intervalLabel: reading.intervalLabel,
        leftCount: 0,
        rightCount: 0,
        speedWeight: 0,
        weightedSpeedTotal: 0,
        voltageTotal: 0,
        voltageCount: 0,
        packetCount: 0,
      };

    current.time =
      new Date(reading.time).getTime() > new Date(current.time).getTime()
        ? reading.time
        : current.time;
    current.intervalLabel = reading.intervalLabel || current.intervalLabel;
    current.leftCount += reading.leftCount;
    current.rightCount += reading.rightCount;
    current.packetCount += 1;

    if (reading.leftAverageSpeed != null && reading.leftCount > 0) {
      current.weightedSpeedTotal += reading.leftAverageSpeed * reading.leftCount;
      current.speedWeight += reading.leftCount;
    }

    if (reading.rightAverageSpeed != null && reading.rightCount > 0) {
      current.weightedSpeedTotal += reading.rightAverageSpeed * reading.rightCount;
      current.speedWeight += reading.rightCount;
    }

    if (reading.powerSupplyVoltage != null) {
      current.voltageTotal += reading.powerSupplyVoltage;
      current.voltageCount += 1;
    }

    buckets.set(key, current);
  }

  return Array.from(buckets.values())
    .map((bucket) => {
      const totalCount = bucket.leftCount + bucket.rightCount;

      return {
        time: bucket.time,
        intervalLabel: bucket.intervalLabel,
        leftCount: bucket.leftCount,
        rightCount: bucket.rightCount,
        totalCount,
        averageSpeed:
          bucket.speedWeight > 0 ? bucket.weightedSpeedTotal / bucket.speedWeight : null,
        powerSupplyVoltage:
          bucket.voltageCount > 0 ? bucket.voltageTotal / bucket.voltageCount : null,
        packetCount: bucket.packetCount,
      };
    })
    .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
}

async function loadBicycleSensor(
  source: BicycleSensorSource,
  geoData: DistrictGeoData,
  timeoutMs: number
): Promise<BicycleSensorMarker | null> {
  try {
    const raw = await fetchJsonWithTimeout(source.url, timeoutMs);
    const entries = Array.isArray(raw) ? raw : [raw];
    const readings = entries
      .map(parseReading)
      .filter((reading): reading is BicycleSensorReading => reading !== null)
      .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
    const intervals = aggregateIntervals(readings);
    const latest = intervals.at(-1);

    if (!latest) return null;

    return {
      id: source.sensorId,
      deviceId: source.deviceId,
      name: source.name,
      streetName: source.streetName,
      sourceUrl: source.url,
      lat: source.lat,
      lng: source.lon,
      district: findDistrictForCoordinates(source.lat, source.lon, geoData),
      locationSource: source.locationSource,
      readings,
      intervals,
      latest,
    };
  } catch (error) {
    console.error("loadBicycleSensor error for", source.url, error);
    return null;
  }
}

export async function fetchBicycleSensors(
  sources: BicycleSensorSource[],
  geoData: DistrictGeoData,
  timeoutMs = 15_000
): Promise<BicycleSensorMarker[]> {
  const sensors = await Promise.all(
    sources.map((source) => loadBicycleSensor(source, geoData, timeoutMs))
  );

  return sensors.filter((sensor): sensor is BicycleSensorMarker => sensor !== null);
}
