import type { FeatureCollection, Geometry } from "geojson";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import type { BezirkProps } from "../../types/geo";

import { generateLocalWeatherStationsFromGeoData } from "../../scripts/generate-local-weather.browser";
import { loadCatalogWeatherStationFromFile } from "./catalogWeatherStationReader";
import { mapCatalogWeatherStationToModel } from "./catalogWeatherStationMapper";
import { CATALOG_WEATHER_STATIONS } from "../../config/catalogWeatherStations";

export async function generateLocalWeatherStations(
  geoData: FeatureCollection<Geometry, BezirkProps>
): Promise<WeatherStationModel[]> {
  return generateLocalWeatherStationsFromGeoData(geoData);
}

export async function loadSingleCatalogWeatherStationFromFile(params: {
  path: string;
  stationId: string;
  name?: string;
  lat: number;
  lon: number;
  altM?: number;
  maxAgeDays?: number;
}): Promise<WeatherStationModel> {
  const raw = await loadCatalogWeatherStationFromFile(params.path, {
    maxAgeDays: params.maxAgeDays,
  });

  return mapCatalogWeatherStationToModel(raw, {
    stationId: params.stationId,
    name: params.name,
    lat: params.lat,
    lon: params.lon,
    altM: params.altM,
    source: "REAL",
  });
}

export async function loadCatalogWeatherStationsFromFiles(): Promise<WeatherStationModel[]> {
  const stations = await Promise.all(
    CATALOG_WEATHER_STATIONS.map(async (cfg): Promise<WeatherStationModel | null> => {
      try {
        const raw = await loadCatalogWeatherStationFromFile(cfg.path, {
          maxAgeDays: cfg.maxAgeDays,
        });

        return mapCatalogWeatherStationToModel(raw, {
          stationId: cfg.stationId,
          name: cfg.name,
          lat: cfg.lat,
          lon: cfg.lon,
          source: "REAL",
        });
      } catch (error) {
        console.warn(
          `Catalog weather station could not be loaded: ${cfg.stationId}`,
          error
        );
        return null;
      }
    })
  );

  const loadedStations = stations.filter(
    (station): station is WeatherStationModel => station !== null
  );

  if (loadedStations.length === 0 && CATALOG_WEATHER_STATIONS.length > 0) {
    throw new Error("No catalog weather station could be loaded.");
  }

  return loadedStations;
}
