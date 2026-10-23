import { useLayoutEffect, useRef } from "react";
import { GeoJSON } from "react-leaflet";
import type { Feature, Geometry } from "geojson";
import L from "leaflet";

import type { BezirkProps } from "../../types/geo";
import { normalizeName } from "../../services/sensors/sensorGeo";
import type { DistrictDataSources, DistrictPresentation } from "./districtData";
import {
  getMetricColor,
  getVisualizationDataset,
  type VisualizationMetric,
} from "./visualization";

type DistrictLayerProps = Pick<DistrictDataSources, "geoData"> & {
  prepared: Map<string, DistrictPresentation>;
  visualizationMetric: VisualizationMetric;
};
type DistrictPath = L.Path & { feature: Feature<Geometry, BezirkProps> };

const DISTRICT_STYLE: L.PathOptions = {
  fillColor: "#bdbabaff",
  weight: 1,
  opacity: 1,
  color: "white",
  dashArray: "3",
  fillOpacity: 0.7,
};

export default function DistrictLayer({
  geoData,
  prepared,
  visualizationMetric,
}: DistrictLayerProps) {
  const layerRef = useRef<L.GeoJSON>(null);
  const geometryRef = useRef(geoData);
  useLayoutEffect(() => {
    const districts = layerRef.current;
    if (!districts) return;

    // GeoJSON data is immutable in React Leaflet; replace geometry only when it changes.
    // https://react-leaflet.js.org/docs/api-components/#geojson
    if (geometryRef.current !== geoData) {
      districts.clearLayers();
      districts.addData(geoData);
      geometryRef.current = geoData;
    }

    const dataset = getVisualizationDataset(visualizationMetric);
    districts.eachLayer((layer) => {
      if (!(layer instanceof L.Path)) return;
      const name = (layer as DistrictPath).feature.properties.NAME;
      const presentation = prepared.get(normalizeName(name));
      layer.setStyle({
        ...DISTRICT_STYLE,
        fillColor: getMetricColor(visualizationMetric, presentation?.values.get(visualizationMetric)),
      });

      // Update existing tooltips in place, including one that is currently open.
      // https://leafletjs.com/reference.html#layer-settooltipcontent
      const html = presentation?.tooltips[dataset] ?? "";
      const tooltip = layer.getTooltip();
      if (tooltip) {
        if (tooltip.getContent() !== html) layer.setTooltipContent(html);
      } else {
        layer.bindTooltip(html, { sticky: true, className: "district-hover-tooltip" });
      }
      const popup = layer.getPopup();
      if (popup) {
        if (popup.getContent() !== html) layer.setPopupContent(html);
      } else {
        // A click keeps long district details open so they can be scrolled on touch screens.
        layer.bindPopup(html, { className: "district-popup", maxWidth: 480,
          autoPanPaddingTopLeft: [12, 80], autoPanPaddingBottomRight: [12, 12] });
        layer.on("popupopen", () => layer.closeTooltip());
      }
    });
  }, [geoData, prepared, visualizationMetric]);

  return <GeoJSON ref={layerRef} data={geoData} style={DISTRICT_STYLE} />;
}
