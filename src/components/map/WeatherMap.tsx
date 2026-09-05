//weatherMap.tsx
import { memo, useMemo, useState } from "react";
import { MapContainer, TileLayer } from "react-leaflet";
import type { FeatureCollection, Geometry } from "geojson";
import type { LatLngBoundsExpression } from "leaflet";

import type { SensorMarker } from "../../types/sensor";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import type { BicycleSensorMarker } from "../../types/bicycleSensor";
import type { BezirkProps } from "../../types/geo";
import type { TourScenarioRoute } from "../../types/tourScenario";

import FitBounds from "./FitBounds";
import DistrictLayer from "./DistrictLayer";
import { prepareDistrictData } from "./districtData";
import BicycleSensorMarkers from "./BicycleSensorMarkers";
import LocalWeatherStationMarkers from "./LocalWeatherStationMarkers";
import SolidSensorMarkers from "./SolidSensorMarkers";
import Legend from "./Legend";
import VisualizationControl from "./VisualizationControl";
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
    useState<VisualizationMetric>("soilTemperature");
  const selectedDataset = getVisualizationDataset(visualizationMetric);
  // Prepare all types before mounting the map, while the initial loader is still visible.
  // https://react.dev/reference/react/useMemo#skipping-expensive-recalculations
  const preparedDistricts = useMemo(
    () => prepareDistrictData({ geoData, sensors, bicycleSensors, localWeatherStations }),
    [geoData, sensors, bicycleSensors, localWeatherStations]
  );
  const soilSensors = useMemo(() => sensors.filter((sensor) => sensor.sensorType === "plant"), [sensors]);
  const weatherSensors = useMemo(() => sensors.filter((sensor) => sensor.sensorType === "weather"), [sensors]);
  const visibleSensors = selectedDataset === "soilSensors"
    ? soilSensors
    : selectedDataset === "weatherStations" ? weatherSensors : EMPTY_SENSORS;
  const visibleLocalWeatherStations =
    selectedDataset === "weatherStations" ? localWeatherStations : EMPTY_WEATHER_STATIONS;
  const visibleBicycleSensors =
    selectedDataset === "bicycleSensors" ? bicycleSensors : EMPTY_BICYCLE_SENSORS;
  const visibleTourRoutes = getVisibleTourRoutes(
    selectedDataset,
    tourRoutes
  );

  return (
    <MapContainer style={{ height: "100%", width: "100%" }} scrollWheelZoom>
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
      />

      <CachedSolidSensorMarkers sensors={visibleSensors} />

      <CachedBicycleSensorMarkers sensors={visibleBicycleSensors} />

      <TourTrackLayer
        routes={visibleTourRoutes}
        geometryRevision={tourGeometryRevision}
      />

      <VisualizationControl
        value={visualizationMetric}
        onChange={setVisualizationMetric}
      />

      <Legend visualizationMetric={visualizationMetric} />
    </MapContainer>
  );
}
