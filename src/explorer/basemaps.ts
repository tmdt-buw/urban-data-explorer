export const BASEMAPS = {
  streets: { de: "Straßenkarte", en: "Street map", icon: "basemap", url: "", layer: "" },
  aerial: { de: "Luftbild", en: "Aerial imagery", icon: "aerial", url: "https://www.wms.nrw.de/geobasis/wms_nw_dop", layer: "nw_dop_rgb" },
  topographic: { de: "Topografisch", en: "Topographic", icon: "terrain", url: "https://www.wms.nrw.de/geobasis/wms_nw_dtk", layer: "nw_dtk_col" },
} as const;
export type Basemap = keyof typeof BASEMAPS;
export function parseBasemap(value: string | null): Basemap {
  return value === "aerial" || value === "topographic" ? value : "streets";
}
