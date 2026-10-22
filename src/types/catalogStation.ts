export type StationKind = "weather" | "water" | "soil" | "bicycle";
export type StationStatus = "loading" | "available" | "stale" | "no-data" | "unavailable" | "invalid";
export type CatalogStation = {
  id: string; name: string; kind: StationKind; lat: number; lon: number;
  provider: string; locationAccuracy: string; locationSource: string;
  maxAgeSeconds: number; lastObservedAt: string | null;
};
export type StationPresence = CatalogStation & {
  catalogUrl: string; sourceId: string; sourceUrl: string; podName: string;
  status: StationStatus;
};
