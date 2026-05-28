export type { SensorReading, SensorMarker } from "./types/sensor";
export type { SoilSensorModel, SoilSensorObservation } from "./types/soilSensorModel";
export type { WeatherStationModel } from "./types/weatherStationModel";

export { normalizeName } from "./services/sensors/sensorGeo";

export {
  fetchSolidSensorData,
  fetchWeatherStations,
  fetchSensorsWithDistricts,
  fetchWeatherReportFromSensor,
} from "./services/sensors/sensorApi";

export { fetchWeatherReportFromApi } from "./services/weather/weatherReportService";
