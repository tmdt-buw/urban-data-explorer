import type { SensorReading } from "../../types/sensor";
import { icon as renderIcon } from "@fortawesome/fontawesome-svg-core";
import { faDroplet, faGaugeHigh, faTemperatureHalf } from "@fortawesome/free-solid-svg-icons";
import { useI18n } from "../../i18n";

type SidebarWeatherCardProps = {
  weatherReport: SensorReading | null;
};

export default function SidebarWeatherCard({ weatherReport }: SidebarWeatherCardProps) {
  const { t } = useI18n();
  return (
    <section className="sidebar-card sidebar-current-weather" aria-label={t("Current weather")}>
      <h2 className="sidebar-card-title">{t("Current weather")}</h2>
      {weatherReport ? <>
        <div className="sidebar-temperature" aria-label={t("Air temperature")}>
          <span className="sidebar-temperature-icon" aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: renderIcon(faTemperatureHalf).html.join("") }} />
          <strong translate="no">{weatherReport.temperature.toFixed(1)}</strong>
          <span className="sidebar-temperature-unit">°C</span>
        </div>
        <dl className="sidebar-weather-details">
          <div>
            <dt><span aria-hidden="true" dangerouslySetInnerHTML={{ __html: renderIcon(faDroplet).html.join("") }} />{t("Humidity")}</dt>
            <dd translate="no">{weatherReport.humidity.toFixed(0)} <span>%</span></dd>
          </div>
          <div>
            <dt><span aria-hidden="true" dangerouslySetInnerHTML={{ __html: renderIcon(faGaugeHigh).html.join("") }} />{t("Air pressure")}</dt>
            <dd translate="no">{weatherReport.pressure != null ? weatherReport.pressure.toFixed(0) : "—"} <span>hPa</span></dd>
          </div>
        </dl>
      </> : <p className="sidebar-placeholder-text">{t("No current weather data available.")}</p>}
    </section>
  );
}
