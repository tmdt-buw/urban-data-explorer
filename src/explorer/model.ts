import type { FeatureCollection, Geometry } from "geojson";
export type Theme =
  | "map"
  | "population"
  | "weather"
  | "air"
  | "soil"
  | "water"
  | "movement"
  | "nature"
  | "own";
export type Metric = {
  key: string;
  de: string;
  en: string;
  unit: string;
  limits: number[] | null;
};
export type Program = {
  language: string; entrypoint: string; sha256: string;
  sources: {name: string; code: string}[];
  parameters: Record<string, unknown>; contract: Record<string, string>;
};
export type Dataset = {
  key: string;
  dataset: string;
  theme: Theme;
  program: string;
  label: string;
  icon?: "school" | "children" | "chart";
  color?: string;
  searchTerms?: string[];
  viewport?: boolean;
  minZoom?: number;
  coverageNote?: { de: string; en: string };
  title: string;
  description: string;
  recordUrl: string;
  pod: string;
  available: boolean;
  sourceMetadataPartial?: boolean;
  webSource?: import("../chat/types").WebSource;
  accessRights?: "public" | "restricted" | "unknown" | "local";
  local?: {data: LayerData; program: Program; report: import("./localImport").ImportReport; inputSha256: string};
  metrics: Metric[];
  files: string[];
  helperFiles: string[];
  schemas: string[];
  historyCount: number;
  period?: "month" | "year";
  stations: { id: string; name: string; lat: number; lon: number }[];
};
export type Selection = { id: string; metric: string; date: string };
export type Properties = {
  name: string;
  value: number | null;
  status: string;
  measuredAt: string | null;
  latestMeasuredAt?: string | null;
  history: { time: string; value: number }[];
  attributes?: Record<string, string | number>;
  measurementPeriod?: string;
  intervalStart?: string;
  intervalEnd?: string;
};
export type LayerData = FeatureCollection<Geometry, Properties> & {
  period: string;
  warnings: string[];
  metric: Metric;
  sourceFiles: string[];
  program: string;
  generatedAt: string;
  datasetId: string;
  provenance: { aggregation: string };
  statistics?: AnnualStatistics;
};
export type LayerState = {
  status: "loading" | "ready" | "error";
  data?: LayerData;
};
export type ExplorerState = { active: Selection[]; preview: Selection | null };
export const initialState: ExplorerState = { active: [], preview: null };
export type Action =
  | { type: "preview" | "pin" | "tap"; selection: Selection }
  | { type: "show"; id: string; metric?: string; defaultMetric: string }
  | { type: "remove"; id: string }
  | { type: "close" }
  | { type: "clear" }
  | { type: "configure"; selection: Selection };
