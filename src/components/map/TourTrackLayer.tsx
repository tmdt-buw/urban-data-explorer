import { useEffect, useMemo, useRef } from "react";
import { Pane, Polyline, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";

import type { TourScenarioRoute } from "../../types/tourScenario";
import { useI18n } from "../../i18n";
import { collectTourTrackSegments } from "./tourTrackGeometry";
import TourActivityTooltipContent from "./TourActivityTooltipContent";
import { TOUR_TRACK_PANE } from "./layerPanes";

type TourTrackLayerProps = {
  routes: TourScenarioRoute[] | null;
  geometryRevision: string | null;
};

const TRACK_COLORS = [
  "#7c3aed",
  "#db2777",
  "#0891b2",
  "#ea580c",
  "#4f46e5",
  "#0f766e",
];

function stableRouteColor(routeKey: string): string {
  let hash = 2166136261;
  for (let index = 0; index < routeKey.length; index += 1) {
    hash ^= routeKey.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return TRACK_COLORS[(hash >>> 0) % TRACK_COLORS.length];
}

export default function TourTrackLayer({
  routes,
  geometryRevision,
}: TourTrackLayerProps) {
  const map = useMap();
  const { t } = useI18n();
  const fittedGeometryRevision = useRef<string | null>(null);
  const segments = useMemo(() => collectTourTrackSegments(routes), [routes]);

  useEffect(() => {
    if (!segments.length) return;
    const attribution = 'Radrouten-Vorlagen: <a href="https://www.offenedaten-wuppertal.de/dataset/radrouten-wuppertal" target="_blank" rel="noreferrer">© Stadt Wuppertal</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>';
    map.attributionControl.addAttribution(attribution);
    return () => { map.attributionControl.removeAttribution(attribution); };
  }, [map, segments.length]);

  useEffect(() => {
    if (
      !routes ||
      !geometryRevision ||
      fittedGeometryRevision.current === geometryRevision
    ) {
      return;
    }
    const points = segments.flatMap(({ coordinates }) =>
      coordinates.map(([longitude, latitude]) => L.latLng(latitude, longitude))
    );
    if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 });
      fittedGeometryRevision.current = geometryRevision;
    }
  }, [geometryRevision, map, routes, segments]);

  if (!routes) return null;

  return (
    <Pane
      name={TOUR_TRACK_PANE.name}
      style={{ zIndex: TOUR_TRACK_PANE.zIndex }}
    >
      {segments.map(({ routeIndex, routeKey, segmentIndex, coordinates }) => {
        const route = routes[routeIndex];
        if (!route) return null;
        const contributorLabel =
          route.aggregate.contributorCount === 1
            ? t("contributor")
            : t("contributors");
        const completedTourLabel =
          route.aggregate.activityCount === 1
            ? t("completed tour")
            : t("completed tours");
        const accessibleLabel = `${t("Aggregated route")}: ${route.aggregate.contributorCount} ${contributorLabel}, ${route.aggregate.activityCount} ${completedTourLabel}`;

        return (
          <Polyline
            key={`${routeKey}-${segmentIndex}`}
            positions={coordinates.map(([longitude, latitude]) => [latitude, longitude])}
            pathOptions={{
              color: stableRouteColor(routeKey),
              weight: Math.min(8, 4 + Math.log2(route.aggregate.activityCount + 1)),
              opacity: 0.9,
            }}
            eventHandlers={{
              click: (event) => event.target.openTooltip(),
              add: (event) => {
                const layer = event.target as L.Polyline;
                const element = layer.getElement();
                if (!element) return;
                element.setAttribute("tabindex", "0");
                element.setAttribute("role", "button");
                element.setAttribute("aria-label", accessibleLabel);
                element.addEventListener("keydown", (keyboardEvent) => {
                  const keyEvent = keyboardEvent as KeyboardEvent;
                  if (keyEvent.key !== "Enter" && keyEvent.key !== " ") return;
                  keyEvent.preventDefault();
                  layer.openTooltip();
                });
              },
            }}
          >
            <Tooltip
              // Override the inherited route pane so paths cannot cover the tooltip.
              pane="tooltipPane"
              className="district-hover-tooltip tour-track-tooltip"
              direction="top"
              offset={[0, -8]}
              opacity={1}
              sticky
            >
              <TourActivityTooltipContent route={route} />
            </Tooltip>
          </Polyline>
        );
      })}
    </Pane>
  );
}
