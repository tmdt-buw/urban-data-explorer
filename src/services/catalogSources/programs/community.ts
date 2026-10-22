import { parseCommunityWeather } from '../../weatherStations/weatherSourceAdapters';
import type { TransformContext, TransformResult } from '../types';
export function transform(text: string, { source }: TransformContext): TransformResult {
    return { weatherStations: parseCommunityWeather(JSON.parse(text), { allowEmpty: true, catalogUrl: source.catalogUrl }) };
}
