import { GeoJSON } from "react-leaflet";
import type { FeatureCollection, Feature, Geometry } from "geojson";
import L from "leaflet";

import type { SensorMarker, SensorReading } from "../../types/sensor";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import type { BicycleSensorMarker } from "../../types/bicycleSensor";
import { findDistrictForCoordinates, normalizeName } from "../../services/sensors/sensorGeo";
import {
  getMetricColor,
  getVisualizationDataset,
  type VisualizationMetric,
} from "./visualization";

import type { BezirkProps } from "../../types/geo";

type BezirkFeature = Feature<Geometry, BezirkProps>;

type DistrictLayerProps = {
  geoData: FeatureCollection<Geometry, BezirkProps>;
  temps: Record<
    string,
    {
      latest: { temperature: number; humidity: number };
      history: SensorReading[];
    }
  >;
  sensors: SensorMarker[];
  bicycleSensors: BicycleSensorMarker[];
  localWeatherStations: WeatherStationModel[];
  visualizationMetric: VisualizationMetric;
};

type SoilMetricKey = "soilTemperature" | "soilMoisture" | "soilWaterColumn" | "soilSuction";
type WeatherMetricKey = "airTemperature" | "humidity" | "airPressure";
type BicycleMetricKey = "bicycleCount" | "bicycleAverageSpeed";

type MetricSummary = {
  key: SoilMetricKey | WeatherMetricKey | BicycleMetricKey;
  label: string;
  unit: string;
  color: string;
  average: number | null;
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
  if (key === "airTemperature") return observation.values.air_temperature;
  if (key === "humidity") return observation.values.relative_humidity;
  return observation.values.air_pressure;
}

function weatherSensorValueFor(reading: SensorReading, key: WeatherMetricKey) {
  if (key === "airTemperature") return reading.temperature;
  if (key === "humidity") return reading.humidity;
  return reading.pressure ?? null;
}

function bicycleValueFor(
  sensor: BicycleSensorMarker,
  key: BicycleMetricKey
) {
  if (key === "bicycleCount") return sensor.latest.totalCount;
  return sensor.latest.averageSpeed;
}

function bicycleIntervalValueFor(
  interval: BicycleSensorMarker["intervals"][number],
  key: BicycleMetricKey
) {
  if (key === "bicycleCount") return interval.totalCount;
  return interval.averageSpeed;
}

function bucketLabel(timestamp: string, includeTime = false) {
  return new Date(timestamp).toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Europe/Berlin",
  });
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
  return seriesFromBuckets(
    [
      ...stations.flatMap((station) => {
        const observations = station.observations?.length
          ? station.observations
          : [station.observation];

        return observations.map((observation) => ({
          time: observation.timestamp,
          value: weatherValueFor(observation, key),
        }));
      }),
      ...weatherSensors.flatMap((sensor) =>
        (sensor.history ?? []).map((reading) => ({
          time: reading.time,
          value: weatherSensorValueFor(reading, key),
        }))
      ),
    ]
  );
}

