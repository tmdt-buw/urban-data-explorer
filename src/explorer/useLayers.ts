import { useEffect, useRef, useState } from "react";
import { selectionKey } from "./model";
import type { LayerData, LayerState, Selection, MapView, Dataset } from "./model";
export const API = "/urban-data-explorer/api/";
export function useLayers(
  selections: Selection[],
  revision: string,
  retry: number,
  view: MapView,
  datasets: Dataset[],
) {
  const cache = useRef(new Map<string, { time: number; data: LayerData }>());
  const [layers, setLayers] = useState<Record<string, LayerState>>({});
  const lastRetry = useRef(retry);
  const signature = JSON.stringify(selections.map(s => ({...s,
    ...(datasets.find(d => d.key === s.id)?.viewport ? {view} : {})
  })));
  useEffect(() => {
    const controller = new AbortController();
    const items: (Selection & {view?: MapView})[] = JSON.parse(signature);
    const force = lastRetry.current !== retry;
    lastRetry.current = retry;
    let cursor = 0;
    setLayers((old) =>
      Object.fromEntries(
        items.map((s) => [
          selectionKey(s),
          old[selectionKey(s)] ?? { status: "loading" },
        ]),
      ),
    );
    async function read(s: Selection & {view?: MapView}) {
      const local = datasets.find(d => d.key === s.id)?.local;
      if (local) {
        setLayers(old => ({...old, [selectionKey(s)]: {status: "ready", data: local.data}}));
        return;
      }
      const key = selectionKey(s),
        cacheKey = revision + "|" + key + "|" + JSON.stringify(s.view ?? null),
        cached = cache.current.get(cacheKey);
      if (!force && cached && Date.now() - cached.time < 60000) {
        setLayers((old) => ({
          ...old,
          [key]: { status: "ready", data: cached.data },
        }));
        return;
      }
      setLayers((old) => ({
        ...old,
        [key]: { status: "loading", data: old[key]?.data },
      }));
      try {
        let response: Response | undefined;
        for (let attempt = 0; attempt < 8; attempt++) {
          response = await fetch(
            API +
              "layers/" +
              encodeURIComponent(s.id) +
              "?" +
              new URLSearchParams({
                metric: s.metric,
                ...(s.view ? { bbox: s.view.bounds.join(","), zoom: String(s.view.zoom) } : {}),
                ...(force ? { refresh: "1" } : {}),
                ...(s.date ? { date: s.date } : {}),
              }),
            { credentials: "omit", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]) },
          );
          if (response.status !== 503) break;
          if (attempt < 7)
            await new Promise<void>((resolve, reject) => {
              const timer = setTimeout(resolve, Math.min(4000, 800 * (attempt + 1)));
              controller.signal.addEventListener(
                "abort",
                () => {
                  clearTimeout(timer);
                  reject(new DOMException("Aborted", "AbortError"));
                },
                { once: true },
              );
            });
        }
        if (!response?.ok) throw Error("Source unavailable");
        const data: LayerData = await response.json();
        if (data.type !== "FeatureCollection" || data.datasetId !== s.id)
          throw Error("Unexpected layer");
        if (controller.signal.aborted) return;
        cache.current.set(cacheKey, { time: Date.now(), data });
        while (cache.current.size > 24)
          cache.current.delete(cache.current.keys().next().value!);
        setLayers((old) => ({ ...old, [key]: { status: "ready", data } }));
      } catch {
        if (!controller.signal.aborted)
          setLayers((old) => ({
            ...old,
            [key]: {
              status: "error",
              data: old[key]?.data
                ? {
                    ...old[key].data!,
                    warnings: [...old[key].data!.warnings, "refresh-failed"],
                  }
                : undefined,
            },
          }));
      }
    }
    void Promise.all(
      Array.from({ length: Math.min(2, items.length) }, async () => {
        while (cursor < items.length && !controller.signal.aborted)
          await read(items[cursor++]);
      }),
    );
    return () => controller.abort();
  }, [signature, revision, retry, datasets]);
  return layers;
}
