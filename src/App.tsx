import { useEffect, useState } from "react";
import type { FeatureCollection, Geometry } from "geojson";

import "./index.css";
import "./LanguageSelect.css";

import WeatherMap from "./components/map/WeatherMap";
import Sidebar from "./components/sidebar/Sidebar";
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
import { CATALOG_WEATHER_STATIONS } from "./config/catalogWeatherStations";
import { BICYCLE_SENSOR_SOURCES } from "./config/bicycleSensors";

import { loadGeoJson } from "./services/geo/geoJsonService";
import { fetchBicycleSensors } from "./services/bicycle/bicycleSensorService";
import {
  generateLocalWeatherStations,
  loadCatalogWeatherStationsFromFiles,
} from "./services/weatherStations/weatherStationService";
import { fetchTourScenario } from "./services/tourScenario/tourScenarioService";

export default function App() {
  const [geoData, setGeoData] =
    useState<FeatureCollection<Geometry, BezirkProps> | null>(null);

  const [temps, setTemps] = useState<
    Record<
      string,
      {
        latest: { temperature: number; humidity: number };
        history: SensorReading[];
      }
    >
  >({});

  const [sensors, setSensors] = useState<SensorMarker[]>([]);
  const [weatherReport, setWeatherReport] = useState<SensorReading | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [bicycleSensors, setBicycleSensors] = useState<BicycleSensorMarker[]>([]);
  const [bicycleLastUpdated, setBicycleLastUpdated] = useState<Date | null>(null);
  const [tourScenario, setTourScenario] = useState<TourScenario>(IDLE_TOUR_SCENARIO);

  const [localWeatherStations, setLocalWeatherStations] = useState<WeatherStationModel[]>([]);
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localLastGenerated, setLocalLastGenerated] = useState<Date | null>(null);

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

  async function handleGenerateLocalWeather() {
    if (!geoData) return;

    setLocalLoading(true);
    setLocalError(null);

    try {
      const models = await generateLocalWeatherStations(geoData);
      setLocalWeatherStations((prev) => [
        ...prev.filter((station) => station.observation.source !== "SIM"),
        ...models,
      ]);
      setLocalLastGenerated(new Date());
    } catch (e: unknown) {
      console.error(e);
      setLocalError(
        e instanceof Error ? e.message : "Error while generating local weather values."
      );
    } finally {
      setLocalLoading(false);
    }
  }

  function handleRemoveSimulatedWeather() {
    setLocalWeatherStations((prev) =>
      prev.filter((station) => station.observation.source !== "SIM")
    );
  }

  async function refreshCatalogWeatherStations(showLoading = false) {
    if (showLoading) {
      setLocalLoading(true);
    }

    try {
      const stations = await loadCatalogWeatherStationsFromFiles();

      setLocalWeatherStations((prev) => {
        const nonCatalogStations = prev.filter(
          (station) =>
            !CATALOG_WEATHER_STATIONS.some(
              (cfg) => cfg.stationId === station.station.stationId
            )
        );

        return [...nonCatalogStations, ...stations];
      });

      setLocalLastGenerated(new Date());
      setLocalError(null);
    } catch (e: unknown) {
      console.error(e);
      setLocalError(
        e instanceof Error ? e.message : "Error while updating catalog weather stations."
      );
    } finally {
      if (showLoading) {
        setLocalLoading(false);
      }
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function pollCatalogStations() {
      if (cancelled) return;
      await refreshCatalogWeatherStations(false);
    }

    pollCatalogStations();

    const intervalId = window.setInterval(() => {
      pollCatalogStations();
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (!geoData) return;
    const loadedGeoData = geoData;

    let isMounted = true;

    async function loadData() {
      try {
        const [solidSensorData, wr] = await Promise.all([
          fetchSolidSensorData(POD_WEATHER_URLS, loadedGeoData),
          fetchWeatherReportFromApi("Wuppertal, Germany"),
        ]);

        if (isMounted) {
          setTemps(solidSensorData.districtWeather);
          setSensors(solidSensorData.sensors);
          setWeatherReport(wr);

          const allTimes = solidSensorData.sensors
            .map((s) => s.latest.time)
            .filter(Boolean)
            .map((t) => new Date(t).getTime());

          if (allTimes.length > 0) {
            setLastUpdated(new Date(Math.max(...allTimes)));
          }
        }
      } catch (err) {
        console.error("Error while loading:", err);
      }
    }

    loadData();
    const interval = setInterval(loadData, 3600_000);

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
          console.error("Solid Tours scenario load error:", error);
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
      }
    }

    void refreshTourScenario();
    const intervalId = window.setInterval(() => {
      void refreshTourScenario();
    }, 30_000);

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

    async function loadBicycleData() {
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
      }
    }

    loadBicycleData();
    const interval = setInterval(loadBicycleData, 60_000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [geoData]);

  if (!geoData) {
    return (
      <I18nProvider>
        <EnvironmentalBootLoader />
      </I18nProvider>
    );
  }

  return (
    <I18nProvider>
      <div className="app-root">
        <div className="app-layout">
          <Sidebar
            weatherReport={weatherReport}
            lastUpdated={lastUpdated}
            onGenerateLocalWeather={handleGenerateLocalWeather}
            onRemoveSimulatedWeather={handleRemoveSimulatedWeather}
            localLoading={localLoading}
            hasSimulatedWeatherStations={localWeatherStations.some(
              (station) => station.observation.source === "SIM"
            )}
            localError={localError}
            localLastGenerated={localLastGenerated}
            bicycleLastUpdated={bicycleLastUpdated}
          />

          <div className="app-map-container">
            <WeatherMap
              geoData={geoData}
              temps={temps}
              sensors={sensors}
              bicycleSensors={bicycleSensors}
              localWeatherStations={localWeatherStations}
              tourRoutes={tourScenario.routes}
              tourGeometryRevision={tourScenario.geometryRevision}
            />
          </div>
        </div>
      </div>
    </I18nProvider>
  );
}
