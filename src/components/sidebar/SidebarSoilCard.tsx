import type { SensorReading } from "../../types/sensor";
import { computeSoilAverages } from "./sidebarUtils";

type SidebarSoilCardProps = {
  selectedDistrict: string | null;
  chartData: SensorReading[];
};

export default function SidebarSoilCard({
  selectedDistrict,
  chartData,
}: SidebarSoilCardProps) {
  const soilAverages =
    selectedDistrict && chartData.length > 0 ? computeSoilAverages(chartData) : null;

  return (
    <div className="sidebar-card">
      <div className="sidebar-card-header">
        <span className="sidebar-card-title">Aktuelle Bodenparameter</span>
        <span className="sidebar-card-badge">{selectedDistrict ?? "Bezirk wählen"}</span>
      </div>

      {!selectedDistrict ? (
        <div className="sidebar-placeholder-text">Bitte einen Bezirk auf der Karte auswählen.</div>
      ) : !soilAverages ? (
        <div className="sidebar-placeholder-text">
          Für diesen Bezirk liegen noch keine Bodenmessungen vor.
        </div>
      ) : (
        <div className="metric-list">
          <div className="metric-row">
            <div className="metric-row-left">
              <div className="metric-icon" style={{ background: "#f97316" }}>
                🌡
              </div>
              <div className="metric-text">
                <span className="metric-label">Bodentemperatur</span>
                <span className="metric-value">
                  {soilAverages.temperature != null ? soilAverages.temperature.toFixed(1) : "–"}
                  <span className="metric-unit">°C</span>
                </span>
              </div>
            </div>
          </div>

          <div className="metric-row">
            <div className="metric-row-left">
              <div className="metric-icon" style={{ background: "#0ea5e9" }}>
                💧
              </div>
              <div className="metric-text">
                <span className="metric-label">Bodenfeuchte</span>
                <span className="metric-value">
                  {soilAverages.humidity != null ? soilAverages.humidity.toFixed(1) : "–"}
                  <span className="metric-unit">%</span>
                </span>
              </div>
            </div>
          </div>

          <div className="metric-row">
            <div className="metric-row-left">
              <div className="metric-icon" style={{ background: "#facc15" }}>
                📏
              </div>
              <div className="metric-text">
                <span className="metric-label">Boden-Wassersäule</span>
                <span className="metric-value">
                  {soilAverages.waterColumn != null ? soilAverages.waterColumn.toFixed(1) : "–"}
                  <span className="metric-unit">dm</span>
                </span>
              </div>
            </div>
          </div>

          <div className="metric-row">
            <div className="metric-row-left">
              <div className="metric-icon" style={{ background: "#22c55e" }}>
                🧪
              </div>
              <div className="metric-text">
                <span className="metric-label">Saugspannung</span>
                <span className="metric-value">
                  {soilAverages.tension != null ? soilAverages.tension.toFixed(1) : "–"}
                  <span className="metric-unit">pF</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}