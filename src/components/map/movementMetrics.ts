import type {
  BicycleIntervalSummary,
  BicycleSensorMarker,
} from "../../types/bicycleSensor";

export type MovementMetricKey = "bicycleCount" | "bicycleAverageSpeed";

export const MOVEMENT_HOVER_METRICS = [
  { key: "bicycleCount", label: "Bicycle count", unit: "bikes", color: "#ef4444" },
  { key: "bicycleAverageSpeed", label: "Average speed", unit: "km/h", color: "#14b8a6" },
] as const;

export function movementValueFor(
  sensor: BicycleSensorMarker,
  key: MovementMetricKey
): number | null {
  return key === "bicycleCount"
    ? sensor.latest.totalCount
    : sensor.latest.averageSpeed;
}

export function movementIntervalValueFor(
  interval: BicycleIntervalSummary,
  key: MovementMetricKey
): number | null {
  return key === "bicycleCount" ? interval.totalCount : interval.averageSpeed;
}
