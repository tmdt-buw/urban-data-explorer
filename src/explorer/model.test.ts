import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, reducer, color, colorScale, COLORS, parseLayerColors, matchesDataset, orderPointMeasurements, layerOpacity, defaultTransparency, parseLayerTransparency } from "./model";
const a = { id: "quarters", metric: "geometry", date: "" },
  b = { id: "hofkamp", metric: "count", date: "" };
test("a new map is empty and preview does not modify pinned datasets", () => {
  let s = reducer(initialState, { type: "pin", selection: a });
  s = reducer(s, { type: "preview", selection: b });
  assert.deepEqual(s.active, [a]);
  assert.deepEqual(s.preview, b);
  s = reducer(s, { type: "close" });
  assert.deepEqual(s.active, [a]);
  assert.equal(s.preview, null);
});
test("touch requires preview then confirmation; third tap removes the layer", () => {
  let s = reducer(initialState, { type: "tap", selection: a });
  assert.equal(s.active.length, 0);
  assert.deepEqual(s.preview, a);
  s = reducer(s, { type: "tap", selection: a });
  assert.deepEqual(s.active, [a]);
  assert.equal(s.preview, null);
  s = reducer(s, { type: "tap", selection: a });
  assert.deepEqual(s, initialState);
});
test("hovering an active layer does not create a duplicate and removing clears preview", () => {
  let s = reducer(initialState, { type: "pin", selection: a });
  s = reducer(s, { type: "preview", selection: a });
  assert.equal(s.preview, null);
  s = reducer(s, { type: "pin", selection: a });
  assert.deepEqual(s, initialState);
});
test("layer parameters are independent and clear removes all", () => {
  let s = reducer(reducer(initialState, { type: "pin", selection: a }), {
    type: "pin",
    selection: b,
  });
  s = reducer(s, {
    type: "configure",
    selection: { ...b, date: "2026-10-22" },
  });
  assert.deepEqual(s.active[0], a);
  assert.equal(s.active[1].date, "2026-10-22");
  assert.deepEqual(reducer(s, { type: "clear" }), initialState);
});
test("missing observations and real zero have different map colors", () => {
  const metric = {
    key: "count",
    de: "",
    en: "",
    unit: "",
    limits: [0, 10, 20],
  };
  assert.notEqual(
    color(0, metric, "movement"),
    color(null, metric, "movement"),
  );
});

test("category search matches aliases and German spelling without altering selections", () => {
  const dataset = {label:"Gebäudegrundrisse", title:"ALKIS-Gebäude Wuppertal", description:"Amtliche Grundrisse", searchTerms:["buildings"]} as Parameters<typeof matchesDataset>[0];
  for (const query of ["", "  ", "GEBÄUDE", "gebaeude", "wuppertal alkis", "buildings"])
    assert.equal(matchesDataset(dataset, query), true, query);
  assert.equal(matchesDataset(dataset, "wind"), false);
  assert.equal(matchesDataset({...dataset, searchTerms:["Stadtteile"]}, "stadtteile"), true);
});

test("category filtering ignores incidental mentions in catalog descriptions", () => {
  const sources = [
    {label:"Quartiere", title:"Quartiere Wuppertal", description:"Die statistische Gliederung umfasst mehrere Ebenen."},
    {label:"Stadtgebiet", title:"Stadtgebiet Wuppertal", description:"Stadtgrenze und statistische Bezirke."},
    {label:"Statistische Bezirke", title:"Statistische Bezirke Wuppertal", description:"Gebietsgrenzen."},
  ] as Parameters<typeof matchesDataset>[0][];
  assert.deepEqual(sources.filter(d => matchesDataset(d, "Statisti")).map(d => d.label), ["Statistische Bezirke"]);
  assert.equal(matchesDataset(sources[0], "Gliederung"), false);
  assert.equal(matchesDataset(sources[0], "Quartiere"), true);
});

