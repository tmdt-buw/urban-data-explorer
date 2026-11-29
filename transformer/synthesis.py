"""Example-guided selection of a bounded Python transformation grammar.

Programs are composed from known parsers, path selectors, number/date conversions,
and GeoJSON constructors. User input is data, never executable source.
"""
import base64
import binascii
import gzip
import io
import zlib
import hashlib
import itertools
import json
import re
from pathlib import Path
from synthesis_runtime import read_source, rows_from, at, number

RUNTIME = Path(__file__).with_name('synthesis_runtime.py').read_text()
ROLES = {
    'latitude': ('latitude','lat','breite','breitengrad'),
    'longitude': ('longitude','lon','lng','laenge','länge','längengrad'),
    'label': ('name','station','title','label','bezeichnung'),
    'time': ('timestamp','time','datetime','date','zeit','datum'),
    'value': ('temperature','temperatur','value','wert','humidity','feuchte','pm10','pm25','count'),
}

def gzip_text(encoded):
    if not isinstance(encoded,str): raise ValueError('request')
    if not encoded: raise ValueError('file-empty')
    try: compressed=base64.b64decode(encoded,validate=True)
    except (ValueError,binascii.Error): raise ValueError('invalid-gzip') from None
    if not compressed: raise ValueError('file-empty')
    return upload_text(io.BytesIO(compressed),True)


def upload_text(stream,compressed=False):
    try:
        source=gzip.GzipFile(fileobj=stream) if compressed else stream
        with io.TextIOWrapper(source,encoding='utf-8-sig',newline='') as reader, io.StringIO() as output:
            # No fixed decompressed byte limit. Decode incrementally instead of
            # keeping complete binary and text copies. The disposable process's
            # memory/CPU/deadline limits still bound this operation.
            while chunk:=reader.read(256*1024): output.write(chunk)
            return output.getvalue()
    except UnicodeDecodeError: raise ValueError('file-encoding') from None
    except (OSError,EOFError,zlib.error): raise ValueError('invalid-gzip') from None


def request_source(payload):
    if not isinstance(payload,dict) or set(payload) - {'filename','text','gzipBase64','options'}: raise ValueError('request')
    filename = payload.get('filename')
    if not isinstance(filename,str) or not filename or len(filename)>255: raise ValueError('request')
    if ('text' in payload)==('gzipBase64' in payload): raise ValueError('request')
    compressed=filename.lower().endswith('.json.gz')
    suffix='json' if compressed else filename.lower().rsplit('.',1)[-1]
    if suffix not in ('csv','json','geojson'): raise ValueError('file-format')
    if compressed != ('gzipBase64' in payload): raise ValueError('request')
    text=gzip_text(payload['gzipBase64']) if compressed else payload['text']
    if not isinstance(text,str): raise ValueError('request')
    if not text.strip(): raise ValueError('file-empty')
    if '\x00' in text: raise ValueError('file-encoding')
    options = payload.get('options') or {}
    if not isinstance(options,dict): raise ValueError('request')
    delimiter = options.get('delimiter','auto')
    if delimiter not in ('auto',',',';','\t','|'): raise ValueError('delimiter')
    if suffix == 'csv' and delimiter == 'auto':
        import csv
        try: delimiter = csv.Sniffer().sniff(text[:32768],delimiters=',;\t|').delimiter
        except csv.Error: delimiter = ','
    if delimiter == 'auto': delimiter = ','
    return text, 'csv' if suffix=='csv' else 'json', delimiter, options

def read_upload(stream):
    metadata=stream.readline(64*1024+1)
    if len(metadata)>64*1024 or not metadata.endswith(b'\n'): raise ValueError('request')
    payload=json.loads(metadata)
    if not isinstance(payload,dict) or set(payload)-{'filename','options'}: raise ValueError('request')
    filename=payload.get('filename')
    if not isinstance(filename,str) or not filename or len(filename)>255: raise ValueError('request')
    compressed=filename.lower().endswith('.json.gz')
    normalized=filename[:-3] if compressed else filename
    if normalized.lower().rsplit('.',1)[-1] not in ('csv','json','geojson'): raise ValueError('file-format')
    text=upload_text(stream,compressed)
    return {'filename':normalized,'text':text,'options':payload.get('options')}


