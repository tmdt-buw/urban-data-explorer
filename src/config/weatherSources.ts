const POD = "https://solid-community-server.tmdt.info/gesundestal";
export const SENSOR_COMMUNITY_SOURCE = {
  containerUrl: `${POD}/public/sensor-community/measurements/`,
  catalogUrl: `${POD}/catalog/ds/6c2edd70-4cee-49c0-9c17-9013a5634fb2.ttl`,
};
// Official station coordinates:
// https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/daily/kl/recent/KL_Tageswerte_Beschreibung_Stationen.txt
export const DWD_WEATHER_SOURCES = [
  { id: "05717", name: "DWD Wuppertal-Buchenhofen", lat: 51.2256, lon: 7.1052,
    containerUrl: `${POD}/public/dwd/daily-climate/wuppertal-buchenhofen-nordrhein-westfalen-05717/`,
    catalogUrl: `${POD}/catalog/ds/2ef492fa-5062-4277-b59b-b10196ac6e37.ttl` },
  { id: "15200", name: "DWD Wuppertal (Wind)", lat: 51.2531, lon: 7.2157,
    containerUrl: `${POD}/public/dwd/daily-climate/wuppertal-nordrhein-westfalen-15200/`,
    catalogUrl: `${POD}/catalog/ds/e7bea517-1310-4ae7-97ed-138c4170cc4f.ttl` },
];
