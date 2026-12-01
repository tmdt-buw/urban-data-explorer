"""Bounded Python map transformations. Only curated programs run; API accepts no code."""
import gzip
import hashlib
import json
import mimetypes
import subprocess
import sys
import math
from contextlib import closing
import os
from map_chat import chat_request
import re
import threading
import time
from collections import OrderedDict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlsplit
from import_process import run_import, ImportResponse, InvalidUpload, ProcessingLimit
from catalog import Catalog, REGISTRY
from programs import PROGRAMS
from programs.common import day, collection, feature, point

ROOT = Path(__file__).parent
STATIC = Path(os.environ.get('STATIC_ROOT', str(ROOT.parent/'dist'))).resolve()
catalog = Catalog(); slots = threading.BoundedSemaphore(2); result_lock = threading.Lock(); results = OrderedDict()

def program_info(item):
    paths = [ROOT/'programs'/(item['program']+'.py'), ROOT/'programs'/'common.py']
    if item['program']=='annual_statistics': paths.append(ROOT/'programs'/'geography.py')
    sources = [{'name':p.name,'code':p.read_text()} for p in paths]
    digest = hashlib.sha256(''.join(s['code'] for s in sources).encode()).hexdigest()
    return {'language':'Python', 'entrypoint':item['program']+'.transform', 'sha256':digest, 'sources':sources,
            'contract':{'inputs':'Public catalog resources (JSON, GeoJSON or CSV)', 'output':'GeoJSON FeatureCollection with value, measuredAt, status, history and provenance'},
            'parameters':{k:item.get(k) for k in ['dataset','program','period','stations','parameters','helper','metrics','breakdown','viewport','minZoom','maxFeatures','coverageNote']}}

def map_view(query):
    if not query.get('bbox'): return None
    try:
        bounds = tuple(float(v) for v in query['bbox'][0].split(','))
        zoom = float(query.get('zoom', ['0'])[0])
    except (ValueError, TypeError): raise ValueError('Invalid map extent.')
    if len(bounds) != 4 or not all(math.isfinite(v) for v in (*bounds, zoom)):
        raise ValueError('Invalid map extent.')
    w, s, e, n = bounds
    if not (-180 <= w < e <= 180 and -90 <= s < n <= 90 and 0 <= zoom <= 22):
        raise ValueError('Invalid map extent.')
    return bounds, zoom

