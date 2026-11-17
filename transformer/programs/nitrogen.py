"""Join NO2 CSV measurement identifiers to public station GeoJSON geometries."""
import csv
import io
from .common import collection, feature, number

MONTHS = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember']

def transform(inputs, context):
    rows = list(csv.DictReader(io.StringIO(inputs[0].lstrip('\ufeff')), delimiter=';'))
    stations = inputs[1]['features']; yearly = context.get('period') == 'year'
    def period(row):
        year = row.get('JAHR', '')
        month = row.get('MONAT', '')
        return year if yearly else year + '-' + str(MONTHS.index(month)+1).zfill(2) if month in MONTHS else ''
    selected = context.get('date') or max((period(r) for r in rows), default='')
    selected = selected[:4] if yearly else selected[:7]
    values = {str(int(float(r['MESSPUNKT']))): r for r in rows if period(r) == selected}
    result = []
    for station in stations:
        props = station.get('properties') or {}; identifier = str(int(float(props['MESSPUNKT']))); row = values.get(identifier, {})
        value = number(row.get('MITTELWERT' if yearly else 'MESSWERT'))
        if value is not None and value < 0: value = None
        name = ' '.join(str(props.get(k) or '') for k in ['STR_NAME','HAUSNR']).strip() or identifier
        item = feature(identifier, station['geometry'], name, value, row.get('ZEIT_BIS'))
        item['properties']['measurementPeriod'] = selected
        result.append(item)
    return collection(result, selected)
