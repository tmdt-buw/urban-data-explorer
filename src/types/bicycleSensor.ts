import type {StationPresence} from "./catalogStation";
export type BicycleIntervalSummary = {
  time: string;
  intervalLabel: string;
  leftCount: number;
  rightCount: number;
  totalCount: number;
  averageSpeed: number | null;
  powerSupplyVoltage: number | null;
  packetCount: number;
};

export type BicycleSensorReading = {
  id: string;
  time: string;
  insertedAt: string;
  category: number | null;
  intervalLabel: string;
  leftCount: number;
  rightCount: number;
  totalCount: number;
  leftAverageSpeed: number | null;
  rightAverageSpeed: number | null;
  powerSupplyVoltage: number | null;
};

export type BicycleSensorMarker = {
  catalogStation?: StationPresence;
  id: string;
  deviceId: string;
  name: string;
  streetName: string;
  sourceUrl: string;
  lat: number;
  lng: number;
  district: string | null;
  locationSource: string;
  readings: BicycleSensorReading[];
  intervals: BicycleIntervalSummary[];
  latest: BicycleIntervalSummary;
};