def transform(item, metric, date, refresh=False, view=None):
    definition = next((m for m in item['metrics'] if m['key']==metric), None)
    if definition is None: raise ValueError('Unsupported metric.')
    if date and not re.fullmatch(r'\d{4}(?:-\d{2})?(?:-\d{2})?',date): raise ValueError('Invalid date.')
    if date:
        datetime.fromisoformat(date+'-01-01' if len(date)==4 else date+'-01' if len(date)==7 else date)
    context = {**item,'id':item['key'],'metric':metric,'date':date}
    view = view if item.get('viewport') else None
    if view: context['bounds'], context['zoom'] = view
    if not item['available']: raise ValueError('Dataset is not available as a public source in the selected registry.')
    metadata_partial = item.get('sourceMetadataPartial', False)
    key = (REGISTRY,catalog.revision,item['key'],metric,date,view,metadata_partial)
    with result_lock:
        cached = results.get(key)
        if cached and not refresh and time.monotonic()-cached[0]<60: results.move_to_end(key);return cached[1]
    used = [];warnings = [];inputs = []
    if metadata_partial: warnings.append('source-metadata-unavailable')
    if item['program'] == 'geography':
        result = collection([])
        if item.get('viewport') and (not view or view[1] < item.get('minZoom', 0)):
            result['warnings'] = ['zoom-required']
        else:
            urls = [u for u in item['files'] if not u.endswith('/')][:1]
            for url in urls:
                try:
                    with closing(catalog.geometry_features(url)) as records:
                        result = PROGRAMS['geography']([{'type':'FeatureCollection','features':records}],context)
                    used.append(url)
                except Exception:
                    result = collection([], warnings=['file-unavailable'])
    else:
        urls = [u for u in item['files'] if not u.endswith('/')][:1]
        if item['program']=='community' and date:
            # Read only snapshots for the requested day, never the whole archive.
            urls = [f['url'] for f in item['history'] if isinstance(f.get('time'),(int,float)) and day(datetime.fromtimestamp(f['time']/1000,tz=timezone.utc).isoformat())==date]
            if len(urls)>96: warnings.append('history-limit');urls=urls[:96]
        deadline = time.monotonic() + 40
        for url in urls:
            if time.monotonic() > deadline:
                warnings.append('history-timeout');break
            try:
                raw = catalog.read(url).decode('utf-8-sig');parsed = raw if item['program'] in ['nitrogen','annual_statistics'] else json.loads(raw)
                inputs.append(parsed);used.append(url)
            except Exception: warnings.append('file-unavailable')
        if item['program'] in ['nitrogen','community','annual_statistics','hiking']:
            for url in item['helperFiles'][:1]:
                try:
                    if item['program']=='nitrogen' and not inputs: inputs.append('')
                    inputs.append(json.loads(catalog.read(url)));used.append(url)
                except Exception: warnings.append('boundary-file-unavailable' if item['program']=='hiking' else 'station-file-unavailable')
        if inputs and not (item['program'] in ['nitrogen','annual_statistics','hiking'] and len(inputs)!=2):
            try: result = PROGRAMS[item['program']](inputs,context)
            except (ValueError, KeyError, TypeError, AttributeError, IndexError):
                result = collection([feature(s['id'],point(s['lon'],s['lat']),s['name']) for s in item['stations']],date,warnings=['invalid-data'])
        else:
            result = collection([feature(s['id'],point(s['lon'],s['lat']),s['name']) for s in item['stations']],date,warnings=['no-data'])
    aggregation = result.pop('aggregation', None)
    result['warnings'] = sorted(set(result.get('warnings',[])+warnings))
    result.update(datasetId=item['key'],metric=definition,registry=REGISTRY,sourceFiles=used,
                  program=program_info(item)['sha256'],generatedAt=datetime.now(timezone.utc).isoformat(),
                  provenance={'dataset':item['dataset'],'record':item['recordUrl'],'aggregation':aggregation or ('annual' if item['program']=='annual_statistics' else 'sum' if item['program']=='bicycle' else 'latest' if item['program']=='community' and not date else 'mean' if item['program'] in ['soil','community','observations'] else 'source')})
    with result_lock:
        results[key]=(time.monotonic(),result)
        while len(results)>16: results.popitem(last=False)
    return result

def response(start_response,status,body,content_type='application/json',cache='no-store',gzip_ok=False):
    data = json.dumps(body,ensure_ascii=False,allow_nan=False).encode() if content_type=='application/json' else body
    headers=[('Content-Type',content_type),('Cache-Control',cache),('X-Content-Type-Options','nosniff'),('Referrer-Policy','strict-origin-when-cross-origin')]
    if gzip_ok and len(data)>2048:
        data=gzip.compress(data);headers += [('Content-Encoding','gzip'),('Vary','Accept-Encoding')]
    headers.append(('Content-Length',str(len(data))));start_response(status,headers);return [data]

import_slot = threading.BoundedSemaphore(1)

def synthesis_request(environ, start_response, action):
    if environ['REQUEST_METHOD'] != 'POST':
        return response(start_response, '405 Method Not Allowed', {'error':'method'})
    origin = environ.get('HTTP_ORIGIN')
    if (environ.get('HTTP_X_URBAN_IMPORT') != '1' or
        environ.get('CONTENT_TYPE', '').split(';')[0].strip() not in ('application/json','application/octet-stream') or
        (origin and (urlsplit(origin).netloc != environ.get('HTTP_HOST') or urlsplit(origin).scheme not in ('https', 'http')))):
        return response(start_response, '403 Forbidden', {'error':'origin'})
    try: length = int(environ.get('CONTENT_LENGTH', '0'))
    except ValueError: length = 0
    if length<=0:
        return response(start_response, '400 Bad Request', {'error':'request'})
    if not import_slot.acquire(blocking=False):
        return response(start_response, '503 Service Unavailable', {'error':'busy'})
    transferred=False
    try:
        status,data=run_import(environ['wsgi.input'],length,action,
            binary=environ.get('CONTENT_TYPE','').split(';')[0].strip()=='application/octet-stream',
            request_socket=environ.get('gunicorn.socket'))
        start_response('200 OK' if status=='200' else '422 Unprocessable Content',[
            ('Content-Type','application/json'),('Cache-Control','private, no-store'),
            ('X-Content-Type-Options','nosniff'),('Referrer-Policy','strict-origin-when-cross-origin'),
            ('Content-Length',str(len(data)))])
        result=ImportResponse(data,import_slot);transferred=True
        return result
    except InvalidUpload:
        return response(start_response, '400 Bad Request', {'error':'request'})
    except (ProcessingLimit,OSError):
        return response(start_response, '422 Unprocessable Content', {'error':'processing-limit'})
    finally:
        if not transferred: import_slot.release()

