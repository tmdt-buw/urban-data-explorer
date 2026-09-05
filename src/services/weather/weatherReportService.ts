import type { SensorReading } from "../../types/sensor";
import { fetchPublicMonitoringResource } from "../publicCache/publicMonitoringCache";

type OpenMeteoWeatherResponse = {
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    pressure_msl?: number;
    wind_speed_10m?: number;
    uv_index?: number;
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

async function fetchOpenMeteoJson<T>(url: string): Promise<T> {
  const response = await fetchPublicMonitoringResource(url);
  if (!response.ok) {
    throw new Error(`Open-Meteo request failed (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

export async function fetchWeatherReportFromApi(
  _location: string
): Promise<SensorReading | null> {
  void _location;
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

    // Wait for both response bodies, even if one request fails first.
    const [weatherResult, airResult] = await Promise.allSettled([
      fetchOpenMeteoJson<OpenMeteoWeatherResponse>(weatherUrl),
      fetchOpenMeteoJson<OpenMeteoAirQualityResponse>(airUrl),
    ]);

    if (weatherResult.status === "rejected") {
      console.error("Open-Meteo weather error:", weatherResult.reason);
      openMeteoCache = { t: now, value: null };
      return null;
    }

    const wData = weatherResult.value;
    const aData = airResult.status === "fulfilled" ? airResult.value : null;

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
