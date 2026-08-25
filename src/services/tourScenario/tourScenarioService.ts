import type {
  TourActivitySummary,
  TourScenario,
  TourScenarioActivity,
  TourScenarioStatus,
  TourTrack,
} from "../../types/tourScenario";

const DEFAULT_SCENARIO_URL = "/sync-worker/environmental/scenario";
const MAX_ACTIVITIES = 100;
const MAX_TRACK_POINTS = 20_000;
const VALID_STATUSES = new Set<TourScenarioStatus>([
  "idle",
  "waiting-for-consent",
  "ready",
  "revoked",
  "invalid",
  "unavailable",
]);

function objectValue(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid tour scenario response.");
  }
  return value as Record<string, unknown>;
}

function finiteNumber(value: unknown, label: string, minimum = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < minimum) {
    throw new Error(`Invalid ${label}.`);
  }
  return value;
}

function optionalIsoDate(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    throw new Error("Invalid update timestamp.");
  }
  return value;
}

type TrackPointBudget = { count: number };

function parseTrack(value: unknown, pointBudget: TrackPointBudget): TourTrack {
  const input = objectValue(value);
  if (input.type !== "MultiLineString" || !Array.isArray(input.coordinates)) {
    throw new Error("Invalid Solid Tours track.");
  }

  const coordinates = input.coordinates.map((segment) => {
    if (!Array.isArray(segment) || segment.length < 2) {
      throw new Error("Invalid Solid Tours track segment.");
    }
    return segment.map((point) => {
      if (!Array.isArray(point) || point.length !== 2) {
        throw new Error("Invalid Solid Tours coordinate.");
      }
      const [longitude, latitude] = point;
      if (
        typeof longitude !== "number" ||
        typeof latitude !== "number" ||
        !Number.isFinite(longitude) ||
        !Number.isFinite(latitude) ||
        longitude < -180 ||
        longitude > 180 ||
        latitude < -90 ||
        latitude > 90
      ) {
        throw new Error("Invalid Solid Tours coordinate.");
      }
      pointBudget.count += 1;
      if (pointBudget.count > MAX_TRACK_POINTS) {
        throw new Error("Solid Tours activities contain too many track points.");
      }
      return [longitude, latitude] as [number, number];
    });
  });

  if (coordinates.length === 0) {
    throw new Error("Solid Tours track is empty.");
  }
  return { type: "MultiLineString", coordinates };
}

function parseActivity(value: unknown, pointBudget: TrackPointBudget): TourScenarioActivity {
  const input = objectValue(value);
  return {
    track: parseTrack(input.track, pointBudget),
    activitySummary: parseSummary(input.activitySummary),
  };
}

function parseActivities(input: Record<string, unknown>): TourScenarioActivity[] {
  const pointBudget: TrackPointBudget = { count: 0 };
  if (Object.prototype.hasOwnProperty.call(input, "activities")) {
    if (
      !Array.isArray(input.activities) ||
      input.activities.length === 0 ||
      input.activities.length > MAX_ACTIVITIES
    ) {
      throw new Error("Invalid Solid Tours activities collection.");
    }
    return input.activities.map((activity) => parseActivity(activity, pointBudget));
  }

  // Backward compatibility for the original single-activity response.
  return [
    {
      track: parseTrack(input.track, pointBudget),
      activitySummary: parseSummary(input.activitySummary),
    },
  ];
}

function parseSummary(value: unknown): TourActivitySummary {
  const input = objectValue(value);
  if (input.activityType !== "walking" && input.activityType !== "cycling") {
    throw new Error("Invalid activity type.");
  }
  if (
    typeof input.completedDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(input.completedDate)
  ) {
    throw new Error("Invalid completion date.");
  }
  const paceInput = objectValue(input.pace);
  const expectedUnit = input.activityType === "walking" ? "min/km" : "km/h";
  if (paceInput.unit !== expectedUnit) {
    throw new Error("Invalid activity pace unit.");
  }
  if (input.notice !== "derived-not-measured") {
    throw new Error("Missing activity estimate notice.");
  }

  const summary: TourActivitySummary = {
    activityType: input.activityType,
    completedDate: input.completedDate,
    distanceKm: finiteNumber(input.distanceKm, "activity distance"),
    activeMinutes: finiteNumber(input.activeMinutes, "active minutes"),
    pace: {
      value: finiteNumber(paceInput.value, "activity pace"),
      unit: expectedUnit,
    },
    notice: "derived-not-measured",
  };

  if (input.activityType === "walking") {
    summary.estimatedSteps = finiteNumber(
      input.estimatedSteps,
      "estimated steps"
    );
  }
  return summary;
}

export function parseTourScenario(value: unknown): TourScenario {
  const input = objectValue(value);
  if (input.schemaVersion !== 1 || !VALID_STATUSES.has(input.status as TourScenarioStatus)) {
    throw new Error("Unsupported tour scenario response.");
  }
  const status = input.status as TourScenarioStatus;
  let revision: string | null = null;
  if (input.revision != null) {
    if (typeof input.revision !== "string" || input.revision.length > 200) {
      throw new Error("Invalid scenario revision.");
    }
    revision = input.revision;
  }

  if (status !== "ready") {
    return {
      schemaVersion: 1,
      revision,
      status,
      updatedAt: optionalIsoDate(input.updatedAt),
      activities: null,
      track: null,
      activitySummary: null,
    };
  }

  const activities = parseActivities(input);
  const firstActivity = activities[0];
  return {
    schemaVersion: 1,
    revision,
    status,
    updatedAt: optionalIsoDate(input.updatedAt),
    activities,
    track: firstActivity.track,
    activitySummary: firstActivity.activitySummary,
  };
}

export async function fetchTourScenario(signal?: AbortSignal): Promise<TourScenario> {
  const url = import.meta.env.VITE_TOUR_SCENARIO_URL || DEFAULT_SCENARIO_URL;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });

  try {
    const response = await fetch(url, {
      cache: "no-store",
      credentials: "omit",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Tour scenario request failed (${response.status}).`);
    }
    return parseTourScenario(await response.json());
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener("abort", abort);
  }
}
