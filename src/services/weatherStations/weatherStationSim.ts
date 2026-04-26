// src/weatherStationSim.ts
import type { WeatherStationModel } from "../../types/weatherStationModel";

type OpenMeteoWeatherResponse = {
  current: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    pressure_msl: number;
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

export async function buildWeatherStationModelFromApi(params: {
  stationId: string;
  name: string;
  lat: number;
  lon: number;
  altM?: number;
}): Promise<WeatherStationModel> {
  const { stationId, name, lat, lon, altM } = params;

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

  if (!wRes.ok) throw new Error(`Open-Meteo (weather) HTTP error: ${wRes.status}`);

  const wData = (await wRes.json()) as OpenMeteoWeatherResponse;

  let aData: OpenMeteoAirQualityResponse | null = null;
  if (aRes.ok) {
    aData = (await aRes.json()) as OpenMeteoAirQualityResponse;
  } else {
    console.warn(`Open-Meteo (air-quality) HTTP warning: ${aRes.status} ${aRes.statusText}`);
  }

  const temp = wData.current.temperature_2m;
  const rh = wData.current.relative_humidity_2m;
  const press = wData.current.pressure_msl;
  const wind = wData.current.wind_speed_10m ?? undefined;
  const uv = wData.current.uv_index ?? undefined;

  const no2 = aData?.current?.nitrogen_dioxide;
  const euAqi = aData?.current?.european_aqi;
  const usAqi = aData?.current?.us_aqi;

  const model: WeatherStationModel = {
    station: {
      stationId,
      name,
      location: { lat, lon, altM },
      status: "active",
    },

    channels: [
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

      // ✅ NEU: sound channel (values kommt später aus Simulation)
      {
        channelId: `${stationId}-sound`,
        phenomenon: "sound_level",
        unit: "dB(A)",
        samplingIntervalSec: 60,
        validRange: { min: 35, max: 85 },
      },
    ],

    observation: {
      stationId,
      timestamp: new Date(wData.current.time).toISOString(),
      values: {
        air_temperature: temp,
        relative_humidity: rh,
        air_pressure: press,
        wind_speed_10m: wind,
        uv_index: uv,
        nitrogen_dioxide: no2,
        european_aqi: euAqi,
        us_aqi: usAqi,

        // sound_level_db kommt in generate-local-weather.browser.ts (SIM)
      },
      qualityFlag: "OK",
      source: "REAL",
      model: { name: "open-meteo-current+air-quality+uv", version: "1.2" },
    },
  };

  return model;
}
