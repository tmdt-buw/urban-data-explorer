import test from 'node:test';
import assert from 'node:assert/strict';
import {loadRegistrySources} from './catalogSourceService';
import {mergeStationPresence,stationPresence,readingStatus,applyCatalogLocations} from './stationPresence';
import {buildWeatherTimeline,selectWeatherFrame} from '../weatherStations/weatherTimeline';
import type {CatalogSource} from './types';
const registry='https://registry.example/city/',geoData={type:'FeatureCollection' as const,features:[]};
const station={id:'station-a',name:'Catalog station',kind:'weather' as const,lat:51.26,lon:7.15,provider:'City',locationAccuracy:'reported',locationSource:'https://pod.example/metadata',maxAgeSeconds:86400,lastObservedAt:'2026-10-20T12:00:00Z'};
const source:CatalogSource={id:'https://pod.example/catalog/ds/x#d',sourceUrl:'https://pod.example/data.json',catalogUrl:'https://pod.example/catalog/ds/x#it',recordUrl:'https://pod.example/catalog/ds/x',ownerWebId:'https://pod.example/profile/card#me',podName:'example',name:'Dataset',description:'',publisher:'',creator:'',issued:'',modified:'',themes:[],schemaUrls:[],mediaType:'application/json',adapter:'community-v1',parameters:{},containerUrl:null,available:false,files:[{url:'https://pod.example/data.json',time:null}],stations:[station]};
const snapshot={schemaVersion:2,registryUrl:registry,sources:[source]};
test('all unavailable measurement files retain catalog coordinates without fabricated observations',async()=>{
 const result=await loadRegistrySources({registry,geoData,onFile:()=>{},fetchImpl:async url=>String(url).includes('&source=')?new Response('',{status:503}):Response.json(snapshot)});
 assert.equal(result.stations.length,1);assert.equal(result.stations[0].status,'unavailable');assert.equal(result.stations[0].lat,51.26);
 assert.deepEqual(result.weatherStations,[]);assert.deepEqual(result.sensors,[]);assert.deepEqual(result.bicycles,[]);
});
test('empty files and invalid files have distinct station states',async()=>{
 for(const [body,status]of [['[]','no-data'],['not-json','invalid']]){
 const result=await loadRegistrySources({registry,geoData,onFile:()=>{},fetchImpl:async url=>String(url).includes('&source=')?new Response(body):Response.json(snapshot)});
 assert.equal(result.stations[0].status,status);assert.deepEqual(result.weatherStations,[]);
 }
});
test('catalog location remains authoritative for historical views, original observation locations remain intact',()=>{
 const timestamp='2026-10-20T12:00:00Z',observation={stationId:station.id,timestamp,location:{lat:52,lon:8},values:{air_temperature:12,relative_humidity:70,air_pressure:null},qualityFlag:'OK' as const,source:'REAL' as const,model:{name:'test',version:'1'}};
 const raw={weatherStations:[{station:{stationId:station.id,name:'Old name',location:{lat:52,lon:8},status:'active' as const},channels:[],observation,observations:[observation]}]};
 const result=applyCatalogLocations(raw,stationPresence(source,raw),geoData);
 const frame=selectWeatherFrame(buildWeatherTimeline(result.weatherStations!,'day'),Date.parse('2026-10-20T00:00:00Z'));
 assert.equal(frame[0].station.location.lat,51.26);assert.equal(raw.weatherStations[0].observation.location.lat,52);
 assert.equal(frame[0].observation.values.air_temperature,12);
});
test('staleness follows the catalog interval and duplicate distributions do not duplicate stations',()=>{
 const now=Date.parse('2026-10-22T12:00:00Z');assert.equal(readingStatus('2026-10-20T12:00:00Z',86400,now),'stale');
 assert.equal(readingStatus('2026-10-20T12:00:00Z',259200,now),'available');assert.equal(readingStatus(null,86400,now),'no-data');
 const unavailable=stationPresence(source,undefined,'unavailable')[0],available={...unavailable,status:'available' as const};
 const merged=mergeStationPresence([unavailable,available]);assert.equal(merged.length,1);assert.equal(merged[0].status,'available');
});
test('empty registries do not retain stations from a previously loaded registry',async()=>{
 const result=await loadRegistrySources({registry,geoData,onFile:()=>{},fetchImpl:async()=>Response.json({...snapshot,sources:[]})});assert.deepEqual(result.stations,[]);
});

test('catalog locations are published before slow measurement responses finish',async()=>{
 let release:()=>void=()=>{};const pending=new Promise<void>(resolve=>{release=resolve;});let announced=false;
 const loading=loadRegistrySources({registry,geoData,onFile:()=>{},onCatalogStations:stations=>{announced=true;assert.equal(stations[0].status,'loading');},fetchImpl:async url=>{
  if(!String(url).includes('&source='))return Response.json(snapshot);
  assert(announced,'Metadata must be available before the first measurement request');await pending;return new Response('',{status:503});
 }});
 await new Promise(resolve=>setTimeout(resolve,0));assert(announced);release();const result=await loading;assert.equal(result.stations[0].status,'unavailable');
});
