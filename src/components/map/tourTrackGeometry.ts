import type { TourScenarioRoute } from "../../types/tourScenario";

export type TourTrackSegment = {
  routeIndex: number;
  routeKey: string;
  segmentIndex: number;
  coordinates: [number, number][];
};

export function collectTourTrackSegments(
  routes: TourScenarioRoute[] | null
): TourTrackSegment[] {
  if (!routes) return [];
  return routes.flatMap(({ routeKey, track }, routeIndex) =>
    track.coordinates.map((coordinates, segmentIndex) => ({
      routeIndex,
      routeKey,
      segmentIndex,
      coordinates,
    }))
  );
}
