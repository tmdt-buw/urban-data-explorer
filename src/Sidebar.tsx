// src/Sidebar.tsx
import type { SensorReading } from "./solidApi";
import DistrictChart from "./DistrictChart";

type SidebarProps = {
  selectedDistrict: string | null;
  chartData: SensorReading[];
  weatherReport: SensorReading | null;
  lastUpdated: Date | null;
};

// Hilfsfunktion: erstes sinnvolles Element aus Tiefen-Array
function firstNonZero(values: number[]): number | null {
  const v = values.find((x) => typeof x === "number" && x !== 0);
  return typeof v === "number" ? v : null;
}

// Durchschnittswerte für alle Bodenparameter aus chartData berechnen
function computeSoilAverages(chartData: SensorReading[]) {
  if (!chartData.length) return null;

  const MAX_POINTS = 300;
  const slice = chartData.slice(-MAX_POINTS);

  let sumTemp = 0,
    countTemp = 0;
  let sumHum = 0,
    countHum = 0;
  let sumWater = 0,
    countWater = 0;
  let sumTension = 0,
    countTension = 0;

  for (const r of slice) {
    // Temperatur: erst Aggregat-Feld, sonst erste nicht-0-Tiefe
    const tVal =
      (r.temperature && r.temperature !== 0 ? r.temperature : null) ??
      firstNonZero(r.temperaturesByDepth);
    if (tVal != null && tVal !== 0) {
      sumTemp += tVal;
      countTemp++;
    }

    // Bodenfeuchte
    const hVal =
      (r.humidity && r.humidity !== 0 ? r.humidity : null) ??
      firstNonZero(r.moistureByDepth);
    if (hVal != null && hVal !== 0) {
      sumHum += hVal;
      countHum++;
    }

    // Boden-Wassersäule
    const wVal = firstNonZero(r.waterColumnByDepth);
    if (wVal != null && wVal !== 0) {
      sumWater += wVal;
      countWater++;
    }

    // Saugspannung
    const pVal = firstNonZero(r.tensionByDepth);
    if (pVal != null && pVal !== 0) {
      sumTension += pVal;
      countTension++;
    }
  }

  if (!countTemp && !countHum && !countWater && !countTension) {
    return null;
  }

  return {
    temperature: countTemp ? sumTemp / countTemp : null,
    humidity: countHum ? sumHum / countHum : null,
    waterColumn: countWater ? sumWater / countWater : null,
    tension: countTension ? sumTension / countTension : null,
  };
}

