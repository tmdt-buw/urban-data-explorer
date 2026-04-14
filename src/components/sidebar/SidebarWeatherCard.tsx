import type { SensorReading } from "../../types/sensor";

type SidebarWeatherCardProps = {
  weatherReport: SensorReading | null;
};

export default function SidebarWeatherCard({
  weatherReport,
}: SidebarWeatherCardProps) {
  const weatherTime =
    weatherReport &&
    new Date(weatherReport.time).toLocaleString("de-DE", { timeZone: "Europe/Berlin" });

  return (
    <div className="sidebar-card">
      <div className="sidebar-card-header">
        <span className="sidebar-card-title">Aktuelles Wetter</span>
        <span className="sidebar-card-badge">Wuppertal</span>
      </div>

      {weatherReport ? (
        <>
          <div className="sidebar-weather-main">
            <div className="sidebar-weather-temp">{weatherReport.temperature.toFixed(1)}°C</div>
            <div className="sidebar-weather-meta">
              <div>
                <span className="sidebar-meta-label">Luftfeuchte</span>
                <span className="sidebar-meta-value">{weatherReport.humidity.toFixed(0)} %</span>
              </div>
            </div>
          </div>

          <div className="sidebar-meta-row">
            <span className="sidebar-meta-label">Quelle</span>
            <span className="sidebar-meta-value">Open-Meteo API</span>
          </div>

          {weatherTime && (
            <div className="sidebar-meta-row">
              <span className="sidebar-meta-label">Stand</span>
              <span className="sidebar-meta-value">{weatherTime}</span>
            </div>
          )}
        </>
      ) : (
        <div className="sidebar-placeholder-text">Keine aktuellen Wetterdaten verfügbar.</div>
      )}
    </div>
  );
}