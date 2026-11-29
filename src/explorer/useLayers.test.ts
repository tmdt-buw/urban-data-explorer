import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { LayerRequests } from "./useLayers";
import { selectionKey, type LayerState } from "./model";

test("a changing preview shares pinned requests and preserves the two-download limit", async t => {
  const calls: { id: string; signal: AbortSignal; complete: () => void }[] = [];
  t.mock.method(globalThis, "fetch", (resource: string, init: RequestInit) => {
    const url = new URL(resource, "https://example.test");
    const id = url.pathname.split("/").at(-1)!;
    const signal = init.signal!;
    return new Promise<Response>((resolve, reject) => {
      calls.push({id, signal, complete: () => resolve(Response.json({datasetId:id, type:"FeatureCollection", warnings:[]}))});
      signal.addEventListener("abort", () => reject(signal.reason), {once:true});
    });
  });
  const input = (id: string) => ({id, metric:"P2", date:""});
  const a = input("pinned"), b = input("old-preview"), c = input("new-preview");
  let state: Record<string, LayerState> = {};
  const requests = new LayerRequests(layers => { state = layers; });
  t.after(() => requests.clear());
  requests.update([a], "registry", false);
  requests.update([b, a], "registry", false);
  requests.update([c, a], "registry", false);
  assert.deepEqual(calls.map(c => c.id), [a.id, b.id]);
  assert.equal(calls[0].signal.aborted, false);
  assert.equal(calls[1].signal.aborted, true);
  await setImmediate();
  assert.deepEqual(calls.map(c => c.id), [a.id, b.id, c.id]);
  requests.update([a, c], "registry", false);
  calls[0].complete();
  calls[2].complete();
  await setImmediate();
  assert.equal(state[selectionKey(a)].status, "ready");
  assert.equal(state[selectionKey(c)].status, "ready");
  assert.equal(state[selectionKey(b)], undefined);
  requests.update([a], "registry", false);
  requests.update([a, c], "registry", false);
  assert.equal(calls.length, 3);
  requests.update([a], "registry", true);
  assert.equal(calls.length, 4);
  requests.update([], "registry", false);
  assert.equal(calls[3].signal.aborted, true);
  await setImmediate();
  assert.deepEqual(state, {});
});
