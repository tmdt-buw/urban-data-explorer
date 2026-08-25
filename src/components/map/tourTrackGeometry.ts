import type { TourScenarioActivity } from "../../types/tourScenario";

export type TourTrackSegment = {
  activityIndex: number;
  segmentIndex: number;
  coordinates: [number, number][];
};

export function collectTourTrackSegments(
  activities: TourScenarioActivity[] | null
): TourTrackSegment[] {
  if (!activities) return [];
  return activities.flatMap(({ track }, activityIndex) =>
    track.coordinates.map((coordinates, segmentIndex) => ({
      activityIndex,
      segmentIndex,
      coordinates,
    }))
  );
}
