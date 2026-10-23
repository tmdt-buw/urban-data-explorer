import { weatherMetricValue } from '../../services/weatherStations/weatherMetric';
import type { FeatureCollection, Geometry } from "geojson";
import type { SensorMarker, SensorReading } from "../../types/sensor";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import type { BicycleSensorMarker } from "../../types/bicycleSensor";
import type { BezirkProps } from "../../types/geo";
import { findDistrictForCoordinates, normalizeName } from "../../services/sensors/sensorGeo";
import {
  VISUALIZATION_CONFIGS,
  type VisualizationDataset,
  type VisualizationMetric,
} from "./visualization";
import {
  MOVEMENT_HOVER_METRICS,
  movementIntervalValueFor,
  movementValueFor,
  type MovementMetricKey,
} from "./movementMetrics";

export type DistrictDataSources = {
  geoData: FeatureCollection<Geometry, BezirkProps>;
  sensors: SensorMarker[];
  bicycleSensors: BicycleSensorMarker[];
  localWeatherStations: WeatherStationModel[];
  weatherPeriodLabel?: string;
};

export type DistrictPresentation = {
  values: Map<VisualizationMetric, number | null>;
  tooltips: Record<VisualizationDataset, string>;
};

type SoilMetricKey = "soilTemperature" | "soilMoisture" | "soilWaterColumn" | "soilSuction";
type WeatherMetricKey = "airTemperature" | "humidity" | "airPressure" | "windSpeed" | "precipitation" | "waterTemperature";
type MetricSummary = {
  key: SoilMetricKey | WeatherMetricKey | MovementMetricKey;
  label: string;
  unit: string;
  color: string;
  average: number | null;
  stationCount?: number;
  series: { label: string; value: number }[];
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function average(values: number[]) {
  const valid = values.filter((v) => Number.isFinite(v) && v !== 0);
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

function averageIncludingZero(values: number[]) {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

function sumValues(values: number[]) {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0);
}

function firstNonZero(values: number[]) {
  const value = values.find((v) => Number.isFinite(v) && v !== 0);
  return value ?? null;
}

function soilValueFor(reading: SensorReading, key: SoilMetricKey) {
  if (key === "soilTemperature") {
    return firstNonZero(reading.temperaturesByDepth) ?? reading.temperature ?? null;
  }
  if (key === "soilMoisture") {
    return firstNonZero(reading.moistureByDepth) ?? reading.humidity ?? null;
  }
  if (key === "soilWaterColumn") {
    return firstNonZero(reading.waterColumnByDepth);
  }
  return firstNonZero(reading.tensionByDepth);
}

function weatherValueFor(
  observation: WeatherStationModel["observation"],
  key: WeatherMetricKey
) {
  return weatherMetricValue(observation.values, key);
}

function weatherSensorValueFor(reading: SensorReading, key: WeatherMetricKey) {
  if (key === "airTemperature") return reading.temperature;
  if (key === "humidity") return reading.humidity;
  return key === "airPressure" ? reading.pressure ?? null : null;
}

// Reuse formatters instead of constructing one for every historical reading.
const dayFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit", month: "2-digit", timeZone: "Europe/Berlin",
});
const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  timeZone: "Europe/Berlin",
});

function bucketLabel(timestamp: string, includeTime = false) {
  return (includeTime ? timeFormatter : dayFormatter).format(new Date(timestamp));
}

function seriesFromBuckets(
  points: { time: string; value: number | null }[],
  reduce: (values: number[]) => number | null = average,
  includeTime = false
) {
  const buckets = new Map<string, number[]>();

  for (const point of points) {
    if (!point.time || isNaN(new Date(point.time).getTime()) || point.value == null) {
      continue;
    }

    const label = bucketLabel(point.time, includeTime);
    const values = buckets.get(label) ?? [];
    values.push(point.value);
    buckets.set(label, values);
  }

  return Array.from(buckets.entries())
    .map(([label, values]) => ({ label, value: reduce(values) }))
    .filter((point): point is { label: string; value: number } => point.value != null)
    .slice(-12);
}

