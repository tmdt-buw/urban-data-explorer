import { useEffect, useState } from "react";
import type { FeatureCollection, Geometry } from "geojson";

import "./index.css";

import WeatherMap from "./components/map/WeatherMap";
import Sidebar from "./components/sidebar/Sidebar";

import {
  fetchWeatherStations,
  fetchSensorsWithDistricts,
  fetchWeatherReportFromApi,
} from "./solidApi";

import type { SensorMarker, SensorReading } from "./types/sensor";
import type { WeatherStationModel } from "./types/weatherStationModel";
import type { BezirkProps } from "./types/geo";

import {
  GEOJSON_URL,
  ICON_GESUNDES_TAL,
  LOGO_KFW,
  LOGO_BMWSB,
} from "./config/assets";
import { POD_WEATHER_URLS } from "./config/podWeatherUrls";
import { CATALOG_WEATHER_STATIONS } from "./config/catalogWeatherStations";

import { loadGeoJson } from "./services/geo/geoJsonService";
import {
  generateLocalWeatherStations,
  loadCatalogWeatherStationsFromFiles,
} from "./services/weatherStations/weatherStationService";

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
  const [selectedDistrict, setSelectedDistrict] = useState<string | null>(null);
  const [chartData, setChartData] = useState<SensorReading[]>([]);
  const [weatherReport, setWeatherReport] = useState<SensorReading | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [localWeatherStations, setLocalWeatherStations] = useState<WeatherStationModel[]>([]);
  const [showLocalWeatherStations, setShowLocalWeatherStations] = useState(true);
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
      setLocalWeatherStations(models);
      setLocalLastGenerated(new Date());
    } catch (e: any) {
      console.error(e);
      setLocalError(e?.message ?? "Fehler beim Generieren der lokalen Wetterwerte.");
    } finally {
      setLocalLoading(false);
    }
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
    } catch (e: any) {
      console.error(e);
      setLocalError(
        e?.message ?? "Fehler beim Aktualisieren der Catalog-Wetterstationen."
      );
    } finally {
      if (showLoading) {
        setLocalLoading(false);
      }
    }
  }

  async function handleLoadCatalogWeatherStation() {
    await refreshCatalogWeatherStations(true);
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

    let isMounted = true;

    async function loadData() {
      try {
        const fullData = await fetchWeatherStations(POD_WEATHER_URLS, geoData);
        const sensorMarkers = await fetchSensorsWithDistricts(POD_WEATHER_URLS, geoData);
        const wr = await fetchWeatherReportFromApi("Wuppertal, Germany");

        if (isMounted) {
          setTemps(fullData);
          setSensors(sensorMarkers);
          setWeatherReport(wr);

          const allTimes = sensorMarkers
            .map((s) => s.latest.time)
            .filter(Boolean)
            .map((t) => new Date(t).getTime());

          if (allTimes.length > 0) {
            setLastUpdated(new Date(Math.max(...allTimes)));
          }
        }
      } catch (err) {
        console.error("Fehler beim Laden:", err);
      }
    }

    loadData();
    const interval = setInterval(loadData, 3600_000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [geoData]);

  if (!geoData) {
    return <div>Lade GeoJSON…</div>;
  }

  return (
    <div className="app-root">
      <div className="app-layout">
        <Sidebar
          selectedDistrict={selectedDistrict}
          chartData={chartData}
          weatherReport={weatherReport}
          lastUpdated={lastUpdated}
          showLocalWeatherStations={showLocalWeatherStations}
          onToggleLocalWeatherStations={() => setShowLocalWeatherStations((v) => !v)}
          onGenerateLocalWeather={handleGenerateLocalWeather}
          onLoadCatalogWeatherStation={handleLoadCatalogWeatherStation}
          localLoading={localLoading}
          localError={localError}
          localLastGenerated={localLastGenerated}
          localCount={localWeatherStations.length}
        />

        <div className="app-map-container">
          <WeatherMap
            geoData={geoData}
            temps={temps}
            sensors={sensors}
            localWeatherStations={localWeatherStations}
            showLocalWeatherStations={showLocalWeatherStations}
            onDistrictSelect={(name, history) => {
              setSelectedDistrict(name);
              setChartData(history);
            }}
          />

          <div className="logo-box">
            <div className="logo-row">
              <img
                src={ICON_GESUNDES_TAL}
                alt="Gesundes Tal"
                className="logo-small"
              />
              <img src={LOGO_KFW} alt="KfW" className="logo-mid" />
              <img src={LOGO_BMWSB} alt="BMWSB" className="logo-wide" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}