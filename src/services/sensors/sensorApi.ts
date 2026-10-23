import type { SensorMarker } from "../../types/sensor";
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

type ParsedSensor = SensorMarker & {
  districtKey: string | null;
};

export function mapSolidSensorData(sensorData: unknown,url: string,geoData: DistrictGeoData): ParsedSensor | null {
  const sensorArray = Array.isArray(sensorData) ? sensorData : [sensorData];
  if (sensorArray.length === 0) return null;

  const first = sensorArray[0];
  const coordinates = extractSensorCoordinates(first);
  if (!coordinates) return null;

  const { lat, lng } = coordinates;
  const foundDistrict = findDistrictForCoordinates(lat, lng, geoData);
  const history = extractAllSensorValues(sensorArray);
  const latest = history.at(-1);
  if (!latest) return null;

  const sensorType = detectSensorType(first);

  return {
    id: url,
    lat,
    lng,
    district: foundDistrict,
    districtKey: foundDistrict ? normalizeName(foundDistrict) : null,
    history,
    latest,
    sensorType,
  };
}
