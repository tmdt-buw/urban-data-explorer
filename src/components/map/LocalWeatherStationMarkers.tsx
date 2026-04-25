import { Marker, Popup, Tooltip } from "react-leaflet";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import { localWeatherIcon, catalogWeatherIcon } from "./mapUtils";

type LocalWeatherStationMarkersProps = {
  stations: WeatherStationModel[];
  visible: boolean;
};

export default function LocalWeatherStationMarkers({
  stations,
  visible,
}: LocalWeatherStationMarkersProps) {
  if (!visible) return null;

  return (
    <>
      {stations.map((ws) => {
        const { station, observation } = ws;
        const { lat, lon } = station.location;

        const t = observation.values.air_temperature;
        const rh = observation.values.relative_humidity;
        const p = observation.values.air_pressure;

        const wind = observation.values.wind_speed_10m;
        const no2 = observation.values.nitrogen_dioxide;
        const eaqi = observation.values.european_aqi;
        const usaqi = observation.values.us_aqi;
        const uv = observation.values.uv_index;
        const sound = observation.values.sound_level_db;

        const ts = new Date(observation.timestamp).toLocaleString("de-DE", {
          timeZone: "Europe/Berlin",
        });

        const isCatalogStation =
          observation.model?.name === "semantic-data-catalog-json";

        const markerIcon = isCatalogStation
          ? catalogWeatherIcon()
          : localWeatherIcon(observation.source, observation.qualityFlag);

        const stationLabel = isCatalogStation
          ? "Catalog-Wetterstation"
          : "Lokale Wetterstation";

        return (
          <Marker
            key={`local-${station.stationId}`}
            position={[lat, lon]}
            icon={markerIcon}
          >
            <Tooltip direction="top" offset={[0, -8]} sticky>
              <div style={{ minWidth: 240 }}>
                <strong>{stationLabel}</strong>
                <br />
                {station.name}
                <br />
                🌡 {t.toFixed(1)} °C
                <br />
                💧 {rh.toFixed(0)} %RH
                <br />
                🧭 {p.toFixed(1)} hPa
                <br />
                💨 Wind: {wind != null ? `${wind.toFixed(1)} km/h` : "–"}
                <br />
                ☀️ UV: {uv != null ? uv.toFixed(1) : "–"}
                <br />
                🔊 Lärm: {sound != null ? `${sound.toFixed(1)} dB(A)` : "–"}
                <br />
                🏭 NO₂: {no2 != null ? `${Number(no2).toFixed(1)} µg/m³` : "–"}
                <br />
                🌫️ EU AQI: {eaqi != null ? `${eaqi}` : "–"}
                <br />
                🇺🇸 US AQI: {usaqi != null ? `${usaqi}` : "–"}
                <br />
                <span style={{ opacity: 0.8 }}>Zeit: {ts}</span>
              </div>
            </Tooltip>

            <Popup>
              <div style={{ lineHeight: 1.4 }}>
                <strong>{stationLabel}</strong>
                <br />
                ID: {station.stationId}
                <br />
                Name: {station.name}
                <br />
                <br />
                🌡 Lufttemperatur: {t.toFixed(1)} °C
                <br />
                💧 Luftfeuchte: {rh.toFixed(0)} %RH
                <br />
                🧭 Luftdruck: {p.toFixed(1)} hPa
                <br />
                💨 Wind (10m): {wind != null ? `${wind.toFixed(1)} km/h` : "–"}
                <br />
                ☀️ UV Index: {uv != null ? uv.toFixed(1) : "–"}
                <br />
                🔊 Lärm: {sound != null ? `${sound.toFixed(1)} dB(A)` : "–"}
                <br />
                🏭 NO₂: {no2 != null ? `${Number(no2).toFixed(1)} µg/m³` : "–"}
                <br />
                🌫️ EU AQI: {eaqi != null ? `${eaqi}` : "–"}
                <br />
                🇺🇸 US AQI: {usaqi != null ? `${usaqi}` : "–"}
                <br />
                <br />
                Quality: {observation.qualityFlag}
                <br />
                Source: {observation.source}
                <br />
                Model: {observation.model.name} ({observation.model.version})
                <br />
                Zeit: {ts}
              </div>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}