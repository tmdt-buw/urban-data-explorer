import type {
  TourCyclingAggregate,
  TourRouteAggregate,
  TourScenario,
  TourScenarioRoute,
  TourScenarioStatus,
  TourTrack,
  TourWalkingAggregate,
} from "../../types/tourScenario";

export const DEFAULT_SCENARIO_URL = "/sync-worker/environmental/scenario/shared";
// All five deployed domains proxy the same worker. Local views use that worker
// too, rather than a separate local database. Override via VITE_TOUR_SCENARIO_URL.
const LOCAL_SHARED_WORKER_ORIGIN = "https://solid-dataspace-test.tmdt.info";
const MAX_ROUTES = 100;
const MAX_TRACK_POINTS = 20_000;
const MAX_REVISION_LENGTH = 200;
const MAX_ROUTE_KEY_LENGTH = 200;
const MAX_COUNT = 1_000_000;
const MAX_DISTANCE_KM = 100_000;
const MAX_ACTIVE_MINUTES = 10_000_000;
const MAX_PACE_OR_SPEED = 10_000;
const MAX_ESTIMATED_STEPS = 1_000_000_000;
const MIN_CONTRIBUTORS_PER_ROUTE = 1;
const ROUTE_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const DATASPACE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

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

function finiteNumber(
  value: unknown,
  label: string,
  minimum: number,
  maximum: number
): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new Error(`Invalid ${label}.`);
  }
  return value;
}

function positiveInteger(value: unknown, label: string): number {
  const result = finiteNumber(value, label, 1, MAX_COUNT);
  if (!Number.isSafeInteger(result)) throw new Error(`Invalid ${label}.`);
  return result;
}

function optionalIsoDate(value: unknown): string | null {
  if (value == null) return null;
  if (
    typeof value !== "string" ||
    value.length > 100 ||
    Number.isNaN(Date.parse(value))
  ) {
    throw new Error("Invalid update timestamp.");
  }
  return value;
}

function optionalRevision(value: unknown, label: string): string | null {
  if (value == null) return null;
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_REVISION_LENGTH
  ) {
    throw new Error(`Invalid ${label}.`);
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
        throw new Error("Solid Tours routes contain too many track points.");
      }
      return [longitude, latitude] as [number, number];
    });
  });

  if (coordinates.length === 0) throw new Error("Solid Tours track is empty.");
  return { type: "MultiLineString", coordinates };
}

function parseRouteKey(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_ROUTE_KEY_LENGTH ||
    !ROUTE_KEY_PATTERN.test(value)
  ) {
    throw new Error("Invalid Solid Tours route key.");
  }
  return value;
}

function parseWalkingAggregate(value: unknown): TourWalkingAggregate | null {
  if (value == null) return null;
  const input = objectValue(value);
  const pace = objectValue(input.averagePace);
  if (pace.unit !== "min/km") throw new Error("Invalid average walking pace unit.");
  return {
    activityCount: positiveInteger(input.activityCount, "walking activity count"),
    averageActiveMinutes: finiteNumber(
      input.averageActiveMinutes,
      "average walking active minutes",
      0,
      MAX_ACTIVE_MINUTES
    ),
    averagePace: {
      value: finiteNumber(
        pace.value,
        "average walking pace",
        0,
        MAX_PACE_OR_SPEED
      ),
      unit: "min/km",
    },
    averageEstimatedSteps: finiteNumber(
      input.averageEstimatedSteps,
      "average estimated steps",
      0,
      MAX_ESTIMATED_STEPS
    ),
  };
}

function parseCyclingAggregate(value: unknown): TourCyclingAggregate | null {
  if (value == null) return null;
  const input = objectValue(value);
  const speed = objectValue(input.averageSpeed);
  if (speed.unit !== "km/h") throw new Error("Invalid average cycling speed unit.");
  return {
    activityCount: positiveInteger(input.activityCount, "cycling activity count"),
    averageActiveMinutes: finiteNumber(
      input.averageActiveMinutes,
      "average cycling active minutes",
      0,
      MAX_ACTIVE_MINUTES
    ),
    averageSpeed: {
      value: finiteNumber(
        speed.value,
        "average cycling speed",
        0,
        MAX_PACE_OR_SPEED
      ),
      unit: "km/h",
    },
  };
}

