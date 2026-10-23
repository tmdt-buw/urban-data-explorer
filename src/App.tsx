import StandaloneFrame from "./standalone/StandaloneFrame";
import type {StationPresence} from './types/catalogStation';
import { useEffect, useMemo, useState } from "react";
import type { FeatureCollection, Geometry } from "geojson";

import "./index.css";
import "./components/map/StationStatus.css";
import "./LanguageSelect.css";

import WeatherMap from "./components/map/WeatherMap";
import Sidebar from "./components/sidebar/Sidebar";
import "./components/sidebar/Sidebar.css";
import "./components/sidebar/CatalogSources.css";
import EnvironmentalBootLoader from "./components/loading/EnvironmentalBootLoader";
import { I18nProvider } from "./i18n";

import type { SensorMarker, SensorReading } from "./types/sensor";
import type { WeatherStationModel } from "./types/weatherStationModel";
import type { BicycleSensorMarker } from "./types/bicycleSensor";
import type { BezirkProps } from "./types/geo";
import type { TourScenario } from "./types/tourScenario";
import { IDLE_TOUR_SCENARIO } from "./types/tourScenario";

import { GEOJSON_URL } from "./config/assets";

import { findDistrictForCoordinates } from "./services/sensors/sensorGeo";
import { loadGeoJson } from "./services/geo/geoJsonService";
import {loadRegistrySources} from './services/catalogSources/catalogSourceService';
import type {SourceFile} from './services/catalogSources/types';
import { fetchTourScenario } from "./services/tourScenario/tourScenarioService";

import { useWeatherTimeline } from "./services/weatherStations/useWeatherTimeline";
import { getVisualizationDataset, type VisualizationMetric } from "./components/map/visualization";
import type { WeatherSnapshot } from "./services/weatherStations/weatherArchive";

