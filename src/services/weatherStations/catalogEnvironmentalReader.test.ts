import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEnvironmentalHistory, environmentalRegistry } from './catalogEnvironmentalReader';
import { buildWeatherTimeline, weatherBucket } from './weatherTimeline';
const source={sourceUrl:'https://pod.example/a.json.gz',catalogUrl:'https://pod.example/dataset#it',name:'Station',available:true};
const station={id:'station',name:'Station',latitude:51.25,longitude:7.15,provider:'Provider',kind:'weather',locationAccuracy:'reported'};
test('merges corrected measurements without double counting and rejects wrong units',()=>{
 const rows=[{station,observedAt:'2026-01-01T10:00:00Z',measurements:{air_temperature:{value:10,unit:'Cel'},relative_humidity:{value:50,unit:'wrong'}}},
 {station,observedAt:'2026-01-01T10:00:00Z',measurements:{air_temperature:{value:11,unit:'Cel'}}}];
 const result=parseEnvironmentalHistory(rows,source);
 assert.equal(result.observations?.length,1);assert.equal(result.observation.values.air_temperature,11);assert.equal(result.observation.values.relative_humidity,null);
 assert.throws(()=>parseEnvironmentalHistory([...rows,{...rows[0],station:{...station,id:'other'}}],source));
});
test('daily rain belongs to the completed day and is not averaged or repeated hourly',()=>{
 const result=parseEnvironmentalHistory([{station,observedAt:'2026-01-02T23:00:00Z',measurements:{precipitation:{value:3,unit:'mm',intervalSeconds:86400}}}],source);
 const days=buildWeatherTimeline([result],'day');
 assert.equal(days.buckets.get('station')?.get(weatherBucket(Date.parse('2026-01-02T12:00Z'),'day'))?.values.precipitation,3);
 assert.equal(buildWeatherTimeline([result],'hour').times.length,0);
});
test('water-only observations remain visible with no invented air measurements',()=>{
 const result=parseEnvironmentalHistory([{station:{...station,kind:'water'},observedAt:'2026-01-01T10:00Z',measurements:{water_level:{value:0,unit:'cm'},discharge:{value:1,unit:'m3/s'}}}],source);
 assert.equal(result.station.kind,'water');assert.equal(result.observation.values.air_temperature,null);
 assert.equal(buildWeatherTimeline([result],'day').times.length,1);
});
test('registry comes from JSON configuration without script execution',async()=>{
 const fetcher=async()=>new Response('window.__APP_CONFIG__ = {"catalog":{"defaultRegistry":"https://pod.example/registry"}};');
 assert.equal(await environmentalRegistry(fetcher as typeof fetch),'https://pod.example/registry/');
 await assert.rejects(environmentalRegistry((async()=>new Response('alert("bad")')) as typeof fetch));
});

import { parseDwdWeather } from './weatherSourceAdapters';
test('DWD wind-only station keeps valid wind without inventing temperature', () => {
  const csv = 'STATIONS_ID;MESS_DATUM;TMK;UPM;FM;PM\n15200;20261020;-999;-999;4.7;-999';
  const model = parseDwdWeather(csv, {id:'15200',name:'DWD Wind',lat:51.2531,lon:7.2157,catalogUrl:'https://pod.example/catalog'});
  assert.equal(model.observation.values.air_temperature,null);
  assert.equal(model.observation.values.wind_speed,4.7);
  assert.equal(buildWeatherTimeline([model],'day').times.length,1);
});
