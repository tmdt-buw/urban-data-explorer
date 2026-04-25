//weatherMap.tsx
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
  showLocalWeatherStations: boolean;
  onDistrictSelect: (displayName: string, history: SensorReading[]) => void;
};

export default function WeatherMap({
  geoData,
  temps,
  sensors,
  localWeatherStations,
  showLocalWeatherStations,
  onDistrictSelect,
}: WeatherMapProps) {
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
        onDistrictSelect={onDistrictSelect}
      />

      <LocalWeatherStationMarkers
        stations={localWeatherStations}
        visible={showLocalWeatherStations}
      />

      <SolidSensorMarkers sensors={sensors} />

      <Legend />
    </MapContainer>
  );
}