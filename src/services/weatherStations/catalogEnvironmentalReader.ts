import type { WeatherStationModel } from '../../types/weatherStationModel';
import { readWeatherJson } from './readWeatherJson';

export type EnvironmentalSource = { sourceUrl: string; catalogUrl: string; name: string; available: boolean };
type Row = { station?: { id: string; name: string; latitude: number; longitude: number; provider: string; kind: string; locationAccuracy: string };
  observedAt?: string; measurements?: Record<string, { value: number; unit: string; intervalSeconds?: number }> };
const metrics = {
  air_temperature: ['Cel', -90, 65], relative_humidity: ['%', 0, 100], wind_speed: ['m/s', 0, 150],
  wind_direction: ['deg', 0, 360], precipitation: ['mm', 0, 2000], water_level: ['cm', -1000, 100000],
  discharge: ['m3/s', 0, 1000000], water_temperature: ['Cel', -5, 60],
} as const;
export function parseEnvironmentalHistory(raw: unknown, source: EnvironmentalSource): WeatherStationModel {
  if (!Array.isArray(raw) || !raw.length || raw.length > 200000) throw Error('Invalid environmental history.');
  const station = (raw[0] as Row).station;
  if (!station || !station.id || !Number.isFinite(station.latitude) || Math.abs(station.latitude) > 90 ||
      !Number.isFinite(station.longitude) || Math.abs(station.longitude) > 180) throw Error('Missing station location.');
  const stationId = station.id === 'dwd-05717-hourly' ? 'dwd-05717' : station.id;
  const observations = new Map<string, WeatherStationModel['observation']>();
  for (const row of raw as Row[]) {
    if (row.station?.id !== station.id || row.station.latitude !== station.latitude || row.station.longitude !== station.longitude) throw Error('Mixed station history.');
    const time = Date.parse(row.observedAt || '');
    if (!Number.isFinite(time) || time > Date.now() || !row.measurements) continue;
    const timestamp = new Date(time).toISOString();
    const observation: WeatherStationModel['observation'] = observations.get(timestamp) ?? {
      stationId, timestamp, values: { air_temperature: null, relative_humidity: null, air_pressure: null },
      qualityFlag: 'OK', source: 'REAL', model: { name: 'environmental-observations', version: '1' },
    } satisfies WeatherStationModel['observation'];
    for (const [key, [unit, min, max]] of Object.entries(metrics)) {
      const measurement = row.measurements[key];
      if (!measurement || measurement.unit !== unit || !Number.isFinite(measurement.value) || measurement.value < min || measurement.value > max) continue;
      // Accumulated rain is only comparable if the source interval is explicit.
      if (key === 'precipitation' && ![300, 86400].includes(measurement.intervalSeconds ?? 0)) continue;
      Object.assign(observation.values, { [key]: measurement.value });
      if (key === 'precipitation') observation.precipitationIntervalSeconds = measurement.intervalSeconds;
    }
    if (Object.values(observation.values).some(v => typeof v === 'number')) observations.set(timestamp, observation);
  }
  const ordered = [...observations.values()].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  if (!ordered.length) throw Error('No valid environmental observations.');
  return { station: { stationId, name: source.name || station.name, location: { lat: station.latitude, lon: station.longitude },
    provider: station.provider, status: 'active', resolution: 'instant', catalogUrl: source.catalogUrl,
    kind: station.kind === 'water' ? 'water' : 'weather',
    locationAccuracy: station.locationAccuracy === 'approximate' ? 'approximate' : 'reported',
    dataWarning: station.id === 'bundesallee' ? 'Roof station, about 30 m above ground; delayed half-hour observations.' : undefined,
  }, channels: [], observation: ordered[ordered.length - 1], observations: ordered };
}

export async function environmentalRegistry(fetchImpl = fetch): Promise<string> {
  // The same host profile config supplies the catalog and the embedded apps.
  // Parse JSON assignment without executing configuration text as code.
  const response = await fetchImpl('/config.js', { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw Error('Instance configuration unavailable.');
  const text = await response.text();
  const match = /^\s*window\.__APP_CONFIG__\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(text);
  if (!match) throw Error('Invalid instance configuration.');
  const registry = JSON.parse(match[1]).catalog?.defaultRegistry;
  const url = new URL(registry);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw Error('Invalid registry.');
  return url.href.replace(/\/+$/, '') + '/';
}

export async function loadEnvironmentalCatalogStations({ fetchImpl = fetch, registry }: { fetchImpl?: typeof fetch; registry?: string } = {}): Promise<{stations: WeatherStationModel[]; failedSources: string[]}> {
  const selected = registry ?? await environmentalRegistry(fetchImpl);
  const path = '/sync-worker/public-cache/environmental?registry=' + encodeURIComponent(selected);
  const response = await fetchImpl(path, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw Error('Environmental catalog unavailable.');
  const snapshot = await response.json();
  if (snapshot.schemaVersion !== 1 || snapshot.registryUrl !== selected || !Array.isArray(snapshot.sources) || snapshot.sources.length > 64) throw Error('Invalid environmental catalog.');
  const stations: WeatherStationModel[] = [], failedSources: string[] = [];
  // Bound parallel history downloads to keep the Pod and browser responsive.
  let next = 0;
  await Promise.all(Array.from({length: Math.min(3, snapshot.sources.length)}, async () => {
    while (next < snapshot.sources.length) {
      const source: EnvironmentalSource = snapshot.sources[next++];
      try {
        if (!source.available) throw Error('Source unavailable.');
        const resource = await fetchImpl(path + '&source=' + encodeURIComponent(source.sourceUrl), { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(45000) });
        if (!resource.ok) throw Error('Environmental resource unavailable.');
        stations.push(parseEnvironmentalHistory(JSON.parse(await readWeatherJson(resource, 64 * 1024 * 1024)), source));
      } catch { failedSources.push(source.name); }
    }
  }));
  return { stations, failedSources };
}
