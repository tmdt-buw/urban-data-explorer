import { useEffect, useMemo } from "react";
import {
  GeoJSON,
  MapContainer,
  TileLayer,
  WMSTileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { color, orderPointMeasurements, layerOpacity } from "./model";
import { createMeasurementChart, measurementInstant } from "./measurementChart";
import type { Dataset, LayerData, Selection, MapView } from "./model";
import { BASEMAPS } from "./basemaps";
import type { Basemap } from "./basemaps";
const bounds: L.LatLngBoundsExpression = [
  [51.19, 7.04],
  [51.32, 7.31],
];
function FloatingPanes() {
  const map = useMap();
  useEffect(() => {
    // Separate floating panes from the translated tile pane so they can appear above controls.
    const panes = [["explorerTooltipPane", "650"], ["explorerPopupPane", "700"]].map(([name, z]) => {
      const pane = map.getPane(name) ?? map.createPane(name, map.getContainer());
      map.getContainer().append(pane);
      pane.style.zIndex = z;
      return pane;
    });
    const followMap = () => {
      const root = map.getPane("mapPane");
      const position = root ? L.DomUtil.getPosition(root) : L.point(0, 0);
      panes.forEach(pane => L.DomUtil.setPosition(pane, position ?? L.point(0, 0)));
    };
    followMap();
    map.on("move zoom viewreset", followMap);
    return () => { map.off("move zoom viewreset", followMap); panes.forEach(pane => pane.remove()); };
  }, [map]);
  return null;
}
function Reset({ version, initialView }: { version: number; initialView?: MapView }) {
  const map = useMap();
  useEffect(() => {
    if (version === 0 && initialView) {
      const [west, south, east, north] = initialView.bounds;
      map.setView([(south + north) / 2, (west + east) / 2], initialView.zoom, { animate: false });
    } else map.fitBounds(bounds, { animate: false });
  }, [map, version, initialView]);
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}
function FocusOwnData({ data }: {data?: LayerData | null}) {
  const map = useMap();
  useEffect(() => {
    if (!data?.features.length) return;
    const extent = L.geoJSON(data).getBounds();
    if (extent.isValid()) map.fitBounds(extent, {maxZoom: 16, padding: [65, 65], animate: false});
  }, [map, data]);
  return null;
}
function Events({ onClear, onViewChange }: { onClear: () => void; onViewChange: (view: MapView) => void }) {
  const map = useMapEvents({ click: onClear });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const b = map.getBounds();
        onViewChange({bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(n => Number(n.toFixed(5))) as MapView["bounds"], zoom: Number(map.getZoom().toFixed(2))});
      }, 650);
    };
    update(); map.on("moveend", update);
    return () => { clearTimeout(timer); map.off("moveend", update); };
  }, [map, onViewChange]);
  return null;
}
function dateText(raw: string | null, de: boolean) {
  if (!raw) return "";
  const date = new Date(measurementInstant(raw));
  return Number.isNaN(date.getTime())
    ? raw
    : date.toLocaleString(de ? "de-DE" : "en-GB", {
        timeZone: "Europe/Berlin",
      });
}
function popup(
  properties: LayerData["features"][number]["properties"],
  dataset: Dataset,
  data: LayerData,
  de: boolean,
  onInfo: () => void,
  interactive: boolean,
) {
  const el = document.createElement("div");
  el.className = "explorer-feature";
  const add = (tag: string, text: string, cls?: string) => {
    const n = document.createElement(tag);
    n.textContent = text;
    if (cls) n.className = cls;
    el.append(n);
    return n;
  };
  add("strong", properties.name);
  add("small", dataset.label);
  if (data.warnings.includes("refresh-failed"))
    add(
      "small",
      de
        ? "Aktualisierung fehlgeschlagen / letzter geladener Stand"
        : "Refresh failed / last loaded data",
    );
  if (data.statistics) {
    add("small", de ? "Gesamtstadt, keine Stadtteilwerte" : "City total, no district breakdown");
  }
  if (data.metric.key !== "geometry") {
    add(
      "div",
      properties.value === null
        ? de
          ? "Keine Messdaten"
          : "No measurements"
        : properties.value.toLocaleString(de ? "de-DE" : "en-GB", {
            maximumFractionDigits: 2,
          }) +
            " " +
            data.metric.unit,
      "explorer-value",
    );
    add("small", de ? data.metric.de : data.metric.en);
    if (data.period && data.provenance.aggregation !== "latest")
      add(
        "small",
        (de ? "Zeitraum: " : "Period: ") + data.period + " (Europe/Berlin)",
      );
    if (properties.intervalStart && properties.intervalEnd)
      add("small", (de ? "Messintervall: " : "Measurement interval: ") + dateText(properties.intervalStart, de) + " – " + dateText(properties.intervalEnd, de));
    const station = ["weather", "soil", "water", "air", "movement"].includes(dataset.theme);
    if (station) {
      const latest = properties.latestMeasuredAt ?? properties.measuredAt;
      const instant = latest ? measurementInstant(latest) : NaN;
      const available = Number.isFinite(instant);
      const old = available && instant < Date.now() - 48 * 60 * 60 * 1000;
      add("small", de ? "Letzter Messwert" : "Latest measurement", "explorer-reading-label");
      const time = add(available ? "time" : "small", available
        ? dateText(latest, de) : (de ? "Kein Messzeitpunkt bekannt" : "Measurement time unknown"),
        "explorer-reading-time");
      if (available) time.setAttribute("datetime", new Date(instant).toISOString());
      if (old) add("small", de ? "Älter als 48 Stunden" : "Over 48 hours old", "explorer-reading-stale");
    }
    if (properties.measuredAt && (!station ||
      (properties.latestMeasuredAt && measurementInstant(properties.measuredAt) !== measurementInstant(properties.latestMeasuredAt))))
      add(
        "small",
        (de ? "Messung im Zeitraum: " : "Measurement in selected period: ") +
          dateText(properties.measuredAt, de),
      );
    if (data.provenance.aggregation === "daily-total")
      add("small", de ? "Abgeschlossener Tagesniederschlag" : "Completed daily precipitation");
    else if (data.provenance.aggregation === "circular-mean")
      add("small", de ? "Mittlere Windrichtung" : "Mean wind direction");
    else if (data.provenance.aggregation === "sum")
      add(
        "small",
        de ? "Summe der vorhandenen Ereignisse" : "Sum of available events",
      );
    else if (data.provenance.aggregation === "mean")
      add(
        "small",
        de
          ? "Mittelwert der vorhandenen Messungen"
          : "Mean of available observations",
      );

  } else
    for (const [k, v] of Object.entries(properties.attributes ?? {})
      .filter(([k]) => !["NAME", "Name", "name"].includes(k))
      .slice(0, 4))
      add("small", `${k}: ${v}`);
  const historyChart = createMeasurementChart(properties.history, data.metric, de);
  if (historyChart) el.append(historyChart);
  if (interactive) {
    const button = add(
      "button",
      data.statistics ? (de ? "Statistik, Datensatz und Python" : "Statistics, dataset and Python") : (de ? "Datensatz und Python-Programm" : "Dataset and Python program"),
    );
    button.setAttribute("type", "button");
    button.onclick = onInfo;
  }
  return el;
}
export function DataLayer({
  dataset,
  data,
  preview,
  transparency,
  de,
  onInfo,
  pointRenderer,
}: {
  dataset: Dataset;
  data: LayerData;
  preview: boolean;
  transparency?: number;
  de: boolean;
  onInfo: () => void;
  pointRenderer: L.SVG;
}) {
  const map = useMap();
  const ordered = useMemo(() => orderPointMeasurements(data), [data]);
  return (
    <GeoJSON
      data={ordered}
      interactive={!preview}
      style={(feature) => {
        const isPoint =
          feature?.geometry.type === "Point" ||
          feature?.geometry.type === "MultiPoint";
        const fillColor = color(
          feature?.properties.value ?? null,
          data.metric,
          dataset.theme,
          dataset.color,
        );
        // GeoJSON also applies this style to circle markers after pointToLayer.
        // Keep the point style here so polygon transparency cannot override it.
        return {
          color: isPoint ? "#fff" : fillColor,
          fillColor,
          weight: isPoint ? 1.5 : data.metric.key === "geometry" ? 2 : 1,
          ...layerOpacity(feature?.geometry.type, preview, transparency),
          dashArray: preview && !isPoint ? "5 5" : undefined,
        };
      }}
      pointToLayer={(feature, latlng) =>
        L.circleMarker(latlng, {
          pane: "markerPane",
          renderer: pointRenderer,
          radius: dataset.key === "trees" ? 3 : 8,
          color: "#fff",
          weight: 1.5,
          fillColor: color(
            feature.properties.value ?? null,
            data.metric,
            dataset.theme,
            dataset.color,
          ),
          ...layerOpacity("Point", preview, transparency),
          interactive: !preview,
        })
      }
      onEachFeature={(feature, layer) => {
        if (preview) return;
        layer.bindTooltip(
          () => popup(feature.properties, dataset, data, de, onInfo, false),
          {
            pane: "explorerTooltipPane",
            className: "explorer-tooltip",
            direction: "top",
            offset: L.point(0, -10),
            opacity: 1,
            sticky: true,
          },
        );
        // Leaflet centers sticky tooltips vertically; keep their new axes inside the map.
        const keepTooltipVisible = () => {
          if (layer.isPopupOpen()) { layer.closeTooltip(); return; }
          const element = layer.getTooltip()?.getElement();
          if (!element) return;
          const box = element.getBoundingClientRect();
          const viewport = map.getContainer().getBoundingClientRect();
          const dx = Math.max(viewport.left + 8 - box.left, Math.min(0, viewport.right - 8 - box.right));
          const dy = Math.max(viewport.top + 8 - box.top, Math.min(0, viewport.bottom - 8 - box.bottom));
          if (dx || dy) L.DomUtil.setPosition(element, L.DomUtil.getPosition(element).add(L.point(dx, dy)));
        };
        layer.on("tooltipopen mousemove", keepTooltipVisible);
        layer.on("popupopen", () => layer.closeTooltip());
        layer.bindPopup(
          () => {
            const current = layer.getPopup();
            if (current) {
              current.options.maxHeight = Math.max(100, map.getSize().y - 80);
              current.options.maxWidth = Math.min(340, map.getSize().x - 70);
              current.options.minWidth = Math.min(230, current.options.maxWidth);
            }
            return popup(feature.properties, dataset, data, de, onInfo, true);
          },
          { pane: "explorerPopupPane", className: "explorer-popup", maxWidth: 340, minWidth: 230 },
        );
      }}
    />
  );
}
export default function MapLayers({
  focusData,
  initialView,
  layers,
  basemap,
  home,
  de,
  onInfo,
  onClear,
  onViewChange,
}: {
  focusData?: LayerData | null;
  initialView?: MapView;
  layers: {
    selection: Selection;
    dataset: Dataset;
    data: LayerData;
    preview: boolean;
    transparency?: number;
  }[];
  home: number;
  basemap: Basemap;
  de: boolean;
  onInfo: (id: string) => void;
  onClear: () => void;
  onViewChange: (view: MapView) => void;
}) {
  // Points stay above polygons/lines regardless of insertion order. SVG lets
  // pointer events pass through empty space to the underlying canvas layers.
  const pointRenderer = useMemo(() => L.svg({ pane: "markerPane" }), []);
  return (
    <MapContainer
      bounds={bounds}
      zoomSnap={0.25}
      zoomDelta={0.5}
      zoomControl={false}
      preferCanvas
      className="explorer-map"
      aria-label={de ? "Karte Wuppertal" : "Wuppertal map"}
    >
      {basemap === "streets" ? <TileLayer
        key="streets"
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        referrerPolicy="strict-origin-when-cross-origin"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      /> : <WMSTileLayer
        key={basemap}
        url={BASEMAPS[basemap].url}
        layers={BASEMAPS[basemap].layer}
        format="image/jpeg"
        transparent={false}
        version="1.1.1"
        referrerPolicy="strict-origin-when-cross-origin"
        attribution='&copy; <a href="https://www.bezreg-koeln.nrw.de/geobasis-nrw/webdienste/geodatendienste">Geobasis NRW</a>'
      />}
      <FloatingPanes />
      <Reset version={home} initialView={initialView} />
      <FocusOwnData data={focusData} />
      <Events onClear={onClear} onViewChange={onViewChange} />
      <Zoom de={de} />
      {layers.filter(layer => layer.preview || layer.transparency !== 100).map(({ selection, dataset, data, preview, transparency }) => (
        <DataLayer
          key={`${selection.id}|${selection.metric}|${selection.date}|${preview}|${data.generatedAt}|${de}`}
          dataset={dataset}
          pointRenderer={pointRenderer}
          data={data}
          preview={preview}
          transparency={transparency}
          de={de}
          onInfo={() => onInfo(dataset.key)}
        />
      ))}
    </MapContainer>
  );
}
function Zoom({ de }: { de: boolean }) {
  const map = useMap();
  return (
    <div
      className="explorer-zoom"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <button
        aria-label={de ? "Vergrößern" : "Zoom in"}
        onClick={(e) => {
          e.stopPropagation();
          map.zoomIn();
        }}
      >
        +
      </button>
      <button
        aria-label={de ? "Verkleinern" : "Zoom out"}
        onClick={(e) => {
          e.stopPropagation();
          map.zoomOut();
        }}
      >
        −
      </button>
    </div>
  );
}
