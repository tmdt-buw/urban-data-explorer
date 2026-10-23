import { useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { icon as renderIcon } from "@fortawesome/fontawesome-svg-core";
import { faBicycle, faCloudSun, faSeedling } from "@fortawesome/free-solid-svg-icons";
import { useI18n } from "../../i18n";
import { getMetricColor, getVisualizationConfig, type VisualizationMetric } from "./visualization";

type LegendProps = {
  visualizationMetric: VisualizationMetric;
};

export default function Legend({ visualizationMetric }: LegendProps) {
  const map = useMap();
  const { t } = useI18n();
  const contentId = useId();
  const [collapsed, setCollapsed] = useState(() => map.getSize().x < 600);
  const container = useMemo(() => L.DomUtil.create("div", "info legend"), []);
  const selected = getVisualizationConfig(visualizationMetric);
  const isWeather = selected.dataset === "weatherStations";
  const isMovement = selected.dataset === "bicycleSensors";
  const markerIcon = isWeather ? faCloudSun : isMovement ? faBicycle : faSeedling;
  const markerColor = isWeather ? selected.color : isMovement ? "#ef4444" : "#16a34a";
  const markerLabel = isWeather ? "Weather station" : isMovement ? "Bicycle counter" : "Soil sensor";
  const metricLabel = isMovement ? "Bicycle count" : selected.label;
  const unit = isMovement ? t("bikes") : selected.unit.replace("&deg;", "°");

  useEffect(() => {
    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);
    L.DomEvent.on(container, "keydown", L.DomEvent.stopPropagation);
    const control = new L.Control({ position: "topright" });
    control.onAdd = () => container;
    control.addTo(map);
    const onResize = () => {
      if (map.getSize().x < 600) setCollapsed(true);
    };
    const onPopupOpen = () => setCollapsed(true);
    map.on("resize", onResize);
    map.on("popupopen", onPopupOpen);
    return () => {
      map.off("resize", onResize);
      map.off("popupopen", onPopupOpen);
      L.DomEvent.off(container, "keydown", L.DomEvent.stopPropagation);
      control.remove();
    };
  }, [container, map]);

  return createPortal(
    <section className={`map-legend${collapsed ? " map-legend--collapsed" : ""}`} aria-label={t("Legend")}>
      <button
        type="button"
        className="legend-toggle"
        aria-expanded={!collapsed}
        aria-controls={contentId}
        aria-label={t(collapsed ? "Expand legend" : "Collapse legend")}
        onClick={() => setCollapsed((value) => !value)}
      >
        <svg className="legend-symbol" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <path d="m10 3 7 4-7 4-7-4 7-4Z M3 10l7 4 7-4 M3 13l7 4 7-4" />
        </svg>
        <span>{t("Legend")}</span>
        <svg className="legend-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d={collapsed ? "m4 6 4 4 4-4" : "m4 10 4-4 4 4"} />
        </svg>
      </button>
      <div id={contentId} className="legend-content" hidden={collapsed}>
        <div className="legend-metric">
          <span className="legend-metric-name">{t(metricLabel)}</span>
          <span className="legend-unit">{unit}</span>
        </div>
        <div className="legend-ramp" aria-hidden="true">
          {selected.colors.map((color) => <span key={color} style={{ backgroundColor: color }} />)}
        </div>
        <ul className="legend-ranges" aria-label={t("Color scale")}>
          {selected.colors.map((color, index) => {
            // Match the map's actual thresholds, including values below the first grade.
            const upper = selected.grades[index + 1];
            const label = index === 0 ? `≤ ${upper}` : upper == null
              ? `> ${selected.grades[index]}` : `> ${selected.grades[index]} – ${upper}`;
            return <li key={color}>
              <span className="legend-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
              <span translate="no">{label}</span>
            </li>;
          })}
        </ul>
        <div className="legend-map-key">
          <div className="legend-key-row">
            <span className="legend-station-symbol" style={{ backgroundColor: markerColor }} aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: renderIcon(markerIcon).html.join("") }} />
            <span>{t(markerLabel)}</span>
          </div>
          <div className="legend-key-row">
            <span className="legend-area-symbol" style={{ backgroundColor: selected.colors[2] }} aria-hidden="true" />
            <span>{t("District")}</span>
          </div>
          <div className="legend-key-row legend-key-row--missing">
            <span className="legend-swatch" style={{ backgroundColor: getMetricColor(visualizationMetric, null) }} aria-hidden="true" />
            <span>{t("No data")}</span>
          </div>
        </div>
        {['weatherStations','soilSensors','bicycleSensors'].includes(selected.dataset)&&<div className="legend-source-status">
          <div><span style={{background:'#94a3b8'}}/>{t('No recent measurements')} ◷</div>
          <div><span style={{background:'#d97706'}}/>{t('Source unreachable')} !</div>
          <div><span style={{background:'#b91c1c'}}/>{t('Data cannot be interpreted')} !</div>
        </div>}
        <p className="legend-help">{t("Click a station or district for details.")}</p>
      </div>
    </section>,
    container
  );
}
