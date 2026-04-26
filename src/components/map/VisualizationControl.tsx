import { useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useMap } from "react-leaflet";
import L from "leaflet";

import {
  VISUALIZATION_CONFIGS,
  type VisualizationMetric,
} from "./visualization";

type VisualizationControlProps = {
  value: VisualizationMetric;
  onChange: (value: VisualizationMetric) => void;
};

function VisualizationSelect({ value, onChange }: VisualizationControlProps) {
  return (
    <div className="visualization-control">
      <label htmlFor="district-visualization">Color by</label>
      <select
        id="district-visualization"
        value={value}
        onChange={(event) => onChange(event.target.value as VisualizationMetric)}
      >
        {VISUALIZATION_CONFIGS.map((config) => (
          <option key={config.key} value={config.key}>
            {config.label}
          </option>
        ))}
      </select>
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
