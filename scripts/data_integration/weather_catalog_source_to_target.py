#!/usr/bin/env python3
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path


def as_number(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return 0
    return number if number == number else 0


def measurement(entry, key):
    return ((entry.get("measurements") or {}).get(key)) or {}


def unit(entry, key, fallback):
    attributes = measurement(entry, key).get("attributes") or {}
    return attributes.get("unit_of_measurement") or fallback


def state(entry, key):
    return as_number(measurement(entry, key).get("state"))


def observation(entry, station_id):
    return {
        "stationId": station_id,
        "timestamp": entry.get("captured_at") or datetime.now(timezone.utc).isoformat(),
        "values": {
            "air_temperature": state(entry, "temperature"),
            "relative_humidity": state(entry, "humidity"),
            "air_pressure": state(entry, "air_pressure"),
        },
        "qualityFlag": "OK",
        "source": "REAL",
        "model": {"name": "semantic-data-catalog-json", "version": "1.0"},
    }


def channel(station_id, suffix, phenomenon, unit_value, valid_min, valid_max):
    return {
        "channelId": f"{station_id}-{suffix}",
        "phenomenon": phenomenon,
        "unit": unit_value,
        "samplingIntervalSec": 60,
        "validRange": {"min": valid_min, "max": valid_max},
    }


def convert(source, station_id, name, lat, lon, alt_m):
    entries = source.get("entries") or []
    latest = entries[-1] if entries else {"captured_at": source.get("updated_at")}
    observations = [observation(entry, station_id) for entry in entries]

    target = {
        "station": {
            "stationId": station_id,
            "name": name or source.get("profile") or station_id,
            "location": {"lat": lat, "lon": lon},
            "status": "active",
        },
        "channels": [
            channel(station_id, "temp", "air_temperature", unit(latest, "temperature", "degC"), -30, 50),
            channel(station_id, "rh", "relative_humidity", unit(latest, "humidity", "%"), 0, 100),
            channel(station_id, "press", "air_pressure", unit(latest, "air_pressure", "hPa"), 850, 1100),
        ],
        "observation": observation(latest, station_id),
        "observations": observations,
    }

    if alt_m is not None:
        target["station"]["location"]["altM"] = alt_m

    return target


def main():
    parser = argparse.ArgumentParser(
        description="Convert catalog weather station JSON into WeatherStationModel target JSON."
    )
    parser.add_argument("source")
    parser.add_argument("target")
    parser.add_argument("--station-id", required=True)
    parser.add_argument("--name")
    parser.add_argument("--lat", required=True, type=float)
    parser.add_argument("--lon", required=True, type=float)
    parser.add_argument("--alt-m", type=float)
    args = parser.parse_args()

    source = json.loads(Path(args.source).read_text(encoding="utf-8"))
    target = convert(source, args.station_id, args.name, args.lat, args.lon, args.alt_m)
    target_path = Path(args.target)
    target_path.parent.mkdir(parents=True, exist_ok=True)
    target_path.write_text(json.dumps(target, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
