// src/solidApi.ts
import * as turf from "@turf/turf";

/** ein Messpunkt eines Sensors */
export type SensorReading = {
  time: string;
  temperature: number; // erste sinnvolle Temperatur
  humidity: number; // erste sinnvolle Bodenfeuchte
  temperaturesByDepth: number[]; // temperatureAtDepth_1..8
  moistureByDepth: number[]; // soilMoisture_Percent_1..8
  waterColumnByDepth: number[]; // soilWaterColumn_dm_1..8
  tensionByDepth: number[]; // soilWaterTension_pF_1..8
};

/** Typ für einzelne Sensor-Marker auf der Karte */
export type SensorMarker = {
  id: string;
  lat: number;
  lng: number;
  district: string | null;
  latest: SensorReading;
  sensorType: "plant" | "weather" | "unknown";
};

/** Vereinheitlicht Bezirksnamen (Kleinbuchstaben + einfache Leerzeichen) */
export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/** ermittelt aus dem JSON grob den Sensor-Typ */
function detectSensorType(entry: any): "plant" | "weather" | "unknown" {
  if (
    entry?.type === "IOPlant" ||
    Object.keys(entry || {}).some((k) => k.startsWith("soil"))
  ) {
    return "plant";
  }
  if (entry?.type === "WeatherStation") {
    return "weather";
  }
  return "unknown";
}

/** Extrahiert Zeitreihe aus IOPlant-Einträgen  */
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

    // alle Tiefen 1..8 durchgehen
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

      if (temperature === 0 && typeof tVal === "number" && tVal !== 0) {
        temperature = tVal;
      }
      if (humidity === 0 && typeof hVal === "number" && hVal !== 0) {
        humidity = hVal;
      }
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

  return result.sort(
    (a, b) => new Date(a.time).getTime() - new Date(b.time).getTime()
  );
}


export async function fetchWeatherStations(
  fileUrl: string | string[],
  geoData: any
) {
  const urls = Array.isArray(fileUrl) ? fileUrl : [fileUrl];
  const mapping: Record<
    string,
    {
      latest: { temperature: number; humidity: number };
      history: SensorReading[];
    }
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

        if (!mapping[key]) {
          mapping[key] = { latest, history };
        } else {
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

/** Liefert alle Sensorpunkte inkl. Bezirk + letztem Messwert (für Marker) */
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

      // Bezirk bestimmen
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

      sensors.push({
        id: url,
        lat,
        lng,
        district: foundDistrict,
        latest,
        sensorType,
      });
    } catch (e) {
      console.error("fetchSensorsWithDistricts error für", url, e);
    }
  }

  return sensors;
}

export async function fetchWeatherReportFromSensor(
  url: string
): Promise<SensorReading | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;

    const sensorData = await res.json();
    const sensorArray = Array.isArray(sensorData) ? sensorData : [sensorData];
    if (sensorArray.length === 0) return null;

    const history = extractAllSensorValues(sensorArray);
    const latest = history.at(-1) || null;
    return latest;
  } catch (e) {
    console.error("fetchWeatherReportFromSensor error", e);
    return null;
  }
}


export async function fetchWeatherReportFromApi(
  location: string
): Promise<SensorReading | null> {
  try {
    const apiKey = import.meta.env.VITE_WEATHERSTACK_KEY;
    if (!apiKey) {
      console.error("VITE_WEATHERSTACK_KEY ist nicht gesetzt");
      return null;
    }

    const url =
      "http://api.weatherstack.com/current" +
      `?access_key=${apiKey}` +
      `&query=${encodeURIComponent(location)}` +
      `&units=m`;

    const res = await fetch(url);
    if (!res.ok) {
      console.error("Weatherstack HTTP-Fehler:", res.status, res.statusText);
      return null;
    }

    const data = await res.json();

    if (data.error) {
      console.error("Weatherstack API-Error:", data.error);
      return null;
    }

    const time: string = data.location?.localtime ?? new Date().toISOString();
    const temperature: number = data.current?.temperature ?? 0;
    const humidity: number = data.current?.humidity ?? 0;

    const reading: SensorReading = {
      time,
      temperature,
      humidity,
      temperaturesByDepth: [],   
      moistureByDepth: [],
      waterColumnByDepth: [],
      tensionByDepth: [],
    };

    return reading;
  } catch (e) {
    console.error("fetchWeatherReportFromApi error", e);
    return null;
  }
}