def record_paths(source):
    result = []
    empty_collection = False
    def visit(value,path):
        nonlocal empty_collection
        if len(path)>6 or len(result)>=32: return
        if isinstance(value,dict):
            if value.get('type') == 'FeatureCollection' and value.get('features') == [] and not value.get('crs'):
                empty_collection = True
                return
            if value.get('type') in ('FeatureCollection','Feature','Point','MultiPoint','LineString','MultiLineString','Polygon','MultiPolygon','GeometryCollection'):
                rows=rows_from(source,path,True);result.append({'path':path,'geojson':True,'count':len(rows)});return
            for key,child in list(value.items())[:128]:
                if len(key) > 200: raise ValueError('field')
                visit(child,path+[key])
        elif isinstance(value,list) and value and all(isinstance(x,dict) for x in value):
            rows=rows_from(source,path,False);result.append({'path':path,'geojson':False,'count':len(rows)})
    visit(source,[])
    if not result and isinstance(source, dict) and not empty_collection: result = [{'path':[], 'geojson':False, 'count':1}]
    if not result: raise ValueError('rows')
    return result

def fields_for(rows,geojson):
    fields = {}
    def visit(value,path):
        if len(path)>6 or len(fields)>128: return
        if isinstance(value,dict):
            for key,child in list(value.items())[:128]:
                if len(key) > 200: raise ValueError('field')
                visit(child,path+[key])
        elif path and (value is None or isinstance(value,(str,int,float,bool))):
            key=json.dumps(path,ensure_ascii=False,separators=(',',':'))
            field=fields.setdefault(key,{'key':key,'path':path,'label':' / '.join(path),'samples':[]})
            sample=str(value)[:100] if value is not None else ''
            if sample not in field['samples'] and len(field['samples'])<3: field['samples'].append(sample)
    for row in rows[:100]: visit(row.get('properties') or {} if geojson else row,[])
    return list(fields.values())[:128]

def inspect(payload):
    return inspect_source(*request_source(payload))


def inspect_source(text,fmt,delimiter,options):
    source=read_source(text,fmt,delimiter);paths=record_paths(source)
    chosen=options.get('records',paths[0]['path'])
    entry=next((p for p in paths if p['path']==chosen),None)
    if not entry: raise ValueError('records')
    rows=rows_from(source,entry['path'],entry['geojson']);fields=fields_for(rows,entry['geojson'])
    candidates={role:[] for role in ROLES}
    for role,aliases in ROLES.items():
        for field in fields:
            leaf=re.sub(r'[^a-zäöüß0-9]','',field['path'][-1].lower())
            if leaf in aliases: candidates[role].append(field['key'])
    suggestions={role:keys[0] if len(keys)==1 else '' for role,keys in candidates.items()}
    decimal=',' if any(',' in value and '.' not in value for f in fields for value in f['samples'] if re.fullmatch(r'-?\d+,\d+',value)) else '.'
    # Search latitude/longitude selector combinations against sampled input constraints.
    hypotheses=[]
    for lat,lon in itertools.product(candidates['latitude'],candidates['longitude']):
        if lat==lon: continue
        valid=0
        for row in rows[:100]:
            try:
                a=number(at(row,json.loads(lat)),decimal);b=number(at(row,json.loads(lon)),decimal)
                if a is not None and b is not None and -90<=a<=90 and -180<=b<=180: valid+=1
            except (ValueError,TypeError,OverflowError): pass
        if valid: hypotheses.append({'latitude':lat,'longitude':lon,'validExamples':valid})
    hypotheses.sort(key=lambda h:-h['validExamples'])
    if len(hypotheses)==1: suggestions.update({k:hypotheses[0][k] for k in ['latitude','longitude']})
    return {'format':fmt,'delimiter':delimiter,'records':entry['path'],'recordChoices':paths,'geojson':entry['geojson'],
            'rows':len(rows),'fields':fields,'suggestions':suggestions,'decimal':decimal,'hypotheses':hypotheses[:12],
            'ambiguous':[role for role,values in candidates.items() if len(values)>1]}

