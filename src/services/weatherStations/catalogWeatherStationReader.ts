import type { CatalogWeatherStationFile } from "./catalogWeatherStationMapper";
import { fetchPublicMonitoringResource } from "../publicCache/publicMonitoringCache";
import { readWeatherJson } from "./readWeatherJson";

const DAY_MS = 24 * 60 * 60 * 1000;

type LoadCatalogWeatherStationOptions = {
  maxAgeDays?: number;
  preferGzip?: boolean;
  fetchResource?: typeof fetchPublicMonitoringResource;
};

function repairTruncatedCatalogJson(text: string): string | null {
  if (!text.includes('"entries"')) return null;

  const entryBoundary = /\},\s*\{"captured_at":/g;
  let boundaryIndex = -1;
  let match: RegExpExecArray | null;

  while ((match = entryBoundary.exec(text)) !== null) {
    boundaryIndex = match.index;
  }

  if (boundaryIndex < 0) return null;

  return `${text.slice(0, boundaryIndex + 1)}]}`;
}

export function parseCatalogWeatherStationJson(
  text: string,
  path: string
): CatalogWeatherStationFile {
  try {
    return JSON.parse(text) as CatalogWeatherStationFile;
  } catch (error) {
    const parseMessage = error instanceof Error ? error.message : String(error);
    const repaired = repairTruncatedCatalogJson(text);

    if (repaired) {
      try {
        const parsed = JSON.parse(repaired) as CatalogWeatherStationFile;
        console.warn(
          `Catalog weather station file is truncated; using complete entries only: ${path}`,
          parseMessage
        );
        return { ...parsed, truncated: true };
      } catch {
        // Fall through to the original parse error below.
      }
    }

    throw new Error(
      `Catalog weather station file contains invalid JSON: ${path} (${parseMessage})`
    );
  }
}

function filterRecentEntries(
  raw: CatalogWeatherStationFile,
  maxAgeDays: number | undefined
): CatalogWeatherStationFile {
  if (!maxAgeDays || maxAgeDays <= 0 || raw.entries.length === 0) return raw;

  const latestTime = raw.entries.reduce((latest, entry) => {
    const time = Date.parse(entry.captured_at);
    return Number.isFinite(time) && time > latest ? time : latest;
  }, 0);

  if (!latestTime) return raw;

  const cutoff = latestTime - maxAgeDays * DAY_MS;
  const entries = raw.entries.filter((entry) => {
    const time = Date.parse(entry.captured_at);
    return Number.isFinite(time) && time >= cutoff;
  });

  return {
    ...raw,
    entries,
  };
}

export async function loadCatalogWeatherStationFromFile(
  path: string,
  options: LoadCatalogWeatherStationOptions = {}
): Promise<CatalogWeatherStationFile> {
  const fetchResource = options.fetchResource ?? fetchPublicMonitoringResource;
  const gzipUrl = new URL(path, "https://relative.invalid");
  if (!gzipUrl.pathname.endsWith(".gz")) gzipUrl.pathname += ".gz";
  const gzipPath = /^https?:\/\//i.test(path) ? gzipUrl.href : `${gzipUrl.pathname}${gzipUrl.search}`;
  const requestOptions = {
    cache: "no-store",
    signal: AbortSignal.timeout(45000),
  } satisfies RequestInit;
  let response = await fetchResource(options.preferGzip ? gzipPath : path, requestOptions);
  if (options.preferGzip && response.status === 404 && gzipPath !== path) {
    await response.body?.cancel();
    response = await fetchResource(path, requestOptions);
  }

  if (!response.ok) {
    throw new Error(
      `Catalog weather station file could not be loaded: ${path} (${response.status})`
    );
  }

  const text = await readWeatherJson(response);
  const raw = parseCatalogWeatherStationJson(text, path);
  if (!Array.isArray(raw.entries)) throw new Error("Weather source has no observation list.");
  return filterRecentEntries(raw, options.maxAgeDays);
}
