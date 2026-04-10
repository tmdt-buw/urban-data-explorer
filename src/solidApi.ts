// src/solidApi.ts
import * as turf from "@turf/turf";

/** ein Messpunkt eines Sensors */
export type SensorReading = {
  time: string;
  temperature: number;
  humidity: number;
  temperaturesByDepth: number[];
  moistureByDepth: number[];
  waterColumnByDepth: number[];
  tensionByDepth: number[];

  // Wetter/Luftqualität optional
  pressure?: number;
  windSpeed?: number;
  no2?: number;
  europeanAqi?: number;
  usAqi?: number;

  uvIndex?: number; // ✅ NEU
};

/** Typ für einzelne Sensor-Marker auf der Karte */
export type SensorMarker = {
  id: string;
  lat: number;
  lng: number;
  district: string | null;

  // ✅ neu: history (alle Messungen)
  history: SensorReading[];

  // latest bleibt wie gehabt
  latest: SensorReading;

  sensorType: "plant" | "weather" | "unknown";
};

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function detectSensorType(entry: any): "plant" | "weather" | "unknown" {
  if (entry?.type === "IOPlant" || Object.keys(entry || {}).some((k) => k.startsWith("soil"))) {
    return "plant";
  }
  if (entry?.type === "WeatherStation") {
    return "weather";
  }
  return "unknown";
}

export function extractAllSensorValues(sensorArray: any[]): SensorReading[] {
  const result: SensorReading[] = [];

  for (const entry of sensorArray) {
    const time =
      entry.timeStamp ||
      entry[
        "https://context.udsp.wuppertal.de/smartdatamodels-fields.jsonld#/definitions/dateObserved"
      ];

    const temperaturesByDepth: number[] = [];
    const moistureByDepth: number[] = [];
    const waterColumnByDepth: number[] = [];
    const tensionByDepth: number[] = [];

    let temperature = 0;
    let humidity = 0;

    for (let i = 1; i <= 8; i++) {
      const tKey = `temperatureAtDepth_${i}`;
      const hKey = `soilMoisture_Percent_${i}`;
      const wKey = `soilWaterColumn_dm_${i}`;
      const pKey = `soilWaterTension_pF_${i}`;

      const tVal = entry[tKey];
      const hVal = entry[hKey];
      const wVal = entry[wKey];
      const pVal = entry[pKey];

      temperaturesByDepth.push(typeof tVal === "number" ? tVal : 0);
      moistureByDepth.push(typeof hVal === "number" ? hVal : 0);
      waterColumnByDepth.push(typeof wVal === "number" ? wVal : 0);
      tensionByDepth.push(typeof pVal === "number" ? pVal : 0);

      if (temperature === 0 && typeof tVal === "number" && tVal !== 0) temperature = tVal;
      if (humidity === 0 && typeof hVal === "number" && hVal !== 0) humidity = hVal;
    }

    result.push({
      time,
      temperature,
      humidity,
      temperaturesByDepth,
      moistureByDepth,
      waterColumnByDepth,
      tensionByDepth,
    });
  }

  return result.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
}

export async function fetchWeatherStations(fileUrl: string | string[], geoData: any) {
  const urls = Array.isArray(fileUrl) ? fileUrl : [fileUrl];
  const mapping: Record<
    string,
    { latest: { temperature: number; humidity: number }; history: SensorReading[] }
  > = {};

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;

      const sensorData = await res.json();
      const sensorArray = Array.isArray(sensorData) ? sensorData : [sensorData];
      if (sensorArray.length === 0) continue;

      const first = sensorArray[0];
      const [lng, lat] = first.location.coordinates;
      const point = turf.point([lng, lat]);

      let foundDistrict: string | null = null;

      for (const f of geoData.features) {
        if (["Polygon", "MultiPolygon"].includes(f.geometry.type)) {
          const polygon = f as turf.Feature<turf.Polygon | turf.MultiPolygon>;
          if (turf.booleanPointInPolygon(point, polygon)) {
            foundDistrict = f.properties.NAME;
            break;
          }
        }
      }

      if (foundDistrict) {
        const key = normalizeName(foundDistrict);
        const history = extractAllSensorValues(sensorArray);
        const latestReading = history.at(-1)!;

        const latest = {
          temperature: latestReading.temperature,
          humidity: latestReading.humidity,
        };

        if (!mapping[key]) mapping[key] = { latest, history };
        else {
          mapping[key].history.push(...history);
          mapping[key].latest = latest;
        }
      }
    } catch (err) {
      console.error(`Fehler bei ${fileUrl}:`, err);
    }
  }

  return mapping;
}

