import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import TourActivityTooltipContent from "../../components/map/TourActivityTooltipContent";
import { I18nProvider } from "../../i18n";
import {
  MOVEMENT_HOVER_METRICS,
  movementValueFor,
} from "../../components/map/movementMetrics";
import { collectTourTrackSegments } from "../../components/map/tourTrackGeometry";
import { getVisibleTourRoutes } from "../../components/map/movementVisibility";
import {
  LEAFLET_OVERLAY_PANE_Z_INDEX,
  TOUR_TRACK_PANE,
} from "../../components/map/layerPanes";
import {
  VISUALIZATION_DATASETS,
  getMetricColor,
  getMetricsForDataset,
} from "../../components/map/visualization";
import type { BicycleSensorMarker } from "../../types/bicycleSensor";
import {
  parseTourScenario,
  scenarioUrlWithDataspace,
  sharedScenarioUrl,
} from "./tourScenarioService";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const track = (
  coordinates: [number, number][][] = [[[7.12, 51.25], [7.13, 51.26]]]
) => ({ type: "MultiLineString", coordinates });

const aggregate = (overrides: Record<string, unknown> = {}) => ({
  contributorCount: 2,
  activityCount: 4,
  distanceKm: 2.3,
  walking: {
    activityCount: 2,
    averageActiveMinutes: 30,
    averagePace: { value: 13.3, unit: "min/km" },
    averageEstimatedSteps: 3100,
  },
  cycling: {
    activityCount: 2,
    averageActiveMinutes: 12.5,
    averageSpeed: { value: 14.9, unit: "km/h" },
  },
  notice: "derived-not-measured",
  ...overrides,
});

const route = (
  routeKey = "route-a",
  routeTrack: Record<string, unknown> = track(),
  routeAggregate: Record<string, unknown> = aggregate()
) => ({ routeKey, track: routeTrack, aggregate: routeAggregate });

const readyV2 = (routes: unknown[] = [route()]) => ({
  schemaVersion: 2,
  revision: "aggregate-rev-1",
  geometryRevision: "geometry-rev-1",
  status: "ready",
  updatedAt: "2026-08-27T12:00:00.000Z",
  routes,
});

test("parses and whitelists the aggregate schema v2 boundary", () => {
  const parsed = parseTourScenario({
    ...readyV2([
      {
        ...route(),
        ownerWebId: "https://pod.example/profile/card#me",
        aggregate: { ...aggregate(), privateDonors: ["alice", "bob"] },
        track: { ...track(), privatePodUrl: "https://pod.example/private" },
      },
    ]),
    sourceWebIds: ["https://pod.example/profile/card#me"],
  });

  assert.equal(parsed.schemaVersion, 2);
  assert.equal(parsed.routes?.length, 1);
  assert.equal(parsed.routes?.[0].aggregate.contributorCount, 2);
  assert.equal(parsed.routes?.[0].aggregate.walking?.averagePace.unit, "min/km");
  assert.equal(parsed.routes?.[0].aggregate.cycling?.averageSpeed.unit, "km/h");
  assert.equal("sourceWebIds" in parsed, false);
  assert.equal("ownerWebId" in (parsed.routes?.[0] as object), false);
  assert.equal("privateDonors" in (parsed.routes?.[0].aggregate as object), false);
  assert.deepEqual(parsed.routes?.[0].track, track());
});

test("rejects legacy schema v1 instead of exposing individual activities", () => {
  assert.throws(
    () =>
      parseTourScenario({
        schemaVersion: 1,
        revision: "legacy-rev",
        status: "ready",
        updatedAt: null,
        activities: [
          {
            track: track(),
            activitySummary: {
              activityType: "walking",
              completedDate: "2026-08-20",
              distanceKm: 2.3,
              activeMinutes: 30,
              pace: { value: 13.3, unit: "min/km" },
              estimatedSteps: 3100,
              notice: "derived-not-measured",
            },
          },
        ],
      }),
    /Unsupported tour scenario response/
  );
});

test("never exposes stale routes for non-ready states", () => {
  const parsed = parseTourScenario({
    ...readyV2(),
    status: "revoked",
    routes: [{ ...route(), ownerWebId: "https://pod.example/profile/card#me" }],
  });
  assert.equal(parsed.routes, null);
});