def application(environ,start_response):
    path=unquote(environ.get('PATH_INFO','/'));gzip_ok='gzip' in environ.get('HTTP_ACCEPT_ENCODING','')
    legacy='/environmental-monitoring'
    canonical='/urban-data-explorer'
    if path.startswith(legacy+'/api/'):
        # Preserve existing API callers, including POST bodies, without redirects.
        path=canonical+path[len(legacy):]
    elif path==legacy or path.startswith(legacy+'/'):
        query=environ.get('QUERY_STRING','')
        if '\r' in query or '\n' in query:
            return response(start_response,'400 Bad Request',{'error':'Invalid query.'})
        target=quote(canonical+(path[len(legacy):] or '/'),safe='/')+('?' + query if query else '')
        start_response('308 Permanent Redirect',[('Location',target),('Content-Length','0')]);return [b'']
    if path.startswith('/urban-data-explorer/api/chat/'):
        return chat_request(environ, start_response, path.rsplit('/', 1)[-1], response)
    if path in ['/urban-data-explorer/api/synthesis/inspect', '/urban-data-explorer/api/synthesis/generate']:
        return synthesis_request(environ,start_response,path.rsplit('/',1)[-1])
    if environ['REQUEST_METHOD'] not in ['GET','HEAD']:
        return response(start_response,'405 Method Not Allowed',{'error':'Read-only API.'})
    try:
        prefix='/urban-data-explorer/api/'
        if path.startswith(prefix):
            endpoint=path[len(prefix):];query=parse_qs(environ.get('QUERY_STRING',''))
            if 'registry' in query and query['registry'] != [REGISTRY]: return response(start_response,'400 Bad Request',{'error':'Only Stadt-Wuppertal is supported.'})
            if endpoint=='health': return response(start_response,'200 OK',{'status':'ok','registry':REGISTRY,'language':'Python'})
            if endpoint=='catalog': return response(start_response,'200 OK',catalog.listing(),gzip_ok=gzip_ok)
            parts=endpoint.split('/')
            if len(parts)!=2 or parts[0] not in ['layers','programs']: raise KeyError(endpoint)
            item=catalog.get(parts[1])
            if parts[0]=='programs': return response(start_response,'200 OK',program_info(item),gzip_ok=gzip_ok)
            if not slots.acquire(blocking=False):return response(start_response,'503 Service Unavailable',{'error':'busy'})
            try: result=transform(item,query.get('metric',[item['metrics'][0]['key']])[0],query.get('date',[''])[0],refresh=query.get('refresh')==['1'],view=map_view(query))
            finally:slots.release()
            return response(start_response,'200 OK',result,gzip_ok=gzip_ok)
        if path in ['/','/urban-data-explorer']:
            start_response('302 Found',[('Location','/urban-data-explorer/'+('?' + environ['QUERY_STRING'] if environ.get('QUERY_STRING') else '')),('Content-Length','0')]);return [b'']
        if not path.startswith('/urban-data-explorer/'):raise KeyError(path)
        relative=path[len('/urban-data-explorer/'):]
        file=(STATIC/(relative or 'index.html')).resolve()
        if not file.is_relative_to(STATIC) or any(p.startswith('.') for p in Path(relative).parts):raise KeyError(path)
        if not file.is_file():
            if '.' in Path(relative).name:raise KeyError(path)
            file=STATIC/'index.html'
        data=file.read_bytes();mime=mimetypes.guess_type(str(file))[0] or 'application/octet-stream'
        return response(start_response,'200 OK',data,mime,cache='public, max-age=31536000, immutable' if relative.startswith('assets/') else 'no-cache',gzip_ok=gzip_ok)
    except KeyError:return response(start_response,'404 Not Found',{'error':'Unknown resource.'})
    except ValueError as error:return response(start_response,'400 Bad Request',{'error':str(error)[:180]})
    except Exception as error:
        print('Request failed:',type(error).__name__,flush=True)
        return response(start_response,'503 Service Unavailable',{'error':'Source temporarily unavailable. Retry.'})
