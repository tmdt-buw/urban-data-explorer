import { weatherMetricValue } from '../../services/weatherStations/weatherMetric';
import type { useWeatherTimeline } from "../../services/weatherStations/useWeatherTimeline";
import { formatWeatherPeriod } from "../../services/weatherStations/weatherTimeline";
import type { VisualizationMetric } from "../map/visualization";
import { useI18n } from "../../i18n";

type Props = { controller: ReturnType<typeof useWeatherTimeline>; metric: VisualizationMetric };
export default function SidebarWeatherSettings({ controller: c, metric }: Props) {
  const { language, t } = useI18n();
  const { times } = c.timeline;
  const day = (time: number) => new Date(time).toISOString().slice(0, 10);
  const active = c.frame.filter(s => {
    const v = s.observation.values;
    const value = weatherMetricValue(v, metric);
    return value !== null && Number.isFinite(value);
  }).length;
  return <section className="sidebar-card weather-timeline weather-settings" aria-label={t("Weather settings")}>
    <h2 className="sidebar-card-title weather-settings-title">{t("Weather settings")}</h2>
    {!times.length ? <p role="status">{t("No weather observations available.")}</p> : <>
      <div className="weather-settings-field">
        <div className="weather-settings-date-heading"><label htmlFor="weather-history-date">{t("Date")}</label><span className="weather-settings-period" translate="no">{formatWeatherPeriod(c.time, c.resolution, language)}</span></div>
        <input id="weather-history-date" type="date" value={day(c.time)} min={day(times[0])} max={day(times[times.length - 1])}
          onChange={e => { const i = times.findIndex(time => day(time) === e.target.value); if (i >= 0) c.select(i); }} />
      </div>
      <input id="weather-time-slider" type="range" min="0" max={times.length - 1} step="1"
        value={c.index} aria-label={t("Weather time")}
        aria-valuetext={formatWeatherPeriod(c.time, c.resolution, language)}
        onChange={e => c.select(Number(e.target.value))} />
      <button className="weather-settings-latest" type="button" onClick={c.latest}>{t("Latest data")}</button>
      {c.loading && <p className="weather-timeline-note" role="status">{t("Loading weather history…")}</p>}
      {c.historyError && <p className="weather-timeline-note" role="alert">
        {t(c.historyFailureCount === c.historyFileCount
          ? "Sensor.Community history is currently unavailable. Other data sources remain available."
          : "Sensor.Community history is incomplete. Available measurements are shown; averages may be incomplete.")}
        {" "}{t("Loaded history files:")} {c.historyFileCount - c.historyFailureCount} / {c.historyFileCount}.
        {" "}<button type="button" disabled={c.loading} onClick={c.retryHistory}>{t("Retry missing files")}</button>
      </p>}
      {!c.loading && active === 0 && <p className="weather-timeline-note" role="status">
        {t("No measurements in this interval.")}
      </p>}
      {Date.now() - times[times.length - 1] > 86400000 && <p className="weather-timeline-note">{t("Historical data; not a live weather view.")}</p>}
    </>}
  </section>;
}
