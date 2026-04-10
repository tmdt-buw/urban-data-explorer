import { useEffect, useState } from "react";
import type { FeatureCollection, Geometry } from "geojson";

import "./index.css";

import WeatherMap from "./WeatherMap";
import Sidebar from "./Sidebar";

import {
  fetchWeatherStations,
  fetchSensorsWithDistricts,
  fetchWeatherReportFromApi,
  type SensorMarker,
  type SensorReading,
} from "./solidApi";

import type { WeatherStationModel } from "./types/weatherStationModel";
import {
  generateLocalWeatherStationsFromGeoData,
  type BezirkProps,
} from "./scripts/generate-local-weather.browser";

const BASE_URL = import.meta.env.BASE_URL;

const GEOJSON_URL = `${BASE_URL}wuppertal_bezirke.geojson`;

const ICON_GESUNDES_TAL = `${BASE_URL}assets/images/Icon_GesundesTal.png`;
const LOGO_KFW = `${BASE_URL}assets/images/KFW.svg`;
const LOGO_BMWSB = `${BASE_URL}assets/images/BMWSB.png`;

const POD_WEATHER_URLS = [
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_0628ce98-ad6e-4380-a771-5f5a1900af8a.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_0febd747-f3e5-4211-909e-0fcb114468f5.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_17757d3f-0ad5-4146-bbbf-5352587ee403.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_1ee34332-5e84-4c29-9fe7-0a91d1307b10.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_36ca0cd6-d04f-4b1a-a8cf-484a335b108e.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_60d3c1f6-6a18-439c-900b-a34aac5d56ea.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_61c5c898-769a-4224-90bd-c40fbe7bcc10.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_6bbb7350-11bf-404a-b220-bc6f3ce2f7d5.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_6d824639-7500-4497-9b53-9177539d63fd.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_7faf036c-3809-4d24-b170-9aae602a2892.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_96f843f5-f650-46cd-afb9-fcce9088f179.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_9d340037-207c-4273-8484-f86030a50fa1.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_9e29c8ce-72b0-429d-bc7b-6045e7dc06c3.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_a4e0b41f-50a2-4542-9ef7-784a6351553b.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_b18930b1-4124-4c33-96ce-5de01aa28655.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_b95d43ba-1b33-49ee-8b5a-db680f20c2fa.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_b9f85181-3f91-4ad9-93ec-063b1ba94137.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_cb08995f-3bc1-4279-b2c9-9344c1aae504.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_da29251a-36f6-4b9a-8525-bdf938ab4ba3.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_f7870253-b6c4-4526-8141-891fb65f9fcb.json",
  "https://tmdt-solid-community-server.de/gesundestal/public/sensor_fb9d111a-6657-4ec8-8b50-335bf402fdce.json",
];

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
        const geo = await fetch(GEOJSON_URL).then((r) => r.json());
        if (isMounted) setGeoData(geo);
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
      const models = await generateLocalWeatherStationsFromGeoData(geoData);
      setLocalWeatherStations(models);
      setLocalLastGenerated(new Date());
    } catch (e: any) {
      console.error(e);
      setLocalError(e?.message ?? "Fehler beim Generieren der lokalen Wetterwerte.");
    } finally {
      setLocalLoading(false);
    }
  }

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

  if (!geoData) return <div>Lade GeoJSON…</div>;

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
              <img
                src={LOGO_BMWSB}
                alt="BMWSB"
                className="logo-wide"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}