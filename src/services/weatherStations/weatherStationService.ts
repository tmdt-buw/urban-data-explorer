import { CATALOG_WEATHER_STATIONS } from "../../config/catalogWeatherStations";
import { DWD_WEATHER_SOURCES, SENSOR_COMMUNITY_SOURCE } from "../../config/weatherSources";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import { loadCatalogWeatherStationFromFile } from "./catalogWeatherStationReader";
import { mapCatalogWeatherStationToModel } from "./catalogWeatherStationMapper";
import { parseCommunityWeather, parseDwdWeather } from "./weatherSourceAdapters";

async function readSource(url: string): Promise<string> {
  const response = await fetch(url, { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(45000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}
export async function loadCatalogWeatherStationsFromFiles(): Promise<{
  stations: WeatherStationModel[]; failedSources: string[];
}> {
  const sources = [
    ...CATALOG_WEATHER_STATIONS.map(config => ({ name: config.name,
      load: async () => [mapCatalogWeatherStationToModel(await loadCatalogWeatherStationFromFile(config.path, { preferGzip: config.preferGzip }), config)] })),
    { name: "Sensor.Community", load: async () => parseCommunityWeather(JSON.parse(await readSource(SENSOR_COMMUNITY_SOURCE.measurementsUrl))) },
    ...DWD_WEATHER_SOURCES.map(config => ({ name: config.name,
      load: async () => [parseDwdWeather(await readSource(config.url), config)] })),
  ];
  const results = await Promise.allSettled(sources.map(source => source.load()));
  const stations: WeatherStationModel[] = [];
  const failedSources: string[] = [];
  results.forEach((result, i) => {
    if (result.status === "fulfilled") stations.push(...result.value);
    else { failedSources.push(sources[i].name); console.warn("Weather source unavailable", sources[i].name, result.reason); }
  });
  return { stations, failedSources };
}
