// src/scripts/generate-local-weather.browser.ts
import * as turf from "@turf/turf";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import type { WeatherStationModel } from "../types/weatherStationModel";
import { buildWeatherStationModelFromApi } from "../services/weatherStations/weatherStationSim";
import { simulateSoundLevelDb } from "../soundSim";

export type BezirkProps = { BEZIRK: string; NAME: string; FLAECHE: number };

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
function noise(range: number) {
  return (Math.random() * 2 - 1) * range;
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// stabiler Offset pro Bezirk ([-0.8 .. +0.8])
function tempOffsetFromName(name: string) {
  const h = hashString(name);
  const x = (h % 1601) / 1000;
  return x - 0.8;
}

function slugifyGerman(s: string) {
  return s
    .trim()
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function getStationPoint(feature: GeoJSON.Feature): { lat: number; lon: number } {
  const anyFeature = feature as Feature<Geometry>;
  const p = turf.centerOfMass(anyFeature);
  const [lon, lat] = p.geometry.coordinates;
  return { lat, lon };
}

export async function generateLocalWeatherStationsFromGeoData(
  geoData: FeatureCollection<Geometry, BezirkProps>
): Promise<WeatherStationModel[]> {
  const features = geoData.features ?? [];
  const models: WeatherStationModel[] = [];

  const concurrency = 3;
  let index = 0;

  async function worker() {
    while (index < features.length) {
      const i = index++;
      const f = features[i];
      const districtName = f.properties?.NAME ?? `District-${i + 1}`;

      const slug = slugifyGerman(districtName);
      const stationId = `wup-ws-${String(i + 1).padStart(3, "0")}-${slug}`;
      const stationName = `Weather station ${districtName}`;

      const { lat, lon } = getStationPoint(f);
      const tempOffset = tempOffsetFromName(districtName);

      // 1) REAL: API (Open-Meteo + Air Quality)
      const ws = await buildWeatherStationModelFromApi({
        stationId,
        name: stationName,
        lat,
        lon,
      });

      // 2) Bezirk-Variation (wie bisher)
      const t0 = ws.observation.values.air_temperature;
      const rh0 = ws.observation.values.relative_humidity;
      const p0 = ws.observation.values.air_pressure;

      ws.observation.values.air_temperature = Number(
        clamp(t0 + tempOffset + noise(0.3), -30, 45).toFixed(2)
      );
      ws.observation.values.relative_humidity = Number(
        clamp(rh0 + noise(1.5), 0, 100).toFixed(1)
      );
      ws.observation.values.air_pressure = Number(
        clamp(p0 + noise(0.6), 850, 1050).toFixed(1)
      );

      // Optional auch Wind/UV minimal variieren (wenn du willst):
      if (typeof ws.observation.values.wind_speed_10m === "number") {
        ws.observation.values.wind_speed_10m = Number(
          clamp(ws.observation.values.wind_speed_10m + noise(1.0), 0, 200).toFixed(1)
        );
      }
      if (typeof ws.observation.values.uv_index === "number") {
        ws.observation.values.uv_index = Number(
          clamp(ws.observation.values.uv_index + noise(0.3), 0, 15).toFixed(1)
        );
      }

      // 3) ✅ SIM: Lautstärke hinzufügen
      const soundDb = simulateSoundLevelDb({
        stationId,
        districtName,
      });
      ws.observation.values.sound_level_db = soundDb;

      // 4) Metadaten anpassen: mixed source
      // Da observation.source bei dir "REAL" ist: wir lassen es REAL, aber qualityFlag -> OK bleibt.
      // Alternativ: wenn du "mixed" willst, könntest du source="REAL" lassen und im model name erwähnen.
      ws.observation.timestamp = new Date().toISOString();
      ws.observation.qualityFlag = "SIMULATED";
      ws.observation.source = "SIM";
      ws.observation.model = {
        name: "simulated-weather-station",
        version: "1.0",
      };

      models.push(ws);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, features.length) }, () => worker());
  await Promise.all(workers);

  models.sort((a, b) => a.station.stationId.localeCompare(b.station.stationId));
  return models;
}