const DATA_REFRESH_INTERVAL_MS = 60 * 60 * 1000;

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(() => !window.matchMedia("(max-width: 600px)").matches);
  const [geoData, setGeoData] =
    useState<FeatureCollection<Geometry, BezirkProps> | null>(null);

  const [sensors, setSensors] = useState<SensorMarker[]>([]);
  const [weatherReport, setWeatherReport] = useState<SensorReading | null>(null);
  const [bicycleSensors, setBicycleSensors] = useState<BicycleSensorMarker[]>([]);
  const [tourScenario, setTourScenario] = useState<TourScenario>(IDLE_TOUR_SCENARIO);

  const [localWeatherStations, setLocalWeatherStations] = useState<WeatherStationModel[]>([]);
  const [communityArchive, setCommunityArchive] = useState<WeatherSnapshot[]>([]);
  const [catalogStations,setCatalogStations]=useState<StationPresence[]>([]);
  const [sourceFiles,setSourceFiles]=useState<SourceFile[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  // Only the first load blocks the view; polling keeps the current map visible.
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [tourScenarioLoaded, setTourScenarioLoaded] = useState(false);

  useEffect(() => {
    let isMounted = true;

    (async () => {
      try {
        const geo = await loadGeoJson(GEOJSON_URL);
        if (isMounted) {
          setGeoData(geo);
        }
      } catch (e) {
        console.error("GeoJSON load error:", e);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(()=>{
    if(!geoData)return;
    const geo=geoData;let cancelled=false,inFlight=false,generation=0;const controller=new AbortController();
    async function refresh(){
      if(cancelled||inFlight)return;inFlight=true;const epoch=++generation;
      const files=new Map<string,SourceFile>();let publishTimer:ReturnType<typeof setTimeout>|null=null;
      const publish=()=>{publishTimer=null;if(!cancelled&&epoch===generation)setSourceFiles([...files.values()]);};
      const onFile=(file:SourceFile)=>{if(cancelled||epoch!==generation)return;files.set(file.id,{...files.get(file.id),...file});if(!publishTimer)publishTimer=setTimeout(publish,100);};
      try{
        const result=await loadRegistrySources({geoData:geo,onFile,signal:controller.signal,onCatalogStations:stations=>{if(!cancelled&&epoch===generation){setCatalogStations(stations);setCatalogLoaded(true);}}});
        if(cancelled)return;
        setLocalWeatherStations(result.weatherStations.filter(({station})=>station.catalogStation||station.kind==='water'||findDistrictForCoordinates(station.location.lat,station.location.lon,geo)!==null));
        setSensors(result.sensors);setBicycleSensors(result.bicycles);setWeatherReport(result.weatherReport);
        setCommunityArchive(result.communityArchive);setCatalogStations(result.stations);setLocalError(null);
      }catch(error){if(!cancelled){setLocalError(error instanceof Error?error.message:'Catalog unavailable.');setLocalWeatherStations([]);setSensors([]);setBicycleSensors([]);setWeatherReport(null);setCommunityArchive([]);setCatalogStations([]);}}
      finally{if(publishTimer)clearTimeout(publishTimer);publish();inFlight=false;if(!cancelled)setCatalogLoaded(true);}
    }
    void refresh();const interval=setInterval(()=>void refresh(),DATA_REFRESH_INTERVAL_MS);
    return()=>{cancelled=true;controller.abort();clearInterval(interval);};
  },[geoData]);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let controller: AbortController | null = null;

    async function refreshTourScenario() {
      if (cancelled || inFlight) return;
      inFlight = true;
      controller = new AbortController();
      try {
        const next = await fetchTourScenario(controller.signal);
        if (!cancelled) setTourScenario(next);
      } catch (error) {
        if (!cancelled) {
          console.error("City Tours scenario load error:", error);
          setTourScenario((previous) => ({
            ...previous,
            status: "unavailable",
            updatedAt: new Date().toISOString(),
            routes: null,
          }));
        }
      } finally {
        inFlight = false;
        controller = null;
        if (!cancelled) setTourScenarioLoaded(true);
      }
    }

    void refreshTourScenario();
    const intervalId = window.setInterval(() => {
      void refreshTourScenario();
    }, DATA_REFRESH_INTERVAL_MS);

    return () => {
      cancelled = true;
      controller?.abort();
      window.clearInterval(intervalId);
    };
  }, []);

  const [visualizationMetric, setVisualizationMetric] = useState<VisualizationMetric>("airTemperature");
  const selectedDataset = getVisualizationDataset(visualizationMetric);
  const allWeather = useMemo(() => [...localWeatherStations, ...sensors.filter(sensor => sensor.sensorType === "weather").map(sensor => {
    const observations: WeatherStationModel["observation"][] = (sensor.history?.length ? sensor.history : [sensor.latest]).map(reading => ({
      stationId: sensor.id, timestamp: reading.time,
      values: { air_temperature: reading.temperature, relative_humidity: reading.humidity,
        air_pressure: null, reported_pressure: reading.pressure ?? null },
      qualityFlag: "OK", source: "REAL", model: { name: "solid-weather", version: "1" },
    }));
    return { station: { stationId: sensor.id, name: sensor.id, location: { lat: sensor.lat, lon: sensor.lng }, status: "active" as const, catalogStation:sensor.catalogStation },
      channels: [], observation: observations[observations.length - 1], observations };
  })].filter(({ station }) =>
    station.catalogStation || ("kind" in station && station.kind === "water") || (geoData !== null && findDistrictForCoordinates(station.location.lat, station.location.lon, geoData) !== null)
  ), [localWeatherStations, sensors, geoData]);
  const weather = useWeatherTimeline(allWeather, selectedDataset === "weatherStations", communityArchive, geoData ?? undefined, visualizationMetric, catalogStations);

  if (
    !geoData ||
    !catalogLoaded ||
    !tourScenarioLoaded
  ) {
    return (
      <I18nProvider>
        <StandaloneFrame><EnvironmentalBootLoader /></StandaloneFrame>
      </I18nProvider>
    );
  }

  return (
    <I18nProvider>
      <StandaloneFrame>
      <div className="app-root" onKeyDown={event => {
        if (event.key === "Escape" && sidebarOpen && !event.defaultPrevented) {
          setSidebarOpen(false);
          document.getElementById("environmental-sidebar-toggle")?.focus();
        }
      }}>
        <div className="app-layout">
          <Sidebar
            open={sidebarOpen}
            weatherReport={weatherReport}
            localError={localError}
            sourceFiles={sourceFiles}
            weather={selectedDataset === "weatherStations" ? weather : undefined}
            visualizationMetric={visualizationMetric}
            onVisualizationChange={setVisualizationMetric}
          />

          <div className="app-map-container">
            <WeatherMap
              sidebarOpen={sidebarOpen}
              onToggleSidebar={() => setSidebarOpen(open => !open)}
              geoData={geoData}
              catalogStations={catalogStations}
            sensors={sensors}
              bicycleSensors={bicycleSensors}
              weather={weather}
              visualizationMetric={visualizationMetric}
              tourRoutes={tourScenario.routes}
              tourGeometryRevision={tourScenario.geometryRevision}
            />
          </div>
        </div>
      </div>
      </StandaloneFrame>
    </I18nProvider>
  );
}
