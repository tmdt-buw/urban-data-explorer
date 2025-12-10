// src/App.tsx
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

/** Lokale GeoJSON-Datei mit Wuppertaler Bezirken */
const GEOJSON_URL = "/wuppertal_bezirke.geojson";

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

// GeoJSON-Properties-Typ
type BezirkProps = { BEZIRK: string; NAME: string; FLAECHE: number };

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
  const [weatherReport, setWeatherReport] = useState<SensorReading | null>(
    null
  );
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        let geo = geoData;
        if (!geo) {
          geo = await fetch(GEOJSON_URL).then((r) => r.json());
          if (isMounted) setGeoData(geo);
        }
        if (!geo) return;

        const fullData = await fetchWeatherStations(POD_WEATHER_URLS, geo);
        const sensorMarkers = await fetchSensorsWithDistricts(
          POD_WEATHER_URLS,
          geo
        );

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
            const newest = new Date(Math.max(...allTimes));
            setLastUpdated(new Date(newest));
          }
        }
      } catch (err) {
        console.error("Fehler beim Laden:", err);
      }
    }

    loadData();
    const interval = setInterval(loadData, 3600_000); // jede 1 Stunde

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [geoData]);

  if (!geoData) return <div>Lade GeoJSON…</div>;

return (
  <div className="app-root">
    <div className="app-layout">
      {/* Linkes Info-Panel */}
      <Sidebar
        selectedDistrict={selectedDistrict}
        chartData={chartData}
        weatherReport={weatherReport}
        lastUpdated={lastUpdated}
      />

      {/* Karte rechts */}
      <div className="app-map-container">
        <WeatherMap
          geoData={geoData}
          temps={temps}
          sensors={sensors}
          onDistrictSelect={(name, history) => {
            setSelectedDistrict(name);
            setChartData(history);
          }}
        />

        {/* LOGO-BOX rechts oben über der Karte */}
        <div className="logo-box">
          <div className="logo-row">
            <img
              src="/assets/images/Icon_GesundesTal.png"
              alt="Gesundes Tal"
              className="logo-small"
            />
            <img
              src="/assets/images/KFW.svg"
              alt="KfW"
              className="logo-mid"
            />
            <img
              src="/assets/images/BMWSB.png"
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
