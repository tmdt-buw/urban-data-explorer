import StationStatus from "./StationStatus";
import {catalogPresenceIcon} from "./mapUtils";
import { Marker, Popup, Tooltip } from "react-leaflet";

import type { BicycleSensorMarker } from "../../types/bicycleSensor";
import { bicycleIcon } from "./mapUtils";
import MiniHoverMetricChart from "./MiniHoverMetricChart";

type BicycleSensorMarkersProps = {
  sensors: BicycleSensorMarker[];
};

function formatNumber(value: number | null, digits = 1) {
  return value == null ? "-" : value.toFixed(digits);
}

function formatTime(timestamp: string) {
  return new Date(timestamp).toLocaleString("en-GB", {
    timeZone: "Europe/Berlin",
  });
}

export default function BicycleSensorMarkers({ sensors }: BicycleSensorMarkersProps) {
  return (
    <>
      {sensors.map((sensor) => {
        const latest = sensor.latest;
        const chartData = sensor.intervals.slice(-10).map((interval) => ({
          time: new Date(interval.time).toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Europe/Berlin",
          }),
          value: interval.totalCount,
        }));

        return (
          <Marker
            key={sensor.id}
            title={sensor.name}
            position={[sensor.lat, sensor.lng]}
            icon={sensor.catalogStation&&sensor.catalogStation.status!=="available"?catalogPresenceIcon("bicycle",sensor.catalogStation.status):bicycleIcon()}
          >
            <Tooltip direction="top" offset={[0, -8]} sticky>
              <div style={{ minWidth: 280 }}>
                <strong translate="no">{sensor.name}</strong>
                {sensor.catalogStation&&<StationStatus station={sensor.catalogStation}/>}
                <br />
                Street: <span translate="no">{sensor.streetName}</span>
                <br />
                District: <span translate="no">{sensor.district ?? "-"}</span>
                <br />
                Latest interval: {latest.totalCount} bikes
                <br />
                Left / right: {latest.leftCount} / {latest.rightCount}
                <br />
                Avg speed: {formatNumber(latest.averageSpeed)} km/h
                <br />
                <span style={{ opacity: 0.8 }}>Time: {formatTime(latest.time)}</span>
                <div style={{ marginTop: 8 }}>
                  <MiniHoverMetricChart data={chartData} color="#ef4444" />
                </div>
              </div>
            </Tooltip>

            <Popup autoPanPaddingTopLeft={[10, 80]}>
              <div style={{ lineHeight: 1.4, maxWidth: 320 }}>
                <strong translate="no">{sensor.name}</strong>
                {sensor.catalogStation&&<StationStatus station={sensor.catalogStation}/>}
                <br />
                Device: <span translate="no">{sensor.deviceId}</span>
                <br />
                Street: <span translate="no">{sensor.streetName}</span>
                <br />
                Coordinates: {sensor.lat.toFixed(5)}, {sensor.lng.toFixed(5)}
                <br />
                District: <span translate="no">{sensor.district ?? "-"}</span>
                <br />
                Location: {sensor.locationSource}
                <br />
                <br />
                Latest interval: {latest.intervalLabel || "-"}
                <br />
                Total count: {latest.totalCount} bikes
                <br />
                Left count: {latest.leftCount}
                <br />
                Right count: {latest.rightCount}
                <br />
                Average speed: {formatNumber(latest.averageSpeed)} km/h
                <br />
                Packets in interval: {latest.packetCount}
                <br />
                Time: {formatTime(latest.time)}
              </div>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}