test("custom measurement colors keep ordered classes and missing values gray", () => {
  const metric = {key:"temperature",de:"",en:"",unit:"°C",limits:[0,10,20,30,40]};
  for (const accent of ["#d13065", "#000000", "#ffffff", "#19ae82"]) {
    const palette = colorScale(accent);
    assert.equal(new Set(palette).size, 5);
    const lightness = palette.map(hex => {
      const channels = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
      return (Math.max(...channels) + Math.min(...channels))/2;
    });
    assert.ok(lightness.every((v,i) => i === 0 || v < lightness[i-1]));
    for (const [index,value] of metric.limits.entries())
      assert.equal(color(value,metric,"weather",accent),palette[index]);
    assert.equal(color(null,metric,"weather",accent),color(null,metric,"weather"));
    assert.equal(color(null,{...metric,key:"geometry"},"map",accent),accent);
  }
  assert.deepEqual(colorScale(),COLORS);
  assert.deepEqual(colorScale("not-a-color"),COLORS);
});

test("stored layer colors recover from invalid or unavailable preferences", () => {
  for (const raw of [null,"broken","null","[]","42"])
    assert.deepEqual(parseLayerColors(raw),{});
  assert.deepEqual(parseLayerColors('{"quarters":"#d13065","schools":"#19ae82","bad":"red","array":[],"__proto__":"#123456"}'),{quarters:"#d13065",schools:"#19ae82"});
});

test("colocated missing sensors cannot cover a selected measurement, including zero", () => {
  const make = (id: string, value: number | null) => ({type: "Feature", id,
    geometry: {type: "Point", coordinates: [7.15, 51.26]},
    properties: {value, name: id, status: value === null ? "missing" : "ok", measuredAt: null, history: []}});
  const data = {type: "FeatureCollection", features: [make("temperature", 0), make("dust", null), make("humidity", 80), make("offline", null)]} as Parameters<typeof orderPointMeasurements>[0];
  const result = orderPointMeasurements(data);
  assert.deepEqual(result.features.map(f => f.id), ["dust", "offline", "temperature", "humidity"]);
  assert.deepEqual(data.features.map(f => f.id), ["temperature", "dust", "humidity", "offline"]);
  assert.equal(result.features.length, data.features.length);
  assert.equal(result.features[2], data.features[0]);
});

test("per-layer transparency supports opaque and invisible states without changing preview defaults", () => {
  for (const type of ["Point", "MultiPoint", "LineString", "Polygon"]) {
    assert.deepEqual(layerOpacity(type, false, 0), {opacity:1, fillOpacity:1});
    assert.deepEqual(layerOpacity(type, false, 100), {opacity:0, fillOpacity:0});
    const half = layerOpacity(type, false, 60);
    assert.ok(Math.abs(half.opacity - .4) < 1e-9);
    assert.equal(half.opacity, half.fillOpacity);
    assert.deepEqual(layerOpacity(type, true, 100), {opacity:.4, fillOpacity:.4});
  }
  assert.deepEqual(layerOpacity("Point", false), {opacity:1, fillOpacity:.95});
  assert.deepEqual(layerOpacity("Polygon", false), {opacity:.85, fillOpacity:.3});
});
test("stored transparency preserves zero, validates ranges and recovers from malformed storage", () => {
  for (const raw of [null, "broken", "null", "[]", "42"]) assert.deepEqual(parseLayerTransparency(raw), {});
  assert.deepEqual(parseLayerTransparency('{"bundesallee":0,"quarters":100,"hiking":60,"bad":101,"negative":-1,"string":"20","__proto__":30}'), {bundesallee:0,quarters:100,hiking:60});
  for (const [type, expected] of [["Point",5],["MultiPoint",5],["LineString",15],["MultiLineString",15],["Polygon",70]])
    assert.equal(defaultTransparency({features:[{geometry:{type}}]} as Parameters<typeof defaultTransparency>[0]), expected);
});
