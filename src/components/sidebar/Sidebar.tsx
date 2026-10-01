import type { SensorReading } from "../../types/sensor";
import SidebarWeatherCard from "./SidebarWeatherCard";
import SidebarLastMeasurementCard from "./SidebarLastMeasurementCard";
import SidebarLastWeatherStationCard from "./SidebarLastWeatherStationCard";
import SidebarLastBicycleSensorCard from "./SidebarLastBicycleSensorCard";
import { LanguageSelect } from "../../i18n";
import { isDataspaceManagerEmbed } from "../../embedMode";

export type SidebarProps = {
  weatherReport: SensorReading | null;
  lastUpdated: Date | null;

  localError: string | null;
  weatherLastMeasured: Date | null;
  bicycleLastUpdated: Date | null;
  embedded?: boolean;
};

export default function Sidebar({
  weatherReport,
  lastUpdated,
  localError,
  weatherLastMeasured,
  bicycleLastUpdated,
  embedded = isDataspaceManagerEmbed(),
}: SidebarProps) {
  return (
    <aside className="app-sidebar">
      {!embedded && (
        <div className="sidebar-card sidebar-header-card">
          <LanguageSelect className="language-select--standalone" />
        </div>
      )}

      <SidebarWeatherCard weatherReport={weatherReport} />

      {localError && <div className="sidebar-card sidebar-alert" role="status">
        <strong>Unavailable weather sources:</strong> <span translate="no">{localError}</span>
      </div>}

      <div className="sidebar-spacer" />

      <SidebarLastMeasurementCard lastUpdated={lastUpdated} />

      <SidebarLastWeatherStationCard lastUpdated={weatherLastMeasured} />

      <SidebarLastBicycleSensorCard lastUpdated={bicycleLastUpdated} />
    </aside>
  );
}
