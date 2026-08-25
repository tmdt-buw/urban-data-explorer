import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import TourActivityTooltipContent from "../../components/map/TourActivityTooltipContent";
import {
  MOVEMENT_HOVER_METRICS,
  movementValueFor,
} from "../../components/map/movementMetrics";
import { formatCompletedTourDate } from "../../components/map/tourActivityPresentation";
import { collectTourTrackSegments } from "../../components/map/tourTrackGeometry";
import { getVisibleTourActivities } from "../../components/map/movementVisibility";
import {
  LEAFLET_OVERLAY_PANE_Z_INDEX,
  TOUR_TRACK_PANE,
} from "../../components/map/layerPanes";
import {
  VISUALIZATION_DATASETS,
  getMetricColor,
  getMetricsForDataset,
} from "../../components/map/visualization";
import { parseTourScenario } from "./tourScenarioService";
import type { BicycleSensorMarker } from "../../types/bicycleSensor";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const walkingSummary = (overrides: Record<string, unknown> = {}) => ({
  activityType: "walking",
  completedDate: "2026-08-20",
  distanceKm: 2.3,
  activeMinutes: 30,
  pace: { value: 13.3, unit: "min/km" },
  estimatedSteps: 3100,
  notice: "derived-not-measured",
  ...overrides,
});

const cyclingSummary = (overrides: Record<string, unknown> = {}) => ({
  activityType: "cycling",
  completedDate: "2026-08-19",
  distanceKm: 12.4,
  activeMinutes: 50,
  pace: { value: 14.9, unit: "km/h" },
  notice: "derived-not-measured",
  ...overrides,
});

const track = (coordinates: [number, number][][] = [[[7.12, 51.25], [7.13, 51.26]]]) => ({
  type: "MultiLineString",
  coordinates,
});

const activity = (
  activitySummary: Record<string, unknown> = walkingSummary(),
  activityTrack: Record<string, unknown> = track()
) => ({ track: activityTrack, activitySummary });

test("keeps backward compatibility with the original ready single-activity response", () => {
  const parsed = parseTourScenario({
    schemaVersion: 1,
    revision: "rev-legacy",
    status: "ready",
    updatedAt: "2026-08-20T12:00:00.000Z",
    privateUrl: "https://pod.example/private/activity.geojson",
    track: {
      ...track(),
      ownerWebId: "https://pod.example/profile/card#me",
    },
    activitySummary: {
      ...walkingSummary(),
      tourName: "Private title",
    },
  });

  assert.equal(parsed.activities?.length, 1);
  assert.deepEqual(parsed.track, track());
  assert.deepEqual(parsed.activities?.[0].track, parsed.track);
  assert.equal(parsed.activitySummary?.estimatedSteps, 3100);
  assert.deepEqual(parsed.activities?.[0].activitySummary, parsed.activitySummary);
  assert.equal("privateUrl" in parsed, false);
  assert.equal("tourName" in (parsed.activitySummary as object), false);
});

test("parses every activity in a bulk response and derives legacy aliases from the first", () => {
  const parsed = parseTourScenario({
    schemaVersion: 1,
    revision: "rev-bulk",
    status: "ready",
    updatedAt: "2026-08-20T12:00:00.000Z",
    activities: [
      activity({ ...walkingSummary(), privateNote: "discard" }),
      activity(cyclingSummary(), track([[[7.2, 51.2], [7.22, 51.22]]])),
    ],
    // The additive collection is authoritative; stale aliases must not leak through.
    track: { malformed: true },
    activitySummary: { privateLegacySummary: true },
  });

  assert.equal(parsed.activities?.length, 2);
  assert.deepEqual(parsed.track, parsed.activities?.[0].track);
  assert.deepEqual(parsed.activitySummary, parsed.activities?.[0].activitySummary);
  assert.equal(parsed.activities?.[1].activitySummary.activityType, "cycling");
  assert.equal(parsed.activities?.[1].activitySummary.estimatedSteps, undefined);
  assert.equal("privateNote" in (parsed.activities?.[0].activitySummary as object), false);
});

