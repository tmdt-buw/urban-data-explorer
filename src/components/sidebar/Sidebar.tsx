import type { SensorReading } from "../../types/sensor";
import SidebarLocalStationsCard from "./SidebarLocalStationsCard";
import SidebarWeatherCard from "./SidebarWeatherCard";
import SidebarLastMeasurementCard from "./SidebarLastMeasurementCard";
import SidebarLastWeatherStationCard from "./SidebarLastWeatherStationCard";

export type SidebarProps = {
  weatherReport: SensorReading | null;
  lastUpdated: Date | null;

  onGenerateLocalWeather: () => void;
  onRemoveSimulatedWeather: () => void;

  localLoading: boolean;
  hasSimulatedWeatherStations: boolean;
  localError: string | null;
  localLastGenerated: Date | null;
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
}: SidebarProps) {
  return (
    <aside className="app-sidebar">
      <SidebarWeatherCard weatherReport={weatherReport} />

      <SidebarLocalStationsCard
        onGenerateLocalWeather={onGenerateLocalWeather}
        onRemoveSimulatedWeather={onRemoveSimulatedWeather}
        localLoading={localLoading}
        hasSimulatedWeatherStations={hasSimulatedWeatherStations}
        localError={localError}
      />

      <SidebarLastMeasurementCard lastUpdated={lastUpdated} />

      <SidebarLastWeatherStationCard lastUpdated={localLastGenerated} />

      <div className="sidebar-spacer" />
    </aside>
  );
}
