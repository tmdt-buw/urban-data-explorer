// src/scripts/generate-local-weather.ts
import fs from "node:fs";
import path from "node:path";
import * as turf from "@turf/turf";

// --------------------
// Types
// --------------------
type WeatherStationModel = {
  station: {
    stationId: string;
    name: string;
    location: { lat: number; lon: number; altM?: number };
    status: "active" | "inactive";
  };
  channels: Array<{
    channelId: string;
    phenomenon:
      | "air_temperature"
      | "relative_humidity"
      | "air_pressure"
      | "wind_speed"
      | "nitrogen_dioxide"
      | "european_aqi"
      | "us_aqi"
      | "uv_index"; // ✅ NEU
    unit: string;
    samplingIntervalSec: number;
    validRange: { min: number; max: number };
  }>;
  observation: {
    stationId: string;
    timestamp: string; // ISO
    values: {
      air_temperature: number;
      relative_humidity: number;
      air_pressure: number;

      wind_speed_10m?: number; // km/h
      nitrogen_dioxide?: number; // µg/m³
      european_aqi?: number; // AQI
      us_aqi?: number; // AQI

      uv_index?: number; // ✅ NEU
    };
    qualityFlag: "SIMULATED" | "OK" | "SUSPECT" | "MISSING";
    source: "SIM" | "REAL";
    model: { name: string; version: string };
  };
  observations?: WeatherStationModel["observation"][];
};

type OpenMeteoWeatherResponse = {
  current: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    pressure_msl: number;
    wind_speed_10m?: number;
    uv_index?: number; // ✅ NEU
  };
};

type OpenMeteoAirQualityResponse = {
  current?: {
    time?: string;
    nitrogen_dioxide?: number;
    european_aqi?: number;
    us_aqi?: number;
  };
};

type BezirkProps = { BEZIRK?: string; NAME: string; FLAECHE?: number };
type BezirkFeature = GeoJSON.Feature<GeoJSON.Geometry, BezirkProps>;
type BezirkFC = GeoJSON.FeatureCollection<GeoJSON.Geometry, BezirkProps>;

// --------------------
// Paths
// --------------------
const OUTPUT_DIR = path.join(process.cwd(), "public", "sim", "weather");
const GEOJSON_PATH = path.join(process.cwd(), "public", "wuppertal_bezirke.geojson");
const INDEX_PATH = path.join(OUTPUT_DIR, "index.json");

// --------------------
// Helpers
// --------------------
function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function noise(range: number) {
  return (Math.random() * 2 - 1) * range;
}

