import { Marker, Popup, Tooltip } from "react-leaflet";
import type { WeatherStationModel } from "../../types/weatherStationModel";
import { localWeatherIcon, catalogWeatherIcon } from "./mapUtils";

type LocalWeatherStationMarkersProps = {
  stations: WeatherStationModel[];
};

export default function LocalWeatherStationMarkers({
  stations,
}: LocalWeatherStationMarkersProps) {
  return (
    <>
      {stations.map((ws) => {
        const { station, observation } = ws;
        const { lat, lon } = station.location;

        const t = observation.values.air_temperature;
        const rh = observation.values.relative_humidity;
        const p = observation.values.air_pressure;

        const ts = new Date(observation.timestamp).toLocaleString("en-GB", {
          timeZone: "Europe/Berlin",
        });

        const isCatalogStation =
          observation.model?.name === "semantic-data-catalog-json";

        const markerIcon = isCatalogStation
          ? catalogWeatherIcon()
          : localWeatherIcon(observation.source, observation.qualityFlag);

        const stationLabel = "Weather station";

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
                Air temperature: {t.toFixed(1)} &deg;C
                <br />
                Humidity: {rh.toFixed(0)} %RH
                <br />
                Air pressure: {p.toFixed(1)} hPa
                <br />
                <span style={{ opacity: 0.8 }}>Time: {ts}</span>
              </div>
            </Tooltip>

            <Popup>
              <div style={{ lineHeight: 1.4 }}>
                <strong>{stationLabel}</strong>
                <br />
                ID: {station.stationId}
                <br />
                <br />
                Air temperature: {t.toFixed(1)} &deg;C
                <br />
                Humidity: {rh.toFixed(0)} %RH
                <br />
                Air pressure: {p.toFixed(1)} hPa
                <br />
                <br />
                Quality: {observation.qualityFlag}
                <br />
                Source: {observation.source}
                <br />
                Model: {observation.model.name} ({observation.model.version})
                <br />
                Time: {ts}
              </div>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}