def synthesize(payload):
    text,fmt,delimiter,options=request_source(payload);info=inspect_source(text,fmt,delimiter,options)
    if set(options)-{'delimiter','records','latitude','longitude','label','value','time','decimal','timeFormat','timezone','coordinatesConfirmed','unit','metricLabel','name','theme','coordinateMode','manualLatitude','manualLongitude'}: raise ValueError('options')
    fields={f['key']:f['path'] for f in info['fields']}
    mode=options.get('coordinateMode','source')
    if mode not in ('source','manual'): raise ValueError('coordinates')
    plan={'format':fmt,'delimiter':delimiter,'records':info['records'],'geojson':info['geojson'],'coordinateMode':mode}
    for role in ROLES:
        if role in ('latitude','longitude') and (mode=='manual' or info['geojson']):
            plan[role]=None;continue
        key=options.get(role,'')
        if not isinstance(key,str) or (key and key not in fields): raise ValueError('field')
        plan[role]=fields.get(key)
    if mode=='manual':
        for key,limit in [('manualLatitude',90),('manualLongitude',180)]:
            raw=options.get(key)
            if isinstance(raw,bool) or not isinstance(raw,(str,int,float)): raise ValueError('manual-coordinates')
            value=str(raw).strip()
            if not re.fullmatch(r'[+-]?(?:[0-9]+(?:[.,][0-9]*)?|[.,][0-9]+)',value): raise ValueError('manual-coordinates')
            coordinate=float(value.replace(',','.'))
            if not -limit<=coordinate<=limit: raise ValueError('manual-coordinates')
            plan[key]=coordinate
    elif not info['geojson'] and (not plan['latitude'] or not plan['longitude'] or plan['latitude']==plan['longitude']): raise ValueError('coordinates')
    if options.get('coordinatesConfirmed') is not True: raise ValueError('coordinate-system')
    for key,allowed,default in [('decimal',('.',','),'.'),('timeFormat',('iso','german','seconds','milliseconds'),'iso'),('timezone',('offset','UTC','Europe/Berlin'),'offset')]:
        plan[key]=options.get(key,default)
        if plan[key] not in allowed: raise ValueError('options')
    for key,maximum in [('unit',30),('name',120),('metricLabel',80)]:
        value=options.get(key,'')
        if not isinstance(value,str) or len(value)>maximum or any(ord(c)<32 for c in value): raise ValueError('options')
    if not options.get('name','').strip(): raise ValueError('name')
    if plan['value'] and (not options.get('unit','').strip() or not options.get('metricLabel','').strip()): raise ValueError('unit')
    if options.get('theme','map') not in ('own','map','weather','air','population','soil','water','movement','nature'): raise ValueError('theme')
    # repr only emits data literals. No submitted Python or expressions are accepted.
    program=RUNTIME+'\n\nPLAN = '+repr(plan)+'\n\ndef transform(text):\n    return apply_plan(text, PLAN)\n'
    scope={};exec(compile(program,'synthesized.py','exec'),scope)
    result=scope['transform'](text)
    if not result['features']: raise ValueError('no-features')
    digest=hashlib.sha256(program.encode()).hexdigest()
    values=[f['properties']['value'] for f in result['features'] if f['properties']['value'] is not None]
    limits=None
    if values:
        low,high=min(values),max(values)
        limits=[low*(1-i/4)+high*(i/4) for i in range(5)] if high>low else [low-1+i/2 for i in range(5)]
    return {'data':result,'program':{'language':'Python','entrypoint':'synthesized.transform','sha256':digest,
      'sources':[{'name':'synthesized.py','code':program}], 'parameters':plan,
      'contract':{'inputs':'CSV, JSON or GeoJSON text; confirmed WGS84 coordinates','output':'GeoJSON FeatureCollection; report includes omitted rows and invalid values'}},
      'metric':{'key':'value' if plan['value'] else 'geometry','de':options.get('metricLabel') or 'Geometrie','en':options.get('metricLabel') or 'Geometry','unit':options.get('unit','') if plan['value'] else '', 'limits':limits},
      'name':options['name'].strip(),'theme':'own','inputSha256':hashlib.sha256(text.encode()).hexdigest()}
