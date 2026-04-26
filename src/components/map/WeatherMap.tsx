//weatherMap.tsx
import { useState } from "react";
import { MapContainer, TileLayer } from "react-leaflet";
import type { FeatureCollection, Geometry } from "geojson";
import type { LatLngBoundsExpression } from "leaflet";

import type { SensorMarker, SensorReading } from "../../types/sensor";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import type { BezirkProps } from "../../types/geo";

import FitBounds from "./FitBounds";
import DistrictLayer from "./DistrictLayer";
import LocalWeatherStationMarkers from "./LocalWeatherStationMarkers";
import SolidSensorMarkers from "./SolidSensorMarkers";
import Legend from "./Legend";
import VisualizationControl from "./VisualizationControl";
import type { VisualizationMetric } from "./visualization";

import "leaflet/dist/leaflet.css";

const WUPPERTAL_BOUNDS: LatLngBoundsExpression = [
  [51.1897, 7.056],
  [51.3194, 7.289],
];

export type WeatherMapProps = {
  geoData: FeatureCollection<Geometry, BezirkProps>;
  temps: Record<
    string,
    {
      latest: { temperature: number; humidity: number };
      history: SensorReading[];
    }
  >;
  sensors: SensorMarker[];
  localWeatherStations: WeatherStationModel[];
};

export default function WeatherMap({
  geoData,
  temps,
  sensors,
  localWeatherStations,
}: WeatherMapProps) {
  const [visualizationMetric, setVisualizationMetric] =
    useState<VisualizationMetric>("soilTemperature");

  return (
    <MapContainer style={{ height: "100%", width: "100%" }} scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <FitBounds bounds={WUPPERTAL_BOUNDS} />

      <DistrictLayer
        geoData={geoData}
        temps={temps}
        sensors={sensors}
        localWeatherStations={localWeatherStations}
        visualizationMetric={visualizationMetric}
      />

      <LocalWeatherStationMarkers
        stations={localWeatherStations}
      />

      <SolidSensorMarkers sensors={sensors} />

      <VisualizationControl
        value={visualizationMetric}
        onChange={setVisualizationMetric}
      />

      <Legend visualizationMetric={visualizationMetric} />
    </MapContainer>
  );
}
