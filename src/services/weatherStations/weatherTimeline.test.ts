import assert from "node:assert/strict";
import test from "node:test";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import { buildWeatherTimeline, selectWeatherFrame, weatherBucket, rememberWeatherStations, retainWeatherStationMarkers } from "./weatherTimeline";
import { parseCommunityWeather, parseDwdWeather } from "./weatherSourceAdapters";
import { mapCatalogWeatherStationToModel } from "./catalogWeatherStationMapper";
import { prepareDistrictData } from "../../components/map/districtData";
import type { DistrictDataSources } from "../../components/map/districtData";

function station(id: string, values: [string, number | null, number | null, number | null][], daily = false): WeatherStationModel {
  const observations: WeatherStationModel["observation"][] = values.map(([timestamp, t, h, p]) => ({
    stationId: id, timestamp, values: { air_temperature: t, relative_humidity: h, air_pressure: p },
    qualityFlag: "OK", source: "REAL", model: { name: "test", version: "1" },
  }));
  return { station: { stationId: id, name: id, location: { lat: 51.25, lon: 7.15 }, status: "active", resolution: daily ? "daily" : "instant" },
    channels: [], observation: observations[observations.length - 1], observations };
}
const geoData: DistrictDataSources["geoData"] = { type: "FeatureCollection", features: [
  { type: "Feature", properties: { NAME: "Test", BEZIRK: "1", FLAECHE: 1 },
    geometry: { type: "Polygon", coordinates: [[[7, 51], [7.3, 51], [7.3, 51.3], [7, 51.3], [7, 51]]] } },
] };
const h = "2026-07-04T04:00:00Z";
function district(stations: WeatherStationModel[]) {
  return prepareDistrictData({ geoData, localWeatherStations: stations, sensors: [], bicycleSensors: [] }).get("test")!;
}
test("averages each station first, preserves zero and counts available metrics independently", () => {
  const a = station("a", [[h, 0, 0, null], ["2026-07-04T04:10:00Z", 20, null, null], ["2026-07-04T04:20:00Z", 10, null, null]]);
  const b = station("b", [[h, 30, 60, 1000]]);
  const timeline = buildWeatherTimeline([a, b], "hour");
  const frame = selectWeatherFrame(timeline, Date.parse(h));
  const result = district(frame);
  assert.equal(result.values.get("airTemperature"), 20); // (10 + 30) / 2, not (0 + 20 + 10 + 30) / 4
  assert.equal(result.values.get("humidity"), 30);
  assert.equal(result.values.get("airPressure"), 1000);
  assert.match(result.tooltips.weatherStations, /1 <span>stations/);
});
test("gaps remain empty, future samples never leak into markers or district means", () => {
  const a = station("a", [[h, 0, 40, 1000], ["2026-07-04T06:00:00Z", 30, 60, 1020]]);
  const timeline = buildWeatherTimeline([a], "hour");
  assert.equal(timeline.times.length, 3);
  const frame = selectWeatherFrame(timeline, timeline.times[1]);
  assert.equal(frame[0].observation.values.air_temperature, null);
  assert.equal(district(frame).values.get("airTemperature"), null);
  assert.equal(frame[0].observations!.length, 1);
  assert.equal(district(selectWeatherFrame(timeline, timeline.times[0])).values.get("airTemperature"), 0);
});
test("DWD daily means are excluded from hourly frames and join calendar-day means", () => {
  const a = station("hourly", [[h, 10, 30, 1000]]);
  const b = station("daily", [["2026-07-04T12:00:00Z", 20, 50, null]], true);
  assert.equal(buildWeatherTimeline([a, b], "hour").stations.length, 1);
  const daily = buildWeatherTimeline([a, b], "day");
  assert.equal(district(selectWeatherFrame(daily, daily.times[0])).values.get("airTemperature"), 15);
});
test("outside stations are not assigned to an arbitrary city district", () => {
  const a = station("outside", [[h, 99, 99, 1090]]);
  a.station.location = { lat: 51.3329, lon: 7.3412 };
  assert.equal(district([a]).values.get("airTemperature"), null);
});
test("daily keys use Berlin calendar dates across midnight and DST", () => {
  assert.equal(weatherBucket(Date.parse("2026-07-03T23:30:00Z"), "day"), Date.parse("2026-07-04T00:00:00Z"));
  assert.equal(weatherBucket(Date.parse("2026-10-25T00:30:00Z"), "day"), weatherBucket(Date.parse("2026-10-25T01:30:00Z"), "day"));
  assert.notEqual(weatherBucket(Date.parse("2026-10-25T00:30:00Z"), "hour"), weatherBucket(Date.parse("2026-10-25T01:30:00Z"), "hour"));
});
test("repeated sensor timestamps cannot overweight one reading", () => {
  const a = station("a", [[h, 0, 50, 1000], [h, 0, 50, 1000], ["2026-07-04T04:30:00Z", 20, 50, 1000]]);
  const timeline = buildWeatherTimeline([a], "hour");
  assert.equal(selectWeatherFrame(timeline, timeline.times[0])[0].observation.values.air_temperature, 10);
});
function community(id: number, indoor = 0) {
  return { timestamp: "2026-07-04 04:39:56", sensor: { id, sensor_type: { name: "BME280" } },
    location: { latitude: "51.244", longitude: "7.102", indoor, exact_location: 0 },
    sensordatavalues: [{ value_type: "temperature", value: "0" }, { value_type: "humidity", value: "40" },
      { value_type: "pressure", value: "100000" }, { value_type: "pressure_at_sealevel", value: "102000" }] };
}
test("Sensor.Community groups IDs, preserves published positions, excludes indoor sensors and converts Pa", () => {
  const result = parseCommunityWeather([community(1), community(1), community(2, 1)]);
  assert.equal(result.length, 1);
  assert.equal(result[0].observations!.length, 1);
  assert.equal(result[0].observation.timestamp, "2026-07-04T04:39:56.000Z");
  assert.equal(result[0].observation.values.air_temperature, 0);
  assert.equal(result[0].observation.values.air_pressure, 1020);
  assert.equal(result[0].observation.values.reported_pressure, 1000);
  assert.deepEqual(result[0].station.location, { lat: 51.244, lon: 7.102 });
  assert.equal(result[0].station.locationAccuracy, "approximate");
});
test("missing pressure reference remains absent from the district metric", () => {
  const raw = community(1); raw.sensordatavalues = raw.sensordatavalues.filter(v => v.value_type !== "pressure_at_sealevel");
  assert.equal(parseCommunityWeather([raw])[0].observation.values.air_pressure, null);
});
test("private station unavailable values are missing; relative pressure has priority and known units", () => {
  const model = mapCatalogWeatherStationToModel({ entries: [{ captured_at: h, measurements: {
    temperature: { state: "unavailable" }, humidity: { state: "" }, air_pressure: { state: "950", attributes: { unit_of_measurement: "hPa" } },
    relative_air_pressure: { state: "101300", attributes: { unit_of_measurement: "Pa" } },
  } }] }, { stationId: "a", lat: 51, lon: 7 });
  assert.equal(model.observation.values.air_temperature, null);
  assert.equal(model.observation.values.relative_humidity, null);
  assert.equal(model.observation.values.air_pressure, 1013);
  assert.equal(model.observation.values.reported_pressure, 950);
});
test("DWD missing-value sentinels and wrong stations never become observations", () => {
  const csv = "STATIONS_ID;MESS_DATUM;TMK;UPM;PM\n5717;20260701;-999;-999;-999\n13700;20260702;30;60;1000\n5717;20260702;0;80;980";
  const result = parseDwdWeather(csv, { id: "05717", name: "DWD", lat: 51.2256, lon: 7.1052, catalogUrl: "https://example.test" });
  assert.equal(result.observations!.length, 1);
  assert.equal(result.observation.values.air_temperature, 0);
  assert.equal(result.observation.values.relative_humidity, 80);
  assert.equal(result.observation.values.air_pressure, null);
  assert.equal(result.observation.values.reported_pressure, 980);
});
test("time-series grouping does not merge different years", () => {
  const a = station("a", [["2025-01-01T12:00:00Z", 1, 50, null], ["2026-01-01T12:00:00Z", 3, 50, null]], true);
  assert.match(district([a]).tooltips.weatherStations, /2025/);
  assert.match(district([a]).tooltips.weatherStations, /2026/);
});

