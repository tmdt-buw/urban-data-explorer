// src/WeatherMap.tsx
import { Fragment, useEffect, useState } from "react";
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
import {
  normalizeName,
  type SensorMarker,
  type SensorReading,
} from "./solidApi";

import "leaflet/dist/leaflet.css";
import marker2x from "leaflet/dist/images/marker-icon-2x.png";
import marker from "leaflet/dist/images/marker-icon.png";
import shadow from "leaflet/dist/images/marker-shadow.png";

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
  onDistrictSelect: (displayName: string, history: SensorReading[]) => void;
};

// Leaflet Standardicon fixen
L.Icon.Default.mergeOptions({
  iconRetinaUrl: marker2x,
  iconUrl: marker,
  shadowUrl: shadow,
});

// Stationärer IOPlant-Sensor (PNG-Icon)
const stationarySensorIcon = L.icon({
  iconUrl: "/assets/images/stationary_sensor.png",
  iconSize: [32, 32],
  iconAnchor: [16, 30],
  popupAnchor: [0, -28],
});

//  Karte auf Wuppertal zoomt 
function FitBounds({ bounds }: { bounds: LatLngBoundsExpression }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(bounds);
  }, [map, bounds]);
  return null;
}

// Temperatur-Farben 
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

// Feuchte (blau)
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

// Boden-Wassersäule (gelb/orange)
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

// Saugspannung (grün)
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

// Thermometer-Icon für Wettersensoren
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

// erstes sinnvolles Element aus Tiefen-Array
function firstNonZero(values: number[]): number | null {
  const v = values.find((x) => typeof x === "number" && x !== 0);
  return typeof v === "number" ? v : null;
}

