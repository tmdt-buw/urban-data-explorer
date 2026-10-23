import assert from "node:assert/strict";
import test from "node:test";
import { prepareDistrictData, type DistrictDataSources } from "./districtData";
import { VISUALIZATION_CONFIGS } from "./visualization";
import type { SensorReading, SensorMarker } from "../../types/sensor";
import type { BicycleSensorMarker } from "../../types/bicycleSensor";
import type { WeatherStationModel } from "../../types/weatherStationModel";

const time = "2026-09-05T08:00:00.000Z";
const reading = (temperature: number): SensorReading => ({
  time, temperature, humidity: 40, pressure: 1000,
  temperaturesByDepth: [temperature], moistureByDepth: [40],
  waterColumnByDepth: [10], tensionByDepth: [20],
});
const sensor = (type: "plant" | "weather", temperature: number): SensorMarker => ({
  id: type, sensorType: type, district: "  TEST   DISTRICT ", lat: 51.25, lng: 7.15,
  latest: reading(temperature), history: [reading(temperature)],
});
const observation: WeatherStationModel["observation"] = {
  stationId: "catalog", timestamp: time,
  values: { air_temperature: 30, relative_humidity: 60, air_pressure: 1020 },
  qualityFlag: "OK", source: "REAL", model: { name: "test", version: "1" },
};
const station: WeatherStationModel = {
  station: { stationId: "catalog", name: "Test", location: { lat: 51.25, lon: 7.15 }, status: "active" },
  channels: [], observation, observations: [observation],
};
const bicycle = (id: string, count: number, speed: number): BicycleSensorMarker => {
  const interval = {
    time, intervalLabel: "08:00", leftCount: count, rightCount: 0, totalCount: count,
    averageSpeed: speed, powerSupplyVoltage: null, packetCount: 1,
  };
  return {
    id, deviceId: id, name: id, streetName: "Test", sourceUrl: "https://example.test/bike",
    lat: 51.25, lng: 7.15, district: "Test District", locationSource: "test",
    readings: [], intervals: [interval], latest: interval,
  };
};
const sources = (): DistrictDataSources => ({
  geoData: {
    type: "FeatureCollection",
    features: [
      { type: "Feature", properties: { NAME: "Test District", BEZIRK: "1", FLAECHE: 1 },
        geometry: { type: "Polygon", coordinates: [[[7, 51], [7.3, 51], [7.3, 51.3], [7, 51.3], [7, 51]]] } },
      { type: "Feature", properties: { NAME: "Empty <district>", BEZIRK: "2", FLAECHE: 1 },
        geometry: { type: "Polygon", coordinates: [[[8, 52], [9, 52], [9, 53], [8, 53], [8, 52]]] } },
    ],
  },
  sensors: [sensor("plant", 12), sensor("weather", 20)],
  localWeatherStations: [station],
  bicycleSensors: [bicycle("a", 0, 0), bicycle("b", 10, 20)],
});

test("prepares every metric and type, including unselected datasets", () => {
  const prepared = prepareDistrictData(sources()).get("test district")!;
  assert.deepEqual([...prepared.values.keys()], VISUALIZATION_CONFIGS.map(config => config.key));
  assert.equal(prepared.values.get("soilTemperature"), 12);
  assert.equal(prepared.values.get("soilMoisture"), 40);
  assert.equal(prepared.values.get("soilWaterColumn"), 10);
  assert.equal(prepared.values.get("soilSuction"), 20);
  assert.equal(prepared.values.get("airTemperature"), 25);
  assert.equal(prepared.values.get("humidity"), 50);
  assert.equal(prepared.values.get("airPressure"), 1010);
  assert.equal(prepared.values.get("bicycleCount"), 10);
  assert.match(prepared.tooltips.soilSensors, /Soil temperature/);
  assert.match(prepared.tooltips.weatherStations, /Weather/);
  assert.match(prepared.tooltips.bicycleSensors, /Average speed/);
  assert.match(prepared.tooltips.bicycleSensors, /10\.0 km\/h/);
  assert.doesNotMatch(prepared.tooltips.weatherStations, /Soil temperature|Bicycle count/);
});

test("keeps no-data districts distinct from measured zero and escapes their names", () => {
  const data = sources();
  data.bicycleSensors = [bicycle("zero", 0, 0)];
  const prepared = prepareDistrictData(data);
  assert.equal(prepared.get("test district")!.values.get("bicycleCount"), 0);
  const empty = prepared.get("empty <district>")!;
  assert.ok([...empty.values.values()].every(value => value === null));
  for (const html of Object.values(empty.tooltips)) {
    assert.match(html, /No sensor data preloaded|No measurements in this interval/);
    assert.match(html, /Empty &lt;district&gt;/);
    assert.doesNotMatch(html, /Empty <district>/);
  }
});
test('partial history remains in district averages and is labelled without changing other districts', () => {
  const data=sources();data.localWeatherStations=[{...station,historyIncomplete:true}];
  const prepared=prepareDistrictData(data);
  assert.equal(prepared.get('test district')!.values.get('airTemperature'),25);
  assert.match(prepared.get('test district')!.tooltips.weatherStations,/History incomplete: averages use the available measurements/);
  assert.doesNotMatch(prepared.get('empty <district>')!.tooltips.weatherStations,/History incomplete/);
  assert.doesNotMatch(prepareDistrictData(sources()).get('test district')!.tooltips.weatherStations,/History incomplete/);
});

test("rebuilds summaries and tooltips from changed data even with unchanged timestamps", () => {
  const data = sources();
  const before = prepareDistrictData(data).get("test district")!;
  const updated = sensor("plant", 32);
  const after = prepareDistrictData({ ...data, sensors: [updated, data.sensors[1]] }).get("test district")!;
  assert.equal(before.values.get("soilTemperature"), 12);
  assert.equal(after.values.get("soilTemperature"), 32);
  assert.match(after.tooltips.soilSensors, /32\.0/);
  assert.notEqual(after.tooltips.soilSensors, before.tooltips.soilSensors);
  assert.equal(after.tooltips.weatherStations, before.tooltips.weatherStations);
  assert.equal(data.sensors[0].latest.temperature, 12);
});

test("prepares cached time-series labels with the existing Berlin timezone", () => {
  const data = sources();
  const prepared = prepareDistrictData(data).get("test district")!;
  const day = new Date(time).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", timeZone: "Europe/Berlin" });
  const hour = new Date(time).toLocaleString("en-GB", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin",
  });
  assert.ok(prepared.tooltips.soilSensors.includes(day));
  assert.ok(prepared.tooltips.bicycleSensors.includes(hour));
});
