import StationStatus from "./StationStatus";
import { weatherMetricValue } from '../../services/weatherStations/weatherMetric';
import { Marker, Popup, Tooltip } from "react-leaflet";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import { catalogWeatherIcon } from "./mapUtils";
import { getMetricColor, getVisualizationStationKind, type VisualizationMetric } from "./visualization";
import { formatWeatherPeriod } from "../../services/weatherStations/weatherTimeline";
import { useI18n } from "../../i18n";

export default function LocalWeatherStationMarkers({ stations, metric }: {
  stations: WeatherStationModel[]; metric: VisualizationMetric;
}) {
  const { language, t } = useI18n();
  const value = (number: number | null | undefined, digits = 1) => number == null || !Number.isFinite(number) ? "—" : number.toFixed(digits);
  return <>{stations.filter(ws => getVisualizationStationKind(metric) === "water" ? ws.station.kind === "water" : ws.station.kind !== "water").map(ws => {
    const { station, observation } = ws;
    const v = observation.values;
    const selectedValue = weatherMetricValue(v, metric);
    const period = ws.period ? formatWeatherPeriod(ws.period.time, ws.period.resolution, language) : "";
    const details = <div className="weather-station-details">
      <strong translate="no">{station.name}</strong>
      {station.catalogStation&&<StationStatus station={station.catalogStation} status={selectedValue==null?'no-data':'available'}/>}
      {period && <div translate="no">{period}</div>}
      <dl>
        {station.kind !== "water" && <><dt>{t("Air temperature")}</dt><dd>{value(v.air_temperature)} °C</dd>
        <dt>{t("Humidity")}</dt><dd>{value(v.relative_humidity)} %</dd>
        <dt>{t("Sea-level pressure")}</dt><dd>{value(v.air_pressure)} hPa</dd></>}
        {v.wind_speed != null && <><dt>{t("Wind speed")}</dt><dd>{value(v.wind_speed)} m/s</dd></>}
        {v.wind_direction != null && <><dt>{t("Wind direction")}</dt><dd>{value(v.wind_direction, 0)} °</dd></>}
        {v.precipitation != null && <><dt>{t("Precipitation (available intervals)")}</dt><dd>{value(v.precipitation)} mm</dd></>}
        {v.water_level != null && <><dt>{t("Water level (gauge reference)")}</dt><dd>{value(v.water_level)} cm</dd></>}
        {v.discharge != null && <><dt>{t("Discharge")}</dt><dd>{value(v.discharge)} m³/s</dd></>}
        {v.water_temperature != null && <><dt>{t("Water temperature")}</dt><dd>{value(v.water_temperature)} °C</dd></>}
      </dl>
      {observation.qualityFlag === "MISSING" && <p>{t("No measurements in this interval.")}</p>}
      {ws.historyIncomplete && <p>{t("History incomplete: averages use the available measurements.")}</p>}
    </div>;
    return <Marker key={station.stationId} position={[station.location.lat, station.location.lon]}
      title={station.name} opacity={selectedValue == null ? 0.5 : 1}
      icon={catalogWeatherIcon(getMetricColor(metric, selectedValue))}>
      <Tooltip direction="top" offset={[0, -8]} sticky>{details}</Tooltip>
      <Popup autoPanPaddingTopLeft={[10, 80]}>{details}
        <div className="weather-station-details">
          {v.reported_pressure != null && <p>{t("Reported pressure (not included in district mean)")}: {value(v.reported_pressure)} hPa</p>}
          {ws.period?.latestMeasurement && <p>{t("Last measurement in interval")}: <span translate="no">{new Date(ws.period.latestMeasurement).toLocaleString(language === "de" ? "de-DE" : "en-GB", { timeZone: "Europe/Berlin" })}</span></p>}
          <p>{t("Source:")} <span translate="no">{station.provider ?? "Solid Pod"}</span></p>
          <p translate="no">{station.location.lat}, {station.location.lon}</p>
          {station.locationAccuracy === "configured" && !station.catalogStation && <p>{t("Location from station configuration.")}</p>}
          {station.dataWarning && <p>{t(station.dataWarning)}</p>}
          {station.catalogUrl && <a href={station.catalogUrl} target="_blank" rel="noreferrer">{t("Catalog entry")}</a>}
        </div>
      </Popup>
    </Marker>;
  })}</>;
}