test("rejects malformed aggregate counts, units, keys and coordinates", () => {
  assert.throws(
    () =>
      parseTourScenario(
        readyV2([route("route-a", track(), aggregate({ contributorCount: 5 }))])
      ),
    /aggregate counts/
  );
  assert.throws(
    () =>
      parseTourScenario(
        readyV2([
          route("route-a", track(), {
            ...aggregate(),
            walking: {
              ...aggregate().walking,
              averagePace: { value: 13.3, unit: "km/h" },
            },
          }),
        ])
      ),
    /walking pace unit/
  );
  assert.throws(
    () => parseTourScenario(readyV2([route("route key with spaces")])),
    /route key/
  );
  assert.throws(
    () => parseTourScenario(readyV2([route("route-a", track([[[181, 51], [7, 52]]]))])),
    /coordinate/
  );
  assert.throws(
    () => parseTourScenario(readyV2([route("same"), route("same")])),
    /Duplicate/
  );
});

test("accepts and renders route aggregates from one contributor", () => {
  const parsed = parseTourScenario(
    readyV2([
      route(
        "single-contributor-route",
        track(),
        aggregate({
          contributorCount: 1,
          activityCount: 1,
          walking: {
            activityCount: 1,
            averageActiveMinutes: 30,
            averagePace: { value: 13.3, unit: "min/km" },
            averageEstimatedSteps: 3100,
          },
          cycling: null,
        })
      ),
    ])
  );

  assert.equal(
    parsed.routes?.[0].aggregate.contributorCount,
    1
  );

  const markup = renderToStaticMarkup(
    createElement(TourActivityTooltipContent, { route: parsed.routes![0] })
  );
  assert.match(markup, /Contributors/);
  assert.match(markup, />1</);
  assert.match(markup, /Walking/);
  assert.match(markup, /13\.3 min\/km/);
});

test("rejects route aggregates without a contributor", () => {
  assert.throws(
    () =>
      parseTourScenario(
        readyV2([
          route(
            "route-a",
            track(),
            aggregate({ contributorCount: 0 })
          ),
        ])
      ),
    /contributor count/
  );
});

test("accepts a route-level aggregate when walking and cycling subgroups are suppressed", () => {
  const parsed = parseTourScenario(
    readyV2([
      route(
        "same-catalog-route",
        track(),
        aggregate({
          contributorCount: 2,
          activityCount: 2,
          walking: null,
          cycling: null,
        })
      ),
    ])
  );
  const aggregateResult = parsed.routes?.[0].aggregate;
  assert.equal(aggregateResult?.contributorCount, 2);
  assert.equal(aggregateResult?.activityCount, 2);
  assert.equal(aggregateResult?.walking, null);
  assert.equal(aggregateResult?.cycling, null);

  const markup = renderToStaticMarkup(
    createElement(TourActivityTooltipContent, { route: parsed.routes![0] })
  );
  assert.match(markup, /Contributors/);
  assert.match(markup, /Completed tours/);
  assert.match(markup, /Distance/);
  assert.doesNotMatch(markup, /Walking|Cycling|Average pace|Average speed/);
});

test("allows route totals to include a privacy-suppressed activity subgroup", () => {
  const parsed = parseTourScenario(
    readyV2([
      route(
        "mixed-threshold-route",
        track(),
        aggregate({
          contributorCount: 3,
          activityCount: 3,
          walking: null,
          cycling: {
            activityCount: 2,
            averageActiveMinutes: 12.5,
            averageSpeed: { value: 14.9, unit: "km/h" },
          },
        })
      ),
    ])
  );
  assert.equal(parsed.routes?.[0].aggregate.activityCount, 3);
  assert.equal(parsed.routes?.[0].aggregate.walking, null);
  assert.equal(parsed.routes?.[0].aggregate.cycling?.activityCount, 2);
});

test("accepts a privacy-suppressed empty ready result and enforces route limits", () => {
  assert.deepEqual(parseTourScenario(readyV2([])).routes, []);
  assert.throws(
    () =>
      parseTourScenario(
        readyV2(Array.from({ length: 101 }, (_, index) => route(`route-${index}`)))
      ),
    /routes collection/
  );

  const first = Array.from(
    { length: 10_000 },
    (_, index) => [7 + index / 1_000_000, 51] as [number, number]
  );
  const second = Array.from(
    { length: 10_001 },
    (_, index) => [7.1 + index / 1_000_000, 51.1] as [number, number]
  );
  assert.throws(
    () =>
      parseTourScenario(
        readyV2([
          route("route-a", track([first])),
          route("route-b", track([second])),
        ])
      ),
    /too many track points/
  );
});

