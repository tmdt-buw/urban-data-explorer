import { useEffect } from "react";
import { useMap } from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";

type FitBoundsProps = {
  bounds: LatLngBoundsExpression;
};

export default function FitBounds({ bounds }: FitBoundsProps) {
  const map = useMap();

  useEffect(() => {
    map.fitBounds(bounds);
  }, [map, bounds]);

  return null;
}