export type SoilSensorDepthValue = {
  depthCm: number | null;
  value: number;
  unit: string;
};

export type SoilSensorObservation = {
  sensorId: string;
  timestamp: string;
  values: {
    soil_temperature: SoilSensorDepthValue[];
    soil_moisture: SoilSensorDepthValue[];
    soil_water_column: SoilSensorDepthValue[];
    soil_water_tension: SoilSensorDepthValue[];
  };
  qualityFlag: "SIMULATED" | "OK" | "SUSPECT" | "MISSING";
  source: "SIM" | "REAL" | "IMPORTED";
  model: { name: string; version: string };
};

export type SoilSensorModel = {
  datasetType: "soil_sensor_observations";
  sensor: {
    sensorId: string;
    name?: string;
    location: { lat: number; lon: number; altM?: number };
    status: "active" | "inactive";
  };
  depthsCm?: number[];
  observation?: SoilSensorObservation;
  observations?: SoilSensorObservation[];
};
