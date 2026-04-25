import { GeoJSON } from "react-leaflet";
import type { FeatureCollection, Feature, Geometry } from "geojson";
import L from "leaflet";

import type { SensorReading } from "../../types/sensor";
import { normalizeName } from "../../services/sensors/sensorGeo";
import { getTempColor } from "./mapUtils";

import type { BezirkProps } from "../../types/geo";

type BezirkFeature = Feature<Geometry, BezirkProps>;

type DistrictLayerProps = {
  geoData: FeatureCollection<Geometry, BezirkProps>;
  temps: Record<
    string,
    {
      latest: { temperature: number; humidity: number };
      history: SensorReading[];
    }
  >;
  onDistrictSelect: (displayName: string, history: SensorReading[]) => void;
};

export default function DistrictLayer({
  geoData,
  temps,
  onDistrictSelect,
}: DistrictLayerProps) {
  const style = (f: BezirkFeature) => {
    const key = normalizeName(f.properties.NAME);
    const hasData = temps[key]?.latest?.temperature !== undefined;
    const temp = hasData ? temps[key].latest.temperature : null;

    return {
      fillColor: temp === null ? "#bdbabaff" : getTempColor(temp),
      weight: 1,
      opacity: 1,
      color: "white",
      dashArray: "3",
      fillOpacity: 0.7,
    };
  };

  const onEachFeature = (feature: BezirkFeature, layer: L.Layer) => {
    if (layer instanceof L.Path) {
      const key = normalizeName(feature.properties.NAME);
      const data = temps[key]?.latest;
      const temp = data?.temperature;
      const humidity = data?.humidity;

      const tempText = temp !== undefined ? `${temp.toFixed(1)} °C` : "– °C";
      const humidityText = humidity !== undefined ? `${humidity.toFixed(1)} %` : "– %";

      layer.bindTooltip(
        `<strong>${feature.properties.NAME}</strong><br/>
         🌡 Temperatur: ${tempText}<br/>
         💧 Feuchtigkeit: ${humidityText}`,
        { sticky: true }
      );

      layer.on("click", () => {
        const districtKey = normalizeName(feature.properties.NAME);
        const history = temps[districtKey]?.history || [];
        onDistrictSelect(feature.properties.NAME, history);
      });
    }
  };

  return (
    <GeoJSON
      key={JSON.stringify(temps)}
      data={geoData}
      style={style}
      onEachFeature={onEachFeature}
    />
  );
}