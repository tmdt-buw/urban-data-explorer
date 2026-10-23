import assert from "node:assert/strict";
import test from "node:test";
import { communityArchiveFromUrls, latestDwdResource, listWeatherResources, loadCommunitySnapshot, loadCommunityWindow, mergeCommunitySnapshots, snapshotsForWindow } from "./weatherArchive";
import { parseCommunityWeather } from "./weatherSourceAdapters";
import { buildWeatherTimeline, selectWeatherFrame } from "./weatherTimeline";
import { findDistrictForCoordinates } from "../sensors/sensorGeo";
import { readFileSync } from "node:fs";

const base = "https://pod.example/measurements/";
const file = (stamp: string) => base + `wuppertal-${stamp}.json`;
const row = (timestamp = "2026-10-01 10:06:00", lat = "51.244", lon = "7.102") => ({
  timestamp, sensor: { id: 17450, sensor_type: { name: "BME280" } },
  location: { latitude: lat, longitude: lon, indoor: 0, exact_location: 0 },
  sensordatavalues: [{ value_type: "temperature", value: "12" }, { value_type: "humidity", value: "70" }],
});

test("archive discovery uses RDF containment, resolves relative IRIs and ignores unrelated subjects", async t => {
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    assert.equal(init.credentials, "omit"); assert.equal(init.cache, "no-store");
    const response = new Response(`@prefix x: <http://www.w3.org/ns/ldp#>.
<> x:contains <wuppertal-20261001T100715Z.json>, <wuppertal-20260704T044012Z.json>, <https://elsewhere.example/x.json>.
<ignored.json> a x:Resource.`, { headers: { "Content-Type": "text/turtle" } });
    Object.defineProperty(response, "url", { value: base });
    return response;
  });
  const archive = communityArchiveFromUrls(await listWeatherResources(base), base);
  assert.deepEqual(archive.map(f => f.url), [file("20260704T044012Z"), file("20261001T100715Z")]);
});
test("new files are discovered on refresh; invalid dates, nested paths and other origins are rejected", () => {
  const urls = [file("20261001T100715Z"), file("20260230T100715Z"), file("20260704T044012Z"), file("20261001T100715Z")];
  const archive = communityArchiveFromUrls([...urls, base + "sub/wuppertal-20261002T100000Z.json", "https://evil.example/wuppertal-20261002T100000Z.json"], base);
  assert.equal(archive.length, 2);
  assert.equal(communityArchiveFromUrls([...urls, file("20261002T100000Z")], base).at(-1)!.url, file("20261002T100000Z"));
});
test("DWD chooses greatest measurement end date, not first entry or lexicographically greatest start date", () => {
  const old = base + "produkt_klima_tag_20250330_20260929_05717.csv";
  const latest = base + "produkt_klima_tag_20250329_20260930_05717.csv";
  assert.equal(latestDwdResource([old, base + "produkt_klima_tag_20250330_20261001_13700.csv", latest], base, "05717"), latest);
  assert.throws(() => latestDwdResource([], base, "05717"));
});
test("failed listing propagates instead of falling back to fixed July data", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response("Forbidden", { status: 403 }));
  await assert.rejects(listWeatherResources(base), /403/);
});
test("window selection includes near-boundary uploads and Berlin midnight around DST, without downloading the whole archive", () => {
  const archive = communityArchiveFromUrls(["20260704T044012Z", "20261024T220700Z", "20261025T220700Z", "20261026T000700Z", "20261026T020700Z"].map(file), base);
  assert.deepEqual(snapshotsForWindow(archive, Date.parse("2026-10-25T00:00:00Z"), "day").map(f => f.url), archive.slice(1, 4).map(f => f.url));
  assert.equal(snapshotsForWindow(archive, Date.parse("2026-07-04T04:00:00Z"), "hour").length, 1);
  assert.equal(snapshotsForWindow(archive, NaN, "hour").length, 0);
});
test("history is deduplicated, retains gaps and uses historical positions rather than future sensor locations", () => {
  const before = parseCommunityWeather([row("2026-07-04 04:30:00")]);
  const after = parseCommunityWeather([row("2026-07-04 06:30:00", "51.3329", "7.3412")]);
  const merged = mergeCommunitySnapshots([before, after, before]);
  assert.equal(merged[0].observations!.length, 2);
  const timeline = buildWeatherTimeline(merged, "hour");
  const early = selectWeatherFrame(timeline, Date.parse("2026-07-04T04:00:00Z"))[0];
  assert.deepEqual(early.station.location, { lat: 51.244, lon: 7.102 });
  assert.equal(selectWeatherFrame(timeline, Date.parse("2026-07-04T05:00:00Z"))[0].observation.values.air_temperature, null);
  const late = selectWeatherFrame(timeline, Date.parse("2026-07-04T06:00:00Z"))[0];
  const geo = JSON.parse(readFileSync(new URL("../../../public/wuppertal_bezirke.geojson", import.meta.url), "utf8"));
  assert.ok(findDistrictForCoordinates(early.station.location.lat, early.station.location.lon, geo));
  assert.equal(findDistrictForCoordinates(late.station.location.lat, late.station.location.lon, geo), null);
});
test("snapshot cache avoids repeat downloads; failed files remain retryable and empty snapshots are valid", async t => {
  let calls = 0;
  t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return calls <= 3 ? new Response("Unavailable", { status: 503 }) : new Response("[]");
  });
  const snapshot = { url: base + "retry.json", time: 0 };
  const failed = await loadCommunityWindow([snapshot], new AbortController().signal);
  assert.deepEqual(failed.failedFiles, [snapshot.url]);
  assert.equal(calls, 3);
  const retried = await loadCommunityWindow([snapshot], new AbortController().signal);
  assert.deepEqual(retried, { stations: [], failedFiles: [] });
  await loadCommunitySnapshot(snapshot);
  assert.equal(calls, 4);
});
test('transient cache failures recover automatically without retrying successful files', async () => {
  const attempts = new Map<string, number>();
  const snapshots = ['stable', 'busy', 'network'].map(name => ({url: base + name + '-recovery.json', time: 0,
    readText: async (url: string) => {
      const n = (attempts.get(url) ?? 0) + 1; attempts.set(url, n);
      if (name === 'busy' && n < 3) throw Object.assign(Error('Busy'), {status: 503});
      if (name === 'network' && n < 2) throw new TypeError('Failed to fetch');
      return JSON.stringify([row()]);
    }}));
  const result = await loadCommunityWindow(snapshots, new AbortController().signal);
  assert.deepEqual(result.failedFiles, []); assert.equal(result.stations.length, 1);
  assert.deepEqual([...attempts.values()], [1, 3, 2]);
  assert.equal(result.stations[0].observations!.length, 1);
});
test('denied, removed and invalid history files do not discard other observations or trigger automatic retries', async t => {
  t.mock.method(console, 'warn', () => {});
  const attempts = new Map<string, number>();
  const snapshots = ['good', 'denied', 'removed', 'invalid'].map(name => ({url: base + name + '-partial.json', time: 0,
    readText: async (url: string) => {
      attempts.set(url, (attempts.get(url) ?? 0) + 1);
      if (name === 'denied' || name === 'removed') throw Object.assign(Error(name), {status: name === 'denied' ? 403 : 404});
      return name === 'invalid' ? '{broken' : JSON.stringify([row()]);
    }}));
  const result = await loadCommunityWindow(snapshots, new AbortController().signal);
  assert.deepEqual(new Set(result.failedFiles), new Set(snapshots.slice(1).map(s => s.url)));
  assert.equal(result.stations[0].observation.values.air_temperature, 12);
  assert.ok([...attempts.values()].every(n => n === 1));
});
test('navigation aborts retry backoff without issuing another request', async () => {
  const controller = new AbortController(); let calls = 0;
  const pending = loadCommunityWindow([{url: base + 'abort-backoff.json', time: 0, readText: async () => {
    calls++;setTimeout(() => controller.abort(), 10);throw Object.assign(Error('Busy'), {status: 503});
  }}], controller.signal);
  await assert.rejects(pending, {name: 'AbortError'});assert.equal(calls, 1);
});
test("archive downloads are limited to four concurrent requests", async t => {
  let active = 0; let peak = 0;
  t.mock.method(globalThis, "fetch", async () => {
    active++; peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 5)); active--;
    return new Response(JSON.stringify([row()]));
  });
  const result = await loadCommunityWindow(Array.from({ length: 12 }, (_, i) => ({ url: base + `bounded-${i}.json`, time: i })), new AbortController().signal);
  assert.equal(peak, 4); assert.equal(result.failedFiles.length, 0); assert.equal(result.stations[0].observations!.length, 1);
});
test("aborted navigation stops queued downloads and never reports a completed window", async t => {
  const controller = new AbortController(); let calls = 0;
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    calls++;
    return new Promise<Response>((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason), { once: true }));
  });
  const loading = loadCommunityWindow(Array.from({ length: 12 }, (_, i) => ({ url: base + `cancelled-${i}.json`, time: i })), controller.signal);
  controller.abort();
  await assert.rejects(loading, { name: "AbortError" }); assert.equal(calls, 4);
});

test('catalog archive cache is scoped to the registry snapshot, so revoked access is rechecked', async () => {
  let calls = 0;
  const snapshot = { url: base + 'registry-scoped.json', time: 0, cacheScope: 'city|revision-one',
    readText: async () => { calls++; return '[]'; } };
  await loadCommunitySnapshot(snapshot);
  await loadCommunitySnapshot(snapshot);
  assert.equal(calls, 1);
  await assert.rejects(loadCommunitySnapshot({ ...snapshot, cacheScope: 'other-city|revision-two', readText: async () => { throw Error('Forbidden'); } }), /Forbidden/);
});
