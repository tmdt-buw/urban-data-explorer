import type { SensorReading } from "../../types/sensor";
import { icon as renderFontAwesomeIcon } from "@fortawesome/fontawesome-svg-core";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faDroplet,
  faGaugeHigh,
  faTemperatureHalf,
} from "@fortawesome/free-solid-svg-icons";

type SidebarWeatherCardProps = {
  weatherReport: SensorReading | null;
};

export default function SidebarWeatherCard({
  weatherReport,
}: SidebarWeatherCardProps) {
  const weatherTime =
    weatherReport &&
    new Date(weatherReport.time).toLocaleString("en-GB", { timeZone: "Europe/Berlin" });

  const renderIcon = (definition: IconDefinition) => (
    <span
      className="weather-value-icon"
      dangerouslySetInnerHTML={{ __html: renderFontAwesomeIcon(definition).html.join("") }}
    />
  );

  return (
    <div className="sidebar-card">
      <div className="sidebar-card-header">
        <span className="sidebar-card-title">Current weather</span>
        <span className="sidebar-card-badge">Wuppertal</span>
      </div>

      {weatherReport ? (
        <>
          <div className="weather-value-grid">
            <div className="weather-value">
              {renderIcon(faTemperatureHalf)}
              <span>{weatherReport.temperature.toFixed(1)} &deg;C</span>
            </div>
            <div className="weather-value">
              {renderIcon(faDroplet)}
              <span>{weatherReport.humidity.toFixed(0)} %</span>
            </div>
            <div className="weather-value">
              {renderIcon(faGaugeHigh)}
              <span>{weatherReport.pressure != null ? `${weatherReport.pressure.toFixed(0)} hPa` : "-"}</span>
            </div>
          </div>

          <div className="sidebar-meta-row">
            <span className="sidebar-meta-label">Source</span>
            <span className="sidebar-meta-value">Open-Meteo API</span>
          </div>

          {weatherTime && (
            <div className="sidebar-meta-row">
              <span className="sidebar-meta-label">Updated</span>
              <span className="sidebar-meta-value">{weatherTime}</span>
            </div>
          )}
        </>
      ) : (
        <div className="sidebar-placeholder-text">No current weather data available.</div>
      )}
    </div>
  );
}