function buildSoilSeries(sensors: SensorMarker[], key: SoilMetricKey) {
  return seriesFromBuckets(
    sensors.flatMap((sensor) =>
      (sensor.history ?? []).map((reading) => ({
        time: reading.time,
        value: soilValueFor(reading, key),
      }))
    )
  );
}

function buildWeatherSeries(
  stations: WeatherStationModel[],
  weatherSensors: SensorMarker[],
  key: WeatherMetricKey
) {
  const buckets = new Map<number, Map<string, number[]>>();
  const add = (id: string, timestamp: string, value: number | null) => {
    const time = Date.parse(timestamp);
    if (!Number.isFinite(time) || value == null || !Number.isFinite(value)) return;
    const sensors = buckets.get(time) ?? new Map<string, number[]>();
    const values = sensors.get(id) ?? [];
    values.push(value); sensors.set(id, values); buckets.set(time, sensors);
  };
  for (const station of stations) {
    for (const observation of station.observations ?? [station.observation]) {
      add(station.station.stationId, observation.timestamp, weatherValueFor(observation, key));
    }
  }
  for (const sensor of weatherSensors) {
    for (const reading of sensor.history ?? [sensor.latest]) add(sensor.id, reading.time, weatherSensorValueFor(reading, key));
  }
  return [...buckets].sort(([a], [b]) => a - b).slice(-12).map(([time, sensors]) => ({
    label: new Date(time).toLocaleString("en-GB", {
      timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
      ...(stations[0]?.period?.resolution === "day" ? {} : { hour: "2-digit", minute: "2-digit" }),
    }),
    value: averageIncludingZero([...sensors.values()].map(values => averageIncludingZero(values)!))!,
  }));
}

function buildBicycleSeries(sensors: BicycleSensorMarker[], key: MovementMetricKey) {
  return seriesFromBuckets(
    sensors.flatMap((sensor) =>
      sensor.intervals.map((interval) => ({
        time: interval.time,
        value: movementIntervalValueFor(interval, key),
      }))
    ),
    key === "bicycleCount" ? sumValues : averageIncludingZero,
    true
  );
}

