export function monitoringCacheUrl(source: string, currentHref: string, configuredBase?: string): string {
  const current = new URL(currentHref);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(current.hostname);
  const base = configuredBase || (local ? "https://solid-dataspace-test.tmdt.info/sync-worker/public-cache" : "/sync-worker/public-cache");
  const target = new URL(`${base.replace(/\/+$/, "")}/monitoring`, current.origin);
  if (!["https:", "http:"].includes(target.protocol) || target.username || target.password || target.search || target.hash) {
    throw new Error("Invalid public monitoring cache URL.");
  }
  target.searchParams.set("source", source);
  return target.href;
}

export async function fetchMonitoringWithCache(source: string, options: RequestInit = {}, {
  fetchImpl = globalThis.fetch, currentHref = window.location.href, configuredBase,
  timeoutMs = 2500,
}: { fetchImpl?: typeof fetch; currentHref?: string; configuredBase?: string; timeoutMs?: number } = {}): Promise<Response> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, timeoutMs);
  options.signal?.addEventListener("abort", abort, { once: true });
  try {
    options.signal?.throwIfAborted();
    const response = await fetchImpl(monitoringCacheUrl(source, currentHref, configuredBase), {
      credentials: "omit", cache: "no-store", signal: controller.signal,
    });
    if (response.ok && response.headers.get("content-type")?.includes("application/json")) {
      return new Response(await response.text(), { headers: { "Content-Type": "application/json" } });
    }
    await response.body?.cancel();
  } catch {
    // Rolling deployment, cold worker, offline cache: retain direct public reads.
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
  options.signal?.throwIfAborted();
  return fetchImpl(source, { ...options, credentials: "omit", cache: "no-store" });
}

export function fetchPublicMonitoringResource(source: string, options?: RequestInit): Promise<Response> {
  return fetchMonitoringWithCache(source, options, { configuredBase: import.meta.env?.VITE_PUBLIC_CACHE_URL });
}
