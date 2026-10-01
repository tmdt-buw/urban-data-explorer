import { useEffect, useMemo, useState } from "react";
import type { FeatureCollection, Geometry } from "geojson";

import "./index.css";
import "./LanguageSelect.css";

import WeatherMap from "./components/map/WeatherMap";
import Sidebar from "./components/sidebar/Sidebar";
import "./components/sidebar/Sidebar.css";
import EnvironmentalBootLoader from "./components/loading/EnvironmentalBootLoader";
import { I18nProvider } from "./i18n";

import {
  fetchSolidSensorData,
  fetchWeatherReportFromApi,
} from "./solidApi";

import type { SensorMarker, SensorReading } from "./types/sensor";
import type { WeatherStationModel } from "./types/weatherStationModel";
import type { BicycleSensorMarker } from "./types/bicycleSensor";
import type { BezirkProps } from "./types/geo";
import type { TourScenario } from "./types/tourScenario";
import { IDLE_TOUR_SCENARIO } from "./types/tourScenario";

import { GEOJSON_URL } from "./config/assets";
import { POD_WEATHER_URLS } from "./config/podWeatherUrls";
import { BICYCLE_SENSOR_SOURCES } from "./config/bicycleSensors";

import { findDistrictForCoordinates } from "./services/sensors/sensorGeo";
import { loadGeoJson } from "./services/geo/geoJsonService";
import { fetchBicycleSensors } from "./services/bicycle/bicycleSensorService";
import {
  loadCatalogWeatherStationsFromFiles,
} from "./services/weatherStations/weatherStationService";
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
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [bicycleSensors, setBicycleSensors] = useState<BicycleSensorMarker[]>([]);
  const [bicycleLastUpdated, setBicycleLastUpdated] = useState<Date | null>(null);
  const [tourScenario, setTourScenario] = useState<TourScenario>(IDLE_TOUR_SCENARIO);

  const [localWeatherStations, setLocalWeatherStations] = useState<WeatherStationModel[]>([]);
  const [communityArchive, setCommunityArchive] = useState<WeatherSnapshot[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [weatherLastMeasured, setWeatherLastMeasured] = useState<Date | null>(null);

  // Only the first load blocks the view; polling keeps the current map visible.
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [sensorDataLoaded, setSensorDataLoaded] = useState(false);
  const [bicycleDataLoaded, setBicycleDataLoaded] = useState(false);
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

  useEffect(() => {
    if (!geoData) return;
    const cityDistricts = geoData;
    let cancelled = false;
    let inFlight = false;

    async function pollCatalogStations() {
      if (cancelled || inFlight) return;
      inFlight = true;

      try {
        const result = await loadCatalogWeatherStationsFromFiles();
        if (cancelled) return;
        const cityStations = result.stations.filter(({ station }) =>
          findDistrictForCoordinates(station.location.lat, station.location.lon, cityDistricts) !== null
        );
        setLocalWeatherStations(cityStations);
        setCommunityArchive(result.communityArchive);
        const latest = cityStations.reduce((max, station) => Math.max(max, Date.parse(station.observation.timestamp)), 0);
        setWeatherLastMeasured(latest ? new Date(latest) : null);
        setLocalError(result.failedSources.length ? result.failedSources.join(", ") : null);
      } catch (e: unknown) {
        if (!cancelled) {
          console.error(e);
          setLocalError(
            e instanceof Error ? e.message : "Error while updating catalog weather stations."
          );
        }
      } finally {
        inFlight = false;
        if (!cancelled) setCatalogLoaded(true);
      }
    }

    pollCatalogStations();

    const intervalId = window.setInterval(() => {
      pollCatalogStations();
    }, DATA_REFRESH_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [geoData]);

  useEffect(() => {
    if (!geoData) return;
    const loadedGeoData = geoData;

    let isMounted = true;
    let inFlight = false;

    async function loadData() {
      if (!isMounted || inFlight) return;
      inFlight = true;
      try {
        // A failed source must not finish the boot loader while another is pending.
        const [sensorResult, weatherResult] = await Promise.allSettled([
          fetchSolidSensorData(POD_WEATHER_URLS, loadedGeoData),
          fetchWeatherReportFromApi("Wuppertal, Germany"),
        ]);

        if (!isMounted) return;

        if (weatherResult.status === "fulfilled") {
          setWeatherReport(weatherResult.value);
        } else {
          console.error("Error while loading weather report:", weatherResult.reason);
        }

        if (sensorResult.status === "fulfilled") {
          const solidSensorData = sensorResult.value;
          setSensors(solidSensorData.sensors);

          const allTimes = solidSensorData.sensors
            .map((s) => s.latest.time)
            .filter(Boolean)
            .map((t) => new Date(t).getTime());

          if (allTimes.length > 0) {
            setLastUpdated(new Date(Math.max(...allTimes)));
          }
        } else {
          console.error("Error while loading sensors:", sensorResult.reason);
        }
      } catch (err) {
        console.error("Error while loading:", err);
      } finally {
        inFlight = false;
        if (isMounted) setSensorDataLoaded(true);
      }
    }

    loadData();
    const interval = setInterval(loadData, DATA_REFRESH_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [geoData]);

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

  useEffect(() => {
    if (!geoData) return;
    const loadedGeoData = geoData;

    let isMounted = true;
    let inFlight = false;

    async function loadBicycleData() {
      if (!isMounted || inFlight) return;
      inFlight = true;
      try {
        const loadedBicycleSensors = await fetchBicycleSensors(
          BICYCLE_SENSOR_SOURCES,
          loadedGeoData
        );

        if (isMounted) {
          setBicycleSensors(loadedBicycleSensors);

          const allTimes = loadedBicycleSensors
            .map((sensor) => sensor.latest.time)
            .filter(Boolean)
            .map((time) => new Date(time).getTime())
            .filter((time) => Number.isFinite(time));

          if (allTimes.length > 0) {
            setBicycleLastUpdated(new Date(Math.max(...allTimes)));
          }
        }
      } catch (err) {
        console.error("Error while loading bicycle sensors:", err);
      } finally {
        inFlight = false;
        if (isMounted) setBicycleDataLoaded(true);
      }
    }

    loadBicycleData();
    const interval = setInterval(loadBicycleData, DATA_REFRESH_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [geoData]);

  const [visualizationMetric, setVisualizationMetric] = useState<VisualizationMetric>("airTemperature");
  const selectedDataset = getVisualizationDataset(visualizationMetric);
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
    geoData !== null && findDistrictForCoordinates(station.location.lat, station.location.lon, geoData) !== null
  ), [localWeatherStations, sensors, geoData]);
  const weather = useWeatherTimeline(allWeather, selectedDataset === "weatherStations", communityArchive, geoData ?? undefined);

  if (
    !geoData ||
    !catalogLoaded ||
    !sensorDataLoaded ||
    !bicycleDataLoaded ||
    !tourScenarioLoaded
  ) {
    return (
      <I18nProvider>
        <EnvironmentalBootLoader />
      </I18nProvider>
    );
  }

  return (
    <I18nProvider>
      <div className="app-root" onKeyDown={event => {
        if (event.key === "Escape" && sidebarOpen) {
          setSidebarOpen(false);
          document.getElementById("environmental-sidebar-toggle")?.focus();
        }
      }}>
        <div className="app-layout">
          <Sidebar
            open={sidebarOpen}
            weatherReport={weatherReport}
            lastUpdated={lastUpdated}
            localError={localError}
            weatherLastMeasured={weatherLastMeasured}
            bicycleLastUpdated={bicycleLastUpdated}
            weather={selectedDataset === "weatherStations" ? weather : undefined}
            visualizationMetric={visualizationMetric}
            onVisualizationChange={setVisualizationMetric}
          />

          <div className="app-map-container">
            <WeatherMap
              sidebarOpen={sidebarOpen}
              onToggleSidebar={() => setSidebarOpen(open => !open)}
              geoData={geoData}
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
    </I18nProvider>
  );
}
