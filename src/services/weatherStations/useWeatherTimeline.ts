import { useEffect, useMemo, useState } from "react";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import { buildWeatherTimeline, selectWeatherFrame, weatherBucket, type WeatherResolution } from "./weatherTimeline";

export function useWeatherTimeline(stations: WeatherStationModel[], active: boolean) {
  const [resolution, setResolution] = useState<WeatherResolution>("hour");
  const [selectedTime, setSelectedTime] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const timeline = useMemo(() => buildWeatherTimeline(stations, resolution), [stations, resolution]);
  const { times } = timeline;
  const target = selectedTime === null ? times[times.length - 1] : selectedTime;
  const step = resolution === "day" ? 86400000 : 3600000;
  const index = times.length ? Math.max(0, Math.min(times.length - 1, Math.round((target - times[0]) / step))) : 0;
  const time = times[index];
  const frame = useMemo(() => selectWeatherFrame(timeline, time), [timeline, time]);
  // Timer lifecycle follows https://react.dev/reference/react/useEffect#connecting-to-an-external-system
  useEffect(() => {
    if (!playing || !active || times.length < 2) return;
    const id = window.setInterval(() => {
      if (index >= times.length - 1) { setPlaying(false); return; }
      setSelectedTime(times[index + 1]);
    }, 650);
    return () => window.clearInterval(id);
  }, [playing, active, times, index]);
  return { timeline, frame, index, time, resolution, playing: playing && active,
    select: (next: number) => { setPlaying(false); setSelectedTime(times[next]); },
    changeResolution: (next: WeatherResolution) => {
      setPlaying(false);
      if (Number.isFinite(time)) setSelectedTime(next === "day" ? weatherBucket(time, "day") : time + 12 * 3600000);
      setResolution(next);
    },
    pause: () => setPlaying(false),
    togglePlay: () => {
      if (!playing && index === times.length - 1) setSelectedTime(times[0]);
      setPlaying(value => !value);
    },
  };
}
