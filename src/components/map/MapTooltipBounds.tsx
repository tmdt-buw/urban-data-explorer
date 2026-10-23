import { useEffect } from "react";
import { useMap } from "react-leaflet";
import type { TooltipEvent } from "leaflet";

/** Keep larger, sticky tooltips readable at the map and viewport edges. */
export default function MapTooltipBounds() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    let active: HTMLElement | undefined;
    let frame = 0;
    const reset = (element: HTMLElement) => {
      for (const property of ["translate", "max-width", "max-height"])
        element.style.removeProperty(property);
    };
    const position = () => {
      frame = 0;
      if (!active?.isConnected) return;
      const mapBounds = container.getBoundingClientRect();
      const left = Math.max(0, mapBounds.left) + 8;
      const right = Math.min(window.innerWidth, mapBounds.right) - 8;
      const top = Math.max(0, mapBounds.top) + 8;
      const bottom = Math.min(window.innerHeight, mapBounds.bottom) - 8;
      if (right <= left || bottom <= top) return;
      // Leaflet owns transform; the independent translate keeps its anchor intact.
      active.style.translate = "none";
      active.style.maxWidth = `${right - left}px`;
      active.style.maxHeight = `${Math.min(760, window.innerHeight * .72, bottom - top)}px`;
      const rect = active.getBoundingClientRect();
      let x = Math.max(left - rect.left, Math.min(0, right - rect.right));
      let y = Math.max(top - rect.top, Math.min(0, bottom - rect.bottom));
      const legend = container.querySelector(".map-legend:not(.map-legend--collapsed)")?.getBoundingClientRect();
      if (legend && rect.right + x > legend.left - 8 && rect.left + x < legend.right + 8 &&
          rect.bottom + y > legend.top - 8 && rect.top + y < legend.bottom + 8) {
        // Keep an expanded legend readable when there is room beside or below it.
        const beside = legend.left - 12 - rect.right;
        if (rect.left + beside >= left) x = beside;
        else if (legend.bottom + 12 + rect.height <= bottom) y = legend.bottom + 12 - rect.top;
      }
      active.style.translate = `${x}px ${y}px`;
    };
    const schedule = () => { if (active && !frame) frame = requestAnimationFrame(position); };
    const observer = new ResizeObserver(schedule);
    const open = ({ tooltip }: TooltipEvent) => {
      if (active) { observer.unobserve(active); reset(active); }
      active = tooltip.getElement();
      if (active) observer.observe(active);
      schedule();
    };
    const close = ({ tooltip }: TooltipEvent) => {
      if (active === tooltip.getElement()) {
        if (active) { observer.unobserve(active); reset(active); }
        active = undefined;
      }
    };
    map.on("tooltipopen", open);
    map.on("tooltipclose", close);
    map.on("move zoom resize", schedule);
    container.addEventListener("pointermove", schedule, { passive: true, capture: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (active) reset(active);
      map.off("tooltipopen", open);
      map.off("tooltipclose", close);
      map.off("move zoom resize", schedule);
      container.removeEventListener("pointermove", schedule, true);
    };
  }, [map]);
  return null;
}
