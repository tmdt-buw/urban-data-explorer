import { fetchPublicMonitoringResource } from './publicMonitoringCache';
import { readWeatherJson } from '../weatherStations/readWeatherJson';

/** Missing gzip permits legacy JSON during rollout. Other failures must remain
 * visible rather than resurrecting a potentially stale compatibility file. */
export async function fetchImportHistory(url: string, options: RequestInit = {}, fetchResource = fetchPublicMonitoringResource): Promise<unknown> {
  const parsed = new URL(url), legacy = parsed.href;
  const preferGzip = parsed.pathname.endsWith('.json');
  if (preferGzip) parsed.pathname += '.gz';
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/gzip, application/x-gzip, application/json, application/octet-stream');
  let response = await fetchResource(parsed.href, { ...options, headers });
  if (preferGzip && response.status === 404) response = await fetchResource(legacy, { ...options, headers });
  if (!response.ok) throw new Error(`Import history could not be loaded (${response.status}).`);
  return JSON.parse(await readWeatherJson(response));
}
