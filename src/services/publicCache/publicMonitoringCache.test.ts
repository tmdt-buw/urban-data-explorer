import assert from "node:assert/strict";
import test from "node:test";
import { fetchMonitoringWithCache, monitoringCacheUrl } from "./publicMonitoringCache";

const source = "https://pod.example/public/weather.json";
const currentHref = "https://solid-dataspace-test2.tmdt.info/environmental-monitoring/";

test("monitoring cache targets the shared worker on localhost and the same-origin proxy in production", () => {
  assert.equal(new URL(monitoringCacheUrl(source, currentHref)).origin, new URL(currentHref).origin);
  assert.equal(new URL(monitoringCacheUrl(source, "http://localhost:5173/")).origin, "https://solid-dataspace-test.tmdt.info");
  assert.equal(new URL(monitoringCacheUrl(source, currentHref, "https://worker.example/public-cache")).pathname, "/public-cache/monitoring");
  assert.equal(new URL(monitoringCacheUrl(source, currentHref)).searchParams.get("source"), source);
  assert.throws(() => monitoringCacheUrl(source, currentHref, "https://user:secret@worker.example"));
});

test("warm monitoring cache returns complete source text without a second upstream fetch or credentials", async () => {
  const calls: string[] = [];
  const response = await fetchMonitoringWithCache(source, { credentials: "include" }, { currentHref,
    fetchImpl: (async (input, init) => {
      calls.push(String(input));
      assert.equal(init?.credentials, "omit");
      return Response.json({ temperature: 21 });
    }) as typeof fetch });
  assert.equal(calls.length, 1);
  assert.deepEqual(await response.json(), { temperature: 21 });
});

for (const status of [404, 403, 503, 500]) test(`cache HTTP ${status} falls back to the direct public source`, async () => {
  const calls: string[] = [];
  const response = await fetchMonitoringWithCache(source, {}, { currentHref,
    fetchImpl: (async (input, init) => {
      calls.push(String(input));
      assert.equal(init?.credentials, "omit");
      return calls.length === 1 ? new Response("error", { status }) : Response.json({ fallback: true });
    }) as typeof fetch });
  assert.equal(calls[1], source);
  assert.deepEqual(await response.json(), { fallback: true });
});

test("HTML fallback pages are not treated as monitoring data", async () => {
  let count = 0;
  const response = await fetchMonitoringWithCache(source, {}, { currentHref,
    fetchImpl: (async () => ++count === 1 ? new Response("<html/>", { headers: { "Content-Type": "text/html" } }) : Response.json({ ok: true })) as typeof fetch });
  assert.equal(count, 2);
  assert.deepEqual(await response.json(), { ok: true });
});

test("cache timeout falls back; caller cancellation does not start another request", async () => {
  let count = 0;
  const fetchImpl = (async (_url: unknown, init: RequestInit) => {
    if (++count > 1) return Response.json({ ok: true });
    return new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new Error("abort")), { once: true }));
  }) as typeof fetch;
  await fetchMonitoringWithCache(source, {}, { currentHref, fetchImpl, timeoutMs: 5 });
  assert.equal(count, 2);
  count = 0;
  await assert.rejects(fetchMonitoringWithCache(source, { signal: AbortSignal.abort() }, { currentHref, fetchImpl }));
  assert.equal(count, 0);
});
