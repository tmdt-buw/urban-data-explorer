import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { useI18n } from "../../i18n";

type Props = { open: boolean; onToggle: () => void };
export default function SidebarToggleControl({ open, onToggle }: Props) {
  const map = useMap();
  const { t } = useI18n();
  const container = useMemo(() => L.DomUtil.create("div", "leaflet-control sidebar-toggle-control"), []);
  useEffect(() => {
    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);
    const control = new L.Control({ position: "topleft" });
    control.onAdd = () => container;
    control.addTo(map);
    container.parentElement?.prepend(container);
    return () => { control.remove(); };
  }, [container, map]);
  const label = t(open ? "Close sidebar" : "Open sidebar");
  return createPortal(
    <button id="environmental-sidebar-toggle" className="sidebar-toggle-button" type="button"
      aria-label={label} title={label} aria-expanded={open} aria-controls="environmental-sidebar"
      onClick={onToggle}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
        <path d={open ? "M6 6l12 12M6 18L18 6" : "M4 6h16M4 12h16M4 18h16"} />
      </svg>
    </button>, container
  );
}
