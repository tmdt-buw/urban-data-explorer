import type { SensorReading } from "../../types/sensor";
import SidebarLocalStationsCard from "./SidebarLocalStationsCard";
import SidebarWeatherCard from "./SidebarWeatherCard";
import SidebarLastMeasurementCard from "./SidebarLastMeasurementCard";
import SidebarLastWeatherStationCard from "./SidebarLastWeatherStationCard";
import SidebarLastBicycleSensorCard from "./SidebarLastBicycleSensorCard";
import { LanguageSelect } from "../../i18n";
import { isDataspaceManagerEmbed } from "../../embedMode";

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
  embedded?: boolean;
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
