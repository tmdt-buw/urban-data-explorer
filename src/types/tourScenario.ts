export type TourScenarioStatus =
  | "idle"
  | "waiting-for-consent"
  | "ready"
  | "revoked"
  | "invalid"
  | "unavailable";

export type TourTrack = {
  type: "MultiLineString";
  coordinates: [number, number][][];
};

export type TourActivitySummary = {
  activityType: "walking" | "cycling";
  completedDate: string;
  distanceKm: number;
  activeMinutes: number;
  pace: {
    value: number;
    unit: "min/km" | "km/h";
  };
  estimatedSteps?: number;
  notice: "derived-not-measured";
};

export type TourScenarioActivity = {
  track: TourTrack;
  activitySummary: TourActivitySummary;
};

export type TourScenario = {
  schemaVersion: 1;
  revision: string | null;
  status: TourScenarioStatus;
  updatedAt: string | null;
  activities: TourScenarioActivity[] | null;
  /** Backward-compatible alias for activities[0].track. */
  track: TourTrack | null;
  /** Backward-compatible alias for activities[0].activitySummary. */
  activitySummary: TourActivitySummary | null;
};

export const IDLE_TOUR_SCENARIO: TourScenario = {
  schemaVersion: 1,
  revision: null,
  status: "idle",
  updatedAt: null,
  activities: null,
  track: null,
  activitySummary: null,
};
