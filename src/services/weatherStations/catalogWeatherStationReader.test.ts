import assert from "node:assert/strict";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { loadCatalogWeatherStationFromFile } from "./catalogWeatherStationReader";
import { mapCatalogWeatherStationToModel } from "./catalogWeatherStationMapper";
import { readWeatherJson } from "./readWeatherJson";
import { CATALOG_WEATHER_STATIONS } from "../../config/catalogWeatherStations";

const path = "https://pod.example/public/weather.json";
const raw = { profile: "Garten °C", entries: [{ captured_at: "2026-09-01T12:00:00Z", measurements: {
  temperature: { state: "21", attributes: { unit_of_measurement: "°C", friendly_name: "Garten" } },
  humidity: { state: "50" },
  air_pressure: { state: "101000", attributes: { unit_of_measurement: "Pa" } },
} }] };
const gzipResponse = (bytes = gzipSync(JSON.stringify(raw))) => new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/gzip" } });

test("stored gzip preserves all values and station coordinates", async () => {
  const calls: string[] = [];
  const result = await loadCatalogWeatherStationFromFile(path, { preferGzip: true, fetchResource: async url => {
    calls.push(url); return gzipResponse();
  } });
  assert.deepEqual(result, raw);
  assert.deepEqual(calls, [path + ".gz"]);
  const config = CATALOG_WEATHER_STATIONS[0];
  assert.equal(config.preferGzip, true);
  const model = mapCatalogWeatherStationToModel(result, config);
  assert.deepEqual(model.station.location, { lat: config.lat, lon: config.lon, altM: undefined });
  assert.equal(model.observation.values.reported_pressure, 1010);
});

test("decoded cache JSON is accepted at a gzip URL without double decompression", async () => {
  const result = await loadCatalogWeatherStationFromFile(path + ".gz", { preferGzip: true, fetchResource: async url => {
    assert.equal(url, path + ".gz");
    return new Response(JSON.stringify(raw), { headers: { "Content-Type": "application/json", "Content-Encoding": "gzip" } });
  } });
  assert.deepEqual(result, raw);
});

test("missing gzip falls back to legacy JSON during rollout", async () => {
  const calls: string[] = [];
  const result = await loadCatalogWeatherStationFromFile(path, { preferGzip: true, fetchResource: async url => {
    calls.push(url); return calls.length === 1 ? new Response(null, { status: 404 }) : Response.json(raw);
  } });
  assert.deepEqual(result, raw);
  assert.deepEqual(calls, [path + ".gz", path]);
});

for (const status of [401, 403, 500, 503]) test(`gzip HTTP ${status} never silently resurrects stale legacy data`, async () => {
  const calls: string[] = [];
  await assert.rejects(loadCatalogWeatherStationFromFile(path, { preferGzip: true, fetchResource: async url => {
    calls.push(url); return new Response(null, { status });
  } }));
  assert.deepEqual(calls, [path + ".gz"]);
});

test("truncated gzip fails rather than returning an old history", async () => {
  const calls: string[] = [];
  const bytes = gzipSync(JSON.stringify(raw));
  await assert.rejects(loadCatalogWeatherStationFromFile(path, { preferGzip: true, fetchResource: async url => {
    calls.push(url); return gzipResponse(bytes.subarray(0, bytes.length - 8));
  } }));
  assert.equal(calls.length, 1);
});

test("gzip expansion limit is enforced", async () => {
  const bytes = gzipSync(JSON.stringify({ padding: "x".repeat(10000) }));
  assert.ok(bytes.length < 200);
  await assert.rejects(readWeatherJson(gzipResponse(bytes), 200), /size limit/);
});

test("plain JSON stations continue to use their original URL", async () => {
  const result = await loadCatalogWeatherStationFromFile(path, { fetchResource: async url => {
    assert.equal(url, path); return Response.json(raw);
  } });
  assert.deepEqual(result, raw);
});
