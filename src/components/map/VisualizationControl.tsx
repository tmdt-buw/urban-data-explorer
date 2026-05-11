import { useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useMap } from "react-leaflet";
import L from "leaflet";

import {
  VISUALIZATION_DATASETS,
  getMetricsForDataset,
  getVisualizationDataset,
  type VisualizationDataset,
  type VisualizationMetric,
} from "./visualization";

type VisualizationControlProps = {
  value: VisualizationMetric;
  onChange: (value: VisualizationMetric) => void;
};

function VisualizationSelect({ value, onChange }: VisualizationControlProps) {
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
        <label htmlFor="district-visualization-sensor-type">Sensor type</label>
        <select
          id="district-visualization-sensor-type"
          value={selectedDataset}
          onChange={(event) =>
            handleDatasetChange(event.target.value as VisualizationDataset)
          }
        >
          {VISUALIZATION_DATASETS.map((dataset) => (
            <option key={dataset.key} value={dataset.key}>
              {dataset.label}
            </option>
          ))}
        </select>
      </div>

      <div className="visualization-field">
        <label htmlFor="district-visualization-metric">Value</label>
        <select
          id="district-visualization-metric"
          value={value}
          onChange={(event) => onChange(event.target.value as VisualizationMetric)}
        >
          {availableMetrics.map((config) => (
            <option key={config.key} value={config.key}>
              {config.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export default function VisualizationControl({
  value,
  onChange,
}: VisualizationControlProps) {
  const map = useMap();

  useEffect(() => {
    const container = L.DomUtil.create("div", "leaflet-control visualization-control-wrapper");
    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);

    let root: Root | null = null;
    const control = new L.Control({ position: "bottomleft" });

    control.onAdd = () => {
      root = createRoot(container);
      root.render(<VisualizationSelect value={value} onChange={onChange} />);
      return container;
    };

    control.addTo(map);

    return () => {
      control.remove();
      root?.unmount();
    };
  }, [map, onChange, value]);

  return null;
}