test("never exposes stale bulk or legacy payloads for non-ready states", () => {
  const parsed = parseTourScenario({
    schemaVersion: 1,
    revision: "rev-2",
    status: "revoked",
    updatedAt: null,
    activities: [activity()],
    track: track(),
    activitySummary: walkingSummary(),
  });
  assert.equal(parsed.activities, null);
  assert.equal(parsed.track, null);
  assert.equal(parsed.activitySummary, null);
});

test("rejects malformed coordinates in a bulk activity", () => {
  assert.throws(() =>
    parseTourScenario({
      schemaVersion: 1,
      revision: "rev-3",
      status: "ready",
      updatedAt: null,
      activities: [activity(walkingSummary(), track([[[181, 51], [7, 52]]]))],
    })
  );
});

test("rejects empty and oversized ready activity collections", () => {
  const response = (activities: unknown[]) => ({
    schemaVersion: 1,
    revision: "rev-limit",
    status: "ready",
    updatedAt: null,
    activities,
  });
  assert.throws(() => parseTourScenario(response([])), /activities collection/);
  assert.throws(
    () => parseTourScenario(response(Array.from({ length: 101 }, () => activity()))),
    /activities collection/
  );
});

test("enforces the 20,000 coordinate limit across the complete bulk donation", () => {
  const firstCoordinates = Array.from(
    { length: 10_000 },
    (_, index) => [7 + index / 1_000_000, 51] as [number, number]
  );
  const secondCoordinates = Array.from(
    { length: 10_001 },
    (_, index) => [7.1 + index / 1_000_000, 51.1] as [number, number]
  );
  assert.throws(
    () =>
      parseTourScenario({
        schemaVersion: 1,
        revision: "rev-point-limit",
        status: "ready",
        updatedAt: null,
        activities: [
          activity(walkingSummary(), track([firstCoordinates])),
          activity(cyclingSummary(), track([secondCoordinates])),
        ],
      }),
    /too many track points/
  );
});

test("renders each route's own activity values in its tooltip", () => {
  const scenario = parseTourScenario({
    schemaVersion: 1,
    revision: "rev-ui",
    status: "ready",
    updatedAt: "2026-08-20T12:00:00.000Z",
    activities: [
      activity(),
      activity(cyclingSummary(), track([[[7.2, 51.2], [7.22, 51.22]]])),
    ],
  });

  const walkingMarkup = renderToStaticMarkup(
    createElement(TourActivityTooltipContent, {
      activity: scenario.activities![0],
    })
  );
  const cyclingMarkup = renderToStaticMarkup(
    createElement(TourActivityTooltipContent, {
      activity: scenario.activities![1],
    })
  );

  assert.doesNotMatch(walkingMarkup, /Completed activity from Solid Tours/);
  assert.match(walkingMarkup, /class="district-hover tour-track-hover"/);
  assert.doesNotMatch(walkingMarkup, /class="district-hover-title"/);
  assert.match(walkingMarkup, /class="district-hover-values tour-track-hover__values"/);
  assert.doesNotMatch(walkingMarkup, /Activity [0-9]/);
  assert.match(walkingMarkup, /Walking/);
  assert.match(walkingMarkup, /2\.3 km/);
  assert.match(walkingMarkup, /30 min/);
  assert.match(walkingMarkup, /13\.3 min\/km/);
  assert.match(walkingMarkup, /~3,100/);
  assert.doesNotMatch(walkingMarkup, /Cycling|12\.4/);

  assert.doesNotMatch(cyclingMarkup, /Activity [0-9]/);
  assert.match(cyclingMarkup, /Cycling/);
  assert.match(cyclingMarkup, /12\.4 km/);
  assert.match(cyclingMarkup, /50 min/);
  assert.match(cyclingMarkup, /14\.9 km\/h/);
  assert.doesNotMatch(cyclingMarkup, /Estimated steps|3,100/);
  assert.match(
    cyclingMarkup,
    /Calculated from the planned route - not measured data\./
  );
  assert.equal(formatCompletedTourDate("2026-08-20", "de"), "20.08.2026");
});