test("requires a dataspace id and passes each validated instance through", () => {
  const endpoint = "/sync-worker/environmental/scenario";
  assert.equal(
    scenarioUrlWithDataspace(endpoint, "https://solid-dataspace.example/environmental-monitoring/"),
    null
  );
  assert.equal(
    scenarioUrlWithDataspace(
      `${endpoint}?dataspaceId=stadt-wuppertal`,
      "https://solid-dataspace.example/environmental-monitoring/"
    ),
    null
  );
  assert.equal(
    scenarioUrlWithDataspace(
      endpoint,
      "https://solid-dataspace.example/environmental-monitoring/?dataspaceId=test2"
    ),
    "/sync-worker/environmental/scenario?dataspaceId=test2"
  );
  const maxLengthId = `A${"a".repeat(60)}._-`;
  assert.equal(maxLengthId.length, 64);
  assert.equal(
    scenarioUrlWithDataspace(
      endpoint,
      `https://solid-dataspace.example/?dataspaceId=${maxLengthId}`
    ),
    `/sync-worker/environmental/scenario?dataspaceId=${maxLengthId}`
  );
  assert.throws(
    () =>
      scenarioUrlWithDataspace(
        endpoint,
        "https://solid-dataspace.example/?dataspaceId=../../private"
      ),
    /dataspace identifier/
  );
  for (const invalidId of ["-test", "test:2", `A${"a".repeat(64)}`]) {
    assert.throws(
      () =>
        scenarioUrlWithDataspace(
          endpoint,
          `https://solid-dataspace.example/?dataspaceId=${encodeURIComponent(invalidId)}`
        ),
      /dataspace identifier/
    );
  }
});

test("all five instances request the shared feed independently of their Dataspace id", () => {
  for (const id of ["test", "test2", "stadt-wuppertal", "dace", "timberconnect"]) {
    assert.equal(
      sharedScenarioUrl(undefined, `https://solid-dataspace-${id}.tmdt.info/environmental-monitoring/?dataspaceId=${id}`),
      "/sync-worker/environmental/scenario/shared"
    );
  }
  assert.equal(sharedScenarioUrl(undefined, "https://dataspace.example/environmental-monitoring/"),
    "/sync-worker/environmental/scenario/shared");
});

test("localhost uses the deployed shared worker without an instance id or credentials", () => {
  for (const origin of ["http://localhost:5173", "http://127.0.0.1:8080", "http://[::1]:4173"]) {
    assert.equal(sharedScenarioUrl(undefined, `${origin}/environmental-monitoring/`),
      "https://solid-dataspace-test.tmdt.info/sync-worker/environmental/scenario/shared");
  }
  assert.equal(sharedScenarioUrl("https://worker.example/environmental/scenario?dataspaceId=test", "http://localhost:5173/"),
    "https://worker.example/environmental/scenario/shared");
  assert.equal(sharedScenarioUrl("/custom/shared?dataspaceId=test", "http://localhost:5173/?dataspaceId=test2"),
    "/custom/shared");
  for (const url of ["javascript:alert(1)", "https://user:secret@worker.example/shared"]) {
    assert.throws(() => sharedScenarioUrl(url, "http://localhost:5173/"), /Invalid shared/);
  }
});

test("renders aggregate route values without individual completion data", () => {
  const parsed = parseTourScenario(readyV2());
  const markup = renderToStaticMarkup(
    createElement(TourActivityTooltipContent, { route: parsed.routes![0] })
  );

  assert.match(markup, /class="district-hover tour-track-hover"/);
  assert.match(markup, /class="district-hover-title">Solid Tours</);
  assert.equal((markup.match(/<dl class="district-hover-values">/g) ?? []).length, 3);
  assert.match(markup, /Contributors/);
  assert.match(markup, />2</);
  assert.match(markup, /Completed tours/);
  assert.match(markup, /Walking/);
  assert.match(markup, /13\.3 min\/km/);
  assert.match(markup, /~3,100/);
  assert.match(markup, /Cycling/);
  assert.match(markup, /14\.9 km\/h/);
  assert.doesNotMatch(markup, /Calculated from|not measured data|tour-track-hover__notice/);
  assert.doesNotMatch(markup, /Activities|2026-08-20|WebID|profile\/card/);
});

