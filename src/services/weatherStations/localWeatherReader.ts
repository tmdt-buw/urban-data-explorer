// src/localWeatherReader.ts
import type { WeatherStationModel } from "../../types/weatherStationModel";

type IndexFile = { files: string[] };

export async function fetchLocalWeatherStations(): Promise<WeatherStationModel[]> {
  const models: WeatherStationModel[] = [];

  try {
    const indexRes = await fetch("/sim/weather/index.json");
    if (!indexRes.ok) {
      console.warn("LOCAL index.json not found:", indexRes.status);
      return models;
    }

    const index = (await indexRes.json()) as IndexFile;

    for (const file of index.files || []) {
      const url = `/sim/weather/${file}`;
      try {
        const res = await fetch(url);
        if (!res.ok) {
          console.warn("LOCAL JSON not ok:", url, res.status);
          continue;
        }
        const data = (await res.json()) as WeatherStationModel;
        models.push(data);
      } catch (e) {
        console.error("fetchLocalWeatherStations error:", url, e);
      }
    }
  } catch (e) {
    console.error("fetchLocalWeatherStations index load error:", e);
  }

  return models;
}
