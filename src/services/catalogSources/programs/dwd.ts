import { parseDwdWeather } from '../../weatherStations/weatherSourceAdapters';
import type { TransformContext, TransformResult } from '../types';
export function transform(text: string, { source }: TransformContext): TransformResult {
    const p = source.parameters;
    if (!/^\d{5}$/.test(String(p.id)) ||
        typeof p.lat !== 'number' ||
        typeof p.lon !== 'number' ||
        !Number.isFinite(p.lat) ||
        !Number.isFinite(p.lon) ||
        Math.abs(p.lat) > 90 ||
        Math.abs(p.lon) > 180)
        throw Error('Catalog station coordinates or ID are missing.');
    return { weatherStations: [parseDwdWeather(text, { id: String(p.id), name: String(p.name ||
        source.name), lat: p.lat, lon: p.lon, catalogUrl: source.catalogUrl })] };
}