test("renders only the available activity section without a footer", () => {
  for (const mode of ["walking", "cycling"] as const) {
    const otherMode = mode === "walking" ? "cycling" : "walking";
    const parsed = parseTourScenario(readyV2([
      route("route-a", track(), aggregate({ activityCount: 2, [otherMode]: null })),
    ]));
    const markup = renderToStaticMarkup(
      createElement(TourActivityTooltipContent, { route: parsed.routes![0] })
    );

    assert.equal((markup.match(/<section /g) ?? []).length, 1);
    assert.match(markup, mode === "walking" ? /aria-label="Walking"/ : /aria-label="Cycling"/);
    assert.doesNotMatch(markup, mode === "walking" ? /Cycling|km\/h/ : /Walking|min\/km|steps/);
    assert.doesNotMatch(markup, /Calculated from|tour-track-hover__notice/);
    assert.equal(parsed.routes![0].aggregate.notice, "derived-not-measured");
  }
});

test("keeps German labels and localized values in the shared tooltip layout", (context) => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  context.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: { search: "?lang=de" }, get parent() { return this; } },
  });

  const parsed = parseTourScenario(readyV2());
  const markup = renderToStaticMarkup(
    createElement(I18nProvider, {
      language: "de",
      children: createElement(TourActivityTooltipContent, { route: parsed.routes![0] }),
    })
  );

  assert.match(markup, /class="district-hover-title">Solid Tours</);
  assert.match(markup, /Abgeschlossene Touren/);
  assert.match(markup, /aria-label="Gehen"/);
  assert.match(markup, /aria-label="Radfahren"/);
  assert.match(markup, /Durchschnittlich geschätzte Schritte/);
  assert.match(markup, /~3\.100/);
  assert.match(markup, /13,3 min\/km/);
  assert.match(markup, /14,9 km\/h/);
  assert.doesNotMatch(markup, /Calculated from|Aus den geplanten Routen|tour-track-hover__notice/);
});

test("shows aggregate routes only with the Movement sensor type", () => {
  const routes = parseTourScenario(readyV2()).routes;
  const labels = VISUALIZATION_DATASETS.map(({ label }) => label);
  assert.deepEqual(labels, ["Weather stations", "Soil sensors", "Movement"]);
  assert.equal(getVisibleTourRoutes("weatherStations", routes), null);
  assert.equal(getVisibleTourRoutes("soilSensors", routes), null);
  assert.equal(getVisibleTourRoutes("bicycleSensors", routes), routes);
});

test("keeps the existing combined Movement count and speed presentation", () => {
  const movementMetrics = getMetricsForDataset("bicycleSensors");
  assert.deepEqual(
    movementMetrics.map(({ key, label }) => ({ key, label })),
    [{ key: "bicycleCount", label: "Count & speed" }]
  );
  assert.equal(getMetricColor("bicycleCount", 8), "#fee2e2");
  assert.equal(getMetricColor("bicycleCount", 30), "#f87171");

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

test("keeps Solid Tours details out of the sidebar", () => {
  const sidebarSource = readFileSync(
    new URL("../../components/sidebar/Sidebar.tsx", import.meta.url),
    "utf8"
  );
  assert.doesNotMatch(sidebarSource, /TourActivity|tourScenario|Solid Tours/);
});

test("collects stable route-keyed segments and keeps them above districts", () => {
  const parsed = parseTourScenario(
    readyV2([
      route("route-a", track([
        [[7.1, 51.1], [7.11, 51.11]],
        [[7.12, 51.12], [7.13, 51.13]],
      ])),
      route("route-b", track([[[7.2, 51.2], [7.21, 51.21]]])),
    ])
  );
  const segments = collectTourTrackSegments(parsed.routes);
  assert.deepEqual(
    segments.map(({ routeKey, routeIndex, segmentIndex }) => [
      routeKey,
      routeIndex,
      segmentIndex,
    ]),
    [
      ["route-a", 0, 0],
      ["route-a", 0, 1],
      ["route-b", 1, 0],
    ]
  );
  assert.equal(TOUR_TRACK_PANE.name, "solid-tours-tracks");
  assert.ok(TOUR_TRACK_PANE.zIndex > LEAFLET_OVERLAY_PANE_Z_INDEX);
  assert.ok(TOUR_TRACK_PANE.zIndex < 600);
});
