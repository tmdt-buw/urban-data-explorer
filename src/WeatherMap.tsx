// src/WeatherMap.tsx
import { Fragment, useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  Marker,
  Popup,
  Tooltip,
  useMap,
} from "react-leaflet";
import type { FeatureCollection, Feature, Geometry } from "geojson";
import type { LatLngBoundsExpression } from "leaflet";
import L from "leaflet";

import Legend from "./Legend";
import { normalizeName, type SensorMarker, type SensorReading } from "./solidApi";

import type { WeatherStationModel } from "./types/weatherStationModel";

import "leaflet/dist/leaflet.css";
import marker2x from "leaflet/dist/images/marker-icon-2x.png";
import marker from "leaflet/dist/images/marker-icon.png";
import shadow from "leaflet/dist/images/marker-shadow.png";

// ✅ NEU: Recharts (gleiches Design wie Sidebar)
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip as ChartTooltip,
} from "recharts";

const WUPPERTAL_BOUNDS: LatLngBoundsExpression = [
  [51.1897, 7.056],
  [51.3194, 7.289],
];

type BezirkProps = { BEZIRK: string; NAME: string; FLAECHE: number };
type BezirkFeature = Feature<Geometry, BezirkProps>;

type WeatherMapProps = {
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

L.Icon.Default.mergeOptions({
  iconRetinaUrl: marker2x,
  iconUrl: marker,
  shadowUrl: shadow,
});

const stationarySensorIcon = L.icon({
  iconUrl: "/assets/images/stationary_sensor.png",
  iconSize: [32, 32],
  iconAnchor: [16, 30],
  popupAnchor: [0, -28],
});

function FitBounds({ bounds }: { bounds: LatLngBoundsExpression }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(bounds);
  }, [map, bounds]);
  return null;
}

function getTempColor(v: number) {
  return v > 30
    ? "#800026"
    : v > 25
    ? "#BD0026"
    : v > 20
    ? "#E31A1C"
    : v > 15
    ? "#FC4E2A"
    : v > 10
    ? "#FD8D3C"
    : v > 5
    ? "#FEB24C"
    : v > 0
    ? "#FED976"
    : "#FFEDA0";
}

function getMoistureColor(v: number) {
  return v > 40
    ? "#1d4ed8"
    : v > 30
    ? "#2563eb"
    : v > 20
    ? "#3b82f6"
    : v > 10
    ? "#60a5fa"
    : "#bfdbfe";
}

function getWaterColumnColor(v: number) {
  return v > 40
    ? "#92400e"
    : v > 30
    ? "#b45309"
    : v > 20
    ? "#d97706"
    : v > 10
    ? "#f59e0b"
    : "#facc15";
}

