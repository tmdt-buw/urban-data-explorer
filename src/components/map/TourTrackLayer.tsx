import { useEffect, useMemo, useRef } from "react";
import { Pane, Polyline, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";

import type { TourScenarioActivity } from "../../types/tourScenario";
import { collectTourTrackSegments } from "./tourTrackGeometry";
import TourActivityTooltipContent from "./TourActivityTooltipContent";
import { TOUR_TRACK_PANE } from "./layerPanes";

type TourTrackLayerProps = {
  activities: TourScenarioActivity[] | null;
  revision: string | null;
};

const TRACK_COLORS = [
  "#7c3aed",
  "#db2777",
  "#0891b2",
  "#ea580c",
  "#4f46e5",
  "#0f766e",
];

export default function TourTrackLayer({ activities, revision }: TourTrackLayerProps) {
  const map = useMap();
  const fittedRevision = useRef<string | null>(null);
  const segments = useMemo(() => collectTourTrackSegments(activities), [activities]);

  useEffect(() => {
    if (!activities || !revision || fittedRevision.current === revision) return;
    const points = segments.flatMap(({ coordinates }) =>
      coordinates.map(([longitude, latitude]) => L.latLng(latitude, longitude))
    );
    if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 });
      fittedRevision.current = revision;
    }
  }, [activities, map, revision, segments]);

  if (!activities) return null;

  return (
    <Pane
      name={TOUR_TRACK_PANE.name}
      style={{ zIndex: TOUR_TRACK_PANE.zIndex }}
    >
      {segments.map(({ activityIndex, segmentIndex, coordinates }) => {
        const activity = activities[activityIndex];
        if (!activity) return null;

        return (
          <Polyline
            key={`${revision || "tour"}-${activityIndex}-${segmentIndex}`}
            positions={coordinates.map(([longitude, latitude]) => [latitude, longitude])}
            pathOptions={{
              color: TRACK_COLORS[activityIndex % TRACK_COLORS.length],
              weight: 5,
              opacity: 0.9,
            }}
            eventHandlers={{
              click: (event) => event.target.openTooltip(),
            }}
          >
            <Tooltip
              className="district-hover-tooltip tour-track-tooltip"
              direction="top"
              offset={[0, -8]}
              opacity={1}
              sticky
            >
              <TourActivityTooltipContent activity={activity} />
            </Tooltip>
          </Polyline>
        );
      })}
    </Pane>
  );
}
