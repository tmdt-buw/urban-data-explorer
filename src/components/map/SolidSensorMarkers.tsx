import StationStatus from "./StationStatus";
import {catalogPresenceIcon} from "./mapUtils";
import { Fragment, useState } from "react";
import { Marker, Popup, Tooltip } from "react-leaflet";
import L from "leaflet";

import type { SensorMarker } from "../../types/sensor";
import MiniHoverMetricChart from "./MiniHoverMetricChart";
import {
  firstNonZero,
  measureIcon,
  MINI_METRIC_CONFIG,
  renderDepthList,
  stationarySensorIcon,
  thermoIcon,
  type MeasureType,
} from "./mapUtils";

type SolidSensorMarkersProps = {
  sensors: SensorMarker[];
};

export default function SolidSensorMarkers({ sensors }: SolidSensorMarkersProps) {
  const [expandedSensorId, setExpandedSensorId] = useState<string | null>(null);

  const markerCount: Record<string, number> = {};

  return (
    <>
      {sensors.map((s) => {
        const baseKey = `${s.lat.toFixed(5)}-${s.lng.toFixed(5)}`;
        const count = markerCount[baseKey] ?? 0;
        markerCount[baseKey] = count + 1;

        const baseLat = s.lat + count * 0.00015;
        const baseLng = s.lng + count * 0.00015;

        let icon: L.Icon<L.IconOptions> | L.DivIcon;
        if (s.sensorType === "plant") icon = stationarySensorIcon;
        else if (s.sensorType === "weather") icon = thermoIcon(s.latest.temperature);
        else icon = stationarySensorIcon;

        if(s.catalogStation&&s.catalogStation.status!=="available")icon=catalogPresenceIcon("soil",s.catalogStation.status);

        const tempDepth = firstNonZero(s.latest.temperaturesByDepth);
        const moistDepth = firstNonZero(s.latest.moistureByDepth);
        const waterDepth = firstNonZero(s.latest.waterColumnByDepth);
        const tensionDepth = firstNonZero(s.latest.tensionByDepth);

        const temp = tempDepth ?? s.latest.temperature ?? null;
        const moisture = moistDepth ?? s.latest.humidity ?? null;
        const water = waterDepth ?? null;
        const tension = tensionDepth ?? null;

        const position: [number, number] = [baseLat, baseLng];

        const measureTypes: MeasureType[] = ["temp", "moisture", "water", "tension"];

        const valueMap: Record<MeasureType, number | null> = {
          temp,
          moisture,
          water,
          tension,
        };

        const unitMap: Record<MeasureType, string> = {
          temp: "\u00b0C",
          moisture: "%",
          water: "dm",
          tension: "pF",
        };

        const offsets: [number, number][] = [
          [0, 0.00022],
          [0.00022, 0],
          [0, -0.00022],
          [-0.00022, 0],
        ];

        return (
          <Fragment key={s.id}>
            <Marker
              title={s.catalogStation?.name||s.id}
              position={position}
              icon={icon}
              eventHandlers={{
                click: () => {
                  if (s.sensorType === "plant") {
                    setExpandedSensorId((prev) => (prev === s.id ? null : s.id));
                  } else {
                    setExpandedSensorId(null);
                  }
                },
              }}
            >
              <Tooltip direction="top" offset={[0, -8]} sticky>
                <div style={{ minWidth: 200 }}>
                  {s.catalogStation&&<StationStatus station={s.catalogStation}/>}
                  <strong>
                    {s.sensorType === "plant"
                      ? "Soil / plant sensor"
                      : s.sensorType === "weather"
                      ? "Weather / temperature sensor"
                      : "Sensor"}
                  </strong>
                  <br />
                  District: <span translate="no">{s.district || "-"}</span>
                  <br />
                  Temp: {temp != null ? `${temp} \u00b0C` : "-"}
                  <br />
                  Moisture: {moisture != null ? `${moisture} %` : "-"}
                  <br />
                  Water column: {water != null ? `${water} dm` : "-"}
                  <br />
                  Soil suction: {tension != null ? `${tension} pF` : "-"}
                </div>
              </Tooltip>

              <Popup autoPanPaddingTopLeft={[10, 80]}>
                <div style={{ lineHeight: 1.4, maxHeight: 300, overflow: "auto" }}>
                  <strong>{s.catalogStation?.name||"Soil / plant sensor"}</strong>
                  {s.catalogStation&&<StationStatus station={s.catalogStation}/>}
                  <br />
                  Coordinates: {s.lat.toFixed(5)}, {s.lng.toFixed(5)}
                  <br />
                  District: <span translate="no">{s.district ?? "-"}</span>
                  <br />
                  <br />
                  Temp total: {temp != null ? `${temp} \u00b0C` : "-"}
                  <br />
                  Moisture total: {moisture != null ? `${moisture} %` : "-"}
                  <br />
                  Water column total: {water != null ? `${water} dm` : "-"}
                  <br />
                  Soil suction total: {tension != null ? `${tension} pF` : "-"}
                  <br />
                  <br />
                  {renderDepthList("Soil temperature by depth", s.latest.temperaturesByDepth, "\u00b0C")}
                  {renderDepthList("Soil moisture by depth", s.latest.moistureByDepth, "%")}
                  {renderDepthList("Soil water column by depth", s.latest.waterColumnByDepth, "dm")}
                  {renderDepthList("Soil suction by depth", s.latest.tensionByDepth, "pF")}
                </div>
              </Popup>
            </Marker>

            {s.sensorType === "plant" &&
              expandedSensorId === s.id &&
              measureTypes.map((type, idx) => {
                const [dLat, dLng] = offsets[idx];
                const pos: [number, number] = [baseLat + dLat, baseLng + dLng];
                const v = valueMap[type];
                const icon = measureIcon(type, v);

                const cfg = MINI_METRIC_CONFIG[type];
                const unit = unitMap[type];

                const depthArray =
                  type === "temp"
                    ? s.latest.temperaturesByDepth
                    : type === "moisture"
                    ? s.latest.moistureByDepth
                    : type === "water"
                    ? s.latest.waterColumnByDepth
                    : s.latest.tensionByDepth;

                const miniData = (s.history ?? [])
                  .filter((d) => d.time && !isNaN(new Date(d.time).getTime()))
                  .slice(-10)
                  .map((r) => {
                    let value = 0;

                    if (type === "temp") {
                      const d = firstNonZero(r.temperaturesByDepth);
                      value = d ?? r.temperature ?? 0;
                    } else if (type === "moisture") {
                      const d = firstNonZero(r.moistureByDepth);
                      value = d ?? r.humidity ?? 0;
                    } else if (type === "water") {
                      const d = firstNonZero(r.waterColumnByDepth);
                      value = d ?? 0;
                    } else {
                      const d = firstNonZero(r.tensionByDepth);
                      value = d ?? 0;
                    }

                    const time = new Date(r.time).toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "2-digit",
                      timeZone: "Europe/Berlin",
                    });

                    return { time, value };
                  })
                  .filter((x) => Number.isFinite(x.value) && x.value !== 0);

                return (
                  <Marker key={`${s.id}-${type}`} position={pos} icon={icon}>
                    <Tooltip direction="top" offset={[0, -8]} sticky>
                      <div style={{ minWidth: 280 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                          <strong>{cfg.label}</strong>
                          <span style={{ opacity: 0.8 }}>{cfg.unit}</span>
                        </div>

                        <div style={{ marginTop: 4 }}>
                          Latest value: {v != null ? `${v} ${unit}` : "-"}
                        </div>

                        <div style={{ marginTop: 8 }}>
                          <MiniHoverMetricChart data={miniData} color={cfg.color} />
                        </div>

                        <hr />
                        {renderDepthList(`${cfg.label} by depth`, depthArray, unit)}
                      </div>
                    </Tooltip>
                  </Marker>
                );
              })}
          </Fragment>
        );
      })}
    </>
  );
}
