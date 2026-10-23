import {stationPresence,mergeStationPresence,applyCatalogLocations,hasEmptyMeasurements} from './stationPresence';
import type {StationPresence} from '../../types/catalogStation';
import {environmentalRegistry} from '../weatherStations/catalogEnvironmentalReader';
import {transformations} from './programs';
import type {CatalogSource,SourceFile,TransformResult} from './types';
import type {DistrictGeoData} from '../sensors/sensorGeo';
import type {WeatherSnapshot} from '../weatherStations/weatherArchive';
import type {WeatherStationModel} from '../../types/weatherStationModel';
import type {SensorMarker,SensorReading} from '../../types/sensor';
import type {BicycleSensorMarker} from '../../types/bicycleSensor';

export function catalogSourceEndpoint(registry:string,source?:string){return '/sync-worker/public-cache/environmental-sources?'+new URLSearchParams({registry,...(source?{source}:{})});}
export async function loadRegistrySources({fetchImpl=fetch,registry,geoData,onFile,onCatalogStations,signal}:{fetchImpl?:typeof fetch;registry?:string;geoData:DistrictGeoData;onFile:(file:SourceFile)=>void;onCatalogStations?:(stations:StationPresence[])=>void;signal?:AbortSignal}){
 const selected=registry??await environmentalRegistry(fetchImpl);
 const response=await fetchImpl(catalogSourceEndpoint(selected),{credentials:'omit',cache:'no-store',signal:signal??AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('Registry catalog is currently unavailable.');
 const snapshot=await response.json();
 if(snapshot.schemaVersion!==2||snapshot.registryUrl!==selected||!Array.isArray(snapshot.sources)||snapshot.sources.length>256)throw Error('Invalid registry catalog response.');
 const sources:CatalogSource[]=snapshot.sources,results:TransformResult[]=[],archive:WeatherSnapshot[]=[],stations:StationPresence[]=[];
 const file=(source:CatalogSource,url:string,status:SourceFile['status'],extra:Partial<SourceFile>={})=>onFile({id:source.id+'|'+url,url,source,status,...extra});
 for(const source of sources){
  if(!transformations[source.adapter]||!Array.isArray(source.files)||source.files.length>4096)throw Error('Unsupported catalog source descriptor.');
  for(const entry of source.files)file(source,entry.url,entry.url===source.sourceUrl?'loading':'archive');
 }
 onCatalogStations?.(mergeStationPresence(sources.flatMap(source=>stationPresence(source,undefined,'loading'))));
 const initialDeadline=AbortSignal.timeout(60000);
 async function read(source:CatalogSource,url:string,abort?:AbortSignal){
  file(source,url,'loading');
  try{
   const response=await fetchImpl(catalogSourceEndpoint(selected,url),{credentials:'omit',cache:'no-store',signal:abort?AbortSignal.any([abort,AbortSignal.timeout(45000)]):AbortSignal.timeout(45000)});
   if(!response.ok)throw Object.assign(Error('File is currently unavailable.'),{status:response.status});
   if(Number(response.headers.get('Content-Length'))>128*1024*1024)throw Error('File exceeds size limit.');
   const text=await response.text();if(text.length>128*1024*1024)throw Error('File exceeds size limit.');
   const downloadUrl=response.headers.get('X-Source-URL')||source.downloadUrl||url;
   file(source,url,'loaded',{source:{...source,downloadUrl},loadedAt:new Date().toISOString()});
   return text;
  }catch(error){if(!abort?.aborted)file(source,url,'unavailable');throw error;}
 }
 let next=0;
 await Promise.all(Array.from({length:Math.min(3,sources.length)},async()=>{
  while(next<sources.length){
   const source=sources[next++];
   if(source.adapter==='community-v1')for(const entry of source.files)if(entry.time!==null)archive.push({url:entry.url,time:entry.time,cacheScope:selected+'|'+snapshot.updatedAt,catalogUrl:source.catalogUrl,readText:(url,abort)=>read(source,url,abort)});
   let readOk=false;
   try{
    const text=await read(source,source.sourceUrl,signal?AbortSignal.any([signal,initialDeadline]):initialDeadline);readOk=true;
    const raw=hasEmptyMeasurements(text,source)?{}:transformations[source.adapter].run(text,{source,geoData});
    const presence=stationPresence(source,raw);stations.push(...presence);
    const result=applyCatalogLocations(raw,presence,geoData);results.push(result);
    const count=(result.weatherStations??[]).reduce((n,s)=>n+(s.observations?.length??1),0)+(result.sensors??[]).reduce((n,s)=>n+s.history.length,0)+(result.bicycles??[]).reduce((n,s)=>n+s.readings.length,0);
    file(source,source.sourceUrl,'loaded',{count,loadedAt:new Date().toISOString()});
   }catch(error){if(signal?.aborted)throw error;stations.push(...stationPresence(source,undefined,readOk?'invalid':'unavailable'));file(source,source.sourceUrl,readOk?'invalid':'unavailable',{message:error instanceof Error?error.message:String(error)});}
  }
 }));
 const merged=new Map<string,WeatherStationModel>();
 for(const station of results.flatMap(r=>r.weatherStations??[])){
  const previous=merged.get(station.station.stationId);if(!previous)merged.set(station.station.stationId,station);
  else {const preferred=previous.station.resolution==='instant'?previous:station;merged.set(station.station.stationId,{...preferred,observations:[...(previous.observations??[previous.observation]),...(station.observations??[station.observation])]});}
 }
 const report:Partial<SensorReading>=Object.assign({},...results.filter(r=>r.weatherReport).map(r=>r.weatherReport));
 report.time=results.find(r=>typeof r.weatherReport?.temperature==='number')?.weatherReport?.time;
 return {registry:selected,sources,stations:mergeStationPresence(stations),weatherStations:[...merged.values()],sensors:results.flatMap(r=>r.sensors??[]) as SensorMarker[],bicycles:results.flatMap(r=>r.bicycles??[]) as BicycleSensorMarker[],
  weatherReport:typeof report.temperature==='number'&&typeof report.humidity==='number'&&report.time?{...report,temperaturesByDepth:[],moistureByDepth:[],waterColumnByDepth:[],tensionByDepth:[]} as SensorReading:null,
  communityArchive:archive.sort((a,b)=>a.time-b.time)};
}
