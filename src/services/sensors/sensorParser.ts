import type { SensorReading, SensorMarker } from "../../types/sensor";

export function detectSensorType(entry: any): SensorMarker["sensorType"] {
  if (entry?.type === "IOPlant" || Object.keys(entry || {}).some((k) => k.startsWith("soil"))) {
    return "plant";
  }

  if (entry?.type === "WeatherStation") {
    return "weather";
  }

  return "unknown";
}

export function extractAllSensorValues(sensorArray: any[]): SensorReading[] {
  const result: SensorReading[] = [];

  for (const entry of sensorArray) {
    const time =
      entry.timeStamp ||
      entry[
        "https://context.udsp.wuppertal.de/smartdatamodels-fields.jsonld#/definitions/dateObserved"
      ];

    const temperaturesByDepth: number[] = [];
    const moistureByDepth: number[] = [];
    const waterColumnByDepth: number[] = [];
    const tensionByDepth: number[] = [];

    let temperature = 0;
    let humidity = 0;

    for (let i = 1; i <= 8; i++) {
      const tKey = `temperatureAtDepth_${i}`;
      const hKey = `soilMoisture_Percent_${i}`;
      const wKey = `soilWaterColumn_dm_${i}`;
      const pKey = `soilWaterTension_pF_${i}`;

      const tVal = entry[tKey];
      const hVal = entry[hKey];
      const wVal = entry[wKey];
      const pVal = entry[pKey];

      temperaturesByDepth.push(typeof tVal === "number" ? tVal : 0);
      moistureByDepth.push(typeof hVal === "number" ? hVal : 0);
      waterColumnByDepth.push(typeof wVal === "number" ? wVal : 0);
      tensionByDepth.push(typeof pVal === "number" ? pVal : 0);

      if (temperature === 0 && typeof tVal === "number" && tVal !== 0) {
        temperature = tVal;
      }

      if (humidity === 0 && typeof hVal === "number" && hVal !== 0) {
        humidity = hVal;
      }
    }

    result.push({
      time,
      temperature,
      humidity,
      temperaturesByDepth,
      moistureByDepth,
      waterColumnByDepth,
      tensionByDepth,
    });
  }

  return result.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
}