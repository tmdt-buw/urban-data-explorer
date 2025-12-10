import { useMapEvents } from "react-leaflet";

export default function MapClickHandler({ onAdd }: { onAdd: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      const { lat, lng } = e.latlng;
      onAdd(lat, lng);
    },
  });
  return null;
}
