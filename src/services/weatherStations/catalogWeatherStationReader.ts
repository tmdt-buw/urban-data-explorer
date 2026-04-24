import type { CatalogWeatherStationFile } from "./catalogWeatherStationMapper";

export async function loadCatalogWeatherStationFromFile(
  path: string
): Promise<CatalogWeatherStationFile> {
  const url = `${path}${path.includes("?") ? "&" : "?"}_ts=${Date.now()}`;

  const response = await fetch(url, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Catalog weather station file could not be loaded: ${path} (${response.status})`
    );
  }

  return response.json();
}