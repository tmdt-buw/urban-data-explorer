export type BicycleSensorSource = {
  url: string;
  sensorId: string;
  deviceId: string;
  name: string;
  streetName: string;
  lat: number;
  lon: number;
  locationSource: string;
};

export const BICYCLE_SENSOR_SOURCES: BicycleSensorSource[] = [
  {
    url: "https://solid-community-server.tmdt.info/gesundestal/public/fetch-data-bicycle/bicycle_Bachstrasse_768bdf5f-6848-4350-aa31-3b2f1893318b.json",
    sensorId: "bicycle-bachstrasse-768bdf5f",
    deviceId: "768bdf5f-6848-4350-aa31-3b2f1893318b",
    name: "Bicycle counter Bachstrasse",
    streetName: "Bachstrasse",
    lat: 51.27338,
    lon: 7.20571,
    locationSource: "street name geocoded to Bachstrasse, Wuppertal",
  },
  {
    url: "https://solid-community-server.tmdt.info/gesundestal/public/fetch-data-bicycle/bicycle_Hardtufer_743b199f-ae18-4e52-b886-fba543ad4049.json",
    sensorId: "bicycle-hardtufer-743b199f",
    deviceId: "743b199f-ae18-4e52-b886-fba543ad4049",
    name: "Bicycle counter Hardtufer",
    streetName: "Hardtufer",
    lat: 51.25963,
    lon: 7.16474,
    locationSource: "street name geocoded to Hardtufer, Wuppertal",
  },
  {
    url: "https://solid-community-server.tmdt.info/gesundestal/public/fetch-data-bicycle/bicycle_Hofkamp_82378d79-79cc-4dc1-9623-c58a25a44c61.json",
    sensorId: "bicycle-hofkamp-82378d79",
    deviceId: "82378d79-79cc-4dc1-9623-c58a25a44c61",
    name: "Bicycle counter Hofkamp",
    streetName: "Hofkamp",
    lat: 51.25857,
    lon: 7.15295,
    locationSource: "street name geocoded to Hofkamp, Wuppertal",
  },
  {
    url: "https://solid-community-server.tmdt.info/gesundestal/public/fetch-data-bicycle/bicycle_Nordbahntrasse_Bahnhof_Loh_18f572a5-2ae8-4594-bbfd-9ed0b65a605a.json",
    sensorId: "bicycle-nordbahntrasse-bahnhof-loh-18f572a5",
    deviceId: "18f572a5-2ae8-4594-bbfd-9ed0b65a605a",
    name: "Bicycle counter Nordbahntrasse Bahnhof Loh",
    streetName: "Nordbahntrasse Bahnhof Loh",
    lat: 51.26856,
    lon: 7.17458,
    locationSource: "place name geocoded to Loher Bahnhof, Wuppertal",
  },
  {
    url: "https://solid-community-server.tmdt.info/gesundestal/public/fetch-data-bicycle/bicycle_Nordbahntrasse_Viadukt_Wichlinghausen_980d5aad-946a-4826-951f-d8bbdc2c4b39.json",
    sensorId: "bicycle-nordbahntrasse-viadukt-wichlinghausen-980d5aad",
    deviceId: "980d5aad-946a-4826-951f-d8bbdc2c4b39",
    name: "Bicycle counter Nordbahntrasse Viadukt Wichlinghausen",
    streetName: "Nordbahntrasse Viadukt Wichlinghausen",
    lat: 51.27776,
    lon: 7.21774,
    locationSource: "place name geocoded to Wichlinghauser Viadukt, Wuppertal",
  },
];
