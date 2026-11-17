"""Join annual city totals to the catalog city boundary, never to districts."""
import csv
import io
import re
from datetime import datetime, timezone
from .common import collection, feature, number
from .geography import transform as geography

def transform(inputs, context):
    raw, boundary = inputs
    definitions = context['metrics'] + context.get('breakdown', [])
    reader = csv.DictReader(io.StringIO(raw.lstrip('\ufeff')), delimiter=';')
    if not reader.fieldnames or 'JAHR' not in reader.fieldnames:
        raise ValueError('Annual statistics require a JAHR column.')
    columns = {d['column'] for d in definitions}
    if not columns.issubset(reader.fieldnames): raise ValueError('A configured column is missing.')
    rows = {}; warnings = []
    for row in reader:
        year = (row.get('JAHR') or '').strip()
        if not re.fullmatch(r'\d{4}', year) or not 1900 <= int(year) <= datetime.now(timezone.utc).year:
            warnings.append('invalid-year'); continue
        rows.setdefault(year, []).append(row)
    years = sorted(rows)
    if not years: raise ValueError('No valid years found.')
    def cell(year, column):
        values = {number(row.get(column)) for row in rows[year]}
        if len(values) > 1:
            warnings.append('conflicting-year'); return None
        return next(iter(values))
    series = [{**{k:v for k,v in d.items() if k != 'column'},
               'points':[{'year':year, 'value':cell(year,d['column'])} for year in years]}
              for d in definitions]
    selected = str(context.get('date') or years[-1])
    if not re.fullmatch(r'\d{4}', selected): raise ValueError('Choose an annual period.')
    current = next(s for s in series if s['key'] == context['metric'])
    value = next((p['value'] for p in current['points'] if p['year']==selected), None)
    geometry = geography([boundary],dict(metric='geometry',label='Wuppertal'))
    if len(geometry['features']) != 1 or geometry['features'][0]['geometry']['type'] not in ['Polygon','MultiPolygon']:
        raise ValueError('One catalog city boundary is required.')
    result = feature(context['id'],geometry['features'][0]['geometry'],'Wuppertal',value)
    # Annual labels are deliberately not converted into fabricated measurement timestamps.
    result['properties']['attributes'] = {'year':selected,'scope':'Wuppertal'}
    return {**collection([result],selected,sorted(set(warnings))),
            'statistics':{'scope':'city','selectedYear':selected,'latestYear':years[-1],
                          'availableYears':years,'series':series,
                          'breakdownKeys':[d['key'] for d in context.get('breakdown',[])]}}