export async function fetchSensorsWithDistricts(
  fileUrl: string | string[],
  geoData: any
): Promise<SensorMarker[]> {
  const urls = Array.isArray(fileUrl) ? fileUrl : [fileUrl];
  const sensors: SensorMarker[] = [];

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;

      const sensorData = await res.json();
      const sensorArray = Array.isArray(sensorData) ? sensorData : [sensorData];
      if (sensorArray.length === 0) continue;

      const first = sensorArray[0];
      const [lng, lat] = first.location?.coordinates ?? [null, null];
      if (lat == null || lng == null) continue;

      const pt = turf.point([lng, lat]);
      let foundDistrict: string | null = null;
      for (const f of geoData.features) {
        if (["Polygon", "MultiPolygon"].includes(f.geometry.type)) {
          const poly = f as turf.Feature<turf.Polygon | turf.MultiPolygon>;
          if (turf.booleanPointInPolygon(pt, poly)) {
            foundDistrict = f.properties.NAME;
            break;
          }
        }
      }

      const history = extractAllSensorValues(sensorArray);
      const latest = history.at(-1)!;
      const sensorType = detectSensorType(first);

      // ✅ NEU: history wird mitgegeben
      sensors.push({ id: url, lat, lng, district: foundDistrict, history, latest, sensorType });
    } catch (e) {
      console.error("fetchSensorsWithDistricts error für", url, e);
    }
  }

  return sensors;
}

export async function fetchWeatherReportFromSensor(url: string): Promise<SensorReading | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;

    const sensorData = await res.json();
    const sensorArray = Array.isArray(sensorData) ? sensorData : [sensorData];
    if (sensorArray.length === 0) return null;

    const history = extractAllSensorValues(sensorArray);
    return history.at(-1) || null;
  } catch (e) {
    console.error("fetchWeatherReportFromSensor error", e);
    return null;
  }
}

// ------------------------------
// ✅ Open-Meteo Wetter + AirQuality + UV
// + Cache gegen doppelte Requests
// ------------------------------

type OpenMeteoWeatherResponse = {
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    pressure_msl?: number;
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

let openMeteoCache: { t: number; value: SensorReading | null } | null = null;

export async function fetchWeatherReportFromApi(location: string): Promise<SensorReading | null> {
  const now = Date.now();
  if (openMeteoCache && now - openMeteoCache.t < 10 * 60_000) {
    return openMeteoCache.value;
  }

  try {
    const lat = 51.256;
    const lon = 7.15;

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

    const [wRes, aRes] = await Promise.all([fetch(weatherUrl), fetch(airUrl)]);

    if (!wRes.ok) {
      console.error("Open-Meteo Weather HTTP-Fehler:", wRes.status, wRes.statusText);
      openMeteoCache = { t: now, value: null };
      return null;
    }

    const wData = (await wRes.json()) as OpenMeteoWeatherResponse;
    const aData = aRes.ok ? ((await aRes.json()) as OpenMeteoAirQualityResponse) : null;

    const time = wData.current?.time
      ? new Date(wData.current.time).toISOString()
      : new Date().toISOString();

    const reading: SensorReading = {
      time,
      temperature: Number(wData.current?.temperature_2m ?? 0),
      humidity: Number(wData.current?.relative_humidity_2m ?? 0),
      pressure: Number(wData.current?.pressure_msl ?? 0),
      windSpeed: Number(wData.current?.wind_speed_10m ?? 0),
      uvIndex: wData.current?.uv_index != null ? Number(wData.current.uv_index) : undefined,

      no2:
        aData?.current?.nitrogen_dioxide != null
          ? Number(aData.current.nitrogen_dioxide)
          : undefined,
      europeanAqi:
        aData?.current?.european_aqi != null ? Number(aData.current.european_aqi) : undefined,
      usAqi: aData?.current?.us_aqi != null ? Number(aData.current.us_aqi) : undefined,

      temperaturesByDepth: [],
      moistureByDepth: [],
      waterColumnByDepth: [],
      tensionByDepth: [],
    };

    openMeteoCache = { t: now, value: reading };
    return reading;
  } catch (e) {
    console.error("fetchWeatherReportFromApi (Open-Meteo) error", e);
    openMeteoCache = { t: now, value: null };
    return null;
  }
}