function buildBicycleSeries(sensors: BicycleSensorMarker[], key: BicycleMetricKey) {
  return seriesFromBuckets(
    sensors.flatMap((sensor) =>
      sensor.intervals.map((interval) => ({
        time: interval.time,
        value: bicycleIntervalValueFor(interval, key),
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
    { key: "airPressure", label: "Air pressure", unit: "hPa", color: "#6366f1" },
  ] as const;

  return configs.map((config) => {
    const latestValues = [
      ...stations.map((station) => weatherValueFor(station.observation, config.key)),
      ...weatherSensors.map((sensor) => weatherSensorValueFor(sensor.latest, config.key)),
    ]
      .filter((value): value is number => value != null && Number.isFinite(value));

    return {
      ...config,
      average: average(latestValues),
      series: buildWeatherSeries(stations, weatherSensors, config.key),
    };
  });
}

function bicycleSummaries(sensors: BicycleSensorMarker[]): MetricSummary[] {
  const configs = [
    { key: "bicycleCount", label: "Bicycle count", unit: "bikes", color: "#ef4444" },
    { key: "bicycleAverageSpeed", label: "Average speed", unit: "km/h", color: "#14b8a6" },
  ] as const;

  return configs.map((config) => {
    const latestValues = sensors
      .map((sensor) => bicycleValueFor(sensor, config.key))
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
          <strong>${summary.average!.toFixed(1)} ${summary.unit}</strong>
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

function tooltipHtml(
  districtName: string,
  soilSensors: SensorMarker[],
  weatherStations: WeatherStationModel[],
  weatherSensors: SensorMarker[],
  bicycleSensors: BicycleSensorMarker[],
  visualizationMetric: VisualizationMetric
) {
  const safeDistrict = escapeHtml(districtName);
  const selectedDataset = getVisualizationDataset(visualizationMetric);
  const soil = selectedDataset === "soilSensors"
    ? summarySection("Soil / plant sensors", soilSummaries(soilSensors))
    : "";
  const weather = selectedDataset === "weatherStations"
    ? summarySection(
        "Weather stations",
        weatherSummaries(weatherStations, weatherSensors)
      )
    : "";
  const bicycle = selectedDataset === "bicycleSensors"
    ? summarySection("Bicycle counters", bicycleSummaries(bicycleSensors))
    : "";

  if (!soil && !weather && !bicycle) {
    return `
      <div class="district-hover">
        <div class="district-hover-title">${safeDistrict}</div>
        <div class="district-hover-empty">No sensor data preloaded for this district.</div>
      </div>
    `;
  }

  return `
    <div class="district-hover">
      <div class="district-hover-title">${safeDistrict}</div>
      ${soil}
      ${weather}
      ${bicycle}
    </div>
  `;
}

export default function DistrictLayer({
  geoData,
  temps,
  sensors,
  bicycleSensors,
  localWeatherStations,
  visualizationMetric,
}: DistrictLayerProps) {
  const districtGroups = (districtName: string) => {
    const districtKey = normalizeName(districtName);

    const soilSensors = sensors.filter(
      (sensor) =>
        sensor.sensorType === "plant" &&
        sensor.district &&
        normalizeName(sensor.district) === districtKey
    );

    const weatherSensors = sensors.filter(
      (sensor) =>
        sensor.sensorType === "weather" &&
        sensor.district &&
        normalizeName(sensor.district) === districtKey
    );

    const weatherStations = localWeatherStations.filter((station) => {
      const district = findDistrictForCoordinates(
        station.station.location.lat,
        station.station.location.lon,
        geoData
      );

      return district && normalizeName(district) === districtKey;
    });

    const districtBicycleSensors = bicycleSensors.filter(
      (sensor) =>
        sensor.district &&
        normalizeName(sensor.district) === districtKey
    );

    return { soilSensors, weatherSensors, weatherStations, districtBicycleSensors };
  };

  const visualizationValue = (districtName: string) => {
    const {
      soilSensors,
      weatherSensors,
      weatherStations,
      districtBicycleSensors,
    } = districtGroups(districtName);
    const selectedDataset = getVisualizationDataset(visualizationMetric);

    if (selectedDataset === "soilSensors") {
      const summary = soilSummaries(soilSensors).find(
        (item) => item.key === visualizationMetric
      );
      return summary?.average ?? null;
    }

    const summary = selectedDataset === "weatherStations"
      ? weatherSummaries(weatherStations, weatherSensors).find(
          (item) => item.key === visualizationMetric
        )
      : bicycleSummaries(districtBicycleSensors).find(
          (item) => item.key === visualizationMetric
        );

    return summary?.average ?? null;
  };

  const style = (f?: BezirkFeature): L.PathOptions => {
    if (!f) {
      return {
        fillColor: "#bdbabaff",
        weight: 1,
        opacity: 1,
        color: "white",
        dashArray: "3",
        fillOpacity: 0.7,
      };
    }

    const value = visualizationValue(f.properties.NAME);

    return {
      fillColor: getMetricColor(visualizationMetric, value),
      weight: 1,
      opacity: 1,
      color: "white",
      dashArray: "3",
      fillOpacity: 0.7,
    };
  };

  const onEachFeature = (feature: BezirkFeature, layer: L.Layer) => {
    if (layer instanceof L.Path) {
      const districtName = feature.properties.NAME;
      const {
        soilSensors,
        weatherSensors,
        weatherStations,
        districtBicycleSensors,
      } = districtGroups(districtName);

      layer.bindTooltip(
        tooltipHtml(
          districtName,
          soilSensors,
          weatherStations,
          weatherSensors,
          districtBicycleSensors,
          visualizationMetric
        ),
        {
          sticky: true,
          className: "district-hover-tooltip",
        }
      );
    }
  };

  return (
    <GeoJSON
      key={JSON.stringify({
        temps,
        sensorTimes: sensors.map((sensor) => sensor.latest.time),
        bicycleTimes: bicycleSensors.map((sensor) => sensor.latest.time),
        stationTimes: localWeatherStations.map((station) => station.observation.timestamp),
        visualizationMetric,
      })}
      data={geoData}
      style={style}
      onEachFeature={onEachFeature}
    />
  );
}
