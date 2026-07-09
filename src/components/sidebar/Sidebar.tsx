import type { SensorReading } from "../../types/sensor";
import SidebarLocalStationsCard from "./SidebarLocalStationsCard";
import SidebarWeatherCard from "./SidebarWeatherCard";
import SidebarLastMeasurementCard from "./SidebarLastMeasurementCard";
import SidebarLastWeatherStationCard from "./SidebarLastWeatherStationCard";
import SidebarLastBicycleSensorCard from "./SidebarLastBicycleSensorCard";
import { LanguageSelect } from "../../i18n";

export type SidebarProps = {
  weatherReport: SensorReading | null;
  lastUpdated: Date | null;

  onGenerateLocalWeather: () => void;
  onRemoveSimulatedWeather: () => void;

  localLoading: boolean;
  hasSimulatedWeatherStations: boolean;
  localError: string | null;
  localLastGenerated: Date | null;
  bicycleLastUpdated: Date | null;
};

export default function Sidebar({
  weatherReport,
  lastUpdated,
  onGenerateLocalWeather,
  onRemoveSimulatedWeather,
  localLoading,
  hasSimulatedWeatherStations,
  localError,
  localLastGenerated,
  bicycleLastUpdated,
}: SidebarProps) {
  return (
    <aside className="app-sidebar">
      <div className="sidebar-card sidebar-header-card">
        <div className="sidebar-header-main">
          <div className="sidebar-header-title">
            <span className="sidebar-app-name">Environmental Monitoring</span>
          </div>
        </div>
        <LanguageSelect className="language-select--standalone" />
      </div>

      <SidebarWeatherCard weatherReport={weatherReport} />

      <SidebarLocalStationsCard
        onGenerateLocalWeather={onGenerateLocalWeather}
        onRemoveSimulatedWeather={onRemoveSimulatedWeather}
        localLoading={localLoading}
        hasSimulatedWeatherStations={hasSimulatedWeatherStations}
        localError={localError}
      />

      <div className="sidebar-spacer" />

      <SidebarLastMeasurementCard lastUpdated={lastUpdated} />

      <SidebarLastWeatherStationCard lastUpdated={localLastGenerated} />

      <SidebarLastBicycleSensorCard lastUpdated={bicycleLastUpdated} />
    </aside>
  );
}