function chartSvg(points: { label: string; value: number }[], color: string, unit: string) {
  if (points.length === 0) {
    return `<div class="district-hover-empty">No time series data.</div>`;
  }

  const width = 238;
  const height = 78;
  const padLeft = 42;
  const padRight = 8;
  const padTop = 8;
  const padBottom = 20;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const max = Math.max(...points.map((point) => point.value));
  const min = Math.min(...points.map((point) => point.value));
  const range = max - min;
  const barGap = 3;
  const barWidth = Math.max(4, (plotWidth - barGap * (points.length - 1)) / points.length);

  const bars = points
    .map((point, index) => {
      const normalized = range === 0 ? 0.65 : (point.value - min) / range;
      const barHeight = Math.max(4, normalized * (plotHeight - 4) + 4);
      const x = padLeft + index * (barWidth + barGap);
      const y = padTop + plotHeight - barHeight;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="2" fill="${color}"><title>${escapeHtml(point.label)}: ${point.value.toFixed(1)} ${unit}</title></rect>`;
    })
    .join("");

  const firstLabel = escapeHtml(points[0].label);
  const lastLabel = escapeHtml(points[points.length - 1].label);
  const maxLabel = `${max.toFixed(1)} ${unit}`;
  const minLabel = `${min.toFixed(1)} ${unit}`;
  const mid = (min + max) / 2;
  const midLabel = `${mid.toFixed(1)} ${unit}`;
  const midY = padTop + plotHeight / 2 + 3;

  return `
    <svg class="district-hover-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Time series chart">
      <line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${padTop + plotHeight}" stroke="#cbd5e1" stroke-width="1"/>
      <line x1="${padLeft}" y1="${padTop + plotHeight}" x2="${width - padRight}" y2="${padTop + plotHeight}" stroke="#cbd5e1" stroke-width="1"/>
      <text x="${padLeft - 4}" y="${padTop + 7}" text-anchor="end" class="district-hover-axis">${maxLabel}</text>
      ${range === 0 ? "" : `<text x="${padLeft - 4}" y="${midY}" text-anchor="end" class="district-hover-axis">${midLabel}</text>`}
      <text x="${padLeft - 4}" y="${padTop + plotHeight}" text-anchor="end" class="district-hover-axis">${minLabel}</text>
      <text x="${padLeft}" y="${height - 5}" class="district-hover-axis">${firstLabel}</text>
      <text x="${width - padRight}" y="${height - 5}" text-anchor="end" class="district-hover-axis">${lastLabel}</text>
      ${bars}
    </svg>
  `;
}

function soilSummaries(sensors: SensorMarker[]): MetricSummary[] {
  const configs = [
    { key: "soilTemperature", label: "Soil temperature", unit: "&deg;C", color: "#f97316" },
    { key: "soilMoisture", label: "Soil moisture", unit: "%", color: "#0ea5e9" },
    { key: "soilWaterColumn", label: "Soil water column", unit: "dm", color: "#f59e0b" },
    { key: "soilSuction", label: "Soil suction", unit: "pF", color: "#22c55e" },
  ] as const;

  return configs.map((config) => {
    const latestValues = sensors
      .map((sensor) => soilValueFor(sensor.latest, config.key))
      .filter((value): value is number => value != null);

    return {
      ...config,
      average: average(latestValues),
      series: buildSoilSeries(sensors, config.key),
    };
  });
}

function weatherSummaries(
  stations: WeatherStationModel[],
  weatherSensors: SensorMarker[]
): MetricSummary[] {
  const configs = [
    { key: "airTemperature", label: "Air temperature", unit: "&deg;C", color: "#f97316" },
    { key: "humidity", label: "Humidity", unit: "%", color: "#0ea5e9" },
    { key: "airPressure", label: "Sea-level pressure", unit: "hPa", color: "#6366f1" },
    { key: "windSpeed", label: "Wind speed", unit: "m/s", color: "#0284c7" },
    { key: "precipitation", label: "Precipitation (available intervals)", unit: "mm", color: "#0284c7" },
    { key: "waterTemperature", label: "Water temperature", unit: "°C", color: "#0284c7" },
  ] as const;

  return configs.map((config) => {
    const latestValues = [
      ...stations.map((station) => weatherValueFor(station.observation, config.key)),
      ...weatherSensors.map((sensor) => weatherSensorValueFor(sensor.latest, config.key)),
    ]
      .filter((value): value is number => value != null && Number.isFinite(value));

    return {
      ...config,
      average: averageIncludingZero(latestValues),
      stationCount: latestValues.length,
      series: buildWeatherSeries(stations, weatherSensors, config.key),
    };
  });
}

function movementSummaries(sensors: BicycleSensorMarker[]): MetricSummary[] {
  return MOVEMENT_HOVER_METRICS.map((config) => {
    const latestValues = sensors
      .map((sensor) => movementValueFor(sensor, config.key))
      .filter((value): value is number => value != null && Number.isFinite(value));

    return {
      ...config,
      average:
        config.key === "bicycleCount"
          ? sumValues(latestValues)
          : averageIncludingZero(latestValues),
      series: buildBicycleSeries(sensors, config.key),
    };
  });
}

function summarySection(title: string, summaries: MetricSummary[]) {
  const valueRows = summaries
    .filter((summary) => summary.average != null)
    .map(
      (summary) => `
        <div class="district-hover-value">
          <span>${summary.label}</span>
          ${summary.stationCount == null
            ? `<strong>${summary.average!.toFixed(1)} ${summary.unit}</strong>`
            : `<strong class="district-weather-reading"><span>${summary.average!.toFixed(1)}</span> <span class="district-weather-unit">${summary.unit}</span></strong>`}
          ${summary.stationCount == null ? "" : `<small>${summary.stationCount} <span>stations</span></small>`}
        </div>
      `
    )
    .join("");

  const chartRows = summaries
    .filter((summary) => summary.series.length > 0)
    .map(
      (summary) => `
        <div class="district-hover-chart">
          <div class="district-hover-chart-label">
            <span>${summary.label}</span>
            <span>${summary.unit}</span>
          </div>
          ${chartSvg(summary.series, summary.color, summary.unit)}
        </div>
      `
    )
    .join("");

  if (!valueRows && !chartRows) {
    return "";
  }

  return `
    <div class="district-hover-section-title">${title}</div>
    <div class="district-hover-values">${valueRows || `<div class="district-hover-empty">No numeric values.</div>`}</div>
    <div class="district-hover-section-title">Time series</div>
    ${chartRows || `<div class="district-hover-empty">No time series data.</div>`}
  `;
}


function tooltipHtml(districtName: string, section: string) {
  return `
    <div class="district-hover">
      <div class="district-hover-title" translate="no">${escapeHtml(districtName)}</div>
      ${section || '<div class="district-hover-empty">No sensor data preloaded for this district.</div>'}
    </div>
  `;
}

type DistrictGroup = {
  soil: SensorMarker[];
  weather: SensorMarker[];
  stations: WeatherStationModel[];
  bicycles: BicycleSensorMarker[];
};

/** Prepare every type and metric once per data snapshot, before the map is shown. */
export function prepareDistrictData({
  geoData,
  sensors,
  bicycleSensors,
  localWeatherStations,
  weatherPeriodLabel,
}: DistrictDataSources): Map<string, DistrictPresentation> {
  const groups = new Map<string, DistrictGroup>();
  for (const feature of geoData.features) {
    groups.set(normalizeName(feature.properties.NAME), {
      soil: [], weather: [], stations: [], bicycles: [],
    });
  }

  for (const sensor of sensors) {
    const group = sensor.district ? groups.get(normalizeName(sensor.district)) : undefined;
    if (sensor.sensorType === "plant") group?.soil.push(sensor);
    if (sensor.sensorType === "weather") group?.weather.push(sensor);
  }
  for (const sensor of bicycleSensors) {
    if (sensor.district) groups.get(normalizeName(sensor.district))?.bicycles.push(sensor);
  }
  for (const station of localWeatherStations) {
    const district = findDistrictForCoordinates(
      station.station.location.lat, station.station.location.lon, geoData
    );
    if (district) groups.get(normalizeName(district))?.stations.push(station);
  }

  const prepared = new Map<string, DistrictPresentation>();
  for (const feature of geoData.features) {
    const name = feature.properties.NAME;
    const key = normalizeName(name);
    const group = groups.get(key)!;
    const summaries: Record<VisualizationDataset, MetricSummary[]> = {
      soilSensors: soilSummaries(group.soil),
      weatherStations: weatherSummaries(group.stations, group.weather),
      bicycleSensors: movementSummaries(group.bicycles),
    };
    prepared.set(key, {
      values: new Map(VISUALIZATION_CONFIGS.map(({ key, dataset }) => [
        key, summaries[dataset].find((summary) => summary.key === key)?.average ?? null,
      ])),
      tooltips: {
        soilSensors: tooltipHtml(name, summarySection("Soil / plant sensors", summaries.soilSensors)),
        weatherStations: tooltipHtml(name,
          (weatherPeriodLabel ? `<div translate="no">${escapeHtml(weatherPeriodLabel)}</div>` : "") +
          summarySection("Weather", summaries.weatherStations) +
          (group.stations.some(s => s.historyIncomplete)
            ? '<p>History incomplete: averages use the available measurements.</p>' : "") +
          (group.stations.some(s => s.station.locationAccuracy === "approximate" && s.observation.qualityFlag !== "MISSING")
            ? '<p>Includes approximate sensor locations.</p>' : "") +
          (summaries.weatherStations.every(s => s.average === null) ? '<div class="district-hover-empty">No measurements in this interval.</div>' : "")),
        bicycleSensors: tooltipHtml(name, summarySection("Movement", summaries.bicycleSensors)),
      },
    });
  }
  return prepared;
}

