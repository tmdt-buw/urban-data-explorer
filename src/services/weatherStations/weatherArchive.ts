import { getContainedResourceUrlAll, getSolidDataset } from "@inrupt/solid-client";
import { SENSOR_COMMUNITY_SOURCE } from "../../config/weatherSources";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import { parseCommunityWeather } from "./weatherSourceAdapters";
import type { WeatherResolution } from "./weatherTimeline";

export type WeatherSnapshot = { url: string; time: number; cacheScope?: string; catalogUrl?: string; readText?: (url: string, signal?: AbortSignal) => Promise<string> };
export const EMPTY_WEATHER_ARCHIVE: WeatherSnapshot[] = [];
const HOUR = 3600000;
const snapshotCache = new Map<string, WeatherStationModel[]>();
const CACHE_LIMIT = 384;

const publicFetch: typeof fetch = (url, init) => fetch(url, {
  ...init, credentials: "omit", cache: "no-store",
  signal: init?.signal ?? AbortSignal.timeout(45000),
});
export async function readWeatherSource(url: string, signal?: AbortSignal): Promise<string> {
  const response = await publicFetch(url, { signal });
  if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}: ${url}`), { status: response.status });
  return response.text();
}
export async function listWeatherResources(containerUrl: string): Promise<string[]> {
  // The SDK parses RDF containment, including relative IRIs and arbitrary prefixes.
  // https://docs.inrupt.com/developer-tools/javascript/client-libraries/tutorial/read-write-data/
  const dataset = await getSolidDataset(containerUrl, { fetch: publicFetch });
  return getContainedResourceUrlAll(dataset).filter(url => directChildName(url, containerUrl) !== null);
}
function directChildName(url: string, containerUrl: string): string | null {
  try {
    const child = new URL(url); const parent = new URL(containerUrl);
    if (child.origin !== parent.origin || child.search || child.hash || !child.pathname.startsWith(parent.pathname)) return null;
    const name = child.pathname.slice(parent.pathname.length);
    return name && !name.includes("/") ? name : null;
  } catch { return null; }
}
export function communityArchiveFromUrls(urls: string[], containerUrl = SENSOR_COMMUNITY_SOURCE.containerUrl): WeatherSnapshot[] {
  return [...new Set(urls)].flatMap(url => {
    const match = /^wuppertal-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z\.json$/.exec(directChildName(url, containerUrl) ?? "");
    if (!match) return [];
    const iso = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}Z`;
    const time = Date.parse(iso);
    return Number.isFinite(time) && new Date(time).toISOString() === iso.replace("Z", ".000Z") ? [{ url, time }] : [];
  }).sort((a, b) => a.time - b.time);
}
export function latestDwdResource(urls: string[], containerUrl: string, stationId: string): string {
  const files = urls.flatMap(url => {
    const match = /^produkt_klima_tag_(\d{8})_(\d{8})_(\d{5})\.csv$/.exec(directChildName(url, containerUrl) ?? "");
    return match && match[3] === stationId ? [{ url, start: match[1], end: match[2] }] : [];
  }).sort((a, b) => b.end.localeCompare(a.end) || b.start.localeCompare(a.start));
  if (!files.length) throw new Error("No DWD weather files in the Pod.");
  return files[0].url;
}
export async function loadCommunitySnapshot(snapshot: WeatherSnapshot, signal?: AbortSignal): Promise<WeatherStationModel[]> {
  signal?.throwIfAborted();
  const cacheKey = (snapshot.cacheScope ?? "legacy") + "|" + snapshot.url;
  const cached = snapshotCache.get(cacheKey);
  if (cached) {
    snapshotCache.delete(cacheKey); snapshotCache.set(cacheKey, cached);
    return cached;
  }
  const stations = parseCommunityWeather(JSON.parse(await (snapshot.readText ?? readWeatherSource)(snapshot.url, signal)), { allowEmpty: true, catalogUrl: snapshot.catalogUrl });
  snapshotCache.set(cacheKey, stations);
  if (snapshotCache.size > CACHE_LIMIT) snapshotCache.delete(snapshotCache.keys().next().value!);
  return stations;
}
export function snapshotsForWindow(archive: WeatherSnapshot[], time: number, resolution: WeatherResolution): WeatherSnapshot[] {
  if (!Number.isFinite(time)) return [];
  const step = resolution === "day" ? 24 * HOUR : HOUR;
  // Day keys represent Berlin dates at UTC midnight. Include the UTC offset and
  // one following hour to catch snapshots whose measurements precede their upload.
  const start = time - 11 * step - (resolution === "day" ? 3 * HOUR : 0);
  const end = time + step + HOUR;
  return archive.filter(file => file.time >= start && file.time < end);
}
export function mergeCommunitySnapshots(snapshots: WeatherStationModel[][]): WeatherStationModel[] {
  const groups = new Map<string, WeatherStationModel>();
  for (const stations of snapshots) for (const station of stations) {
    const previous = groups.get(station.station.stationId);
    const latest = !previous || Date.parse(station.observation.timestamp) >= Date.parse(previous.observation.timestamp) ? station : previous;
    groups.set(station.station.stationId, { ...latest,
      observations: [...(previous?.observations ?? []), ...(station.observations ?? [station.observation])] });
  }
  for (const station of groups.values()) station.observations = [...new Map(station.observations!.map(o => [o.timestamp, o])).values()]
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  return [...groups.values()];
}
function retryableHistoryError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const status = Number((error as Error & { status?: number }).status || 0);
  if (status) return [408, 425, 429, 500, 502, 503, 504].includes(status);
  return error instanceof TypeError || error.name === 'TimeoutError';
}
function waitForHistoryRetry(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const cancel = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', cancel); resolve(); }, ms);
    signal.addEventListener('abort', cancel, { once: true });
  });
}
async function loadHistoryWithRetry(snapshot: WeatherSnapshot, signal: AbortSignal): Promise<WeatherStationModel[]> {
  // Keep one deadline per file, including retries, and retain the four-reader limit.
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(45000)]);
  for (let attempt = 0; ; attempt++) {
    try { return await loadCommunitySnapshot(snapshot, deadline); }
    catch (error) {
      deadline.throwIfAborted();
      // Denied, removed or malformed files need attention, not repeated requests.
      if (attempt >= 2 || !retryableHistoryError(error)) throw error;
      await waitForHistoryRetry(300 * (attempt + 1), deadline);
    }
  }
}
export async function loadCommunityWindow(files: WeatherSnapshot[], signal: AbortSignal): Promise<{
  stations: WeatherStationModel[]; failedFiles: string[];
}> {
  const results: WeatherStationModel[][] = new Array(files.length);
  const failedFiles: string[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, files.length) }, async () => {
    while (next < files.length) {
      signal.throwIfAborted();
      const index = next++;
      try { results[index] = await loadHistoryWithRetry(files[index], signal); }
      catch (error) { signal.throwIfAborted(); failedFiles.push(files[index].url); results[index] = []; console.warn("Weather history unavailable", files[index].url, error); }
    }
  }));
  return { stations: mergeCommunitySnapshots(results), failedFiles };
}
