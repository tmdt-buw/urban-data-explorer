import { useEffect, useMemo, useState } from "react";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import { EMPTY_WEATHER_ARCHIVE, loadCommunityWindow, snapshotsForWindow, type WeatherSnapshot } from "./weatherArchive";
import { findDistrictForCoordinates, type DistrictGeoData } from "../sensors/sensorGeo";
import { buildWeatherTimeline, selectWeatherFrame, weatherBucket, rememberWeatherStations, retainWeatherStationMarkers } from "./weatherTimeline";

export function useWeatherTimeline(stations: WeatherStationModel[], active: boolean, archive: WeatherSnapshot[] = EMPTY_WEATHER_ARCHIVE, geoData?: DistrictGeoData) {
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
  const target = selectedTime === null ? times[times.length - 1] : selectedTime;
  const step = 86400000;
  const index = times.length ? Math.max(0, Math.min(times.length - 1, Math.round((target - times[0]) / step))) : 0;
  const time = times[index];
  const files = useMemo(() => snapshotsForWindow(archive, time, resolution), [archive, time, resolution]);
  const requestKey = files.map(file => file.url).join("\n");
  const [retryCount, setRetryCount] = useState(0);
  const [history, setHistory] = useState<{
    key: string; retry: number; stations: WeatherStationModel[]; failedFiles: string[]; knownStations: WeatherStationModel[];
  } | null>(null);
  const loading = active && files.length > 0 && (history?.key !== requestKey || history.retry !== retryCount);
  const historyError = !loading && history?.key === requestKey && history.failedFiles.length > 0;
  useEffect(() => {
    if (!active || !files.length) return;
    const controller = new AbortController();
    // Debounce scrubbing, abort obsolete requests and ignore late responses.
    // https://react.dev/reference/react/useEffect#fetching-data-with-effects
    const timer = window.setTimeout(() => {
      void loadCommunityWindow(files, controller.signal).then(result => {
        if (!controller.signal.aborted) setHistory(previous => ({
          key: requestKey, retry: retryCount, ...result,
          knownStations: rememberWeatherStations(previous?.knownStations ?? [], [...stations, ...result.stations]),
        }));
      }).catch(error => {
        if (!controller.signal.aborted) {
          console.warn("Weather archive unavailable", error);
          setHistory(previous => ({ key: requestKey, retry: retryCount, stations: [], failedFiles: files.map(file => file.url),
            knownStations: rememberWeatherStations(previous?.knownStations ?? [], stations),
          }));
        }
      });
    }, 120);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [active, files, requestKey, retryCount, stations]);
  const historicalTimeline = useMemo(() => buildWeatherTimeline(history?.stations ?? [], resolution), [history, resolution]);
  const frame = useMemo(() => {
    const base = selectWeatherFrame(timeline, time).filter(station => !archive.length || station.station.provider !== "Sensor.Community");
    // Never present a partially fetched archive as a complete daily mean.
    const community = !loading && !historyError && history?.key === requestKey && files.length
      ? selectWeatherFrame(historicalTimeline, time) : [];
    const known = rememberWeatherStations(history?.knownStations ?? [], stations);
    return retainWeatherStationMarkers(known, [...base, ...community], time, resolution).filter(({ station }) => !geoData ||
      findDistrictForCoordinates(station.location.lat, station.location.lon, geoData) !== null);
  }, [timeline, time, archive.length, loading, historyError, history, requestKey, files.length, historicalTimeline, geoData, stations, resolution]);
  return { timeline: { ...timeline, times }, frame, index, time, resolution,
    loading, historyError, retryHistory: () => setRetryCount(value => value + 1),
    latest: () => setSelectedTime(null),
    select: (next: number) => setSelectedTime(times[next]),
  };
}
