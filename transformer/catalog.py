"""Read-only discovery, restricted to the curated Stadt-Wuppertal registry."""
import gzip
import io
import json
import os
import threading
import time
from collections import OrderedDict
from http.client import HTTPException
from pathlib import Path
from urllib.parse import urlencode, urlsplit, unquote
from urllib.request import Request, build_opener, HTTPRedirectHandler
from rdflib import Graph, Namespace, URIRef

REGISTRY = 'https://solid-community-server.tmdt.info/semanticdatacatalog/public/stadt-wuppertal/'
CACHE_BASE = os.environ.get('CATALOG_CACHE_BASE', 'https://solid-dataspace-stadt-wuppertal.tmdt.info/sync-worker/public-cache').rstrip('/')
POD_PREFIX = 'https://solid-community-server.tmdt.info/gesundestal/public/'
SELECTION = json.loads((Path(__file__).parent/'selection.json').read_text())
DCAT = Namespace('http://www.w3.org/ns/dcat#'); DCT = Namespace('http://purl.org/dc/terms/')
LIMIT = 64 * 1024 * 1024

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs): raise ValueError('Redirects are not allowed for catalog resources.')

opener = build_opener(NoRedirect())

def fetch_bytes(url, limit=LIMIT):
    if not (url.startswith(POD_PREFIX) or url.startswith(CACHE_BASE+'/')): raise ValueError('Resource outside the configured public catalog.')
    if any(segment in ['.', '..'] for segment in unquote(urlsplit(url).path).split('/')): raise ValueError('Invalid resource path.')
    with opener.open(Request(url, headers={'Accept-Encoding': 'identity', 'User-Agent': 'EnvironmentalMonitoring/1'}), timeout=20) as response:
        if int(response.headers.get('Content-Length', '0')) > limit: raise ValueError('Resource exceeds size limit.')
        data = response.read(limit + 1)
    if len(data) > limit: raise ValueError('Resource exceeds size limit.')
    if data.startswith(b'\x1f\x8b'):
        with gzip.GzipFile(fileobj=io.BytesIO(data)) as gz: data = gz.read(limit + 1)
        if len(data) > limit: raise ValueError('Decompressed resource exceeds size limit.')
    return data

def fetch_json(url): return json.loads(fetch_bytes(url))

def access_rights(values):
    normalized = {str(v).strip().lower().rstrip('/').rsplit('/', 1)[-1].rsplit('#', 1)[-1] for v in values}
    states = normalized & {'public', 'restricted'}
    return next(iter(states)) if len(states) == 1 else 'unknown'

