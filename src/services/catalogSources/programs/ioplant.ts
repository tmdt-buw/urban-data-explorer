import { mapSolidSensorData } from '../../sensors/sensorApi';
import type { TransformContext, TransformResult } from '../types';
export function transform(text: string, { source, geoData }: TransformContext): TransformResult {
    const sensor = mapSolidSensorData(JSON.parse(text), source.sourceUrl, geoData);
    if (!sensor)
        throw Error('No valid sensor coordinates or observations.');
    return { sensors: [sensor] };
}
