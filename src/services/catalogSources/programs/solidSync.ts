import { mapCatalogWeatherStationToModel } from '../../weatherStations/catalogWeatherStationMapper';
import { parseCatalogWeatherStationJson } from '../../weatherStations/catalogWeatherStationReader';
import type { TransformContext, TransformResult } from '../types';
export function transform(text: string, { source }: TransformContext): TransformResult {
    const p = source.parameters;
    if (typeof p.lat !== 'number' ||
        typeof p.lon !== 'number' ||
        !Number.isFinite(p.lat) ||
        !Number.isFinite(p.lon) ||
        Math.abs(p.lat) > 90 ||
        Math.abs(p.lon) > 180)
        throw Error('Catalog station coordinates are missing.');
    const raw = parseCatalogWeatherStationJson(text, source.sourceUrl);
    return { weatherStations: [mapCatalogWeatherStationToModel(raw, { stationId: String(p.stationId ||
        source.id), name: source.name, lat: p.lat, lon: p.lon, catalogUrl: source.catalogUrl })] };
}
