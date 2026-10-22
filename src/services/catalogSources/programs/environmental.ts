import { parseEnvironmentalHistory } from '../../weatherStations/catalogEnvironmentalReader';
import type { TransformContext, TransformResult } from '../types';
export function transform(text: string, { source }: TransformContext): TransformResult {
    const station = parseEnvironmentalHistory(JSON.parse(text), source);
    return { weatherStations: [station] };
}
