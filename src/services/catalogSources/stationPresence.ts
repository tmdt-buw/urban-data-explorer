import type {StationPresence,StationStatus,CatalogStation} from '../../types/catalogStation';
import type {CatalogSource,TransformResult} from './types';
import type {WeatherStationModel} from '../../types/weatherStationModel';
import {findDistrictForCoordinates,type DistrictGeoData} from '../sensors/sensorGeo';

export const stationStatusLabels:Record<StationStatus,string>={
 loading:'Loading measurements', available:'Measurements available', stale:'No recent measurements',
 'no-data':'No measurements in this interval.', unavailable:'Source unreachable', invalid:'Data cannot be interpreted',
};
export function readingStatus(time:string|null|undefined,maxAgeSeconds=86400,now=Date.now()):StationStatus {
 const measured=Date.parse(time||'');
 if(!Number.isFinite(measured))return 'no-data';
 return now-measured>maxAgeSeconds*1000?'stale':'available';
}
export function validCatalogStations(source:CatalogSource):CatalogStation[]{
 if(!Array.isArray(source.stations)||source.stations.length>512)return [];
 return source.stations.filter(s=>s&&typeof s.id==='string'&&typeof s.name==='string'&&['weather','water','soil','bicycle'].includes(s.kind)&&
  Number.isFinite(s.lat)&&Number.isFinite(s.lon)&&Math.abs(s.lat)<=90&&Math.abs(s.lon)<=180);
}
export function stationPresence(source:CatalogSource,result?:TransformResult,failure?:StationStatus):StationPresence[]{
 return validCatalogStations(source).map(station=>{
  const weather=result?.weatherStations?.find(s=>s.station.stationId===station.id);
  const soil=result?.sensors?.find(s=>s.id===station.id);
  const bicycle=result?.bicycles?.find(s=>s.id===station.id);
  const time=weather?.observation.timestamp||soil?.latest.time||bicycle?.latest.time;
  return {...station,catalogUrl:source.catalogUrl,sourceId:source.id,sourceUrl:source.sourceUrl,podName:source.podName,
   lastObservedAt:time||station.lastObservedAt,status:failure||(time?readingStatus(time,station.maxAgeSeconds):'no-data')};
 });
}
export function mergeStationPresence(stations:StationPresence[]):StationPresence[]{
 const merged=new Map<string,StationPresence>();
 const priority:Record<StationStatus,number>={loading:5,available:0,stale:1,'no-data':2,invalid:3,unavailable:4};
 for(const station of stations){
  const key=station.kind+'|'+station.id,previous=merged.get(key);
  if(!previous||priority[station.status]<priority[previous.status]||
   (priority[station.status]===priority[previous.status]&&Date.parse(station.lastObservedAt||'')>Date.parse(previous.lastObservedAt||'')))merged.set(key,station);
 }
 return [...merged.values()];
}
export function locateWeatherStation(station:WeatherStationModel,presence:StationPresence|undefined):WeatherStationModel {
 if(!presence)return station;
 return {...station,station:{...station.station,name:presence.name,
  location:{...station.station.location,lat:presence.lat,lon:presence.lon},catalogStation:presence,
  catalogUrl:presence.catalogUrl,locationAccuracy:presence.locationAccuracy==='approximate'?'approximate':'configured'}};
}
export function applyCatalogLocations(result:TransformResult,stations:StationPresence[],geo:DistrictGeoData):TransformResult {
 return {...result,
  weatherStations:result.weatherStations?.map(s=>locateWeatherStation(s,stations.find(p=>p.id===s.station.stationId))),
  sensors:result.sensors?.map(s=>{const p=stations.find(p=>p.id===s.id);return p?{...s,lat:p.lat,lng:p.lon,district:findDistrictForCoordinates(p.lat,p.lon,geo),catalogStation:p}:s;}),
  bicycles:result.bicycles?.map(s=>{const p=stations.find(p=>p.id===s.id);return p?{...s,name:p.name,lat:p.lat,lng:p.lon,district:findDistrictForCoordinates(p.lat,p.lon,geo),catalogStation:p}:s;}),
 };
}
export function hasEmptyMeasurements(text:string,source:CatalogSource):boolean {
 if(source.adapter==='dwd-daily-v1')return text.includes('STATIONS_ID')&&text.includes('MESS_DATUM')&&text.trim().split(/\r?\n/).filter(Boolean).length<2;
 try {const value=JSON.parse(text);return Array.isArray(value)&&value.length===0;} catch {return false;}
}