// deterministischer Hash für stabile Offsets pro Bezirk
function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function tempOffsetFromName(name: string) {
  const h = hashString(name);
  const x = (h % 1601) / 1000; // 0..1.601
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

// Abort/Timeout Fetch
async function fetchWithTimeout(url: string, ms = 15_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Retry Wrapper
async function fetchJsonWithRetry<T>(url: string, retries = 3): Promise<T> {
  let lastErr: unknown = null;

  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetchWithTimeout(url, 15_000);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      return (await res.json()) as T;
    } catch (e) {
      lastErr = e;
      console.warn(`⚠ fetch retry ${i + 1}/${retries} failed:`, e);
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }

  throw lastErr ?? new Error("Unknown fetch error");
}

// API down: plausible Fallbackwerte
function buildFallbackValues() {
  const t = clamp(2 + noise(4), -10, 12);
  const rh = clamp(88 + noise(8), 60, 100);
  const p = clamp(1008 + noise(10), 950, 1050);
  const wind = clamp(10 + noise(6), 0, 120);
  const no2 = clamp(25 + noise(15), 0, 200);
  const eaqi = clamp(35 + noise(20), 0, 250);
  const usaqi = clamp(40 + noise(25), 0, 300);

  // ✅ UV Index grob plausibel (Winter oft niedrig)
  const uv = clamp(1 + noise(1.2), 0, 6);

  return { t, rh, p, wind, no2, eaqi, usaqi, uv };
}

function buildChannels(stationId: string): WeatherStationModel["channels"] {
  return [
    {
      channelId: `${stationId}-temp`,
      phenomenon: "air_temperature",
      unit: "°C",
      samplingIntervalSec: 60,
      validRange: { min: -30, max: 45 },
    },
    {
      channelId: `${stationId}-rh`,
      phenomenon: "relative_humidity",
      unit: "%RH",
      samplingIntervalSec: 60,
      validRange: { min: 0, max: 100 },
    },
    {
      channelId: `${stationId}-press`,
      phenomenon: "air_pressure",
      unit: "hPa",
      samplingIntervalSec: 60,
      validRange: { min: 850, max: 1050 },
    },
    {
      channelId: `${stationId}-wind`,
      phenomenon: "wind_speed",
      unit: "km/h",
      samplingIntervalSec: 60,
      validRange: { min: 0, max: 200 },
    },
    {
      channelId: `${stationId}-uv`,
      phenomenon: "uv_index",
      unit: "UV",
      samplingIntervalSec: 60,
      validRange: { min: 0, max: 15 },
    },
    {
      channelId: `${stationId}-no2`,
      phenomenon: "nitrogen_dioxide",
      unit: "µg/m³",
      samplingIntervalSec: 60,
      validRange: { min: 0, max: 1000 },
    },
    {
      channelId: `${stationId}-eaqi`,
      phenomenon: "european_aqi",
      unit: "AQI",
      samplingIntervalSec: 60,
      validRange: { min: 0, max: 500 },
    },
    {
      channelId: `${stationId}-usaqi`,
      phenomenon: "us_aqi",
      unit: "AQI",
      samplingIntervalSec: 60,
      validRange: { min: 0, max: 500 },
    },
  ];
}

async function buildWeatherStationModel(params: {
  stationId: string;
  name: string;
  lat: number;
  lon: number;
  altM?: number;
  tempOffset: number;
}): Promise<WeatherStationModel> {
  const { stationId, name, lat, lon, altM, tempOffset } = params;

  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,pressure_msl,wind_speed_10m,uv_index` +
    `&timezone=Europe%2FBerlin`;

  const airUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality` +
    `?latitude=${lat}&longitude=${lon}` +
    `&current=nitrogen_dioxide,european_aqi,us_aqi` +
    `&timezone=Europe%2FBerlin`;

  try {
    const data = await fetchJsonWithRetry<OpenMeteoWeatherResponse>(weatherUrl, 3);

    let air: OpenMeteoAirQualityResponse | null = null;
    try {
      air = await fetchJsonWithRetry<OpenMeteoAirQualityResponse>(airUrl, 2);
    } catch (e) {
      air = null;
      console.warn(`⚠ AirQuality API failed for ${stationId} (optional).`, e);
    }

    const rawTemp = Number(data.current.temperature_2m);
    const rawRh = Number(data.current.relative_humidity_2m);
    const rawPress = Number(data.current.pressure_msl);
    const rawWind = Number(data.current.wind_speed_10m ?? 0);
    const rawUv = Number(data.current.uv_index ?? 0);

    const temp = clamp(rawTemp + tempOffset + noise(0.3), -30, 45);
    const rh = clamp(rawRh + noise(1.5), 0, 100);
    const press = clamp(rawPress + noise(0.6), 850, 1050);
    const wind = clamp(rawWind + noise(1.0), 0, 200);
    const uv = clamp(rawUv + noise(0.3), 0, 15); // ✅

    const no2 = air?.current?.nitrogen_dioxide;
    const eaqi = air?.current?.european_aqi;
    const usaqi = air?.current?.us_aqi;

    return {
      station: {
        stationId,
        name,
        location: { lat, lon, altM },
        status: "active",
      },
      channels: buildChannels(stationId),
      observation: {
        stationId,
        timestamp: new Date(data.current.time).toISOString(),
        values: {
          air_temperature: Number(temp.toFixed(2)),
          relative_humidity: Number(rh.toFixed(1)),
          air_pressure: Number(press.toFixed(1)),
          wind_speed_10m: Number(wind.toFixed(1)),
          uv_index: Number(uv.toFixed(1)), // ✅

          nitrogen_dioxide: no2 != null ? Number(Number(no2).toFixed(1)) : undefined,
          european_aqi: eaqi != null ? Number(Number(eaqi).toFixed(0)) : undefined,
          us_aqi: usaqi != null ? Number(Number(usaqi).toFixed(0)) : undefined,
        },
        qualityFlag: "OK",
        source: "REAL",
        model: { name: "open-meteo-current+air-quality+uv", version: "1.2" },
      },
    };
  } catch (e) {
    console.warn(`⚠ API failed for ${stationId}. Writing fallback SIMULATED data.`, e);

    const fb = buildFallbackValues();
    const temp = clamp(fb.t + tempOffset + noise(0.3), -30, 45);
    const rh = clamp(fb.rh + noise(1.5), 0, 100);
    const press = clamp(fb.p + noise(0.6), 850, 1050);
    const wind = clamp(fb.wind + noise(1.0), 0, 200);
    const uv = clamp(fb.uv + noise(0.3), 0, 15);

    return {
      station: {
        stationId,
        name,
        location: { lat, lon, altM },
        status: "active",
      },
      channels: buildChannels(stationId),
      observation: {
        stationId,
        timestamp: new Date().toISOString(),
        values: {
          air_temperature: Number(temp.toFixed(2)),
          relative_humidity: Number(rh.toFixed(1)),
          air_pressure: Number(press.toFixed(1)),
          wind_speed_10m: Number(wind.toFixed(1)),
          uv_index: Number(uv.toFixed(1)),

          nitrogen_dioxide: Number(fb.no2.toFixed(1)),
          european_aqi: Number(fb.eaqi.toFixed(0)),
          us_aqi: Number(fb.usaqi.toFixed(0)),
        },
        qualityFlag: "SIMULATED",
        source: "SIM",
        model: { name: "fallback-winter+air+uv", version: "0.3" },
      },
    };
  }
}

function readGeoJson(): BezirkFC {
  if (!fs.existsSync(GEOJSON_PATH)) {
    throw new Error(`GeoJSON not found: ${GEOJSON_PATH}`);
  }
  const raw = fs.readFileSync(GEOJSON_PATH, "utf-8");
  return JSON.parse(raw) as BezirkFC;
}

function getStationPoint(feature: BezirkFeature): { lat: number; lon: number } {
  const anyFeature = feature as unknown as turf.Feature<
    turf.Geometry,
    GeoJSON.GeoJsonProperties
  >;
  const p = turf.centerOfMass(anyFeature);
  const [lon, lat] = p.geometry.coordinates;
  return { lat, lon };
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const fc = readGeoJson();
  const files: string[] = [];

  let idx = 1;
  for (const f of fc.features) {
    const name = f.properties?.NAME ?? `District-${idx}`;
    const slug = slugifyGerman(name);
    const stationId = `wup-ws-${String(idx).padStart(3, "0")}-${slug}`;
    const stationName = `Weather station ${name}`;

    const { lat, lon } = getStationPoint(f);
    const tempOffset = tempOffsetFromName(name);

    const ws = await buildWeatherStationModel({
      stationId,
      name: stationName,
      lat,
      lon,
      tempOffset,
    });

    const fileName = `${stationId}.json`;
    const filePath = path.join(OUTPUT_DIR, fileName);
    fs.writeFileSync(filePath, JSON.stringify(ws, null, 2), "utf-8");
    files.push(fileName);

    console.log(`✅ wrote: ${filePath}`);
    await new Promise((r) => setTimeout(r, 200));
    idx++;
  }

  fs.writeFileSync(INDEX_PATH, JSON.stringify({ files }, null, 2), "utf-8");
  console.log(`✅ wrote index: ${INDEX_PATH}`);
  console.log(`🎉 Done. Generated ${files.length} local weather station JSONs.`);
}

main().catch((e) => {
  console.error("❌ generator failed:", e);
  process.exit(1);
});
