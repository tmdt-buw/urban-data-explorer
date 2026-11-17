"""Count unique bicycle events per Berlin day; missing directional counts stay missing."""
from .common import number, station_features, timestamp

def transform(inputs, context):
    stations = context.get('stations', []); identifier = str(stations[0]['id']) if stations else context['id']
    seen = set(); series = []
    # Distinct events may share a timestamp. Aggregate these before daily reduction.
    values = {}
    for rows in inputs:
        for row in rows:
            data = row.get('data') or {}; measured = row.get('measured_at')
            left, right = number(data.get('left_count_class0')), number(data.get('right_count_class0'))
            if not timestamp(measured) or left is None or right is None or min(left, right) < 0: continue
            identity = str(row.get('id') or row.get('packet_id') or (measured, data.get('interval_measure_end'), left, right))
            if identity in seen: continue
            seen.add(identity); values[measured] = values.get(measured, 0) + left + right
    series = list(values.items())
    return station_features({identifier: series}, stations, context.get('date'), 'count', aggregate='sum')
