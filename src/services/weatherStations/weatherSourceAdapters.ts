import type { WeatherStationModel } from "../../types/weatherStationModel";
import { weatherNumber } from "./weatherValues";
import { SENSOR_COMMUNITY_SOURCE } from "../../config/weatherSources";

type CommunityReading = {
  timestamp: string;
  sensor: { id: number; sensor_type: { name: string } };
  location: { latitude: string; longitude: string; indoor: number; exact_location?: number };
  sensordatavalues: { value_type: string; value: string | number }[];
};
export function parseCommunityWeather(data: unknown, { allowEmpty = false } = {}): WeatherStationModel[] {
  if (!Array.isArray(data)) throw new Error("Invalid Sensor.Community response.");
  const groups = new Map<string, WeatherStationModel>();
  for (const item of data as CommunityReading[]) {
    if (!item || typeof item.timestamp !== "string" || !item.location || item.location.indoor !== 0 || !item.sensor || !Array.isArray(item.sensordatavalues)) continue;
    const lat = weatherNumber(item.location.latitude, -90, 90);
    const lon = weatherNumber(item.location.longitude, -180, 180);
    const timestamp = Date.parse(item.timestamp.replace(" ", "T") + (/Z$|[+-]\d\d:\d\d$/.test(item.timestamp) ? "" : "Z"));
    if (lat === null || lon === null || !Number.isFinite(timestamp)) continue;
    const values = Object.fromEntries(item.sensordatavalues.map(v => [v.value_type, v.value]));
    const temperature = weatherNumber(values.temperature);
    const humidity = weatherNumber(values.humidity, 0, 100);
    if (temperature === null && humidity === null) continue;
    const id = `sensor-community-${item.sensor.id}`;
    const pressure = weatherNumber(values.pressure_at_sealevel, 30000, 110000);
    const reported = weatherNumber(values.pressure, 30000, 110000);
    const observation: WeatherStationModel["observation"] = {
      stationId: id, timestamp: new Date(timestamp).toISOString(),
      location: { lat, lon }, locationAccuracy: item.location.exact_location === 1 ? "reported" : "approximate",
      values: { air_temperature: temperature, relative_humidity: humidity,
        air_pressure: pressure === null ? null : pressure / 100,
        reported_pressure: reported === null ? null : reported / 100 },
      qualityFlag: "OK", source: "REAL", model: { name: "sensor-community", version: "1" },
    };
    let station = groups.get(id);
    if (!station) {
      station = { station: { stationId: id, name: `Sensor.Community ${item.sensor.id} (${item.sensor.sensor_type?.name ?? "Sensor"})`,
        location: { lat, lon }, status: "active", provider: "Sensor.Community",
        locationAccuracy: item.location.exact_location === 1 ? "reported" : "approximate",
        resolution: "instant", catalogUrl: SENSOR_COMMUNITY_SOURCE.catalogUrl },
        channels: [], observation, observations: [] };
      groups.set(id, station);
    }
    if (timestamp >= Date.parse(station.observation.timestamp)) {
      station.station.location = { lat, lon };
      station.station.locationAccuracy = item.location.exact_location === 1 ? "reported" : "approximate";
      station.observation = observation;
    }
    station.observations!.push(observation);
  }
  for (const station of groups.values()) {
    // Repeated responses must not give one observation extra weight.
    station.observations = [...new Map(station.observations!.map(o => [o.timestamp, o])).values()]
      .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  }
  if (!groups.size && !allowEmpty) throw new Error("No valid Sensor.Community weather observations.");
  return [...groups.values()];
}
export function parseDwdWeather(csv: string, config: {
  id: string; name: string; lat: number; lon: number; catalogUrl: string;
}): WeatherStationModel {
  const lines = csv.trim().split(/\r?\n/);
  const headers = lines.shift()!.replace(/^\uFEFF/, "").split(";").map(v => v.trim());
  if (!["STATIONS_ID", "MESS_DATUM", "TMK", "UPM"].every(h => headers.includes(h))) throw new Error("Invalid DWD columns.");
  const id = `dwd-${config.id}`;
  const observations: WeatherStationModel["observation"][] = [];
  for (const line of lines) {
    const cells = line.split(";").map(v => v.trim());
    const row = Object.fromEntries(headers.map((h, i) => [h, cells[i]]));
    if (Number(row.STATIONS_ID) !== Number(config.id) || !/^\d{8}$/.test(row.MESS_DATUM ?? "")) continue;
    const day = row.MESS_DATUM;
    const timestamp = `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}T12:00:00Z`;
    if (!Number.isFinite(Date.parse(timestamp)) || new Date(timestamp).toISOString().slice(0, 10) !== timestamp.slice(0, 10)) continue;
    const air_temperature = weatherNumber(row.TMK);
    const relative_humidity = weatherNumber(row.UPM, 0, 100);
    if (air_temperature === null && relative_humidity === null) continue;
    observations.push({ stationId: id, timestamp, values: { air_temperature, relative_humidity,
      // PM is station pressure, not sea-level pressure; never pool the two.
      air_pressure: null, reported_pressure: weatherNumber(row.PM, 300, 1100) },
      qualityFlag: "OK", source: "REAL", model: { name: "dwd-daily", version: "1" } });
  }
  observations.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  if (!observations.length) throw new Error("No valid DWD temperature/humidity observations.");
  return { station: { stationId: id, name: config.name, location: { lat: config.lat, lon: config.lon },
    status: "active", provider: "DWD", resolution: "daily", locationAccuracy: "reported", catalogUrl: config.catalogUrl },
    channels: [], observation: observations[observations.length - 1], observations };
}
