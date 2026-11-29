import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import service
from catalog import REGISTRY, fetch_bytes

class FakeCatalog:
    revision='test-partial'
    def read(self,url):
        if 'broken' in url: raise OSError('Offline')
        if 'stations' in url:return json.dumps(dict(type='FeatureCollection',features=[dict(geometry=dict(type='Point',coordinates=[7.1,51.2]),properties=dict(sensor_id=8))])).encode()
        return json.dumps([dict(sensor=dict(id=7),location=dict(latitude=51.2,longitude=7.1),timestamp='2026-10-22T10:00:00Z',sensordatavalues=[dict(value_type='P2',value='12')])]).encode()

class ServiceTest(unittest.TestCase):
    def test_community_latest_and_daily_mean_with_partial_inputs(self):
        def row(time, value):
            return dict(sensor={'id': 7}, location={'latitude': 51.2, 'longitude': 7.1},
                        timestamp=time, sensordatavalues=[None, {'value_type': 'P2', 'value': value}])
        rows = [row('2026-07-01 12:00:00', 20), None, row('2026-07-01 11:00:00', 10),
                row('2026-07-01T13:00:00+02:00', 10)]
        other = {**row('2026-06-30 11:00:00', 0), 'sensor': {'id': 8}}
        docs = {'good': [*rows, other], 'wrong-shape': {'error': 'offline'}, 'bad-row': [None],
                'stations': {'type': 'FeatureCollection', 'features': [None]}}
        item = dict(key='community-regression', available=True, program='community', label='Community', dataset='dataset',
                    recordUrl='record', files=['good'], helperFiles=['stations'], stations=[], metrics=[{'key': 'P2'}],
                    history=[dict(url=url, time=1782907200000) for url in ('bad-row', 'good', 'wrong-shape')])
        with patch.object(service.catalog, 'read', side_effect=lambda url: json.dumps(docs[url]).encode()):
            latest = service.transform(item, 'P2', '', refresh=True)
            daily = service.transform(item, 'P2', '2026-07-01', refresh=True)
        for result, aggregation, expected in [(latest, 'latest', 20), (daily, 'mean', 15)]:
            values = {f['id']: f['properties'] for f in result['features']}
            self.assertEqual(result['provenance']['aggregation'], aggregation)
            self.assertEqual(values['7']['value'], expected)
            self.assertEqual(values['7']['measuredAt'], '2026-07-01T12:00:00+00:00')
            self.assertEqual(len(values['7']['history']), 2)
            self.assertIn('invalid-data', result['warnings'])
            self.assertEqual(values['8']['value'], 0 if aggregation == 'latest' else None)

    def request(self,path,query='',method='GET'):
        headers=[]
        body=b''.join(service.application(dict(PATH_INFO=path,QUERY_STRING=query,REQUEST_METHOD=method),lambda status,h:headers.append((status,h))))
        return headers[0][0],json.loads(body)
    def test_map_document_allows_origin_only_cross_site_referrer(self):
        with TemporaryDirectory() as directory:
            static = Path(directory)
            (static/'index.html').write_text('<!doctype html><html></html>')
            captured = []
            with patch.object(service, 'STATIC', static):
                body = b''.join(service.application(
                    dict(PATH_INFO='/urban-data-explorer/', REQUEST_METHOD='GET'),
                    lambda status, headers: captured.append((status, dict(headers))),
                ))
            status, headers = captured[0]
            self.assertEqual(status, '200 OK')
            self.assertIn(b'<!doctype html>', body)
            self.assertEqual(headers['Referrer-Policy'], 'strict-origin-when-cross-origin')
            self.assertEqual(headers['X-Content-Type-Options'], 'nosniff')

    def test_old_document_and_assets_redirect_with_query(self):
        for suffix in ['', '/', '/assets/example.js']:
            captured=[]
            body=b''.join(service.application(dict(PATH_INFO='/environmental-monitoring'+suffix, QUERY_STRING='lang=de&view=map', REQUEST_METHOD='GET'),lambda status,h:captured.append((status,dict(h)))))
            self.assertEqual(body,b'')
            self.assertEqual(captured[0][0],'308 Permanent Redirect')
            self.assertEqual(captured[0][1]['Location'],'/urban-data-explorer'+(suffix or '/')+'?lang=de&view=map')

    def test_legacy_and_canonical_api_keep_registry_and_method_guards(self):
        for prefix in ['/environmental-monitoring/api/', '/urban-data-explorer/api/']:
            self.assertEqual(self.request(prefix+'health')[1]['registry'],REGISTRY)
            self.assertEqual(self.request(prefix+'catalog','registry=dace')[0],'400 Bad Request')
            self.assertEqual(self.request(prefix+'catalog',method='POST')[0],'405 Method Not Allowed')

    def test_registry_and_write_guards(self):
        self.assertEqual(self.request('/urban-data-explorer/api/catalog','registry=dace')[0],'400 Bad Request')
        self.assertEqual(self.request('/urban-data-explorer/api/catalog',method='POST')[0],'405 Method Not Allowed')
        status,body=self.request('/urban-data-explorer/api/health');self.assertEqual(status,'200 OK');self.assertEqual(body['registry'],REGISTRY)
    def test_catalog_never_accepts_redirect_or_encoded_parent_path(self):
        with self.assertRaises(ValueError):fetch_bytes('https://solid-community-server.tmdt.info/gesundestal/public/%2e%2e/private/data')
    def test_partial_history_keeps_readable_observations_and_missing_stations(self):
        item=dict(key='fixture',available=True,program='community',label='Community',dataset='dataset',recordUrl='record',files=[],helperFiles=['stations'],
            stations=[],parameters={},metrics=[dict(key='P2',unit='µg/m³')],history=[dict(url='valid',time=1792663200000),dict(url='broken',time=1792663200000)])
        with patch.object(service,'catalog',FakeCatalog()):result=service.transform(item,'P2','2026-10-22')
        features={f['id']:f for f in result['features']}
        self.assertEqual(features['7']['properties']['value'],12)
        self.assertIsNone(features['8']['properties']['value'])
        self.assertIn('file-unavailable',result['warnings'])
    def test_explicit_retry_bypasses_transformation_cache(self):
        class RetryCatalog:
            revision='retry-fixture'
            calls=0
            def geometry_features(self,url):
                self.calls += 1
                yield dict(geometry=dict(type='Point',coordinates=[7.1,51.2]),properties={})
        source=RetryCatalog()
        item=dict(key='retry-fixture',available=True,program='geography',label='Point',dataset='dataset',recordUrl='record',files=['file'],helperFiles=[],stations=[],parameters={},metrics=[dict(key='geometry',unit='')],history=[])
        with patch.object(service,'catalog',source):
            service.transform(item,'geometry','')
            service.transform(item,'geometry','')
            self.assertEqual(source.calls,1)
            service.transform(item,'geometry','',refresh=True)
            self.assertEqual(source.calls,2)
    def test_large_geometry_requires_zoom_and_caches_extents_separately(self):
        class Source:
            revision='view-test'
            calls=0
            def geometry_features(self,url):
                self.calls += 1
                yield dict(geometry=dict(type='Point',coordinates=[7.1,51.2]),properties={})
        source=Source()
        item=dict(key='view-test',available=True,program='geography',label='Points',dataset='ds',recordUrl='record',files=['file'],helperFiles=[],stations=[],parameters={},metrics=[dict(key='geometry',unit='')],history=[],viewport=True,minZoom=14,maxFeatures=3)
        with patch.object(service,'catalog',source):
            result=service.transform(item,'geometry','')
            self.assertIn('zoom-required',result['warnings']);self.assertEqual(source.calls,0)
            view=((7.0,51.0,7.2,51.3),14)
            self.assertEqual(len(service.transform(item,'geometry','',view=view)['features']),1)
            service.transform(item,'geometry','',view=view);self.assertEqual(source.calls,1)
            self.assertEqual(service.transform(item,'geometry','',view=((7.3,51.0,7.4,51.3),14))['features'],[])
            self.assertEqual(source.calls,2)
        for bbox in ['NaN,51,8,52','7,51,6,52','7,51,8','7,51,800,52']:
            with self.assertRaises(ValueError):service.map_view({'bbox':[bbox],'zoom':['14']})

    def test_invalid_metric_and_period_are_rejected(self):
        item=dict(metrics=[dict(key='temperature')])
        with self.assertRaises(ValueError):service.transform(item,'code','')
        with self.assertRaises(ValueError):service.transform(item,'temperature','2026-30-99')

if __name__=='__main__':unittest.main()
