import type { SensorReading } from "../../types/sensor";

function firstNonZero(values: number[]): number | null {
  const v = values.find((x) => typeof x === "number" && x !== 0);
  return typeof v === "number" ? v : null;
}

export function computeSoilAverages(chartData: SensorReading[]) {
  if (!chartData.length) return null;

  const MAX_POINTS = 300;
  const slice = chartData.slice(-MAX_POINTS);

  let sumTemp = 0;
  let countTemp = 0;
  let sumHum = 0;
  let countHum = 0;
  let sumWater = 0;
  let countWater = 0;
  let sumTension = 0;
  let countTension = 0;

  for (const r of slice) {
    const tVal =
      (r.temperature && r.temperature !== 0 ? r.temperature : null) ??
      firstNonZero(r.temperaturesByDepth);

    if (tVal != null && tVal !== 0) {
      sumTemp += tVal;
      countTemp++;
    }

    const hVal =
      (r.humidity && r.humidity !== 0 ? r.humidity : null) ??
      firstNonZero(r.moistureByDepth);

    if (hVal != null && hVal !== 0) {
      sumHum += hVal;
      countHum++;
    }

    const wVal = firstNonZero(r.waterColumnByDepth);
    if (wVal != null && wVal !== 0) {
      sumWater += wVal;
      countWater++;
    }

    const pVal = firstNonZero(r.tensionByDepth);
    if (pVal != null && pVal !== 0) {
      sumTension += pVal;
      countTension++;
    }
  }

  if (!countTemp && !countHum && !countWater && !countTension) {
    return null;
  }

  return {
    temperature: countTemp ? sumTemp / countTemp : null,
    humidity: countHum ? sumHum / countHum : null,
    waterColumn: countWater ? sumWater / countWater : null,
    tension: countTension ? sumTension / countTension : null,
  };
}