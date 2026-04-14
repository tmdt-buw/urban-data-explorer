import type { CatalogWeatherStationFile } from "./catalogWeatherStationMapper";

export async function loadCatalogWeatherStationFromFile(
  path: string
): Promise<CatalogWeatherStationFile> {
  const response = await fetch(path);

  if (!response.ok) {
    throw new Error(`Catalog weather station file could not be loaded: ${path}`);
  }

  return response.json();
}