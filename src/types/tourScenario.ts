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

export type TourWalkingAggregate = {
  activityCount: number;
  averageActiveMinutes: number;
  averagePace: {
    value: number;
    unit: "min/km";
  };
  averageEstimatedSteps: number;
};

export type TourCyclingAggregate = {
  activityCount: number;
  averageActiveMinutes: number;
  averageSpeed: {
    value: number;
    unit: "km/h";
  };
};

export type TourRouteAggregate = {
  contributorCount: number;
  activityCount: number;
  distanceKm: number;
  walking: TourWalkingAggregate | null;
  cycling: TourCyclingAggregate | null;
  notice: "derived-not-measured";
};

export type TourScenarioRoute = {
  routeKey: string;
  track: TourTrack;
  aggregate: TourRouteAggregate;
};

export type TourScenario = {
  schemaVersion: 2;
  revision: string | null;
  geometryRevision: string | null;
  status: TourScenarioStatus;
  updatedAt: string | null;
  routes: TourScenarioRoute[] | null;
};

export const IDLE_TOUR_SCENARIO: TourScenario = {
  schemaVersion: 2,
  revision: null,
  geometryRevision: null,
  status: "idle",
  updatedAt: null,
  routes: null,
};
