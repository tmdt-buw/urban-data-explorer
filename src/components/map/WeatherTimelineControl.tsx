import type { useWeatherTimeline } from "../../services/weatherStations/useWeatherTimeline";
import { formatWeatherPeriod, weatherDay } from "../../services/weatherStations/weatherTimeline";
import { useI18n } from "../../i18n";
import "./WeatherTimelineControl.css";

import type { VisualizationMetric } from "./visualization";

type Props = { metric: VisualizationMetric; controller: ReturnType<typeof useWeatherTimeline> };
export default function WeatherTimelineControl({ controller: c, metric }: Props) {
  const { language, t } = useI18n();
  const { times } = c.timeline;
  const day = (time: number) => c.resolution === "day" ? new Date(time).toISOString().slice(0, 10) : weatherDay(time);
  const active = c.frame.filter(s => {
    const values = s.observation.values;
    const value = metric === "humidity" ? values.relative_humidity : metric === "airPressure" ? values.air_pressure : values.air_temperature;
    return value !== null && Number.isFinite(value);
  }).length;
  return <section className="weather-timeline" aria-label={t("Weather history")}>
    <div className="weather-timeline-heading">
      <strong>{t("Weather history")}</strong>
      <select aria-label={t("Time interval")} value={c.resolution}
        onChange={e => c.changeResolution(e.target.value as "hour" | "day")}>
        <option value="hour">{t("Hourly")}</option><option value="day">{t("Daily")}</option>
      </select>
    </div>
    {!times.length ? <p role="status">{t("No weather observations available.")}</p> : <>
      <output className="weather-timeline-period" htmlFor="weather-time-slider" translate="no">
        {formatWeatherPeriod(c.time, c.resolution, language)}
      </output>
      <div className="weather-timeline-actions weather-timeline-scrub">
        <button type="button" onClick={c.togglePlay} disabled={times.length < 2}
          aria-label={t(c.playing ? "Pause history" : "Play history")} aria-pressed={c.playing}>
          {t(c.playing ? "Pause" : "Play")}
        </button>
        <input id="weather-time-slider" type="range" min="0" max={times.length - 1} step="1"
          value={c.index} aria-label={t("Weather time")}
          aria-valuetext={formatWeatherPeriod(c.time, c.resolution, language)}
          onChange={e => c.select(Number(e.target.value))} />
      </div>
      <div className="weather-timeline-actions weather-timeline-date">
        <label htmlFor="weather-history-date">{t("Date")}</label>
        <input id="weather-history-date" type="date" value={day(c.time)} min={day(times[0])} max={day(times[times.length - 1])}
          onChange={e => { const i = times.findIndex(time => day(time) === e.target.value); if (i >= 0) c.select(i); }} />
        <button type="button" onClick={() => c.select(times.length - 1)}>{t("Latest data")}</button>
      </div>
      <p className="weather-timeline-note" role="status">
        {active} {t("stations with data in this interval")}
        {active === 0 && <><br />{t("No measurements in this interval.")}</>}
      </p>
      <p className="weather-timeline-note">{t(c.resolution === "hour" ? "DWD daily means are available in Daily mode." : "Daily means per station; gaps remain empty.")}</p>
      {Date.now() - times[times.length - 1] > 86400000 && <p className="weather-timeline-note">{t("Historical data; not a live weather view.")}</p>}
    </>}
  </section>;
}
