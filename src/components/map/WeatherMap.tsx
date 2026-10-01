//weatherMap.tsx
import { memo, useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import type { FeatureCollection, Geometry } from "geojson";
import type { LatLngBoundsExpression } from "leaflet";

import type { SensorMarker } from "../../types/sensor";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import type { BicycleSensorMarker } from "../../types/bicycleSensor";
import type { BezirkProps } from "../../types/geo";
import type { TourScenarioRoute } from "../../types/tourScenario";

import FitBounds from "./FitBounds";
import WeatherTimelineControl from "./WeatherTimelineControl";
import { findDistrictForCoordinates } from "../../services/sensors/sensorGeo";
import { useWeatherTimeline } from "../../services/weatherStations/useWeatherTimeline";
import { formatWeatherPeriod } from "../../services/weatherStations/weatherTimeline";
import { useI18n } from "../../i18n";
import DistrictLayer from "./DistrictLayer";
import { prepareDistrictData } from "./districtData";
import BicycleSensorMarkers from "./BicycleSensorMarkers";
import LocalWeatherStationMarkers from "./LocalWeatherStationMarkers";
import SolidSensorMarkers from "./SolidSensorMarkers";
import Legend from "./Legend";
import { VisualizationSelect } from "./VisualizationSelect";
import TourTrackLayer from "./TourTrackLayer";
import { getVisibleTourRoutes } from "./movementVisibility";
import {
  getVisualizationDataset,
  type VisualizationMetric,
} from "./visualization";

import "leaflet/dist/leaflet.css";

const CachedSolidSensorMarkers = memo(SolidSensorMarkers);
const CachedWeatherStationMarkers = memo(LocalWeatherStationMarkers);
const CachedBicycleSensorMarkers = memo(BicycleSensorMarkers);
const EMPTY_SENSORS: SensorMarker[] = [];
const EMPTY_WEATHER_STATIONS: WeatherStationModel[] = [];
const EMPTY_BICYCLE_SENSORS: BicycleSensorMarker[] = [];

const WUPPERTAL_BOUNDS: LatLngBoundsExpression = [
  [51.1897, 7.056],
  [51.3194, 7.289],
];

export type WeatherMapProps = {
  geoData: FeatureCollection<Geometry, BezirkProps>;
  sensors: SensorMarker[];
  bicycleSensors: BicycleSensorMarker[];
  localWeatherStations: WeatherStationModel[];
  tourRoutes: TourScenarioRoute[] | null;
  tourGeometryRevision: string | null;
};

export default function WeatherMap({
  geoData,
  sensors,
  bicycleSensors,
  localWeatherStations,
  tourRoutes,
  tourGeometryRevision,
}: WeatherMapProps) {
  const [visualizationMetric, setVisualizationMetric] =
    useState<VisualizationMetric>("airTemperature");
  const selectedDataset = getVisualizationDataset(visualizationMetric);
  const { language } = useI18n();
  const soilSensors = useMemo(() => sensors.filter(sensor => sensor.sensorType === "plant"), [sensors]);
  const allWeather = useMemo(() => [...localWeatherStations, ...sensors.filter(sensor => sensor.sensorType === "weather").map(sensor => {
    const observations: WeatherStationModel["observation"][] = (sensor.history?.length ? sensor.history : [sensor.latest]).map(reading => ({
      stationId: sensor.id, timestamp: reading.time,
      values: { air_temperature: reading.temperature, relative_humidity: reading.humidity,
        air_pressure: null, reported_pressure: reading.pressure ?? null },
      qualityFlag: "OK", source: "REAL", model: { name: "solid-weather", version: "1" },
    }));
    return { station: { stationId: sensor.id, name: sensor.id, location: { lat: sensor.lat, lon: sensor.lng }, status: "active" as const },
      channels: [], observation: observations[observations.length - 1], observations };
  })].filter(({ station }) =>
    findDistrictForCoordinates(station.location.lat, station.location.lon, geoData) !== null
  ), [localWeatherStations, sensors, geoData]);
  const weather = useWeatherTimeline(allWeather, selectedDataset === "weatherStations");
  const periodLabel = Number.isFinite(weather.time) ? formatWeatherPeriod(weather.time, weather.resolution, language) : "";
  const preparedDistricts = useMemo(
    () => prepareDistrictData({ geoData, sensors: soilSensors, bicycleSensors,
      localWeatherStations: weather.frame, weatherPeriodLabel: periodLabel }),
    [geoData, soilSensors, bicycleSensors, weather.frame, periodLabel]
  );
  const visibleSensors = selectedDataset === "soilSensors" ? soilSensors : EMPTY_SENSORS;
  const visibleLocalWeatherStations = selectedDataset === "weatherStations" ? weather.frame : EMPTY_WEATHER_STATIONS;
  const visibleBicycleSensors =
    selectedDataset === "bicycleSensors" ? bicycleSensors : EMPTY_BICYCLE_SENSORS;
  const visibleTourRoutes = getVisibleTourRoutes(
    selectedDataset,
    tourRoutes
  );

  return (
    <div className="weather-map-layout">
      <MapContainer scrollWheelZoom>
        <MapResizeObserver />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <FitBounds bounds={WUPPERTAL_BOUNDS} />

        <DistrictLayer
          geoData={geoData}
          prepared={preparedDistricts}
          visualizationMetric={visualizationMetric}
        />

        <CachedWeatherStationMarkers
          stations={visibleLocalWeatherStations}
          metric={visualizationMetric}
        />

        <CachedSolidSensorMarkers sensors={visibleSensors} />

        <CachedBicycleSensorMarkers sensors={visibleBicycleSensors} />

        <TourTrackLayer
          routes={visibleTourRoutes}
          geometryRevision={tourGeometryRevision}
        />

        <Legend visualizationMetric={visualizationMetric} />
      </MapContainer>
      <div className="weather-map-controls">
        <VisualizationSelect value={visualizationMetric} onChange={value => { weather.pause(); setVisualizationMetric(value); }} />
        {selectedDataset === "weatherStations" && <WeatherTimelineControl controller={weather} metric={visualizationMetric} />}
      </div>
    </div>
  );
}

function MapResizeObserver() {
  const map = useMap();
  useEffect(() => {
    // A footer size change does not trigger window.resize.
    // https://leafletjs.com/reference.html#map-invalidatesize
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}
