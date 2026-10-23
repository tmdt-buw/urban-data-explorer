import type {StationPresence} from '../../types/catalogStation';
import {locateWeatherStation} from '../catalogSources/stationPresence';
const NO_CATALOG_STATIONS:StationPresence[]=[];
import { weatherMetricValue } from './weatherMetric';
import type { VisualizationMetric } from '../../components/map/visualization';
import { useEffect, useMemo, useState } from "react";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import { EMPTY_WEATHER_ARCHIVE, loadCommunityWindow, mergeCommunitySnapshots, snapshotsForWindow, type WeatherSnapshot } from "./weatherArchive";
import { findDistrictForCoordinates, type DistrictGeoData } from "../sensors/sensorGeo";
import { buildWeatherTimeline, selectWeatherFrame, weatherBucket, rememberWeatherStations, retainWeatherStationMarkers } from "./weatherTimeline";

export function useWeatherTimeline(stations: WeatherStationModel[], active: boolean, archive: WeatherSnapshot[] = EMPTY_WEATHER_ARCHIVE, geoData?: DistrictGeoData, metric: VisualizationMetric = "airTemperature", catalogStations:StationPresence[]=NO_CATALOG_STATIONS) {
  const resolution = "day" as const;
  const [selectedTime, setSelectedTime] = useState<number | null>(null);
  const timeline = useMemo(() => buildWeatherTimeline(stations, resolution), [stations, resolution]);
  const times = useMemo(() => {
    if (!archive.length) return timeline.times;
    const bounds = [...timeline.times, weatherBucket(archive[0].time, resolution), weatherBucket(archive[archive.length - 1].time, resolution)];
    const start = Math.min(...bounds); const end = Math.max(...bounds);
    const step = 86400000;
    return Array.from({ length: Math.round((end - start) / step) + 1 }, (_, i) => start + i * step);
  }, [timeline.times, archive, resolution]);
  const latestMetricTime = useMemo(() => {
    let latest = -Infinity;
    for (const buckets of timeline.buckets.values()) for (const [time, observation] of buckets) {
      if (weatherMetricValue(observation.values, metric) != null) latest = Math.max(latest, time);
    }
    return Number.isFinite(latest) ? latest : times[times.length - 1];
  }, [timeline, metric, times]);
  const target = selectedTime === null ? latestMetricTime : selectedTime;
  const step = 86400000;
  const index = times.length ? Math.max(0, Math.min(times.length - 1, Math.round((target - times[0]) / step))) : 0;
  const time = times[index];
  const files = useMemo(() => snapshotsForWindow(archive, time, resolution), [archive, time, resolution]);
  const sourceScope = archive.map(file => file.cacheScope ?? file.catalogUrl ?? file.url).filter((value, index, all) => all.indexOf(value) === index).sort().join("\n");
  const requestKey = sourceScope + "|" + files.map(file => file.url).join("\n");
  const [retryCount, setRetryCount] = useState(0);
  const [history, setHistory] = useState<{
    key: string; scope: string; retry: number; stations: WeatherStationModel[]; failedFiles: string[]; knownStations: WeatherStationModel[];
  } | null>(null);
  const loading = active && files.length > 0 && (history?.key !== requestKey || history.retry !== retryCount);
  const matchingHistory = history?.key === requestKey ? history : null;
  const historyFailureCount = matchingHistory?.failedFiles.length ?? 0;
  const historyError = historyFailureCount > 0;
  useEffect(() => {
    if (!active || !files.length || (history?.key === requestKey && history.retry === retryCount)) return;
    const controller = new AbortController();
    const previousResult = history?.key === requestKey ? history : null;
    const missing = previousResult ? new Set(previousResult.failedFiles) : null;
    const pendingFiles = missing ? files.filter(file => missing.has(file.url)) : files;
    // Debounce scrubbing, abort obsolete requests and ignore late responses.
    // https://react.dev/reference/react/useEffect#fetching-data-with-effects
    const timer = window.setTimeout(() => {
      void loadCommunityWindow(pendingFiles, controller.signal).then(result => {
        if (!controller.signal.aborted) setHistory(previous => ({
          key: requestKey, scope: sourceScope, retry: retryCount, ...result,
          stations: mergeCommunitySnapshots([previousResult?.stations ?? [], result.stations]),
          knownStations: rememberWeatherStations((previous?.scope === sourceScope ? previous.knownStations : []), [...stations, ...result.stations]),
        }));
      }).catch(error => {
        if (!controller.signal.aborted) {
          console.warn("Weather archive unavailable", error);
          setHistory(previous => ({ key: requestKey, scope: sourceScope, retry: retryCount, stations: previousResult?.stations ?? [], failedFiles: pendingFiles.map(file => file.url),
            knownStations: rememberWeatherStations((previous?.scope === sourceScope ? previous.knownStations : []), stations),
          }));
        }
      });
    }, 120);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [active, files, requestKey, retryCount, stations, sourceScope, history]);
  const historicalTimeline = useMemo(() => buildWeatherTimeline(history?.stations ?? [], resolution), [history, resolution]);
  const frame = useMemo(() => {
    const base = selectWeatherFrame(timeline, time).filter(station => !archive.length || station.station.provider !== "Sensor.Community");
    // Keep successful readings during partial failures and retries. Flag their
    // history explicitly, so averages are not mistaken for a complete record.
    const community = history?.key === requestKey && files.length
      ? selectWeatherFrame(historicalTimeline, time).map(station => ({ ...station, historyIncomplete: historyError })) : [];
    const known = rememberWeatherStations((history?.scope === sourceScope ? history.knownStations : []), stations);
    return retainWeatherStationMarkers(known, [...base, ...community], time, resolution).map(s=>locateWeatherStation(s,catalogStations.find(p=>p.id===s.station.stationId))).filter(({ station }) => station.catalogStation || !geoData || station.kind === "water" ||
      findDistrictForCoordinates(station.location.lat, station.location.lon, geoData) !== null);
  }, [timeline, time, archive.length, historyError, history, requestKey, files.length, historicalTimeline, geoData, stations, resolution, sourceScope, catalogStations]);
  return { timeline: { ...timeline, times }, frame, index, time, resolution,
    loading, historyError, historyFailureCount, historyFileCount: files.length,
    retryHistory: () => setRetryCount(value => value + 1),
    latest: () => setSelectedTime(null),
    select: (next: number) => setSelectedTime(times[next]),
  };
}
