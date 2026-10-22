import { mapBicycleData } from '../../bicycle/bicycleSensorService';
import type { TransformContext, TransformResult } from '../types';
export function transform(text: string, { source, geoData }: TransformContext): TransformResult {
    const p = source.parameters;
    if (typeof p.lat !== 'number' ||
        typeof p.lon !== 'number' ||
        !Number.isFinite(p.lat) ||
        !Number.isFinite(p.lon) ||
        Math.abs(p.lat) > 90 ||
        Math.abs(p.lon) > 180)
        throw Error('Catalog station coordinates are missing.');
    const station = mapBicycleData(JSON.parse(text), { url: source.sourceUrl, sensorId: String(p.sensorId ||
        source.id), deviceId: String(p.deviceId ||
        ''), name: source.name,
        streetName: String(p.streetName ||
        source.name), lat: p.lat, lon: p.lon, locationSource: String(p.locationSource ||
        source.catalogUrl) }, geoData);
    if (!station)
        throw Error('No valid bicycle observations.');
    return { bicycles: [station] };
}
