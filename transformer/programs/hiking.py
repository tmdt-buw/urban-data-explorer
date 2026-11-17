"""Clip cataloged TFIS walking routes to a cataloged WGS84 city boundary."""
import math
from shapely.geometry import shape, mapping, MultiLineString
from shapely.ops import unary_union
from shapely.errors import GEOSException
from .common import collection, feature


def checked_shape(geometry, allowed):
    if not isinstance(geometry, dict) or geometry.get('type') not in allowed:
        raise ValueError('Unexpected geometry type.')
    def valid(coords):
        if not isinstance(coords, (list, tuple)) or not coords: return False
        if isinstance(coords[0], (int, float)):
            return (len(coords) >= 2 and all(isinstance(v, (int, float)) and math.isfinite(v) for v in coords)
                    and -180 <= coords[0] <= 180 and -90 <= coords[1] <= 90)
        return all(valid(part) for part in coords)
    if not valid(geometry.get('coordinates')): raise ValueError('WGS84 coordinates are required.')
    result = shape(geometry)
    # TFIS can contain a repeated-point component with no line length.
    # Discard only those components; keep the original input untouched.
    if result.geom_type == 'MultiLineString':
        result = MultiLineString([part for part in result.geoms if part.length > 0])
    if result.is_empty or not result.is_valid: raise ValueError('Invalid geometry.')
    return result


def line_parts(geometry):
    if geometry.is_empty: return []
    if geometry.geom_type == 'LineString': return [geometry] if geometry.length > 0 else []
    if geometry.geom_type in ('MultiLineString', 'GeometryCollection'):
        return [line for part in geometry.geoms for line in line_parts(part)]
    return []


def transform(inputs, context):
    if len(inputs) != 2 or any(not isinstance(x, dict) or x.get('type') != 'FeatureCollection' for x in inputs):
        raise ValueError('Routes and city boundary FeatureCollections are required.')
    routes, boundary = inputs
    areas = [checked_shape(f.get('geometry'), ('Polygon', 'MultiPolygon')) for f in boundary.get('features', [])]
    if not areas: raise ValueError('City boundary is missing.')
    area = unary_union(areas)
    output = []; warnings = []
    for index, item in enumerate(routes.get('features', [])):
        try:
            route = checked_shape(item.get('geometry'), ('LineString', 'MultiLineString'))
            parts = line_parts(route.intersection(area))
        except (ValueError, TypeError, KeyError, GEOSException):
            warnings.append('invalid-route'); continue
        if not parts: continue
        if len(output) >= context.get('maxFeatures', 5000):
            warnings.append('feature-limit'); break
        props = item.get('properties') or {}
        text = lambda key: str(props[key]).strip() if isinstance(props.get(key), (str, int, float)) else ''
        name = text('wegname') or ': '.join(filter(None, [text('bez'), text('wgv')])) or context['label']
        identifier = text('uuid') or item.get('id', index)
        clipped = parts[0] if len(parts) == 1 else MultiLineString(parts)
        result = feature(identifier, mapping(clipped), name)
        result['properties']['status'] = 'geometry'
        result['properties']['attributes'] = {
            label: text(key) for key, label in [('bez', 'Wegzeichen'), ('kat', 'Kategorie'), ('wgv', 'Verlauf'), ('verein', 'Betreuung')]
            if text(key)
        }
        output.append(result)
    return collection(output, warnings=sorted(set(warnings)))
