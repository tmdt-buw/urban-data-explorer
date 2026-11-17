"""Read WGS84 GeoJSON points, lines and polygons without inventing locations."""
from .common import collection, feature, number

def transform(inputs, context):
    data = inputs[0]
    if not isinstance(data, dict) or data.get('type') != 'FeatureCollection':
        raise ValueError('A GeoJSON FeatureCollection is required.')
    output = []; warnings = []; bounds = context.get('bounds')
    limit = context.get('maxFeatures', 50000)
    for index, item in enumerate(data.get('features', [])):
        props = item.get('properties') or {}; geometry = item.get('geometry')
        if not geometry: continue
        extent = [180, 90, -180, -90]
        def valid(coords):
            if not isinstance(coords, list) or not coords: return False
            if isinstance(coords[0], (int, float)):
                if len(coords) < 2 or number(coords[0]) is None or number(coords[1]) is None or not (-180 <= coords[0] <= 180 and -90 <= coords[1] <= 90): return False
                extent[0] = min(extent[0], coords[0]); extent[1] = min(extent[1], coords[1])
                extent[2] = max(extent[2], coords[0]); extent[3] = max(extent[3], coords[1])
                return True
            return all(valid(c) for c in coords)
        if not valid(geometry.get('coordinates')): continue
        if bounds and (extent[2] < bounds[0] or extent[0] > bounds[2] or extent[3] < bounds[1] or extent[1] > bounds[3]): continue
        if len(output) >= limit:
            warnings.append('feature-limit'); break
        name = next((props[k] for k in ['NAME','Name','name','BEZEICHNUNG','STR_NAME','STRNAME','STADT','QUARTIER','BAUBLOCK','BEZIRK','SEGMENT','FLURSTUECK'] if props.get(k)), context['label'])
        if props.get('STRNAME') and props.get('HAUSNR') is not None:
            name = str(props['STRNAME'])+' '+str(props['HAUSNR'])+str(props.get('ADR_ZUSATZ') or '')
        if context.get('key') == 'contours':
            height = next((props[k] for k in ['HOEHE','Hoehe','hoehe','ELEVATION','Z'] if props.get(k) is not None), None)
            if height is not None: name = str(height)+' m'
        value = number(props.get('EW_KM2')) if context['metric'] == 'density' else None
        result = feature(item.get('id', index), geometry, name, value)
        result['properties']['attributes'] = {str(k): v for k, v in props.items() if isinstance(v, (str, int, float, bool))}
        if context['metric'] == 'geometry': result['properties']['status'] = 'geometry'
        output.append(result)
    return collection(output, warnings=warnings)
