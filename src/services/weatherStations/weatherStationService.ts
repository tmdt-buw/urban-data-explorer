import { CATALOG_WEATHER_STATIONS } from "../../config/catalogWeatherStations";
import { DWD_WEATHER_SOURCES, SENSOR_COMMUNITY_SOURCE } from "../../config/weatherSources";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import { loadCatalogWeatherStationFromFile } from "./catalogWeatherStationReader";
import { mapCatalogWeatherStationToModel } from "./catalogWeatherStationMapper";
import { parseDwdWeather } from "./weatherSourceAdapters";

import { communityArchiveFromUrls, latestDwdResource, listWeatherResources, loadCommunitySnapshot, readWeatherSource, type WeatherSnapshot } from "./weatherArchive";

export async function loadCatalogWeatherStationsFromFiles(): Promise<{
  stations: WeatherStationModel[]; failedSources: string[]; communityArchive: WeatherSnapshot[];
}> {
  let communityArchive: WeatherSnapshot[] = [];
  const sources = [
    ...CATALOG_WEATHER_STATIONS.map(config => ({ name: config.name,
      load: async () => [mapCatalogWeatherStationToModel(await loadCatalogWeatherStationFromFile(config.path, { preferGzip: config.preferGzip }), config)] })),
    { name: "Sensor.Community", load: async () => {
      communityArchive = communityArchiveFromUrls(await listWeatherResources(SENSOR_COMMUNITY_SOURCE.containerUrl));
      if (!communityArchive.length) throw new Error("No Sensor.Community snapshots in the Pod.");
      return loadCommunitySnapshot(communityArchive[communityArchive.length - 1]);
    } },
    ...DWD_WEATHER_SOURCES.map(config => ({ name: config.name,
      load: async () => {
        const url = latestDwdResource(await listWeatherResources(config.containerUrl), config.containerUrl, config.id);
        return [parseDwdWeather(await readWeatherSource(url), config)];
      } })),
  ];
  const results = await Promise.allSettled(sources.map(source => source.load()));
  const stations: WeatherStationModel[] = [];
  const failedSources: string[] = [];
  results.forEach((result, i) => {
    if (result.status === "fulfilled") stations.push(...result.value);
    else { failedSources.push(sources[i].name); console.warn("Weather source unavailable", sources[i].name, result.reason); }
  });
  return { stations, failedSources, communityArchive };
}
