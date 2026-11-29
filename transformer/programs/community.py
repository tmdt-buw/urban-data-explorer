"""Sensor.Community readings and station locations from the public catalog."""
from datetime import timezone

from .common import number, point, station_features, timestamp


def transform(inputs, context):
    stations, series = {}, {}
    metric = context['metric']
    low, high = {'temperature': (-90, 65), 'humidity': (0, 100)}.get(metric, (0, 2000))
    incomplete = False

    for rows in inputs:
        if isinstance(rows, dict) and rows.get('type') == 'FeatureCollection':
            features = rows.get('features')
            if not isinstance(features, list):
                incomplete = True
                continue
            for entry in features:
                props = entry.get('properties') if isinstance(entry, dict) else None
                geometry = entry.get('geometry') if isinstance(entry, dict) else None
                coords = geometry.get('coordinates') if isinstance(geometry, dict) else None
                identifier = props.get('sensor_id') if isinstance(props, dict) else None
                if identifier is None or not isinstance(coords, list) or len(coords) < 2 or not point(*coords[:2]):
                    incomplete = True
                    continue
                key = str(identifier)
                stations.setdefault(key, dict(id=key, name='Sensor.Community '+key, lon=coords[0], lat=coords[1]))
            continue

        if not isinstance(rows, list):
            incomplete = True
            continue
        for row in rows:
            sensor = row.get('sensor') if isinstance(row, dict) else None
            if not isinstance(sensor, dict) or sensor.get('id') in (None, ''):
                incomplete = True
                continue
            location = row.get('location')
            if location is not None and not isinstance(location, dict):
                incomplete = True
                continue
            location = location or {}
            if location.get('indoor') in (1, '1', True):
                continue
            key = str(sensor['id'])
            position = point(location.get('longitude'), location.get('latitude'))
            if position:
                lon, lat = position['coordinates']
                stations[key] = dict(id=key, name='Sensor.Community '+key, lon=lon, lat=lat)

            readings = row.get('sensordatavalues')
            if not isinstance(readings, list):
                incomplete = True
                continue
            for reading in readings:
                if not isinstance(reading, dict):
                    incomplete = True
                    continue
                if reading.get('value_type') != metric:
                    continue
                value = number(reading.get('value'))
                instant = timestamp(row.get('timestamp'))
                if value is None or not low <= value <= high or instant is None:
                    incomplete = True
                    continue
                series.setdefault(key, []).append((instant.astimezone(timezone.utc).isoformat(), value))

    for station in context.get('stations', []):
        # Cache descriptors may identify the sensor by name rather than the Pod's local ID.
        key = str(station['id'])
        name = station.get('name') or ''
        if name.startswith('Sensor.Community ') and name[len('Sensor.Community '):].split():
            key = name.split()[1]
        stations.setdefault(key, {**station, 'id': key})

    date = context.get('date')
    aggregation = 'mean' if date else 'latest'
    result = station_features(series, stations.values(), date, metric, aggregate=aggregation)
    result['aggregation'] = aggregation
    if incomplete:
        result['warnings'].append('invalid-data')
    return result
