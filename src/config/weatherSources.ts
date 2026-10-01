const POD = "https://solid-community-server.tmdt.info/gesundestal";
export const SENSOR_COMMUNITY_SOURCE = {
  url: `${POD}/public/sensor-community/geojson/wuppertal-20260704T044012Z.geojson`,
  // Raw observations retain the published exact_location flag omitted by GeoJSON.
  measurementsUrl: `${POD}/public/sensor-community/measurements/wuppertal-20260704T044012Z.json`,
  catalogUrl: `${POD}/catalog/ds/6c2edd70-4cee-49c0-9c17-9013a5634fb2.ttl`,
};
// Official station coordinates:
// https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/daily/kl/recent/KL_Tageswerte_Beschreibung_Stationen.txt
export const DWD_WEATHER_SOURCES = [
  { id: "05717", name: "DWD Wuppertal-Buchenhofen", lat: 51.2256, lon: 7.1052,
    url: `${POD}/public/dwd/daily-climate/05717-wuppertal-buchenhofen/produkt_klima_tag_20241230_20260702_05717.csv`,
    catalogUrl: `${POD}/catalog/ds/2ef492fa-5062-4277-b59b-b10196ac6e37.ttl` },

];