class Catalog:
    def __init__(self):
        self.lock = threading.Lock(); self.loaded = 0; self.items = {}; self.revision = ''; self.warning = False
        self.public_descriptors = {}
        self.source_metadata_unavailable = False
        self.cached_sources = {}; self.raw_lock = threading.Lock(); self.raw = OrderedDict(); self.raw_size = 0

    def refresh(self):
        with self.lock:
            if self.loaded and time.monotonic() - self.loaded < (15 if self.source_metadata_unavailable else 120): return
            query = {'registry': REGISTRY}; documents = []; revision = ''; offsets = set()
            partial = False
            for _ in range(60):
                page = fetch_json(CACHE_BASE+'/catalog?'+urlencode(query))
                if page.get('registryUrl') != REGISTRY: raise ValueError('Unexpected registry in catalog response.')
                partial = partial or bool(page.get('failureCount'))
                if revision and page.get('revision') != revision: raise ValueError('Catalog changed while reading. Retry.')
                revision = page.get('revision', ''); documents.extend(page.get('documents', []))
                offset = page.get('nextOffset')
                if offset is None: break
                if offset in offsets: raise ValueError('Invalid pagination.')
                offsets.add(offset);query.update(offset=offset, revision=revision)
            else: raise ValueError('Catalog exceeds pagination limit.')
            selected = {x['dataset'] for x in SELECTION} | {x['helper'] for x in SELECTION if x.get('helper')}
            files = {x.split('#')[0] for x in selected}; graph = Graph()
            for doc in documents:
                if doc.get('url') in files: graph.parse(data=doc['body'], format='turtle', publicID=doc['url'])
            try:
                source_list = fetch_json(CACHE_BASE+'/environmental-sources?'+urlencode({'registry': REGISTRY}))
                if source_list.get('registryUrl') != REGISTRY or not isinstance(source_list.get('sources'), list):
                    raise ValueError('Incomplete source catalog.')
                descriptors = {s['catalogUrl']: s for s in source_list['sources']}
            except (OSError, HTTPException, ValueError, TypeError, KeyError, AttributeError):
                descriptors = None
                partial = True
            items = {}; cached_sources = {}
            retained = {}
            for config in SELECTION:
                subject = URIRef(config['dataset']);title = str(graph.value(subject,DCT.title) or '')
                rights = [str(v).lower() for v in graph.objects(subject,DCT.accessRights)]
                distributions = list(graph.objects(subject, DCAT.distribution))
                urls = [str(u) for d in distributions for u in graph.objects(d, DCAT.downloadURL) if str(u).startswith(POD_PREFIX)]
                access = access_rights(rights)
                # Reuse station metadata only for the same currently public distribution.
                identity = (config['dataset'], frozenset(urls))
                descriptor = {}
                if title and access == 'public':
                    if descriptors is not None:
                        descriptor = descriptors.get(config['dataset'], {})
                    elif urls:
                        descriptor = self.public_descriptors.get(identity, {})
                    if urls and descriptor:
                        retained[identity] = descriptor
                descriptor_url = descriptor.get('downloadUrl') or descriptor.get('sourceUrl')
                if descriptor_url and descriptor_url.startswith(POD_PREFIX):
                    urls = [descriptor_url]+[u for u in urls if u != descriptor_url]
                    cached_sources[descriptor_url] = descriptor['sourceUrl']
                    for entry in descriptor.get('files', []):
                        if entry.get('url', '').startswith(POD_PREFIX): cached_sources[entry['url']] = entry['url']
                helper_urls = [str(u) for d in graph.objects(URIRef(config.get('helper', '')), DCAT.distribution) for u in graph.objects(d, DCAT.downloadURL) if str(u).startswith(POD_PREFIX)]
                metadata_partial = descriptors is None and (bool(descriptor) or config['program'] in ('community','observations','bicycle','soil'))
                item = {**config, 'title': title or config['label'], 'description': str(graph.value(subject,DCT.description) or ''),
                        'recordUrl': config['dataset'].split('#')[0], 'schemas': sorted({str(u) for d in distributions for u in graph.objects(d,DCT.conformsTo)}),
                        'pod': 'gesundestal', 'files': list(dict.fromkeys(urls)), 'helperFiles': helper_urls,
                        'stations': descriptor.get('stations', []), 'parameters': descriptor.get('parameters', {}),
                        'history': descriptor.get('files', []), 'sourceMetadataPartial': metadata_partial,
                        'accessRights': access, 'available': bool(title and urls and access == 'public')}
                items[config['key']] = item
            self.public_descriptors = retained
            self.source_metadata_unavailable = descriptors is None
            self.items = items;self.cached_sources = cached_sources;self.revision = revision;self.warning = partial;self.loaded = time.monotonic()

    def listing(self):
        self.refresh()
        return {'registry': REGISTRY, 'revision': self.revision, 'partial': self.warning,
                'datasets': [{k:v for k,v in x.items() if k != 'history'} | {'historyCount':len(x['history'])} for x in self.items.values()]}

    def get(self, key):
        self.refresh()
        if key not in self.items: raise KeyError(key)
        return self.items[key]

    def geometry_features(self, url):
        from geometry_reader import features
        return features(url)

    def read(self, url):
        # Cache keys contain exact public URLs; no credentials or cross-registry fallback.
        if not url.startswith(POD_PREFIX): raise ValueError('Only curated public Pod resources may be read.')
        with self.raw_lock:
            existing = self.raw.get(url)
            if existing and time.monotonic()-existing[0] < 60:
                self.raw.move_to_end(url);return existing[1]
        cached_source = self.cached_sources.get(url)
        if cached_source:
            try: value = fetch_bytes(CACHE_BASE+'/environmental-sources?'+urlencode({'registry':REGISTRY,'source':cached_source}))
            except Exception: value = fetch_bytes(url)
        else: value = fetch_bytes(url)
        with self.raw_lock:
            previous = self.raw.pop(url,None)
            if previous: self.raw_size -= len(previous[1])
            self.raw[url] = (time.monotonic(),value);self.raw_size += len(value)
            while self.raw_size > LIMIT and self.raw:
                _,old = self.raw.popitem(last=False);self.raw_size -= len(old[1])
        return value
