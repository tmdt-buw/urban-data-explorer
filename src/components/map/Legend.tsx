import { useMap } from "react-leaflet";
import L from "leaflet";
import { useEffect } from "react";
import { icon as renderFontAwesomeIcon } from "@fortawesome/fontawesome-svg-core";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faBicycle,
  faCloudSun,
  faDroplet,
  faFlask,
  faGaugeHigh,
  faRulerVertical,
  faSeedling,
  faTemperatureHalf,
} from "@fortawesome/free-solid-svg-icons";

import {
  getVisualizationConfig,
  legendRows,
  type VisualizationMetric,
} from "./visualization";

type LegendProps = {
  visualizationMetric: VisualizationMetric;
};

export default function Legend({ visualizationMetric }: LegendProps) {
  const map = useMap();

  useEffect(() => {
    let onResize: (() => void) | undefined;
    const legend = new L.Control({ position: "topright" });

    (legend as L.Control).onAdd = () => {
      const div = L.DomUtil.create("div", "info legend");
      L.DomEvent.disableClickPropagation(div);
      L.DomEvent.disableScrollPropagation(div);

      const iconHtml = (definition: IconDefinition) =>
        renderFontAwesomeIcon(definition).html.join("");

      const selected = getVisualizationConfig(visualizationMetric);
      const selectedRows = legendRows(visualizationMetric)
        .map(
          (row) => `
            <div class="legend-item">
              <i style="background:${row.color}"></i>
              <span>${row.label}</span>
            </div>`
        )
        .join("");

      div.innerHTML = `
        <div class="legend-header">
          <span class="legend-header-title">Legend</span>
          <button type="button" class="legend-toggle" aria-label="Toggle legend">-</button>
        </div>
        <div class="legend-content">
          <div class="legend-section-title">Sensors</div>
          <div class="legend-item">
            <span class="legend-marker legend-plant">${iconHtml(faSeedling)}</span>
            <span>Plant / soil sensor</span>
          </div>
          <div class="legend-item">
            <span class="legend-marker legend-weather">${iconHtml(faCloudSun)}</span>
            <span>Weather / temperature sensor</span>
          </div>
          <div class="legend-item">
            <span class="legend-marker legend-bicycle">${iconHtml(faBicycle)}</span>
            <span>Movement sensor</span>
          </div>

          <div class="legend-section-title">Soil measurements</div>
          <div class="legend-item">
            <span class="legend-measure-icon">${iconHtml(faTemperatureHalf)}</span>
            <span>Soil temperature (&deg;C)</span>
          </div>
          <div class="legend-item">
            <span class="legend-measure-icon">${iconHtml(faDroplet)}</span>
            <span>Soil moisture (%)</span>
          </div>
          <div class="legend-item">
            <span class="legend-measure-icon">${iconHtml(faRulerVertical)}</span>
            <span>Soil water column (dm)</span>
          </div>
          <div class="legend-item">
            <span class="legend-measure-icon">${iconHtml(faFlask)}</span>
            <span>Soil suction (pF)</span>
          </div>

          <div class="legend-section-title">Weather measurements</div>
          <div class="legend-item">
            <span class="legend-measure-icon">${iconHtml(faTemperatureHalf)}</span>
            <span>Air temperature (&deg;C)</span>
          </div>
          <div class="legend-item">
            <span class="legend-measure-icon">${iconHtml(faDroplet)}</span>
            <span>Humidity (%)</span>
          </div>
          <div class="legend-item">
            <span class="legend-measure-icon">${iconHtml(faGaugeHigh)}</span>
            <span>Sea-level pressure (hPa)</span>
          </div>

          <div class="legend-section-title">Movement measurements</div>
          <div class="legend-item">
            <span class="legend-measure-icon">${iconHtml(faBicycle)}</span>
            <span>Bicycle count</span>
          </div>
          <div class="legend-item">
            <span class="legend-measure-icon">${iconHtml(faGaugeHigh)}</span>
            <span>Average speed (km/h)</span>
          </div>

          <div class="legend-section-title">${
            visualizationMetric === "bicycleCount"
              ? "Movement count (bikes)"
              : `${selected.label} (${selected.unit})`
          }</div>
          ${selectedRows}
        </div>
      `;

      const toggleBtn = div.querySelector(
        ".legend-toggle"
      ) as HTMLButtonElement | null;
      const content = div.querySelector(
        ".legend-content"
      ) as HTMLElement | null;

      if (toggleBtn && content) {
        let collapsed = map.getSize().x < 600;
        content.style.display = collapsed ? "none" : "block";
        toggleBtn.textContent = collapsed ? "+" : "-";
        onResize = () => {
          if (map.getSize().x < 600) {
            collapsed = true;
            content.style.display = "none";
            toggleBtn.textContent = "+";
          }
        };
        map.on("resize", onResize);
        toggleBtn.addEventListener("click", () => {
          collapsed = !collapsed;
          content.style.display = collapsed ? "none" : "block";
          toggleBtn.textContent = collapsed ? "+" : "-";
        });
      }

      return div;
    };

    legend.addTo(map);
    return () => {
      if (onResize) map.off("resize", onResize);
      legend.remove();
    };
  }, [map, visualizationMetric]);

  return null;
}
