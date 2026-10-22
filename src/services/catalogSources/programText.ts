// Vite embeds these exact sources from the modules used by the runtime registry.
// No separately maintained pseudo-program and no code execution from catalog text.
import environmental from './programs/environmental.ts?raw';
import ioplant from './programs/ioplant.ts?raw';
import bicycle from './programs/bicycle.ts?raw';
import dwd from './programs/dwd.ts?raw';
import community from './programs/community.ts?raw';
import solidSync from './programs/solidSync.ts?raw';
import openMeteo from './programs/openMeteo.ts?raw';
import environmentalReader from '../weatherStations/catalogEnvironmentalReader.ts?raw';
import sensorApi from '../sensors/sensorApi.ts?raw';
import sensorParser from '../sensors/sensorParser.ts?raw';
import sensorGeo from '../sensors/sensorGeo.ts?raw';
import bicycleReader from '../bicycle/bicycleSensorService.ts?raw';
import weatherAdapters from '../weatherStations/weatherSourceAdapters.ts?raw';
import weatherValues from '../weatherStations/weatherValues.ts?raw';
import syncMapper from '../weatherStations/catalogWeatherStationMapper.ts?raw';
import syncReader from '../weatherStations/catalogWeatherStationReader.ts?raw';
const text=(code:string,dependencies:Record<string,string>={})=>({code,dependencies:Object.entries(dependencies).map(([name,code])=>({name,code}))});
export const programTexts:Record<string,ReturnType<typeof text>>={
 'environmental-v1':text(environmental,{'catalogEnvironmentalReader.ts':environmentalReader}),
 'ioplant-v1':text(ioplant,{'sensorApi.ts':sensorApi,'sensorParser.ts':sensorParser,'sensorGeo.ts':sensorGeo}),
 'bicycle-v1':text(bicycle,{'bicycleSensorService.ts':bicycleReader,'sensorGeo.ts':sensorGeo}),
 'dwd-daily-v1':text(dwd,{'weatherSourceAdapters.ts':weatherAdapters,'weatherValues.ts':weatherValues}),
 'community-v1':text(community,{'weatherSourceAdapters.ts':weatherAdapters,'weatherValues.ts':weatherValues}),
 'solid-sync-v1':text(solidSync,{'catalogWeatherStationMapper.ts':syncMapper,'catalogWeatherStationReader.ts':syncReader,'weatherValues.ts':weatherValues}),
 'openmeteo-weather-v1':text(openMeteo),'openmeteo-air-v1':text(openMeteo),
};
