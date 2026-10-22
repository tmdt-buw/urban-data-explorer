import type { WeatherStationModel } from "../../types/weatherStationModel";
import { mean } from "./weatherValues";
export type WeatherResolution = "hour" | "day";
type Observation = WeatherStationModel["observation"];
const HOUR = 3600000;
const DAY = 24 * HOUR;
const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
});
export function weatherDay(time: number): string {
  const parts = dayFormatter.formatToParts(new Date(time));
  const get = (type: string) => parts.find(p => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
// Daily keys are calendar labels encoded at UTC midnight, not measurement instants.
export function weatherBucket(time: number, resolution: WeatherResolution): number {
  return resolution === "hour" ? Math.floor(time / HOUR) * HOUR : Date.parse(`${weatherDay(time)}T00:00:00Z`);
}
export function formatWeatherPeriod(time: number, resolution: WeatherResolution, language = "en"): string {
  const locale = language === "de" ? "de-DE" : "en-GB";
  if (resolution === "day") return new Date(time).toLocaleDateString(locale, { timeZone: "UTC" });
  const options = { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" } as const;
  return `${new Date(time).toLocaleDateString(locale, { timeZone: "Europe/Berlin" })} - ${new Date(time).toLocaleTimeString(locale, options)}–${new Date(time + HOUR).toLocaleTimeString(locale, options)} (${new Date(time).toLocaleTimeString(locale, { ...options, timeZoneName: "shortOffset" }).split(" ").pop()})`;
}
export type WeatherTimeline = {
  resolution: WeatherResolution;
  times: number[];
  stations: WeatherStationModel[];
  buckets: Map<string, Map<number, Observation>>;
  latestMeasurements: Map<string, Map<number, string>>;
};
export function buildWeatherTimeline(stations: WeatherStationModel[], resolution: WeatherResolution): WeatherTimeline {
  const eligible = stations.filter(s => resolution === "day" || s.station.resolution !== "daily");
  const buckets: WeatherTimeline["buckets"] = new Map();
  const latestMeasurements: WeatherTimeline["latestMeasurements"] = new Map();
  let min = Infinity; let max = -Infinity;
  for (const station of eligible) {
    const rawBuckets = new Map<number, Observation[]>();
    const unique = new Map((station.observations?.length ? station.observations : [station.observation]).map(o => [o.timestamp + ":" + o.model.name, o]));
    for (const observation of unique.values()) {
      if (resolution === "hour" && observation.model.name === "dwd-daily") continue;
      const time = Date.parse(observation.timestamp);
      if (!Number.isFinite(time) || observation.qualityFlag === "MISSING") continue;
      if (!Object.values(observation.values).some(v => v !== null && Number.isFinite(v))) continue;
      const insert = (instant: number, value: Observation) => {
        if (!Object.values(value.values).some(v => v != null && Number.isFinite(v))) return;
        const key = weatherBucket(instant, resolution);
        const list = rawBuckets.get(key) ?? [];
        list.push(value); rawBuckets.set(key, list);
        min = Math.min(min, key); max = Math.max(max, key);
      };
      insert(time, { ...observation, values: { ...observation.values, precipitation: null } });
      if (observation.values.precipitation != null && (resolution === "day" || observation.precipitationIntervalSeconds !== 86400)) {
        insert(time - 1, { ...observation, timestamp: new Date(time - 1).toISOString(), values: {
          air_temperature: null, relative_humidity: null, air_pressure: null, precipitation: observation.values.precipitation,
        } });
      }
    }
    const result = new Map<number, Observation>();
    const latest = new Map<number, string>();
    for (const [key, rows] of [...rawBuckets].sort(([a], [b]) => a - b)) {
      const daily = resolution === "day" ? rows.filter(o => o.model.name === "dwd-daily") : [];
      const observations = daily.length ? daily : rows;
      const last = observations.reduce((a, b) => Date.parse(a.timestamp) > Date.parse(b.timestamp) ? a : b);
      latest.set(key, last.timestamp);
      result.set(key, { ...last, timestamp: new Date(key + (resolution === "day" ? 12 * HOUR : 0)).toISOString(),
        values: {
          air_temperature: mean(observations.map(o => o.values.air_temperature)),
          relative_humidity: mean(observations.map(o => o.values.relative_humidity)),
          air_pressure: mean(observations.map(o => o.values.air_pressure)),
          reported_pressure: mean(observations.map(o => o.values.reported_pressure)),
          wind_speed: mean(observations.map(o => o.values.wind_speed)),
          wind_direction: (() => {
            const directions = observations.map(o => o.values.wind_direction).filter((v): v is number => v != null && Number.isFinite(v));
            if (!directions.length) return null;
            const x = directions.reduce((s, v) => s + Math.cos(v * Math.PI / 180), 0);
            const y = directions.reduce((s, v) => s + Math.sin(v * Math.PI / 180), 0);
            return Math.hypot(x, y) < 1e-9 ? null : (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
          })(),
          water_level: mean(observations.map(o => o.values.water_level)),
          discharge: mean(observations.map(o => o.values.discharge)),
          water_temperature: mean(observations.map(o => o.values.water_temperature)),
          precipitation: (() => { const values = observations.map(o => o.values.precipitation).filter((v): v is number => v != null && Number.isFinite(v)); return values.length ? values.reduce((a, b) => a + b, 0) : null; })(),
        } });
    }
    buckets.set(station.station.stationId, result);
    latestMeasurements.set(station.station.stationId, latest);
  }
  const times: number[] = [];
  const step = resolution === "day" ? DAY : HOUR;
  for (let time = min; time <= max; time += step) times.push(time);
  return { resolution, times, stations: eligible, buckets, latestMeasurements };
}
export function selectWeatherFrame(timeline: WeatherTimeline, time: number): WeatherStationModel[] {
  if (!Number.isFinite(time)) return [];
  const step = timeline.resolution === "day" ? DAY : HOUR;
  return timeline.stations.map(station => {
    const buckets = timeline.buckets.get(station.station.stationId)!;
    const selected = buckets.get(time);
    const history: Observation[] = [];
    for (let key = time - 11 * step; key <= time; key += step) {
      const observation = buckets.get(key);
      if (observation) history.push(observation);
    }
    const positioned = selected ?? history[history.length - 1];
    return { ...station,
      station: positioned?.location && !station.station.catalogStation ? { ...station.station, location: positioned.location,
        locationAccuracy: positioned.locationAccuracy ?? station.station.locationAccuracy } : station.station,
      observation: selected ?? { ...station.observation, timestamp: new Date(time).toISOString(),
        qualityFlag: "MISSING", values: { air_temperature: null, relative_humidity: null, air_pressure: null } },
      observations: history,
      period: { resolution: timeline.resolution, time,
        latestMeasurement: timeline.latestMeasurements.get(station.station.stationId)?.get(time) },
    };
  });
}

// Retain station identities across archive windows without retaining their time series.
export function rememberWeatherStations(known: WeatherStationModel[], incoming: WeatherStationModel[]): WeatherStationModel[] {
  const registry = new Map(known.map(station => [station.station.stationId, station]));
  for (const station of incoming) {
    const previous = registry.get(station.station.stationId);
    if (!previous || Date.parse(station.observation.timestamp) >= Date.parse(previous.observation.timestamp)) {
      registry.set(station.station.stationId, { ...station, observations: [] });
    }
  }
  return [...registry.values()];
}

export function retainWeatherStationMarkers(known: WeatherStationModel[], frame: WeatherStationModel[], time: number, resolution: WeatherResolution): WeatherStationModel[] {
  if (!Number.isFinite(time)) return [];
  const current = new Map(frame.map(station => [station.station.stationId, station]));
  const registry = rememberWeatherStations(known, frame);
  return registry.map(station => current.get(station.station.stationId) ?? {
    ...station,
    observation: { ...station.observation, timestamp: new Date(time).toISOString(),
      qualityFlag: "MISSING", values: { air_temperature: null, relative_humidity: null, air_pressure: null } },
    observations: [],
    period: { resolution, time },
  });
}