export default function Sidebar({
  selectedDistrict,
  chartData,
  weatherReport,
  lastUpdated,
}: SidebarProps) {
  const weatherTime =
    weatherReport &&
    new Date(weatherReport.time).toLocaleString("de-DE", {
      timeZone: "Europe/Berlin",
    });

  const lastUpdatedTime =
    lastUpdated &&
    lastUpdated.toLocaleString("de-DE", {
      timeZone: "Europe/Berlin",
    });

  const soilAverages =
    selectedDistrict && chartData.length > 0
      ? computeSoilAverages(chartData)
      : null;

  return (
    <aside className="app-sidebar">
      {/* Titel */}
      <div className="sidebar-card sidebar-header-card">
        <div className="sidebar-header-title">
          <span className="sidebar-app-name">Gesundes Tal</span>
          <span className="sidebar-app-subtitle">
            Boden- &amp; Wettermonitoring Wuppertal
          </span>
        </div>
      </div>

      {/* Aktuelles Wetter */}
      <div className="sidebar-card">
        <div className="sidebar-card-header">
          <span className="sidebar-card-title">Aktuelles Wetter</span>
          <span className="sidebar-card-badge">Wuppertal</span>
        </div>
        {weatherReport ? (
          <>
            <div className="sidebar-weather-main">
              <div className="sidebar-weather-temp">
                {weatherReport.temperature.toFixed(1)}°C
              </div>
              <div className="sidebar-weather-meta">
                <div>
                  <span className="sidebar-meta-label">Luftfeuchte</span>
                  <span className="sidebar-meta-value">
                    {weatherReport.humidity.toFixed(0)} %
                  </span>
                </div>
              </div>
            </div>
            <div className="sidebar-meta-row">
              <span className="sidebar-meta-label">Quelle</span>
              <span className="sidebar-meta-value">Weatherstack API</span>
            </div>
            {weatherTime && (
              <div className="sidebar-meta-row">
                <span className="sidebar-meta-label">Stand</span>
                <span className="sidebar-meta-value">{weatherTime}</span>
              </div>
            )}
          </>
        ) : (
          <div className="sidebar-placeholder-text">
            Keine aktuellen Wetterdaten verfügbar.
          </div>
        )}
      </div>

      {/* Letzte Messung aus den Bodensensoren */}
      <div className="sidebar-card">
        <div className="sidebar-card-header">
          <span className="sidebar-card-title">Letzte Bodensensormessung</span>
        </div>
        {lastUpdatedTime ? (
          <div className="sidebar-meta-row">
            <span className="sidebar-meta-label">Stand</span>
            <span className="sidebar-meta-value">{lastUpdatedTime}</span>
          </div>
        ) : (
          <div className="sidebar-placeholder-text">
            Noch keine Messdaten geladen.
          </div>
        )}
      </div>

      {/* Aktuelle Bodenparameter (Durchschnitt im gewählten Bezirk) */}
      <div className="sidebar-card">
        <div className="sidebar-card-header">
          <span className="sidebar-card-title">Aktuelle Bodenparameter</span>
          <span className="sidebar-card-badge">
            {selectedDistrict ?? "Bezirk wählen"}
          </span>
        </div>

        {!selectedDistrict ? (
          <div className="sidebar-placeholder-text">
            Bitte einen Bezirk auf der Karte auswählen.
          </div>
        ) : !soilAverages ? (
          <div className="sidebar-placeholder-text">
            Für diesen Bezirk liegen noch keine Bodenmessungen vor.
          </div>
        ) : (
          <div className="metric-list">
            {/* Temperatur */}
            <div className="metric-row">
              <div className="metric-row-left">
                <div
                  className="metric-icon"
                  style={{ background: "#f97316" }} 
                >
                  🌡
                </div>
                <div className="metric-text">
                  <span className="metric-label">Bodentemperatur</span>
                  <span className="metric-value">
                    {soilAverages.temperature != null
                      ? soilAverages.temperature.toFixed(1)
                      : "–"}
                    <span className="metric-unit">°C</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Bodenfeuchte */}
            <div className="metric-row">
              <div className="metric-row-left">
                <div
                  className="metric-icon"
                  style={{ background: "#0ea5e9" }} 
                >
                  💧
                </div>
                <div className="metric-text">
                  <span className="metric-label">Bodenfeuchte</span>
                  <span className="metric-value">
                    {soilAverages.humidity != null
                      ? soilAverages.humidity.toFixed(1)
                      : "–"}
                    <span className="metric-unit">%</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Boden-Wassersäule */}
            <div className="metric-row">
              <div className="metric-row-left">
                <div
                  className="metric-icon"
                  style={{ background: "#facc15" }} 
                >
                  📏
                </div>
                <div className="metric-text">
                  <span className="metric-label">Boden-Wassersäule</span>
                  <span className="metric-value">
                    {soilAverages.waterColumn != null
                      ? soilAverages.waterColumn.toFixed(1)
                      : "–"}
                    <span className="metric-unit">dm</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Saugspannung */}
            <div className="metric-row">
              <div className="metric-row-left">
                <div
                  className="metric-icon"
                  style={{ background: "#22c55e" }} 
                >
                  🧪
                </div>
                <div className="metric-text">
                  <span className="metric-label">Saugspannung</span>
                  <span className="metric-value">
                    {soilAverages.tension != null
                      ? soilAverages.tension.toFixed(1)
                      : "–"}
                    <span className="metric-unit">pF</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Zeitreihe für ausgewählten Bezirk */}
      <div className="sidebar-card sidebar-chart-card">
        <DistrictChart
          selectedDistrict={selectedDistrict}
          chartData={chartData}
        />
      </div>

      <div className="sidebar-spacer" />
    </aside>
  );
}
