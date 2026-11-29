"""Catalog observations: validated units, Berlin days and interval-aware rainfall."""
from datetime import timedelta, timezone
from .common import station_features, number, timestamp, day, collection, feature, point

UNITS = {'air_temperature': ('Cel', -90, 65), 'relative_humidity': ('%', 0, 100),
         'wind_speed': ('m/s', 0, 150), 'wind_direction': ('deg', 0, 360),
         'precipitation': ('mm', 0, 2000), 'water_level': ('cm', -1000, 100000)}


def daily_rainfall(series, stations, date):
    # These sources publish completed 24-hour totals, timestamped at interval end.
    # Retain the latest revision per interval, never sum repeated daily totals.
    days = [day((timestamp(end) - timedelta(days=1)).isoformat())
            for values in series.values() for end, value in values]
    selected = date or (max(days) if days else '')
    output = []
    for station in stations:
        values = {end: value for end, value in series.get(str(station['id']), [])
                  if day((timestamp(end) - timedelta(days=1)).isoformat()) == selected}
        ordered = sorted(values.items(), key=lambda pair: timestamp(pair[0]))
        end, value = ordered[-1] if ordered else (None, None)
        item = feature(station['id'], point(station['lon'], station['lat']), station['name'],
                       round(value, 3) if value is not None else None, end)
        latest = max((timestamp(t) for t, _ in series.get(str(station['id']), [])), default=None)
        item['properties']['latestMeasuredAt'] = latest.isoformat() if latest else None
        if end:
            item['properties']['measurementPeriod'] = selected
            item['properties']['intervalStart'] = (timestamp(end) - timedelta(days=1)).isoformat()
            item['properties']['intervalEnd'] = end
        output.append(item)
    return collection(output, selected)


def transform(inputs, context):
    metric = context['metric']; unit, low, high = UNITS[metric]
    stations = {str(s['id']): s for s in context.get('stations', [])}; series = {}
    for records in inputs:
        for row in records:
            s = row.get('station') or {}; identifier = str(s.get('id', ''))
            if not identifier: continue
            if identifier == 'dwd-05717-hourly': identifier = 'dwd-05717'
            location = point(s.get('longitude'), s.get('latitude'))
            if location:
                lon, lat = location['coordinates']
                name = s.get('name') or stations.get(identifier, {}).get('name') or context['label']
                stations[identifier] = {'id': identifier, 'name': name, 'lat': lat, 'lon': lon}
            measurement = (row.get('measurements') or {}).get(metric) or {}; value = number(measurement.get('value'))
            instant = timestamp(row.get('observedAt'))
            if measurement.get('unit') != unit or value is None or not low <= value <= high or not instant: continue
            if metric == 'precipitation' and measurement.get('intervalSeconds') != 86400: continue
            series.setdefault(identifier, []).append((instant.astimezone(timezone.utc).isoformat(), value))
    if metric == 'precipitation':
        result = daily_rainfall(series, stations.values(), context.get('date'))
        result['aggregation'] = 'daily-total'
        return result
    aggregation = 'circular-mean' if metric == 'wind_direction' else 'mean'
    result = station_features(series, stations.values(), context.get('date'), metric, aggregate=aggregation)
    result['aggregation'] = aggregation
    return result
