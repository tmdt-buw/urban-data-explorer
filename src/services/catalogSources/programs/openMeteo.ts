import type { TransformContext, TransformResult } from '../types';
/** Open-Meteo local timestamps use the source's declared UTC offset. Unknown
 * readings stay absent, never fabricated as zero. Wind is normalised to m/s. */
export function transform(text: string, { source }: TransformContext): TransformResult {
    const data = JSON.parse(text), current = data.current, units = data.current_units;
    if (!current || !units || typeof current.time !== 'string' || !Number.isFinite(data.utc_offset_seconds))
        throw Error('Invalid Open-Meteo response.');
    const timestamp = /Z$|[+-]\d\d:\d\d$/.test(current.time) ? Date.parse(current.time) : Date.parse(current.time + 'Z') - data.utc_offset_seconds * 1000;
    if (!Number.isFinite(timestamp))
        throw Error('Invalid measurement time.');
    const result: NonNullable<TransformResult['weatherReport']> = { time: new Date(timestamp).toISOString() };
    const fields = source.adapter === 'openmeteo-air-v1'
        ? { nitrogen_dioxide: 'no2', european_aqi: 'europeanAqi', us_aqi: 'usAqi', uv_index: 'uvIndex' }
        : { temperature_2m: 'temperature', relative_humidity_2m: 'humidity', pressure_msl: 'pressure', wind_speed_10m: 'windSpeed', uv_index: 'uvIndex' };
    for (const [input, output] of Object.entries(fields)) {
        let value = current[input];
        if (typeof value !== 'number' || !Number.isFinite(value))
            continue;
        if (input === 'wind_speed_10m') {
            if (units[input] === 'km/h')
                value /= 3.6;
            else if (units[input] !== 'm/s')
                continue;
        }
        if (input === 'temperature_2m' && units[input] !== '°C')
            continue;
        if (input === 'relative_humidity_2m' && (units[input] !== '%' || value < 0 || value > 100))
            continue;
        if (input === 'pressure_msl' && units[input] !== 'hPa')
            continue;
        Object.assign(result, { [output]: value });
    }
    return { weatherReport: result };
}