export function reducer(state: ExplorerState, action: Action): ExplorerState {
  if (action.type === "show") {
    const previous = state.active.find(s => s.id === action.id);
    const next = {id:action.id, metric:action.metric ?? previous?.metric ?? action.defaultMetric, date:previous?.date ?? ""};
    return {active:previous ? state.active.map(s => s.id === action.id ? next : s) : [...state.active,next], preview:null};
  }
  if (action.type === "clear") return initialState;
  if (action.type === "close") return { ...state, preview: null };
  if (action.type === "remove")
    return {
      active: state.active.filter((s) => s.id !== action.id),
      preview: state.preview?.id === action.id ? null : state.preview,
    };
  if (action.type === "configure")
    return {
      active: state.active.map((s) =>
        s.id === action.selection.id ? action.selection : s,
      ),
      preview:
        state.preview?.id === action.selection.id
          ? action.selection
          : state.preview,
    };
  const selected = action.selection,
    exists = state.active.some((s) => s.id === selected.id);
  if (action.type === "preview")
    return { ...state, preview: exists ? null : selected };
  if (exists) return reducer(state, { type: "remove", id: selected.id });
  if (action.type === "tap" && state.preview?.id !== selected.id)
    return { ...state, preview: selected };
  return { active: [...state.active, selected], preview: null };
}
export const selectionKey = (s: Selection) => `${s.id}|${s.metric}|${s.date}`;
export const COLORS = ["#c5ddff", "#78b2fa", "#3284e5", "#1a5db5", "#123869"];
export const themeColors: Record<Theme, string> = {
  map: "#4770b0",
  population: "#ad617f",
  weather: "#db8b23",
  air: "#8555bf",
  soil: "#b07b43",
  water: "#1686c7",
  movement: "#0a9d8d",
  nature: "#299453",
  own: "#337e96",
};
// Keep the default scale; custom hues retain ordered lightness for quantitative data.
export function colorScale(accent?: string): string[] {
  if (!accent || !/^#[0-9a-f]{6}$/i.test(accent)) return COLORS;
  const rgb = [1, 3, 5].map(i => parseInt(accent.slice(i, i + 2), 16) / 255);
  const max = Math.max(...rgb), min = Math.min(...rgb), delta = max - min;
  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  const hue = delta === 0 ? 0 : max === rgb[0]
    ? ((rgb[1] - rgb[2]) / delta + 6) % 6
    : max === rgb[1] ? (rgb[2] - rgb[0]) / delta + 2 : (rgb[0] - rgb[1]) / delta + 4;
  return [0.9, 0.73, 0.55, 0.37, 0.2].map(l => {
    const c = (1 - Math.abs(2 * l - 1)) * saturation;
    const x = c * (1 - Math.abs(hue % 2 - 1)), m = l - c / 2;
    const components = hue < 1 ? [c, x, 0] : hue < 2 ? [x, c, 0] : hue < 3 ? [0, c, x]
      : hue < 4 ? [0, x, c] : hue < 5 ? [x, 0, c] : [c, 0, x];
    return '#' + components.map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
  });
}
export function parseLayerColors(raw: string | null): Record<string, string> {
  try {
    const value: unknown = JSON.parse(raw ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([key, color]) =>
      /^[a-z0-9-]+$/.test(key) && typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)));
  } catch { return {}; }
}
export function color(value: number | null, metric: Metric, theme: Theme, accent?: string) {
  if (metric.key === "geometry") return accent ?? themeColors[theme];
  if (value === null) return "#8798ab";
  if (metric.limits === null) return accent ?? themeColors[theme];
  const i = (metric.limits ?? []).filter((n) => value >= n).length - 1;
  return colorScale(accent)[Math.max(0, Math.min(4, i))];
}

export type MapView = { bounds: [number, number, number, number]; zoom: number };
export function matchesDataset(dataset: Dataset, query: string): boolean {
  const normalize = (text: string) => text.toLocaleLowerCase()
    .replace(/ß/g, "ss").replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const text = normalize([dataset.label, dataset.title,
    ...(dataset.searchTerms ?? [])].join(" "));
  return normalize(query).trim().split(/\s+/).filter(Boolean).every(word => text.includes(word));
}

export type AnnualPoint = { year: string; value: number | null };
export type AnnualSeries = Metric & { points: AnnualPoint[] };
export type AnnualStatistics = {
  scope: "city";
  selectedYear: string;
  latestYear: string;
  availableYears: string[];
  series: AnnualSeries[];
  breakdownKeys: string[];
};

// Leaflet draws later point features on top. A colocated sensor without the
// selected measurement must not cover an available reading (including zero).
export function orderPointMeasurements(data: LayerData): LayerData {
  const observed = (f: LayerData["features"][number]) =>
    (f.geometry.type === "Point" || f.geometry.type === "MultiPoint") &&
    typeof f.properties.value === "number" && Number.isFinite(f.properties.value);
  return { ...data, features: [...data.features].sort((a, b) => Number(observed(a)) - Number(observed(b))) };
}

export function parseLayerTransparency(raw: string | null): Record<string, number> {
  try {
    const value: unknown = JSON.parse(raw ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([key, alpha]) =>
      /^[a-z0-9-]+$/.test(key) && typeof alpha === 'number' && Number.isFinite(alpha) && alpha >= 0 && alpha <= 100));
  } catch { return {}; }
}
export function defaultTransparency(data?: LayerData): number {
  const type = data?.features[0]?.geometry.type;
  return type === "Point" || type === "MultiPoint" ? 5
    : type === "LineString" || type === "MultiLineString" ? 15 : 70;
}
export function layerOpacity(type: string | undefined, preview: boolean, transparency?: number) {
  if (preview) return { opacity: 0.4, fillOpacity: 0.4 };
  if (transparency !== undefined && Number.isFinite(transparency)) {
    const alpha = 1 - Math.max(0, Math.min(100, transparency)) / 100;
    return { opacity: alpha, fillOpacity: alpha };
  }
  const isPoint = type === "Point" || type === "MultiPoint";
  return { opacity: isPoint ? 1 : 0.85, fillOpacity: isPoint ? 0.95 : 0.3 };
}
