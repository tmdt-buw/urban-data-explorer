"""Pure, bounded operations used in generated Python programs. No file or network access."""
import csv
import io
import json
import math
from datetime import datetime, timezone
from zoneinfo import ZoneInfo


def read_source(text, file_format, delimiter):
    if file_format == 'csv':
        import sys
        csv.field_size_limit(sys.maxsize)
        reader = csv.DictReader(io.StringIO(text.lstrip('\ufeff')), delimiter=delimiter)
        names = reader.fieldnames or []
        if not names or len(names) > 128 or len(set(names)) != len(names) or any(not n for n in names):
            raise ValueError('csv-columns')
        rows = []
        for row in reader:
            if None in row or any(v is None for v in row.values()): raise ValueError('csv-columns')
            rows.append(row)
        return rows
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result: raise ValueError('duplicate-key')
            result[key] = value
        return result
    def constant(value): raise ValueError('invalid-number')
    return json.loads(text.lstrip('\ufeff'), object_pairs_hook=unique, parse_constant=constant)

def at(value, path):
    for key in path:
        if not isinstance(value, dict) or key not in value: return None
        value = value[key]
    return value

def rows_from(source, path, geojson):
    rows = at(source, path)
    if geojson:
        if not isinstance(rows, dict): raise ValueError('geojson-type')
        if rows.get('crs'): raise ValueError('coordinate-system')
        kind = rows.get('type')
        rows = rows.get('features') if kind == 'FeatureCollection' else [rows] if kind == 'Feature' else [{'type':'Feature','geometry':rows,'properties':{}}] if kind in ('Point','MultiPoint','LineString','MultiLineString','Polygon','MultiPolygon','GeometryCollection') else None
    if not geojson and isinstance(rows, dict): rows = [rows]
    if not isinstance(rows, list) or not rows: raise ValueError('rows')
    if any(not isinstance(row, dict) for row in rows): raise ValueError('rows')
    return rows

def number(value, decimal):
    if value is None or value == '': return None
    if isinstance(value, bool): raise ValueError('number')
    if isinstance(value, (int, float)): result = float(value)
    elif isinstance(value, str):
        text = value.strip()
        if not text: return None
        # Thousands separators are deliberately unsupported rather than guessed.
        if decimal == ',':
            if '.' in text: raise ValueError('number')
            text = text.replace(',', '.')
        elif ',' in text: raise ValueError('number')
        result = float(text)
    else: raise ValueError('number')
    if not math.isfinite(result): raise ValueError('number')
    return result

def timestamp(value, mode, zone):
    if value is None or value == '': return None
    if mode in ('seconds', 'milliseconds'):
        if isinstance(value, bool): raise ValueError('time')
        date = datetime.fromtimestamp(float(value) / (1000 if mode == 'milliseconds' else 1), timezone.utc)
    else:
        text = str(value).strip()
        date = datetime.strptime(text, '%d.%m.%Y %H:%M:%S') if mode == 'german' else datetime.fromisoformat(text.replace('Z', '+00:00'))
        if date.tzinfo is None:
            if zone == 'offset': raise ValueError('timezone')
            tz = ZoneInfo(zone)
            first, second = date.replace(tzinfo=tz, fold=0), date.replace(tzinfo=tz, fold=1)
            if first.utcoffset() != second.utcoffset(): raise ValueError('ambiguous-time')
            if first.astimezone(timezone.utc).astimezone(tz).replace(tzinfo=None) != date: raise ValueError('invalid-time')
            date = first
    return date.astimezone(timezone.utc).isoformat().replace('+00:00', 'Z')

def geometry(value, nesting=0):
    if not isinstance(value, dict) or nesting > 6: raise ValueError('geometry')
    kind = value.get('type')
    if kind == 'GeometryCollection':
        children = value.get('geometries')
        if not isinstance(children,list) or not children: raise ValueError('geometry')
        return {'type':kind, 'geometries':[geometry(child,nesting+1) for child in children]}
    depth = {'Point': 0, 'MultiPoint': 1, 'LineString': 1, 'MultiLineString': 2, 'Polygon': 2, 'MultiPolygon': 3}.get(kind)
    if depth is None: raise ValueError('geometry')
    def coordinates(node, level):
        if not isinstance(node, list) or not node: raise ValueError('geometry')
        if level:
            result = [coordinates(child, level-1) for child in node]
            return result
        if len(node) < 2 or len(node) > 3 or any(isinstance(n, bool) or not isinstance(n, (int,float)) or not math.isfinite(n) for n in node): raise ValueError('geometry')
        if not (-180 <= node[0] <= 180 and -90 <= node[1] <= 90): raise ValueError('geometry')
        return node
    coords = coordinates(value.get('coordinates'), depth)
    def line(points):
        if len(points) < 2: raise ValueError('geometry')
    def polygon(rings):
        for ring in rings:
            if len(ring) < 4 or ring[0] != ring[-1]: raise ValueError('geometry')
    if kind == 'LineString': line(coords)
    if kind == 'MultiLineString':
        for points in coords: line(points)
    if kind == 'Polygon': polygon(coords)
    if kind == 'MultiPolygon':
        for rings in coords: polygon(rings)
    return {'type': kind, 'coordinates': coords}

def apply_plan(text, plan):
    source = read_source(text, plan['format'], plan['delimiter'])
    rows = rows_from(source, plan['records'], plan['geojson'])
    output = []
    report = {'rows': len(rows), 'mapped': 0, 'skipped': 0, 'missingValues': 0, 'invalidValues': 0, 'invalidTimes': 0, 'missingTimes': 0, 'examples': []}
    for index, row in enumerate(rows):
        data = row.get('properties') or {} if plan['geojson'] else row
        try:
            if plan.get('coordinateMode')=='manual':
                shape=geometry({'type':'Point','coordinates':[plan['manualLongitude'],plan['manualLatitude']]})
            elif plan['geojson']: shape = geometry(row.get('geometry'))
            else:
                lat = number(at(data, plan['latitude']), plan['decimal'])
                lon = number(at(data, plan['longitude']), plan['decimal'])
                shape = geometry({'type': 'Point', 'coordinates': [lon, lat]})
        except (ValueError, TypeError, OverflowError):
            report['skipped'] += 1
            continue
        value = None; measured = None
        if plan['value']:
            try: value = number(at(data, plan['value']), plan['decimal'])
            except (ValueError, TypeError, OverflowError): report['invalidValues'] += 1
            if value is None: report['missingValues'] += 1
        if plan['time']:
            try: measured = timestamp(at(data, plan['time']), plan['timeFormat'], plan['timezone'])
            except (ValueError, TypeError, OverflowError, OSError): report['invalidTimes'] += 1
            if measured is None: report['missingTimes'] += 1
        label = at(data, plan['label']) if plan['label'] else None
        name = str(label)[:200] if isinstance(label, (str, int, float)) else str(index+1)
        properties = {'name': name, 'value': value, 'measuredAt': measured, 'status': 'ok' if value is not None or not plan['value'] else 'missing', 'history': [], 'attributes': {}}
        output.append({'type':'Feature', 'id':str(index+1), 'geometry':shape, 'properties':properties})
        if len(report['examples']) < 3: report['examples'].append({'row':index+1, 'geometry':shape if shape['type']=='Point' else {'type':shape['type']}, 'name':name, 'value':value, 'measuredAt':measured})
    report['mapped'] = len(output)
    return {'type':'FeatureCollection', 'features':output, 'report':report}