test("known stations remain empty markers while archive data is loading, unavailable or outside its date range", () => {
  const a = station("known", [[h, 20, 60, 1000]]);
  const day = Date.parse("2026-10-01T00:00:00Z");
  const frame = retainWeatherStationMarkers([a], [], day, "day");
  assert.equal(frame.length, 1);
  assert.deepEqual(frame[0].station.location, a.station.location);
  assert.equal(frame[0].observation.qualityFlag, "MISSING");
  assert.deepEqual(frame[0].observation.values, { air_temperature: null, relative_humidity: null, air_pressure: null });
  assert.deepEqual(frame[0].observations, []);
  assert.equal(frame[0].period?.latestMeasurement, undefined);
  assert.equal(district(frame).values.get("airTemperature"), null);
});

test("stations discovered in history survive later empty windows without leaking old readings", () => {
  const a = station("initial", [[h, 20, 60, 1000]]);
  const b = station("historical", [[h, 0, 40, 1000]]);
  let known = rememberWeatherStations([], [a]);
  known = rememberWeatherStations(known, [b]);
  known = rememberWeatherStations(known, []);
  const day = weatherBucket(Date.parse(h), "day");
  const current = selectWeatherFrame(buildWeatherTimeline([a], "day"), day);
  const frame = retainWeatherStationMarkers(known, current, day, "day");
  assert.deepEqual(frame.map(s => s.station.stationId), ["initial", "historical"]);
  assert.equal(frame[1].observation.qualityFlag, "MISSING");
  assert.equal(district(frame).values.get("airTemperature"), 20);
  assert.ok(known.every(s => s.observations?.length === 0));
});

test("current observations restore values and their historical location without duplicate markers", () => {
  const a = station("a", [["2026-10-01T10:00:00Z", 20, 60, 1000]]);
  const historical = station("a", [[h, 0, 40, 1000]]);
  historical.station.location = { lat: 51.24, lon: 7.12 };
  const known = rememberWeatherStations([a], [historical]);
  assert.deepEqual(known[0].station.location, a.station.location);
  const day = weatherBucket(Date.parse(h), "day");
  const current = selectWeatherFrame(buildWeatherTimeline([historical], "day"), day);
  const frame = retainWeatherStationMarkers(known, current, day, "day");
  assert.equal(frame.length, 1);
  assert.equal(frame[0].observation.values.air_temperature, 0);
  assert.deepEqual(frame[0].station.location, historical.station.location);
});
