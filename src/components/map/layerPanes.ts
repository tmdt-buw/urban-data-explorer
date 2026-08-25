/** Leaflet's built-in overlay pane renders district polygons at z-index 400. */
export const LEAFLET_OVERLAY_PANE_Z_INDEX = 400;

/**
 * Keep donated Solid Tours routes above district fills while leaving markers
 * (Leaflet's marker pane starts at z-index 600) unobstructed.
 */
export const TOUR_TRACK_PANE = {
  name: "solid-tours-tracks",
  zIndex: 450,
} as const;
