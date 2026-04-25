//sidebar.tsx
import type { SensorReading } from "../../types/sensor";
import DistrictChart from "../../DistrictChart";

import SidebarLocalStationsCard from "./SidebarLocalStationsCard";
import SidebarWeatherCard from "./SidebarWeatherCard";
import SidebarLastMeasurementCard from "./SidebarLastMeasurementCard";
import SidebarSoilCard from "./SidebarSoilCard";

export type SidebarProps = {
  selectedDistrict: string | null;
  chartData: SensorReading[];
  weatherReport: SensorReading | null;
  lastUpdated: Date | null;

  showLocalWeatherStations: boolean;
  onToggleLocalWeatherStations: () => void;

  onGenerateLocalWeather: () => void;
  onLoadCatalogWeatherStation: () => void;

  localLoading: boolean;
  localError: string | null;
  localLastGenerated: Date | null;
  localCount: number;
};

export default function Sidebar({
  selectedDistrict,
  chartData,
  weatherReport,
  lastUpdated,
  showLocalWeatherStations,
  onToggleLocalWeatherStations,
  onGenerateLocalWeather,
  onLoadCatalogWeatherStation,
  localLoading,
  localError,
  localLastGenerated,
  localCount,
}: SidebarProps) {
  return (
    <aside className="app-sidebar">
      <div className="sidebar-card sidebar-header-card">
        <div className="sidebar-header-title">
          <span className="sidebar-app-name">Gesundes Tal</span>
          <span className="sidebar-app-subtitle">Boden- &amp; Wettermonitoring Wuppertal</span>
        </div>
      </div>

      <SidebarLocalStationsCard
        showLocalWeatherStations={showLocalWeatherStations}
        onToggleLocalWeatherStations={onToggleLocalWeatherStations}
        onGenerateLocalWeather={onGenerateLocalWeather}
        onLoadCatalogWeatherStation={onLoadCatalogWeatherStation}
        localLoading={localLoading}
        localError={localError}
        localLastGenerated={localLastGenerated}
        localCount={localCount}
      />

      <SidebarWeatherCard weatherReport={weatherReport} />

      <SidebarLastMeasurementCard lastUpdated={lastUpdated} />

      <SidebarSoilCard
        selectedDistrict={selectedDistrict}
        chartData={chartData}
      />

      <div className="sidebar-card sidebar-chart-card">
        <DistrictChart selectedDistrict={selectedDistrict} chartData={chartData} />
      </div>

      <div className="sidebar-spacer" />
    </aside>
  );
}