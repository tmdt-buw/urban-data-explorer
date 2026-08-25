import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { useMap } from "react-leaflet";
import L from "leaflet";

import type { VisualizationMetric } from "./visualization";
import { VisualizationSelect } from "./VisualizationSelect";

type VisualizationControlProps = {
  value: VisualizationMetric;
  onChange: (value: VisualizationMetric) => void;
};

export default function VisualizationControl({
  value,
  onChange,
}: VisualizationControlProps) {
  const map = useMap();
  const container = useMemo(
    () => L.DomUtil.create("div", "leaflet-control visualization-control-wrapper"),
    []
  );

  useEffect(() => {
    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);

    const control = new L.Control({ position: "bottomleft" });
    control.onAdd = () => container;

    control.addTo(map);

    return () => {
      control.remove();
    };
  }, [container, map]);

  return createPortal(
    <VisualizationSelect value={value} onChange={onChange} />,
    container
  );
}
