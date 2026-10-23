import CatalogSources from './CatalogSources';
import {catalogFilesForStationKind} from '../../services/catalogSources/catalogDatasets';
import type {SourceFile} from '../../services/catalogSources/types';
import { VisualizationSelect } from "../map/VisualizationSelect";
import type { useWeatherTimeline } from "../../services/weatherStations/useWeatherTimeline";
import { getVisualizationDataset, getVisualizationStationKind, type VisualizationMetric } from "../map/visualization";
import SidebarWeatherSettings from "./SidebarWeatherSettings";
import type { SensorReading } from "../../types/sensor";
import SidebarWeatherCard from "./SidebarWeatherCard";
import { useI18n } from "../../i18n";

export type SidebarProps = {
  open?: boolean;
  weatherReport: SensorReading | null;
  lastUpdated?: Date | null;

  localError: string | null;
  weatherLastMeasured?: Date | null;
  bicycleLastUpdated?: Date | null;
  sourceFiles?: SourceFile[];
  embedded?: boolean;
  weather?: ReturnType<typeof useWeatherTimeline>;
  visualizationMetric: VisualizationMetric;
  onVisualizationChange: (metric: VisualizationMetric) => void;
};

export default function Sidebar({
  open = true,
  weatherReport,
  localError,
  sourceFiles = [],
  weather,
  visualizationMetric,
  onVisualizationChange,
}: SidebarProps) {
  const { t } = useI18n();
  return (
    <aside id="environmental-sidebar" className="app-sidebar" hidden={!open} aria-label={t("Map settings")}>
      <header className="sidebar-heading">
        <h1>{t("Map settings")}</h1>
      </header>

      <section className="sidebar-map-view" aria-label={t("Map view")}>
        <h2 className="sidebar-card-title">{t("Map view")}</h2>
        <VisualizationSelect value={visualizationMetric} onChange={onVisualizationChange} />
      </section>

      <div className="sidebar-content">
        {getVisualizationDataset(visualizationMetric) === "weatherStations" && <SidebarWeatherCard weatherReport={weatherReport} />}
        {weather && <SidebarWeatherSettings controller={weather} metric={visualizationMetric} />}

        <CatalogSources files={catalogFilesForStationKind(sourceFiles, getVisualizationStationKind(visualizationMetric))} error={localError}/>

      </div>
    </aside>
  );
}
