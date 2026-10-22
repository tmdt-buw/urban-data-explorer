import {transform as environmental} from './programs/environmental';
import {transform as ioplant} from './programs/ioplant';
import {transform as bicycle} from './programs/bicycle';
import {transform as dwd} from './programs/dwd';
import {transform as community} from './programs/community';
import {transform as solidSync} from './programs/solidSync';
import {transform as openMeteo} from './programs/openMeteo';
import type {TransformContext,TransformResult} from './types';
export const transformations:Record<string,{name:string;target:string;run:(text:string,c:TransformContext)=>TransformResult}>= {
 'environmental-v1':{name:'Environmental observations',target:'WeatherStationModel',run:environmental},
 'ioplant-v1':{name:'UDSP / ioPlant',target:'SensorMarker',run:ioplant},
 'bicycle-v1':{name:'Bicycle counter events',target:'BicycleSensorMarker',run:bicycle},
 'dwd-daily-v1':{name:'DWD daily climate',target:'WeatherStationModel',run:dwd},
 'community-v1':{name:'Sensor.Community',target:'WeatherStationModel[]',run:community},
 'solid-sync-v1':{name:'Solid Sync snapshots',target:'WeatherStationModel',run:solidSync},
 'openmeteo-weather-v1':{name:'Open-Meteo weather',target:'SensorReading',run:openMeteo},
 'openmeteo-air-v1':{name:'Open-Meteo air quality',target:'SensorReading',run:openMeteo},
};
