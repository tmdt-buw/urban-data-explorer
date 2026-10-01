import { Marker, Popup, Tooltip } from "react-leaflet";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import { catalogWeatherIcon } from "./mapUtils";
import { getMetricColor, type VisualizationMetric } from "./visualization";
import { formatWeatherPeriod } from "../../services/weatherStations/weatherTimeline";
import { useI18n } from "../../i18n";

export default function LocalWeatherStationMarkers({ stations, metric }: {
  stations: WeatherStationModel[]; metric: VisualizationMetric;
}) {
  const { language, t } = useI18n();
  const value = (number: number | null | undefined, digits = 1) => number == null || !Number.isFinite(number) ? "—" : number.toFixed(digits);
  return <>{stations.map(ws => {
    const { station, observation } = ws;
    const v = observation.values;
    const selectedValue = metric === "humidity" ? v.relative_humidity : metric === "airPressure" ? v.air_pressure : v.air_temperature;
    const period = ws.period ? formatWeatherPeriod(ws.period.time, ws.period.resolution, language) : "";
    const details = <div className="weather-station-details">
      <strong translate="no">{station.name}</strong>
      {period && <div translate="no">{period}</div>}
      <dl>
        <dt>{t("Air temperature")}</dt><dd>{value(v.air_temperature)} °C</dd>
        <dt>{t("Humidity")}</dt><dd>{value(v.relative_humidity)} %</dd>
        <dt>{t("Sea-level pressure")}</dt><dd>{value(v.air_pressure)} hPa</dd>
      </dl>
      {observation.qualityFlag === "MISSING" && <p>{t("No measurements in this interval.")}</p>}
      {station.locationAccuracy === "approximate" && <p>{t("Approximate published location; district assignment may be uncertain.")}</p>}
    </div>;
    return <Marker key={station.stationId} position={[station.location.lat, station.location.lon]}
      title={station.name} opacity={selectedValue == null ? 0.5 : 1}
      icon={catalogWeatherIcon(getMetricColor(metric, selectedValue))}>
      <Tooltip direction="top" offset={[0, -8]} sticky>{details}</Tooltip>
      <Popup>{details}
        <div className="weather-station-details">
          {v.reported_pressure != null && <p>{t("Reported pressure (not included in district mean)")}: {value(v.reported_pressure)} hPa</p>}
          {ws.period?.latestMeasurement && <p>{t("Last measurement in interval")}: <span translate="no">{new Date(ws.period.latestMeasurement).toLocaleString(language === "de" ? "de-DE" : "en-GB", { timeZone: "Europe/Berlin" })}</span></p>}
          <p>{t("Source:")} <span translate="no">{station.provider ?? "Solid Pod"}</span></p>
          <p translate="no">{station.location.lat}, {station.location.lon}</p>
          {station.locationAccuracy === "configured" && <p>{t("Location from station configuration.")}</p>}
          {station.dataWarning && <p>{t(station.dataWarning)}</p>}
          {station.catalogUrl && <a href={station.catalogUrl} target="_blank" rel="noreferrer">{t("Catalog entry")}</a>}
        </div>
      </Popup>
    </Marker>;
  })}</>;
}
