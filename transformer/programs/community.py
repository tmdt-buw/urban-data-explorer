"""Sensor.Community: parse nested observations, preserve station identity and locations."""
from .common import number, station_features

def transform(inputs, context):
    stations = {}; series = {}; metric = context['metric']
    for rows in inputs:
        if isinstance(rows, dict) and rows.get('type') == 'FeatureCollection':
            for entry in rows.get('features', []):
                props = entry.get('properties') or {}; coords = (entry.get('geometry') or {}).get('coordinates', [])
                identifier = str(props.get('sensor_id', ''))
                if identifier and len(coords) >= 2:
                    stations.setdefault(identifier, dict(id=identifier, name='Sensor.Community '+identifier, lon=coords[0], lat=coords[1]))
            continue
        for row in rows:
            location = row.get('location') or {}; sensor = row.get('sensor') or {}; identifier = str(sensor.get('id', ''))
            if not identifier or location.get('indoor') in [1, '1', True]: continue
            stations[identifier] = dict(id=identifier, name='Sensor.Community '+identifier, lat=location.get('latitude'), lon=location.get('longitude'))
            values = {v.get('value_type'): number(v.get('value')) for v in row.get('sensordatavalues', [])}
            value = values.get(metric)
            if value is None or (metric in ['P1', 'P2'] and not 0 <= value <= 2000) or (metric == 'humidity' and not 0 <= value <= 100) or (metric == 'temperature' and not -90 <= value <= 65): continue
            series.setdefault(identifier, []).append((row.get('timestamp'), value))
    for station in context.get('stations', []):
        # Cache descriptors include sensor identifiers in their names.
        name = station.get('name', '')
        identifier = name.split(' ')[1] if name.startswith('Sensor.Community ') else str(station['id'])
        stations.setdefault(identifier, {**station, 'id': identifier})
    return station_features(series, stations.values(), context.get('date'), metric)
