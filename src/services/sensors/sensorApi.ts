import type { DistrictWeatherMapping, SensorMarker, SensorReading } from "../../types/sensor";
import {
  normalizeName,
  findDistrictForCoordinates,
  type DistrictGeoData,
} from "./sensorGeo";
import {
  detectSensorType,
  extractAllSensorValues,
  extractSensorCoordinates,
} from "./sensorParser";

export async function fetchWeatherStations(
  fileUrl: string | string[],
  geoData: DistrictGeoData
): Promise<DistrictWeatherMapping> {
  const urls = Array.isArray(fileUrl) ? fileUrl : [fileUrl];
  const mapping: DistrictWeatherMapping = {};

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;

      const sensorData = await res.json();
      const sensorArray = Array.isArray(sensorData) ? sensorData : [sensorData];
      if (sensorArray.length === 0) continue;

      const first = sensorArray[0];
      const coordinates = extractSensorCoordinates(first);
      if (!coordinates) continue;

      const { lat, lng } = coordinates;
      const foundDistrict = findDistrictForCoordinates(lat, lng, geoData);

      if (foundDistrict) {
        const key = normalizeName(foundDistrict);
        const history = extractAllSensorValues(sensorArray);
        const latestReading = history.at(-1);

        if (!latestReading) continue;

        const latest = {
          temperature: latestReading.temperature,
          humidity: latestReading.humidity,
        };

        if (!mapping[key]) {
          mapping[key] = { latest, history };
        } else {
          mapping[key].history.push(...history);
          mapping[key].latest = latest;
        }
      }
    } catch (err) {
      console.error(`Error for ${url}:`, err);
    }
  }

  return mapping;
}

export async function fetchSensorsWithDistricts(
  fileUrl: string | string[],
  geoData: DistrictGeoData
): Promise<SensorMarker[]> {
  const urls = Array.isArray(fileUrl) ? fileUrl : [fileUrl];
  const sensors: SensorMarker[] = [];

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;

      const sensorData = await res.json();
      const sensorArray = Array.isArray(sensorData) ? sensorData : [sensorData];
      if (sensorArray.length === 0) continue;

      const first = sensorArray[0];
      const coordinates = extractSensorCoordinates(first);
      if (!coordinates) continue;

      const { lat, lng } = coordinates;

      const foundDistrict = findDistrictForCoordinates(lat, lng, geoData);
      const history = extractAllSensorValues(sensorArray);
      const latest = history.at(-1);
      if (!latest) continue;

      const sensorType = detectSensorType(first);

      sensors.push({
        id: url,
        lat,
        lng,
        district: foundDistrict,
        history,
        latest,
        sensorType,
      });
    } catch (e) {
      console.error("fetchSensorsWithDistricts error for", url, e);
    }
  }

  return sensors;
}

export async function fetchWeatherReportFromSensor(url: string): Promise<SensorReading | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;

    const sensorData = await res.json();
    const sensorArray = Array.isArray(sensorData) ? sensorData : [sensorData];
    if (sensorArray.length === 0) return null;

    const history = extractAllSensorValues(sensorArray);
    return history.at(-1) || null;
  } catch (e) {
    console.error("fetchWeatherReportFromSensor error", e);
    return null;
  }
}
