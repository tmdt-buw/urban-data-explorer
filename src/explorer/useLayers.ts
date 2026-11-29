import { useEffect, useRef, useState } from "react";
import { selectionKey } from "./model";
import type { Dataset, LayerData, LayerState, MapView, Selection } from "./model";

export const API = "/urban-data-explorer/api/";
type LayerInput = Selection & { view?: MapView; local?: LayerData; metadataPartial?: boolean };
type Request = {
  input: LayerInput; cacheKey: string; revision: string; force: boolean;
  state: LayerState; controller?: AbortController;
};

function waitForRetry(delay: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, delay);
    signal.addEventListener("abort", abort, { once: true });
  });
}

async function loadLayer(input: LayerInput, force: boolean, signal: AbortSignal): Promise<LayerData> {
  const params = new URLSearchParams({ metric: input.metric });
  if (input.view) { params.set("bbox", input.view.bounds.join(",")); params.set("zoom", String(input.view.zoom)); }
  if (input.date) params.set("date", input.date);
  if (force) params.set("refresh", "1");
  const url = API + "layers/" + encodeURIComponent(input.id) + "?" + params;
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { credentials: "omit", signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]) });
    if (response.status === 503 && attempt < 7) {
      await waitForRetry(Math.min(4000, 800 * (attempt + 1)), signal);
      continue;
    }
    if (!response.ok) throw Error("Source unavailable");
    const data: LayerData = await response.json();
    if (data.type !== "FeatureCollection" || data.datasetId !== input.id) throw Error("Unexpected layer");
    return data;
  }
}

// Previews and pinned layers share a download while their request parameters match.
export class LayerRequests {
  private jobs = new Map<string, Request>();
  private cache = new Map<string, { time: number; data: LayerData }>();
  private running = 0;

  private readonly publish: (layers: Record<string, LayerState>) => void;
  constructor(publish: (layers: Record<string, LayerState>) => void) { this.publish = publish; }

  update(inputs: LayerInput[], revision: string, force: boolean) {
    const next = new Map<string, Request>();
    for (const input of inputs) {
      const key = selectionKey(input);
      const cacheKey = JSON.stringify([revision, key, input.view, !!input.metadataPartial]);
      const existing = this.jobs.get(key);
      if (existing?.cacheKey === cacheKey && existing.input.local === input.local && (!force || input.local)) {
        next.set(key, existing);
        continue;
      }
      const cached = this.cache.get(cacheKey);
      const data = input.local ?? (!force && cached && Date.now() - cached.time < 60000 ? cached.data : undefined);
      const previous = existing?.revision === revision ? existing.state.data : undefined;
      next.set(key, { input, revision, cacheKey, force, state: data ? { status: "ready", data } : { status: "loading", data: previous } });
    }
    for (const [key, job] of this.jobs) {
      if (next.get(key) !== job) job.controller?.abort();
    }
    this.jobs = next;
    this.notify();
    this.pump();
  }

  clear() {
    for (const job of this.jobs.values()) job.controller?.abort();
    this.jobs.clear();
    this.cache.clear();
  }

  private notify() {
    this.publish(Object.fromEntries(Array.from(this.jobs, ([key, job]) => [key, job.state])));
  }

  private pump() {
    for (const [key, job] of this.jobs) {
      if (this.running >= 2) break;
      if (job.state.status !== "loading" || job.controller) continue;
      job.controller = new AbortController();
      this.running++;
      void this.read(key, job, job.controller.signal);
    }
  }

  private async read(key: string, job: Request, signal: AbortSignal) {
    try {
      const data = await loadLayer(job.input, job.force, signal);
      if (this.jobs.get(key) !== job) return;
      this.cache.delete(job.cacheKey);
      this.cache.set(job.cacheKey, { time: Date.now(), data });
      if (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value!);
      job.state = { status: "ready", data };
    } catch {
      if (this.jobs.get(key) !== job) return;
      const old = job.state.data;
      job.state = { status: "error", data: old && { ...old, warnings: [...new Set([...old.warnings, "refresh-failed"])] } };
    } finally {
      this.running--;
      if (this.jobs.get(key) === job) this.notify();
      this.pump();
    }
  }
}

export function useLayers(selections: Selection[], revision: string, retry: number, view: MapView, datasets: Dataset[]) {
  const [layers, setLayers] = useState<Record<string, LayerState>>({});
  const [requests] = useState(() => new LayerRequests(setLayers));
  const lastRetry = useRef(retry);
  useEffect(() => () => requests.clear(), [requests]);
  useEffect(() => {
    const inputs: LayerInput[] = selections.flatMap(s => {
      const dataset = datasets.find(d => d.key === s.id);
      if (!dataset?.available) return [];
      return [{ ...s, view: dataset.viewport ? view : undefined, local: dataset.local?.data, metadataPartial: dataset.sourceMetadataPartial }];
    });
    requests.update(inputs, revision, retry !== lastRetry.current);
    lastRetry.current = retry;
  }, [selections, datasets, revision, retry, view, requests]);
  return layers;
}
