"""Shared, deterministic output contract for the curated map programs."""
import math
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

BERLIN = ZoneInfo('Europe/Berlin')

def number(value):
    if value is None or isinstance(value, bool): return None
    try: result = float(str(value).replace(',', '.'))
    except (ValueError, TypeError): return None
    return result if math.isfinite(result) else None

def timestamp(value):
    try:
        date = datetime.fromisoformat(str(value).replace('Z', '+00:00'))
        if date.tzinfo is None: date = date.replace(tzinfo=timezone.utc)
        return date if date <= datetime.now(timezone.utc) else None
    except (ValueError, TypeError): return None

def day(value):
    date = timestamp(value)
    return date.astimezone(BERLIN).date().isoformat() if date else ''

def point(lon, lat):
    lon, lat = number(lon), number(lat)
    if lon is None or lat is None or not (-180 <= lon <= 180 and -90 <= lat <= 90): return None
    return {'type': 'Point', 'coordinates': [lon, lat]}

def feature(identifier, geometry, name, value=None, measured=None, history=None):
    return {'type': 'Feature', 'id': str(identifier), 'geometry': geometry, 'properties': {
        'name': str(name), 'value': value, 'measuredAt': measured,
        'status': 'ok' if value is not None else 'missing', 'history': (history or [])[-48:]}}

def collection(features, period='', warnings=None):
    return {'type': 'FeatureCollection', 'features': [f for f in features if f.get('geometry')],
            'period': period, 'warnings': warnings or []}

def station_features(series, stations, period, metric, aggregate='mean'):
    """Each station contributes one value. No forward filling or missing-as-zero."""
    dates = [day(t) for values in series.values() for t, v in values if number(v) is not None and day(t)]
    selected = period or (max(dates) if dates else '')
    output = []
    for station in stations:
        readings = series.get(str(station['id']), [])
        valid = [(t, instant, value) for t, v in readings
                 if (instant := timestamp(t)) is not None and (value := number(v)) is not None]
        latest = max((instant for _, instant, _ in valid), default=None)
        # A current snapshot can contain stations last seen on different Berlin days.
        station_day = latest.astimezone(BERLIN).date().isoformat() if aggregate == 'latest' and latest else selected
        values = {t: v for t, instant, v in valid if instant.astimezone(BERLIN).date().isoformat() == station_day}
        ordered = sorted(values.items(), key=lambda x: timestamp(x[0]))
        if aggregate == 'latest':
            value = ordered[-1][1] if ordered else None
        elif aggregate == 'circular-mean' and values:
            x = sum(math.cos(math.radians(v)) for v in values.values())
            y = sum(math.sin(math.radians(v)) for v in values.values())
            value = math.degrees(math.atan2(y, x)) % 360 if math.hypot(x, y) / len(values) > 1e-9 else None
            if value is not None: value = round(value, 3) % 360
        else:
            value = (sum(values.values()) if aggregate == 'sum' else sum(values.values()) / len(values)) if values else None
        item = feature(station['id'], point(station['lon'], station['lat']), station['name'],
                              round(value, 3) if value is not None else None,
                              ordered[-1][0] if ordered else None,
                              [{'time': t, 'value': v} for t, v in ordered])
        item['properties']['latestMeasuredAt'] = latest.isoformat() if latest else None
        output.append(item)
    return collection(output, selected)
