"""Bounded transport cache for public GeoJSON; features are parsed one at a time."""
import gzip
import hashlib
import os
import threading
import time
from pathlib import Path
from urllib.parse import unquote, urlsplit
from urllib.request import Request
import ijson
from catalog import POD_PREFIX, opener

ROOT = Path(os.environ.get('GEOGRAPHY_CACHE_DIR', '/tmp/environmental-geography'))
LOCK = threading.Lock()
MAX_SOURCE = 128 * 1024 * 1024
MAX_COMPRESSED = 24 * 1024 * 1024
TTL = 3600

def _open(url):
    if not url.startswith(POD_PREFIX) or any(p in ['.', '..'] for p in unquote(urlsplit(url).path).split('/')):
        raise ValueError('Resource outside the public Pod.')
    key = hashlib.sha256(url.encode()).hexdigest()
    with LOCK:
        ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
        path = ROOT/(key+'.gz')
        if path.exists() and time.time()-path.stat().st_mtime < TTL:
            return gzip.open(path, 'rb')
        entries = sorted(ROOT.glob('*.gz'), key=lambda p: p.stat().st_mtime)
        size = sum(p.stat().st_size for p in entries)
        for entry in entries:
            if size <= MAX_COMPRESSED: break
            size -= entry.stat().st_size; entry.unlink()
        temporary = ROOT/(key+'.part')
        try:
            with opener.open(Request(url, headers={'Accept-Encoding':'identity','User-Agent':'EnvironmentalMonitoring/1'}), timeout=20) as response:
                if int(response.headers.get('Content-Length', '0')) > MAX_SOURCE: raise ValueError('GeoJSON exceeds size limit.')
                total = 0; deadline = time.monotonic()+40
                with temporary.open('wb') as file, gzip.GzipFile(fileobj=file, mode='wb', compresslevel=1) as compressed:
                    while True:
                        chunk = response.read(65536)
                        if not chunk: break
                        total += len(chunk)
                        if total > MAX_SOURCE or file.tell() > MAX_COMPRESSED: raise ValueError('GeoJSON exceeds cache limit.')
                        if time.monotonic() > deadline: raise TimeoutError('GeoJSON fetch exceeded time limit.')
                        compressed.write(chunk)
                if temporary.stat().st_size > MAX_COMPRESSED: raise ValueError('GeoJSON exceeds cache limit.')
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)
        return gzip.open(path, 'rb')

def features(url):
    with _open(url) as source:
        def checked_events():
            kind = None
            for prefix, event, value in ijson.parse(source, use_float=True):
                if prefix == 'type' and event == 'string':
                    kind = value
                    if kind != 'FeatureCollection': raise ValueError('Expected a GeoJSON FeatureCollection.')
                yield prefix, event, value
            if kind != 'FeatureCollection': raise ValueError('Expected a GeoJSON FeatureCollection.')
        yield from ijson.items(checked_events(), 'features.item')
