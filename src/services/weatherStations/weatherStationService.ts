import { getSolidDataset, getThingAll, getUrl } from '@inrupt/solid-client';
import { loadEnvironmentalCatalogStations } from './catalogEnvironmentalReader';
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
  const catalogFailures: string[] = [];
  const sources = [
    { name: "Environmental catalog", load: async () => {
      const result = await loadEnvironmentalCatalogStations();
      catalogFailures.push(...result.failedSources);
      return result.stations;
    } },
    ...CATALOG_WEATHER_STATIONS.map(config => ({ name: config.name,
      load: async () => [mapCatalogWeatherStationToModel(await loadCatalogWeatherStationFromFile(config.path, { preferGzip: config.preferGzip }), config)] })),
    { name: "Sensor.Community", load: async () => {
      communityArchive = communityArchiveFromUrls(await listWeatherResources(SENSOR_COMMUNITY_SOURCE.containerUrl));
      if (!communityArchive.length) throw new Error("No Sensor.Community snapshots in the Pod.");
      return loadCommunitySnapshot(communityArchive[communityArchive.length - 1]);
    } },
    ...DWD_WEATHER_SOURCES.map(config => ({ name: config.name,
      load: async () => {
        const catalog = await getSolidDataset(config.catalogUrl, { fetch: (url, init) => fetch(url, { ...init, credentials: "omit", signal: AbortSignal.timeout(20000) }) });
        const links = getThingAll(catalog).map(thing => getUrl(thing, "http://www.w3.org/ns/dcat#accessURL")).filter((value): value is string => Boolean(value));
        const container = links.find(value => value === config.containerUrl);
        // Older metadata still uses a fixed archive filename. Retain that
        // existing integration until its catalog declares the live archive.
        const base = container ?? config.containerUrl;
        const url = latestDwdResource(await listWeatherResources(base), base, config.id);
        return [parseDwdWeather(await readWeatherSource(url), config)];
      } })),
  ];
  const results = await Promise.allSettled(sources.map(source => source.load()));
  const stations: WeatherStationModel[] = [];
  const failedSources: string[] = [...catalogFailures];
  results.forEach((result, i) => {
    if (result.status === "fulfilled") stations.push(...result.value);
    else { failedSources.push(sources[i].name); console.warn("Weather source unavailable", sources[i].name, result.reason); }
  });
  const merged = new Map<string, WeatherStationModel>();
  for (const station of stations) {
    const previous = merged.get(station.station.stationId);
    if (!previous) merged.set(station.station.stationId, station);
    else {
      const preferred = previous.station.resolution === "instant" ? previous : station;
      merged.set(station.station.stationId, { ...preferred, observations: [...(previous.observations ?? [previous.observation]), ...(station.observations ?? [station.observation])] });
    }
  }
  return { stations: [...merged.values()], failedSources, communityArchive };
}
