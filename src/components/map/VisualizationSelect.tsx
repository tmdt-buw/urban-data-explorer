import { useI18n } from "../../i18n";
import {
  VISUALIZATION_DATASETS,
  getMetricsForDataset,
  getVisualizationDataset,
  type VisualizationDataset,
  type VisualizationMetric,
} from "./visualization";

type VisualizationSelectProps = {
  value: VisualizationMetric;
  onChange: (value: VisualizationMetric) => void;
};

export function VisualizationSelect({ value, onChange }: VisualizationSelectProps) {
  const { t } = useI18n();
  const selectedDataset = getVisualizationDataset(value);
  const availableMetrics = getMetricsForDataset(selectedDataset);

  function handleDatasetChange(dataset: VisualizationDataset) {
    const [firstMetric] = getMetricsForDataset(dataset);
    if (firstMetric) {
      onChange(firstMetric.key);
    }
  }

  return (
    <div className="visualization-control">
      <div className="visualization-field">
        <label htmlFor="district-visualization-type">{t("Type")}</label>
        <select
          id="district-visualization-type"
          value={selectedDataset}
          onChange={(event) =>
            handleDatasetChange(event.target.value as VisualizationDataset)
          }
        >
          {VISUALIZATION_DATASETS.map((dataset) => (
            <option key={dataset.key} value={dataset.key}>
              {t(dataset.label)}
            </option>
          ))}
        </select>
      </div>

      {selectedDataset !== "bicycleSensors" && (
        <div className="visualization-field">
          <label htmlFor="district-visualization-metric">{t("Value")}</label>
          <select
            id="district-visualization-metric"
            value={value}
            onChange={(event) => onChange(event.target.value as VisualizationMetric)}
          >
            {availableMetrics.map((config) => (
              <option key={config.key} value={config.key}>
                {t(config.label)}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
