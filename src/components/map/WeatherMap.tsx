import type {StationPresence} from "../../types/catalogStation";
import CatalogStationMarkers from "./CatalogStationMarkers";
//weatherMap.tsx
import { memo, useEffect, useMemo } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import type { FeatureCollection, Geometry } from "geojson";
import type { LatLngBoundsExpression } from "leaflet";

import type { SensorMarker } from "../../types/sensor";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import type { BicycleSensorMarker } from "../../types/bicycleSensor";
import type { BezirkProps } from "../../types/geo";
import type { TourScenarioRoute } from "../../types/tourScenario";

import FitBounds from "./FitBounds";
import "./WeatherTimelineControl.css";
import type { useWeatherTimeline } from "../../services/weatherStations/useWeatherTimeline";
import { formatWeatherPeriod } from "../../services/weatherStations/weatherTimeline";
import { useI18n } from "../../i18n";
import DistrictLayer from "./DistrictLayer";
import { prepareDistrictData } from "./districtData";
import BicycleSensorMarkers from "./BicycleSensorMarkers";
import LocalWeatherStationMarkers from "./LocalWeatherStationMarkers";
import SolidSensorMarkers from "./SolidSensorMarkers";
import Legend from "./Legend";
import SidebarToggleControl from "./SidebarToggleControl";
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
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  geoData: FeatureCollection<Geometry, BezirkProps>;
  sensors: SensorMarker[];
  catalogStations?: StationPresence[];
  bicycleSensors: BicycleSensorMarker[];
  weather: ReturnType<typeof useWeatherTimeline>;
  visualizationMetric: VisualizationMetric;
  tourRoutes: TourScenarioRoute[] | null;
  tourGeometryRevision: string | null;
};

export default function WeatherMap({
  sidebarOpen,
  onToggleSidebar,
  geoData,
  sensors,
  catalogStations=[],
  bicycleSensors,
  weather,
  visualizationMetric,
  tourRoutes,
  tourGeometryRevision,
}: WeatherMapProps) {
  const selectedDataset = getVisualizationDataset(visualizationMetric);
  const { language } = useI18n();
  const soilSensors = useMemo(() => sensors.filter(sensor => sensor.sensorType === "plant"), [sensors]);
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

  const represented=new Set([
    ...visibleSensors.map(s=>'soil|'+s.id), ...visibleBicycleSensors.map(s=>'bicycle|'+s.id),
    ...visibleLocalWeatherStations.map(s=>(s.station.kind||'weather')+'|'+s.station.stationId),
  ]);
  const waterMetric=['waterLevel','discharge','waterTemperature'].includes(visualizationMetric);
  const placeholders=catalogStations.filter(s=>!represented.has(s.kind+'|'+s.id)&&
    (selectedDataset==='soilSensors'?s.kind==='soil':selectedDataset==='bicycleSensors'?s.kind==='bicycle':
      selectedDataset==='weatherStations'?(waterMetric?s.kind==='water':s.kind==='weather'):false));
  return (
    <div className="weather-map-layout">
      <MapContainer scrollWheelZoom>
        <MapResizeObserver />
        <SidebarToggleControl open={sidebarOpen} onToggle={onToggleSidebar} />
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

        <CatalogStationMarkers stations={placeholders}/>

        <CachedSolidSensorMarkers sensors={visibleSensors} />

        <CachedBicycleSensorMarkers sensors={visibleBicycleSensors} />

        <TourTrackLayer
          routes={visibleTourRoutes}
          geometryRevision={tourGeometryRevision}
        />

        <Legend visualizationMetric={visualizationMetric} />
      </MapContainer>
    </div>
  );
}

function MapResizeObserver() {
  const map = useMap();
  useEffect(() => {
    // Sidebar and viewport size changes must keep the map aligned.
    // https://leafletjs.com/reference.html#map-invalidatesize
    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}