function parseAggregate(value: unknown): TourRouteAggregate {
  const input = objectValue(value);
  if (input.notice !== "derived-not-measured") {
    throw new Error("Missing route aggregate estimate notice.");
  }
  const contributorCount = positiveInteger(input.contributorCount, "contributor count");
  if (contributorCount < MIN_CONTRIBUTORS_PER_ROUTE) {
    throw new Error("Route aggregate does not meet the contributor threshold.");
  }
  const activityCount = positiveInteger(input.activityCount, "activity count");
  const walking = parseWalkingAggregate(input.walking);
  const cycling = parseCyclingAggregate(input.cycling);
  const groupedActivityCount =
    (walking?.activityCount ?? 0) + (cycling?.activityCount ?? 0);
  if (
    contributorCount > activityCount ||
    groupedActivityCount > activityCount ||
    (walking && cycling && groupedActivityCount !== activityCount)
  ) {
    throw new Error("Inconsistent route aggregate counts.");
  }
  return {
    contributorCount,
    activityCount,
    distanceKm: finiteNumber(
      input.distanceKm,
      "route distance",
      0,
      MAX_DISTANCE_KM
    ),
    walking,
    cycling,
    notice: "derived-not-measured",
  };
}

function parseRoutes(value: unknown): TourScenarioRoute[] {
  if (!Array.isArray(value) || value.length > MAX_ROUTES) {
    throw new Error("Invalid Solid Tours routes collection.");
  }
  const pointBudget: TrackPointBudget = { count: 0 };
  const routeKeys = new Set<string>();
  return value.map((route) => {
    const input = objectValue(route);
    const routeKey = parseRouteKey(input.routeKey);
    if (routeKeys.has(routeKey)) throw new Error("Duplicate Solid Tours route key.");
    routeKeys.add(routeKey);
    return {
      routeKey,
      track: parseTrack(input.track, pointBudget),
      aggregate: parseAggregate(input.aggregate),
    };
  });
}

export function parseTourScenario(value: unknown): TourScenario {
  const input = objectValue(value);
  if (
    input.schemaVersion !== 2 ||
    !VALID_STATUSES.has(input.status as TourScenarioStatus)
  ) {
    throw new Error("Unsupported tour scenario response.");
  }
  const status = input.status as TourScenarioStatus;
  const revision = optionalRevision(input.revision, "scenario revision");
  const geometryRevision = optionalRevision(
    input.geometryRevision,
    "scenario geometry revision"
  );
  const updatedAt = optionalIsoDate(input.updatedAt);

  if (status !== "ready") {
    return {
      schemaVersion: 2,
      revision,
      geometryRevision,
      status,
      updatedAt,
      routes: null,
    };
  }

  if (!revision || !geometryRevision) {
    throw new Error("Ready tour scenario is missing a revision.");
  }
  return {
    schemaVersion: 2,
    revision,
    geometryRevision,
    status,
    updatedAt,
    routes: parseRoutes(input.routes),
  };
}

export function scenarioUrlWithDataspace(
  configuredUrl: string,
  currentHref: string
): string | null {
  const current = new URL(currentHref);
  const requestedDataspaceId = current.searchParams.get("dataspaceId");
  if (!requestedDataspaceId) return null;
  if (!DATASPACE_ID_PATTERN.test(requestedDataspaceId)) {
    throw new Error("Invalid dataspace identifier.");
  }
  const target = new URL(configuredUrl, current.origin);
  target.searchParams.set("dataspaceId", requestedDataspaceId);
  if (target.origin === current.origin && configuredUrl.startsWith("/")) {
    return `${target.pathname}${target.search}${target.hash}`;
  }
  return target.toString();
}

export async function fetchTourScenario(signal?: AbortSignal): Promise<TourScenario> {
  const url = sharedScenarioUrl(import.meta.env.VITE_TOUR_SCENARIO_URL, window.location.href);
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
      if (response.status === 404) {
        throw new Error("Shared tour endpoint is missing (404). Update the central sync worker and check /sync-worker/public-cache/health. Re-approving a donation cannot fix a missing endpoint.");
      }
      throw new Error(`Tour scenario request failed (${response.status}).`);
    }
    return parseTourScenario(await response.json());
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener("abort", abort);
  }
}

export function sharedScenarioUrl(configuredUrl: string | undefined, currentHref: string): string {
  const current = new URL(currentHref);
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(current.hostname);
  const target = new URL(
    configuredUrl || DEFAULT_SCENARIO_URL,
    !configuredUrl && isLocal ? LOCAL_SHARED_WORKER_ORIGIN : current.origin
  );
  if (!["https:", "http:"].includes(target.protocol) || target.username || target.password) {
    throw new Error("Invalid shared tour scenario URL.");
  }
  // Upgrade previously configured canonical endpoints; never apply the viewer's
  // Dataspace id to the shared collection or fall back to a private/scoped feed.
  target.pathname = target.pathname.replace(/\/environmental\/scenario\/?$/, "/environmental/scenario/shared");
  target.searchParams.delete("dataspaceId");
  target.hash = "";
  return target.origin === current.origin
    ? `${target.pathname}${target.search}`
    : target.toString();
}
