#!/usr/bin/env python3
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path


DATE_OBSERVED = (
    "https://context.udsp.wuppertal.de/smartdatamodels-fields.jsonld#"
    "/definitions/dateObserved"
)


def as_number(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if number == number else None


def depth_values(entry, prefix, unit, depths_cm):
    values = []
    for index, depth_cm in enumerate(depths_cm, start=1):
        value = as_number(entry.get(f"{prefix}_{index}"))
        if value is not None:
            values.append({"depthCm": depth_cm, "value": value, "unit": unit})
    return values


def timestamp(entry):
    return (
        entry.get("timeStamp")
        or entry.get(DATE_OBSERVED)
        or datetime.now(timezone.utc).isoformat()
    )


def coordinates(first_entry, parser):
    location = first_entry.get("location") or {}
    coords = location.get("coordinates") or []
    if len(coords) < 2:
        parser.error("source JSON needs location.coordinates as [lon, lat]")
    return float(coords[1]), float(coords[0])


def convert(source, sensor_id, name, depths_cm, parser):
    entries = source if isinstance(source, list) else [source]
    if not entries:
        parser.error("source JSON contains no observations")

    lat, lon = coordinates(entries[0], parser)

    observations = [
        {
            "sensorId": sensor_id,
            "timestamp": timestamp(entry),
            "values": {
                "soil_temperature": depth_values(entry, "temperatureAtDepth", "degC", depths_cm),
                "soil_moisture": depth_values(entry, "soilMoisture_Percent", "%", depths_cm),
                "soil_water_column": depth_values(entry, "soilWaterColumn_dm", "dm", depths_cm),
                "soil_water_tension": depth_values(entry, "soilWaterTension_pF", "pF", depths_cm),
            },
            "qualityFlag": "OK",
            "source": "REAL",
            "model": {"name": "ioplant-depth-json", "version": "1.0"},
        }
        for entry in entries
    ]
    observations.sort(key=lambda item: item["timestamp"])

    return {
        "datasetType": "soil_sensor_observations",
        "sensor": {
            "sensorId": sensor_id,
            "name": name or sensor_id,
            "location": {"lat": lat, "lon": lon},
            "status": "active",
        },
        "depthsCm": depths_cm,
        "observation": observations[-1],
        "observations": observations,
    }


def main():
    parser = argparse.ArgumentParser(
        description="Convert legacy IOPlant soil sensor JSON into the app target dataset."
    )
    parser.add_argument("source")
    parser.add_argument("target")
    parser.add_argument("--sensor-id")
    parser.add_argument("--name")
    parser.add_argument(
        "--depths-cm",
        default="10,20,30,40,50,60,70,80",
        help="Comma separated depth values for source depth_1..depth_8.",
    )
    args = parser.parse_args()

    source_path = Path(args.source)
    target_path = Path(args.target)
    source = json.loads(source_path.read_text(encoding="utf-8"))
    first_entry = source[0] if isinstance(source, list) else source
    sensor_id = args.sensor_id or str(first_entry.get("id") or source_path.stem)
    depths_cm = [int(value.strip()) for value in args.depths_cm.split(",") if value.strip()]

    target = convert(source, sensor_id, args.name, depths_cm, parser)
    target_path.parent.mkdir(parents=True, exist_ok=True)
    target_path.write_text(json.dumps(target, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
