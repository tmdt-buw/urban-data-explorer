"""UDSP/ioPlant channel values and reported coordinates, grouped by Berlin day."""
from .common import number, station_features

def transform(inputs, context):
    stations = {str(s['id']): s for s in context.get('stations', [])}; series = {}; metric = context['metric']
    identifier = next(iter(stations), context['id'])
    for rows in inputs:
        for row in rows:
            location = row.get('location') or {}; coords = location.get('coordinates')
            if coords and len(coords) >= 2:
                name = next((v for k, v in row.items() if k.endswith('#name') and isinstance(v, str)), context['label'])
                stations[identifier] = dict(id=identifier, name=name, lon=coords[0], lat=coords[1])
            value = number(row.get(metric))
            limits = (-50, 80) if metric.startswith('temperature') else (0, 100) if 'Moisture' in metric else (0, 10)
            if value is not None and limits[0] <= value <= limits[1]:
                series.setdefault(identifier, []).append((row.get('timeStamp'), value))
    return station_features(series, stations.values(), context.get('date'), metric)