test("groups routes only into the Movement sensor type", () => {
  const activities = [activity()] as ReturnType<typeof parseTourScenario>["activities"];
  const labels = VISUALIZATION_DATASETS.map(({ label }) => label);

  assert.deepEqual(labels, ["Weather stations", "Soil sensors", "Movement"]);
  assert.equal(labels.includes("Bicycle"), false);
  assert.equal(getVisibleTourActivities("weatherStations", activities), null);
  assert.equal(getVisibleTourActivities("soilSensors", activities), null);
  assert.equal(getVisibleTourActivities("bicycleSensors", activities), activities);
});

test("combines Movement count and speed into one selector while coloring by count", () => {
  const movementMetrics = getMetricsForDataset("bicycleSensors");

  assert.deepEqual(
    movementMetrics.map(({ key, label }) => ({ key, label })),
    [{ key: "bicycleCount", label: "Count & speed" }]
  );
  assert.equal(getMetricColor("bicycleCount", 8), "#fee2e2");
  assert.equal(getMetricColor("bicycleCount", 30), "#f87171");
});

test("keeps count and average speed together in every Movement district hover", () => {
  const interval = {
    time: "2026-08-20T12:00:00.000Z",
    intervalLabel: "12:00",
    leftCount: 7,
    rightCount: 5,
    totalCount: 12,
    averageSpeed: 18.5,
    powerSupplyVoltage: null,
    packetCount: 1,
  };
  const sensor: BicycleSensorMarker = {
    id: "movement-1",
    deviceId: "device-1",
    name: "Movement sensor",
    streetName: "Test street",
    sourceUrl: "https://example.test/movement.json",
    lat: 51.25,
    lng: 7.15,
    district: "Elberfeld",
    locationSource: "fixture",
    readings: [],
    intervals: [interval],
    latest: interval,
  };

  assert.deepEqual(
    MOVEMENT_HOVER_METRICS.map(({ key, label }) => ({
      key,
      label,
      value: movementValueFor(sensor, key),
    })),
    [
      { key: "bicycleCount", label: "Bicycle count", value: 12 },
      { key: "bicycleAverageSpeed", label: "Average speed", value: 18.5 },
    ]
  );
});

test("does not render Solid Tours activity information in the sidebar", () => {
  const sidebarSource = readFileSync(
    new URL("../../components/sidebar/Sidebar.tsx", import.meta.url),
    "utf8"
  );

  assert.doesNotMatch(sidebarSource, /TourActivity|tourScenario|Solid Tours/);
});

test("collects every segment from every bulk activity for the map layer", () => {
  const scenario = parseTourScenario({
    schemaVersion: 1,
    revision: "rev-map",
    status: "ready",
    updatedAt: null,
    activities: [
      activity(walkingSummary(), track([
        [[7.1, 51.1], [7.11, 51.11]],
        [[7.12, 51.12], [7.13, 51.13]],
      ])),
      activity(cyclingSummary(), track([[[7.2, 51.2], [7.21, 51.21]]])),
    ],
  });

  const segments = collectTourTrackSegments(scenario.activities);
  assert.equal(segments.length, 3);
  assert.deepEqual(
    segments.map(({ activityIndex, segmentIndex }) => [activityIndex, segmentIndex]),
    [[0, 0], [0, 1], [1, 0]]
  );
});

test("renders Solid Tours tracks above district fills and below map markers", () => {
  assert.equal(TOUR_TRACK_PANE.name, "solid-tours-tracks");
  assert.ok(TOUR_TRACK_PANE.zIndex > LEAFLET_OVERLAY_PANE_Z_INDEX);
  assert.ok(TOUR_TRACK_PANE.zIndex < 600);
});
