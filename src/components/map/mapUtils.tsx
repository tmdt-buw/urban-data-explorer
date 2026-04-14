import L from "leaflet";
import marker2x from "leaflet/dist/images/marker-icon-2x.png";
import marker from "leaflet/dist/images/marker-icon.png";
import shadow from "leaflet/dist/images/marker-shadow.png";

L.Icon.Default.mergeOptions({
  iconRetinaUrl: marker2x,
  iconUrl: marker,
  shadowUrl: shadow,
});

export const stationarySensorIcon = L.icon({
  iconUrl: "/assets/images/stationary_sensor.png",
  iconSize: [32, 32],
  iconAnchor: [16, 30],
  popupAnchor: [0, -28],
});

export type MeasureType = "temp" | "moisture" | "water" | "tension";

export const MINI_METRIC_CONFIG: Record<
  MeasureType,
  { label: string; unit: string; color: string }
> = {
  temp: { label: "Bodentemperatur", unit: "°C", color: "#f97316" },
  moisture: { label: "Bodenfeuchte", unit: "%", color: "#0ea5e9" },
  water: { label: "Boden-Wassersäule", unit: "dm", color: "#f59e0b" },
  tension: { label: "Saugspannung", unit: "pF", color: "#22c55e" },
};

export function getTempColor(v: number) {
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

export function getMoistureColor(v: number) {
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

export function getWaterColumnColor(v: number) {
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

export function getTensionColor(v: number) {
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

export function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export function thermoIcon(temp?: number) {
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

export function localWeatherIcon(source: "SIM" | "REAL", quality: string) {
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

export function catalogWeatherIcon() {
  return L.icon({
    iconUrl: `${import.meta.env.BASE_URL}catalog-sensor.png`,
    iconSize: [34, 34],
    iconAnchor: [17, 30],
    popupAnchor: [0, -28],
  });
}

export function firstNonZero(values: number[]): number | null {
  const v = values.find((x) => typeof x === "number" && x !== 0);
  return typeof v === "number" ? v : null;
}

export function renderDepthList(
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

export function measureIcon(type: MeasureType, value?: number | null) {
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