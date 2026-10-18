//src\config\catalogWeatherStation.ts
export const CATALOG_WEATHER_STATIONS = [
  {
    path: "https://solid-community-server.tmdt.info/solidtestpod/public/weatherstation_garden.json.gz",
    preferGzip: true,
    stationId: "catalog-station-1",
    catalogUrl: "https://solid-community-server.tmdt.info/solidtestpod/catalog/ds/7d7a3d12-831c-4400-a36e-2cc5521455a0.ttl",
    name: "Wetterstation Schellenbecker Straße",
    lat: 51.2932388,
    lon: 7.2131963,
  },
  {
    path: "https://solid-community-server.tmdt.info/dbtest_65c/Wetterstation_42111.json",
    stationId: "wetterstation-42111",
    name: "Wetterstation Am Deckershäuschen",
    lat: 51.2852434,
    lon: 7.1660507,
  },
];