function getTensionColor(v: number) {
  return v > 60
    ? "#166534"
    : v > 40
    ? "#15803d"
    : v > 20
    ? "#22c55e"
    : v > 10
    ? "#4ade80"
    : "#a7f3d0";
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function thermoIcon(temp?: number) {
  const t = typeof temp === "number" ? temp : 0;
  const color = getTempColor(t);
  const tubeTop = 3.5;
  const tubeHeight = 12;
  const level = Math.round((clamp(t, 0, 30) / 30) * tubeHeight);
  const levelY = tubeTop + (tubeHeight - level);

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24">
      <defs>
        <clipPath id="tube-clip">
          <rect x="9.3" y="${tubeTop}" width="5.4" height="${tubeHeight}" rx="2.7" ry="2.7"/>
        </clipPath>
      </defs>
      <g stroke="#2B2B2B" stroke-linecap="round" stroke-width="2">
        <line x1="17.5" y1="5"  x2="21.5" y2="5"  />
        <line x1="18.5" y1="8"  x2="21.5" y2="8"  />
        <line x1="16.5" y1="11" x2="21.5" y2="11" />
        <line x1="18.5" y1="14" x2="21.5" y2="14" />
        <line x1="16.5" y1="17" x2="21.5" y2="17" />
      </g>
      <rect x="9.3" y="${tubeTop}" width="5.4" height="${tubeHeight}" rx="2.7" ry="2.7"
            fill="white" stroke="#2B2B2B" stroke-width="2.4"/>
      <circle cx="12" cy="20" r="5.2" fill="white" stroke="#2B2B2B" stroke-width="2.4"/>
      <g clip-path="url(#tube-clip)">
        <rect x="10.5" y="${levelY}" width="3" height="${level}" fill="${color}"/>
      </g>
      <circle cx="12" cy="20" r="4.2" fill="${color}" stroke="white" stroke-width="1.2"/>
    </svg>`;

  return L.divIcon({
    className: "thermo-div-icon",
    html: svg,
    iconSize: [30, 30],
    iconAnchor: [15, 26],
    popupAnchor: [0, -20],
  });
}

function localWeatherIcon(source: "SIM" | "REAL", quality: string) {
  const isSim = source === "SIM" || quality === "SIMULATED";
  const bg = isSim ? "#0ea5e9" : "#6366f1";
  const label = isSim ? "SIM" : "LOC";

  const html = `
    <div style="
      width:28px;height:28px;border-radius:9999px;
      background:${bg};
      display:flex;align-items:center;justify-content:center;
      border:2px solid #fff;
      box-shadow:0 0 0 2px rgba(0,0,0,0.25);
      font-weight:800;color:#fff;font-size:10px;
      ">
      ${label}
    </div>
  `;

  return L.divIcon({
    className: "local-weather-icon",
    html,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -12],
  });
}

// Hilfsfunktion: erstes sinnvolles Element aus Tiefen-Array
function firstNonZero(values: number[]): number | null {
  const v = values.find((x) => typeof x === "number" && x !== 0);
  return typeof v === "number" ? v : null;
}

function renderDepthList(label: string, values: number[], unit: string): JSX.Element | null {
  const hasAny = values && values.some((v) => v !== 0);
  if (!hasAny) return null;
  return (
    <>
      <strong>{label}</strong>
      <br />
      {values.map((v, i) =>
        v !== 0 ? (
          <div key={i}>
            Tiefe {i + 1}: {v} {unit}
          </div>
        ) : null
      )}
      <br />
    </>
  );
}

type MeasureType = "temp" | "moisture" | "water" | "tension";

function measureIcon(type: MeasureType, value?: number | null) {
  let bg = "#6b7280";
  let symbol = "";

  switch (type) {
    case "temp":
      bg = value != null ? getTempColor(value) : "#f97316";
      symbol = "🌡";
      break;
    case "moisture":
      bg = value != null ? getMoistureColor(value) : "#0ea5e9";
      symbol = "💧";
      break;
    case "water":
      bg = value != null ? getWaterColumnColor(value) : "#facc15";
      symbol = "📏";
      break;
    case "tension":
      bg = value != null ? getTensionColor(value) : "#22c55e";
      symbol = "🧪";
      break;
  }

  const html = `<div class="measure-dot" style="background:${bg}">${symbol}</div>`;

  return L.divIcon({
    className: "measure-div-icon",
    html,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  });
}

// ✅ Gleiche Konfig wie im Sidebar (Farben/Label/Unit)
const MINI_METRIC_CONFIG: Record<
  MeasureType,
  { label: string; unit: string; color: string }
> = {
  temp: { label: "Bodentemperatur", unit: "°C", color: "#f97316" },
  moisture: { label: "Bodenfeuchte", unit: "%", color: "#0ea5e9" },
  water: { label: "Boden-Wassersäule", unit: "dm", color: "#f59e0b" },
  tension: { label: "Saugspannung", unit: "pF", color: "#22c55e" },
};

// ✅ letzte 10 Messungen als BarChart-Daten (Zeit + value)
function prepareLast10ForMetric(sensor: SensorMarker, type: MeasureType) {
  const hist = sensor.history ?? [];
  if (hist.length === 0) return [];

  const last = hist
    .filter((d) => d.time && !isNaN(new Date(d.time).getTime()))
    .slice(-10);

  const data = last
    .map((r) => {
      let value = 0;

      if (type === "temp") {
        const d = firstNonZero(r.temperaturesByDepth);
        value = (d ?? r.temperature ?? 0) as number;
      } else if (type === "moisture") {
        const d = firstNonZero(r.moistureByDepth);
        value = (d ?? r.humidity ?? 0) as number;
      } else if (type === "water") {
        const d = firstNonZero(r.waterColumnByDepth);
        value = (d ?? 0) as number;
      } else {
        const d = firstNonZero(r.tensionByDepth);
        value = (d ?? 0) as number;
      }

      // kleine Zeit-Achse (wie Sidebar: kompakt)
    const time = new Date(r.time).toLocaleDateString("de-DE", {
        day: "2-digit",
        month: "2-digit",
        timeZone: "Europe/Berlin",
    });


      return { time, value };
    })
    .filter((x) => Number.isFinite(x.value) && x.value !== 0);

  return data;
}

// ✅ Recharts-Mini-Chart im Sidebar-Stil
function MiniHoverMetricChart({
  data,
  color,
}: {
  data: { time: string; value: number }[];
  color: string;
}) {
  if (!data || data.length === 0) {
    return <div style={{ fontSize: 11, opacity: 0.75 }}>Keine Messwerte.</div>;
  }

  // feste Größe ist in Leaflet Tooltip zuverlässiger als ResponsiveContainer
  const width = 260;
  const height = 120;

  return (
    <div style={{ width }}>
      <BarChart width={width} height={height} data={data}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="time" tick={{ fontSize: 10 }} tickMargin={4} />
        <YAxis tick={{ fontSize: 10 }} />
        <ChartTooltip />
        <Bar dataKey="value" fill={color} barSize={6} radius={[4, 4, 0, 0]} />
      </BarChart>
    </div>
  );
}

export default function WeatherMap({
  geoData,
  temps,
  sensors,
  localWeatherStations,
  showLocalWeatherStations,
  onDistrictSelect,
}: WeatherMapProps) {
  const [expandedSensorId, setExpandedSensorId] = useState<string | null>(null);

  const style = (f: BezirkFeature) => {
    const key = normalizeName(f.properties.NAME);
    const hasData = temps[key]?.latest?.temperature !== undefined;
    const temp = hasData ? (temps[key].latest.temperature as number) : null;
    return {
      fillColor: temp === null ? "#bdbabaff" : getTempColor(temp),
      weight: 1,
      opacity: 1,
      color: "white",
      dashArray: "3",
      fillOpacity: 0.7,
    };
  };

  const onEachFeature = (feature: BezirkFeature, layer: L.Layer) => {
    if (layer instanceof L.Path) {
      const key = normalizeName(feature.properties.NAME);
      const data = temps[key]?.latest;
      const temp = data?.temperature as number | undefined;
      const humidity = data?.humidity as number | undefined;

      const tempText = temp !== undefined ? `${temp.toFixed(1)} °C` : "– °C";
      const humidityText = humidity !== undefined ? `${humidity.toFixed(1)} %` : "– %";

      layer.bindTooltip(
        `<strong>${feature.properties.NAME}</strong><br/>
         🌡 Temperatur: ${tempText}<br/>
         💧 Feuchtigkeit: ${humidityText}`,
        { sticky: true }
      );

      layer.on("click", () => {
        const districtKey = normalizeName(feature.properties.NAME);
        const history = temps[districtKey]?.history || [];
        onDistrictSelect(feature.properties.NAME, history);
      });
    }
  };

  const markerCount: Record<string, number> = {};

  return (
    <MapContainer style={{ height: "100%", width: "100%" }} scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds bounds={WUPPERTAL_BOUNDS} />

      <GeoJSON
        key={JSON.stringify(temps)}
        data={geoData}
        style={style}
        onEachFeature={onEachFeature}
      />

      {/* ✅ Lokale Wetterstationen */}
      {showLocalWeatherStations &&
        localWeatherStations.map((ws) => {
          const { station, observation } = ws;
          const { lat, lon } = station.location;

          const t = observation.values.air_temperature;
          const rh = observation.values.relative_humidity;
          const p = observation.values.air_pressure;

          const wind = observation.values.wind_speed_10m;
          const no2 = observation.values.nitrogen_dioxide;
          const eaqi = observation.values.european_aqi;
          const usaqi = observation.values.us_aqi;
          const uv = observation.values.uv_index;
          const sound = observation.values.sound_level_db;

          const ts = new Date(observation.timestamp).toLocaleString("de-DE", {
            timeZone: "Europe/Berlin",
          });

          return (
            <Marker
              key={`local-${station.stationId}`}
              position={[lat, lon]}
              icon={localWeatherIcon(observation.source, observation.qualityFlag)}
            >
              <Tooltip direction="top" offset={[0, -8]} sticky>
                <div style={{ minWidth: 240 }}>
                  <strong>Lokale Wetterstation</strong>
                  <br />
                  {station.name}
                  <br />
                  🌡 {t.toFixed(1)} °C
                  <br />
                  💧 {rh.toFixed(0)} %RH
                  <br />
                  🧭 {p.toFixed(1)} hPa
                  <br />
                  💨 Wind: {wind != null ? `${wind.toFixed(1)} km/h` : "–"}
                  <br />
                  ☀️ UV: {uv != null ? uv.toFixed(1) : "–"}
                  <br />
                  🔊 Lärm: {sound != null ? `${sound.toFixed(1)} dB(A)` : "–"}
                  <br />
                  🏭 NO₂: {no2 != null ? `${Number(no2).toFixed(1)} µg/m³` : "–"}
                  <br />
                  🌫️ EU AQI: {eaqi != null ? `${eaqi}` : "–"}
                  <br />
                  🇺🇸 US AQI: {usaqi != null ? `${usaqi}` : "–"}
                  <br />
                  <span style={{ opacity: 0.8 }}>Zeit: {ts}</span>
                </div>
              </Tooltip>

              <Popup>
                <div style={{ lineHeight: 1.4 }}>
                  <strong>Lokale Wetterstation</strong>
                  <br />
                  ID: {station.stationId}
                  <br />
                  Name: {station.name}
                  <br />
                  <br />
                  🌡 Lufttemperatur: {t.toFixed(1)} °C
                  <br />
                  💧 Luftfeuchte: {rh.toFixed(0)} %RH
                  <br />
                  🧭 Luftdruck: {p.toFixed(1)} hPa
                  <br />
                  💨 Wind (10m): {wind != null ? `${wind.toFixed(1)} km/h` : "–"}
                  <br />
                  ☀️ UV Index: {uv != null ? uv.toFixed(1) : "–"}
                  <br />
                  🔊 Lärm: {sound != null ? `${sound.toFixed(1)} dB(A)` : "–"}
<                 br />
                  🏭 NO₂: {no2 != null ? `${Number(no2).toFixed(1)} µg/m³` : "–"}
                  <br />
                  🌫️ EU AQI: {eaqi != null ? `${eaqi}` : "–"}
                  <br />
                  🇺🇸 US AQI: {usaqi != null ? `${usaqi}` : "–"}
                  <br />
                  <br />
                  Quality: {observation.qualityFlag}
                  <br />
                  Source: {observation.source}
                  <br />
                  Model: {observation.model.name} ({observation.model.version})
                  <br />
                  Zeit: {ts}
                </div>
              </Popup>
            </Marker>
          );
        })}

      {/* Solid Sensors */}
      {sensors.map((s) => {
        const baseKey = `${s.lat.toFixed(5)}-${s.lng.toFixed(5)}`;
        const count = markerCount[baseKey] ?? 0;
        markerCount[baseKey] = count + 1;

        const baseLat = s.lat + count * 0.00015;
        const baseLng = s.lng + count * 0.00015;

        let icon: L.Icon<L.IconOptions> | L.DivIcon;
        if (s.sensorType === "plant") icon = stationarySensorIcon;
        else if (s.sensorType === "weather") icon = thermoIcon(s.latest.temperature);
        else icon = stationarySensorIcon;

        const tempDepth = firstNonZero(s.latest.temperaturesByDepth);
        const moistDepth = firstNonZero(s.latest.moistureByDepth);
        const waterDepth = firstNonZero(s.latest.waterColumnByDepth);
        const tensionDepth = firstNonZero(s.latest.tensionByDepth);

        const temp = tempDepth ?? s.latest.temperature ?? null;
        const moisture = moistDepth ?? s.latest.humidity ?? null;
        const water = waterDepth ?? null;
        const tension = tensionDepth ?? null;

        const position: [number, number] = [baseLat, baseLng];

        const measureTypes: MeasureType[] = ["temp", "moisture", "water", "tension"];

        const valueMap: Record<MeasureType, number | null> = {
          temp,
          moisture,
          water,
          tension,
        };

        const labelMap: Record<MeasureType, string> = {
          temp: "Bodentemperatur",
          moisture: "Bodenfeuchte",
          water: "Boden-Wassersäule",
          tension: "Saugspannung",
        };

        const unitMap: Record<MeasureType, string> = {
          temp: "°C",
          moisture: "%",
          water: "dm",
          tension: "pF",
        };

        const offsets: [number, number][] = [
          [0, 0.00022],
          [0.00022, 0],
          [0, -0.00022],
          [-0.00022, 0],
        ];

        return (
          <Fragment key={s.id}>
            <Marker
              position={position}
              icon={icon}
              eventHandlers={{
                click: () => {
                  if (s.sensorType === "plant") {
                    setExpandedSensorId((prev) => (prev === s.id ? null : s.id));
                  } else {
                    setExpandedSensorId(null);
                  }
                },
              }}
            >
              <Tooltip direction="top" offset={[0, -8]} sticky>
                <div style={{ minWidth: 200 }}>
                  <strong>
                    {s.sensorType === "plant"
                      ? "Boden-/Pflanzensensor"
                      : s.sensorType === "weather"
                      ? "Wetter-/Temperatursensor"
                      : "Sensor"}
                  </strong>
                  <br />
                  {s.district ? `Bezirk: ${s.district}` : "Bezirk: –"}
                  <br />
                  🌡 Temp: {temp != null ? `${temp} °C` : "–"}
                  <br />
                  💧 Feuchte: {moisture != null ? `${moisture} %` : "–"}
                  <br />
                  📏 Wassersäule: {water != null ? `${water} dm` : "–"}
                  <br />
                  🧪 Saugspannung: {tension != null ? `${tension} pF` : "–"}
                </div>
              </Tooltip>

              <Popup>
                <div style={{ lineHeight: 1.4, maxHeight: 300, overflow: "auto" }}>
                  <strong>Boden-/Pflanzensensor</strong>
                  <br />
                  Koordinaten: {s.lat.toFixed(5)}, {s.lng.toFixed(5)}
                  <br />
                  Bezirk: {s.district ?? "–"}
                  <br />
                  <br />
                  🌡 Temp (gesamt): {temp != null ? `${temp} °C` : "–"}
                  <br />
                  💧 Feuchte (gesamt): {moisture != null ? `${moisture} %` : "–"}
                  <br />
                  📏 Wassersäule (gesamt): {water != null ? `${water} dm` : "–"}
                  <br />
                  🧪 Saugspannung (gesamt): {tension != null ? `${tension} pF` : "–"}
                  <br />
                  <br />
                  {renderDepthList("Bodentemperatur je Tiefe", s.latest.temperaturesByDepth, "°C")}
                  {renderDepthList("Bodenfeuchte je Tiefe", s.latest.moistureByDepth, "%")}
                  {renderDepthList("Boden-Wassersäule je Tiefe", s.latest.waterColumnByDepth, "dm")}
                  {renderDepthList("Saugspannung je Tiefe", s.latest.tensionByDepth, "pF")}
                </div>
              </Popup>
            </Marker>

            {s.sensorType === "plant" &&
              expandedSensorId === s.id &&
              measureTypes.map((type, idx) => {
                const [dLat, dLng] = offsets[idx];
                const pos: [number, number] = [baseLat + dLat, baseLng + dLng];
                const v = valueMap[type];
                const icon = measureIcon(type, v);

                const cfg = MINI_METRIC_CONFIG[type];
                const unit = unitMap[type];

                const depthArray =
                  type === "temp"
                    ? s.latest.temperaturesByDepth
                    : type === "moisture"
                    ? s.latest.moistureByDepth
                    : type === "water"
                    ? s.latest.waterColumnByDepth
                    : s.latest.tensionByDepth;

                // ✅ Daten für Mini-Chart: letzte 10 Messungen
                const miniData = prepareLast10ForMetric(s, type);

                return (
                  <Marker key={`${s.id}-${type}`} position={pos} icon={icon}>
                    <Tooltip direction="top" offset={[0, -8]} sticky>
                      <div style={{ minWidth: 280 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                          <strong>{cfg.label}</strong>
                          <span style={{ opacity: 0.8 }}>{cfg.unit}</span>
                        </div>

                        <div style={{ marginTop: 4 }}>
                          Letzter Wert: {v != null ? `${v} ${unit}` : "–"}
                        </div>

                        {/* ✅ Chart im Sidebar-Design (Recharts BarChart) */}
                        <div style={{ marginTop: 8 }}>
                          <MiniHoverMetricChart data={miniData} color={cfg.color} />
                        </div>

                        <hr />
                        {renderDepthList(`${cfg.label} je Tiefe`, depthArray, unit)}
                      </div>
                    </Tooltip>
                  </Marker>
                );
              })}
          </Fragment>
        );
      })}

      <Legend />
    </MapContainer>
  );
}
