import type {CatalogStation} from '../../types/catalogStation';
import type {WeatherStationModel} from '../../types/weatherStationModel';
import type {SensorMarker,SensorReading} from '../../types/sensor';
import type {BicycleSensorMarker} from '../../types/bicycleSensor';
import type {DistrictGeoData} from '../sensors/sensorGeo';
export type CatalogSource = {
 id:string;sourceUrl:string;declaredDownloadUrl?:string;downloadUrl?:string;catalogUrl:string;recordUrl:string;ownerWebId:string;podName:string;
 name:string;description:string;publisher:string;creator:string;issued:string;modified:string;themes:string[];schemaUrls:string[];mediaType:string;
 adapter:string;parameters:Record<string,unknown>;containerUrl:string|null;available:boolean;error?:string;
 stations?:CatalogStation[];
 files:{url:string;time:number|null}[];
};
export type SourceFile = {id:string;url:string;source:CatalogSource;status:'loading'|'loaded'|'unavailable'|'archive'|'invalid';count?:number;message?:string;loadedAt?:string};
export type TransformContext = {source:CatalogSource;geoData:DistrictGeoData};
export type TransformResult = {weatherStations?:WeatherStationModel[];sensors?:SensorMarker[];bicycles?:BicycleSensorMarker[];weatherReport?:Partial<SensorReading>};
export type Transformation = {id:string;name:string;target:string;run:(text:string,context:TransformContext)=>TransformResult;code:string;dependencies:{name:string;code:string}[]};
