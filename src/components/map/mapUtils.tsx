import type {StationKind,StationStatus} from "../../types/catalogStation";
import L from "leaflet";
import type { ReactElement } from "react";
import { icon as renderFontAwesomeIcon } from "@fortawesome/fontawesome-svg-core";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faBicycle,
  faCloudSun,
  faDroplet,
  faFlask,
  faRulerVertical,
  faSeedling,
  faTemperatureHalf,
} from "@fortawesome/free-solid-svg-icons";

export type MeasureType = "temp" | "moisture" | "water" | "tension";

export const MINI_METRIC_CONFIG: Record<
  MeasureType,
  { label: string; unit: string; color: string; icon: IconDefinition }
> = {
  temp: { label: "Soil temperature", unit: "\u00b0C", color: "#f97316", icon: faTemperatureHalf },
  moisture: { label: "Soil moisture", unit: "%", color: "#0ea5e9", icon: faDroplet },
  water: { label: "Soil water column", unit: "dm", color: "#f59e0b", icon: faRulerVertical },
  tension: { label: "Soil suction", unit: "pF", color: "#22c55e", icon: faFlask },
};

function fontAwesomeSvg(icon: IconDefinition) {
  return renderFontAwesomeIcon(icon).html.join("");
}

function fontAwesomeMarkerIcon(icon: IconDefinition, color: string, size = 30) {
  const html = `
    <div class="fa-map-marker" style="background:${color}; width:${size}px; height:${size}px;">
      ${fontAwesomeSvg(icon)}
    </div>
  `;

  return L.divIcon({
    className: "fa-map-marker-icon",
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size - 2],
    popupAnchor: [0, -(size - 4)],
  });
}

export function catalogPresenceIcon(kind:StationKind,status:StationStatus) {
 const glyph=kind==='soil'?faSeedling:kind==='bicycle'?faBicycle:kind==='water'?faDroplet:faCloudSun;
 const color=status==='loading'?'#3b82f6':status==='unavailable'?'#d97706':status==='invalid'?'#b91c1c':'#94a3b8';
 return L.divIcon({className:'fa-map-marker-icon catalog-station-marker station-marker-'+status,
  html:`<div class="fa-map-marker station-marker-status station-marker-${status}" style="background:${color};width:30px;height:30px">${fontAwesomeSvg(glyph)}</div>`,
  iconSize:[30,30],iconAnchor:[15,28],popupAnchor:[0,-26]});
}

export const stationarySensorIcon = fontAwesomeMarkerIcon(faSeedling, "#16a34a", 32);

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
  return fontAwesomeMarkerIcon(faTemperatureHalf, color, 30);
}

export function catalogWeatherIcon(color = "#f97316") {
  return fontAwesomeMarkerIcon(faCloudSun, color, 28);
}

export function bicycleIcon() {
  return fontAwesomeMarkerIcon(faBicycle, "#ef4444", 30);
}

export function firstNonZero(values: number[]): number | null {
  const v = values.find((x) => typeof x === "number" && x !== 0);
  return typeof v === "number" ? v : null;
}

export function renderDepthList(
  label: string,
  values: number[],
  unit: string
): ReactElement | null {
  const hasAny = values && values.some((v) => v !== 0);
  if (!hasAny) return null;

  return (
    <>
      <strong>{label}</strong>
      <br />
      {values.map((v, i) =>
        v !== 0 ? (
          <div key={i}>
            Depth {i + 1}: {v} {unit}
          </div>
        ) : null
      )}
      <br />
    </>
  );
}

export function measureIcon(type: MeasureType, value?: number | null) {
  let bg = "#6b7280";
  const icon = MINI_METRIC_CONFIG[type].icon;

  switch (type) {
    case "temp":
      bg = value != null ? getTempColor(value) : "#f97316";
      break;
    case "moisture":
      bg = value != null ? getMoistureColor(value) : "#0ea5e9";
      break;
    case "water":
      bg = value != null ? getWaterColumnColor(value) : "#facc15";
      break;
    case "tension":
      bg = value != null ? getTensionColor(value) : "#22c55e";
      break;
  }

  const html = `<div class="measure-dot" style="background:${bg}">${fontAwesomeSvg(icon)}</div>`;

  return L.divIcon({
    className: "measure-div-icon",
    html,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  });
}
