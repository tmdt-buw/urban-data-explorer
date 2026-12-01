import type {Dataset, MapView, Selection} from "../explorer/model";

const key = "urban-data-explorer:login-return";
type Bookmark = {at: number; layers: Selection[]; view: MapView};
export function saveMapReturn(active: Selection[], catalog: Dataset[], view: MapView) {
  const publicIds = new Set(catalog.filter(d => d.accessRights === "public" && d.available).map(d => d.key));
  const bookmark: Bookmark = {at: Date.now(), layers: active.filter(s => publicIds.has(s.id)), view};
  try { sessionStorage.setItem(key, JSON.stringify(bookmark)); } catch { /* Sign-in also works without a map bookmark. */ }
}
export function clearMapReturn() { try {sessionStorage.removeItem(key);} catch { /* Storage may be disabled. */ } }
export function readMapReturn(): Bookmark | null {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) || "null");
    if (!data || !Number.isFinite(data.at) || Math.abs(Date.now() - data.at) > 1800000 ||
        !Array.isArray(data.layers) || !Array.isArray(data.view?.bounds) || data.view.bounds.length !== 4 ||
        !data.view.bounds.every(Number.isFinite) || !Number.isFinite(data.view.zoom) ||
        data.view.zoom < 0 || data.view.zoom > 24) return null;
    return data;
  } catch {return null;}
}
export function restoredLayers(saved: Bookmark, catalog: Dataset[]): Selection[] {
  const result: Selection[] = [];
  for (const selection of saved.layers) {
    const dataset = catalog.find(d => d.key === selection?.id && d.available && d.accessRights === "public");
    if (!dataset?.metrics.some(metric => metric.key === selection.metric) || result.some(s => s.id === selection.id)) continue;
    const date = typeof selection.date === "string" && /^(\d{4}(-\d{2}){0,2})?$/.test(selection.date) ? selection.date : "";
    result.push({id: selection.id, metric: selection.metric, date});
  }
  return result;
}