// Tiefenliste (für Popup)
function renderDepthList(
  label: string,
  values: number[],
  unit: string
): JSX.Element | null {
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

/** Messgrößen-Typen für die 4 Icons */
type MeasureType = "temp" | "moisture" | "water" | "tension";

/** Emoji-Icon pro Messgröße  */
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

export default function WeatherMap({
  geoData,
  temps,
  sensors,
  onDistrictSelect,
}: WeatherMapProps) {
  // welcher Sensor ist aufgeklappt (zeigt 4 Mess-Icons)?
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
      const humidityText =
        humidity !== undefined ? `${humidity.toFixed(1)} %` : "– %";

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

      {sensors.map((s) => {
        const baseKey = `${s.lat.toFixed(5)}-${s.lng.toFixed(5)}`;
        const count = markerCount[baseKey] ?? 0;
        markerCount[baseKey] = count + 1;

        const baseLat = s.lat + count * 0.00015;
        const baseLng = s.lng + count * 0.00015;

        // Icon nach Sensortyp wählen
        let icon: L.Icon<L.IconOptions> | L.DivIcon;
        if (s.sensorType === "plant") {
          icon = stationarySensorIcon;
        } else if (s.sensorType === "weather") {
          icon = thermoIcon(s.latest.temperature);
        } else {
          icon = stationarySensorIcon;
        }

        // letzte sinnvolle Werte bestimmen
        const tempDepth = firstNonZero(s.latest.temperaturesByDepth);
        const moistDepth = firstNonZero(s.latest.moistureByDepth);
        const waterDepth = firstNonZero(s.latest.waterColumnByDepth);
        const tensionDepth = firstNonZero(s.latest.tensionByDepth);

        const temp = tempDepth ?? s.latest.temperature ?? null;
        const moisture = moistDepth ?? s.latest.humidity ?? null;
        const water = waterDepth ?? null;
        const tension = tensionDepth ?? null;

        const position: [number, number] = [baseLat, baseLng];

        const measureTypes: MeasureType[] = [
          "temp",
          "moisture",
          "water",
          "tension",
        ];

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

        // Offsets im Kreis / Kreuz um den Sensor
        const offsets: [number, number][] = [
          [0, 0.00022], // oben
          [0.00022, 0], // rechts
          [0, -0.00022], // unten
          [-0.00022, 0], // links
        ];

        return (
          <Fragment key={s.id}>
            {/* Hauptsensor-Marker */}
            <Marker
              position={position}
              icon={icon}
              eventHandlers={{
                click: () => {
                  if (s.sensorType === "plant") {
                    setExpandedSensorId((prev) =>
                      prev === s.id ? null : s.id
                    );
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
                  <br />
                  {s.latest.time && (
                    <span>
                      Zeit:{" "}
                      {new Date(s.latest.time).toLocaleString("de-DE", {
                        timeZone: "Europe/Berlin",
                      })}
                    </span>
                  )}
                </div>
              </Tooltip>

              <Popup>
                <div
                  style={{
                    lineHeight: 1.4,
                    maxHeight: 300,
                    overflow: "auto",
                  }}
                >
                  <strong>
                    {s.sensorType === "plant"
                      ? "Boden-/Pflanzensensor"
                      : s.sensorType === "weather"
                      ? "Wetter-/Temperatursensor"
                      : "Sensor"}
                  </strong>
                  <br />
                  Koordinaten: {s.lat.toFixed(5)}, {s.lng.toFixed(5)}
                  <br />
                  Bezirk: {s.district ?? "–"}
                  <br />
                  <br />
                  🌡 Temp (gesamt): {temp != null ? `${temp} °C` : "–"}
                  <br />
                  💧 Feuchte (gesamt):{" "}
                  {moisture != null ? `${moisture} %` : "–"}
                  <br />
                  📏 Wassersäule (gesamt):{" "}
                  {water != null ? `${water} dm` : "–"}
                  <br />
                  🧪 Saugspannung (gesamt):{" "}
                  {tension != null ? `${tension} pF` : "–"}
                  <br />
                  <br />
                  {renderDepthList(
                    "Bodentemperatur je Tiefe",
                    s.latest.temperaturesByDepth,
                    "°C"
                  )}
                  {renderDepthList(
                    "Bodenfeuchte je Tiefe",
                    s.latest.moistureByDepth,
                    "%"
                  )}
                  {renderDepthList(
                    "Boden-Wassersäule je Tiefe",
                    s.latest.waterColumnByDepth,
                    "dm"
                  )}
                  {renderDepthList(
                    "Saugspannung je Tiefe",
                    s.latest.tensionByDepth,
                    "pF"
                  )}
                  {s.latest.time && (
                    <>
                      Zeit:{" "}
                      {new Date(s.latest.time).toLocaleString("de-DE", {
                        timeZone: "Europe/Berlin",
                      })}
                    </>
                  )}
                </div>
              </Popup>
            </Marker>

            {/* Zusätzliche 4 Mess-Icons nur wenn dieser Sensor expanded ist */}
            {s.sensorType === "plant" &&
              expandedSensorId === s.id &&
              measureTypes.map((type, idx) => {
                const [dLat, dLng] = offsets[idx];
                const pos: [number, number] = [
                  baseLat + dLat,
                  baseLng + dLng,
                ];
                const v = valueMap[type];
                const icon = measureIcon(type, v);
                const label = labelMap[type];
                const unit = unitMap[type];

                const depthArray =
                  type === "temp"
                    ? s.latest.temperaturesByDepth
                    : type === "moisture"
                    ? s.latest.moistureByDepth
                    : type === "water"
                    ? s.latest.waterColumnByDepth
                    : s.latest.tensionByDepth;

                return (
                  <Marker
                    key={`${s.id}-${type}`}
                    position={pos}
                    icon={icon}
                  >
                    <Tooltip direction="top" offset={[0, -8]} sticky>
                      <div style={{ minWidth: 190 }}>
                        <strong>{label}</strong>
                        <br />
                        {s.district ? `Bezirk: ${s.district}` : "Bezirk: –"}
                        <br />
                        Letzter Wert:{" "}
                        {v != null ? `${v} ${unit}` : "–"}
                        <br />
                        {s.latest.time && (
                          <span>
                            Zeit:{" "}
                            {new Date(
                              s.latest.time
                            ).toLocaleString("de-DE", {
                              timeZone: "Europe/Berlin",
                            })}
                          </span>
                        )}
                        <hr />
                        {renderDepthList(
                          `${label} je Tiefe`,
                          depthArray,
                          unit
                        )}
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
