import copy
import unittest
from unittest.mock import patch
from shapely.geometry import shape
from programs.hiking import transform
import service


def fc(features): return {'type': 'FeatureCollection', 'features': features}
def line(coords, **props):
    return {'id': 'source-id', 'type': 'Feature', 'geometry': {'type': 'LineString', 'coordinates': coords}, 'properties': props}
def area(rings=None):
    return fc([{'type': 'Feature', 'properties': {}, 'geometry': {'type': 'Polygon', 'coordinates': rings or [[[7,51],[7.2,51],[7.2,51.2],[7,51.2],[7,51]]]}}])
CTX={'label': 'Wanderwege', 'maxFeatures': 5000}

class HikingTest(unittest.TestCase):
    def test_crossing_route_is_clipped_with_name_marking_and_source_untouched(self):
        source=fc([line([[6.9,51.1],[7.1,51.1],[7.3,51.1]], uuid='uuid-1', wegname='Testweg', bez='W', kat='Rundwanderweg', verein='SGV')]);before=copy.deepcopy(source)
        result=transform([source,area()],CTX);self.assertEqual(result['warnings'],[])
        f=result['features'][0];self.assertEqual(f['id'],'uuid-1');self.assertEqual(f['properties']['name'],'Testweg')
        self.assertEqual(f['properties']['attributes']['Wegzeichen'],'W');self.assertEqual(shape(f['geometry']).bounds,(7.0,51.1,7.2,51.1));self.assertEqual(source,before)
    def test_holes_keep_disconnected_segments_without_artificial_connectors(self):
        boundary=area([[[7,51],[7.2,51],[7.2,51.2],[7,51.2],[7,51]],[[7.08,51.08],[7.08,51.12],[7.12,51.12],[7.12,51.08],[7.08,51.08]]])
        result=transform([fc([line([[6.9,51.1],[7.3,51.1]],bez='A1',wgv='Küllenhahn')]),boundary],CTX)
        f=result['features'][0];self.assertEqual(f['geometry']['type'],'MultiLineString');self.assertEqual(len(f['geometry']['coordinates']),2);self.assertEqual(f['properties']['name'],'A1: Küllenhahn')
    def test_zero_length_component_does_not_discard_a_valid_route(self):
        item=line([[7.05,51.1],[7.15,51.1]],wegname='Route')
        item['geometry']={'type':'MultiLineString','coordinates':[[[7.05,51.1],[7.15,51.1]],[[6.9,51.0],[6.9,51.0]]]}
        original=copy.deepcopy(item);result=transform([fc([item]),area()],CTX)
        self.assertEqual(len(result['features']),1);self.assertEqual(result['warnings'],[]);self.assertEqual(item,original)
    def test_outside_and_point_only_touch_do_not_create_routes(self):
        source=fc([line([[6.8,50.8],[6.9,50.9]]),line([[6.9,50.9],[7,51]])])
        self.assertEqual(transform([source,area()],CTX)['features'],[])
    def test_bad_route_is_reported_while_valid_routes_survive(self):
        source=fc([line([[375000,5680000],[375001,5680001]]),line([[7.05,51.1],[7.15,51.1]],wegname='Valid')])
        result=transform([source,area()],CTX);self.assertEqual(len(result['features']),1);self.assertIn('invalid-route',result['warnings'])
    def test_boundary_is_mandatory_and_must_use_wgs84(self):
        source=fc([line([[7.05,51.1],[7.15,51.1]])])
        for inputs in [[source],[source,fc([])],[source,area([[[375000,5680000],[375010,5680000],[375010,5680010],[375000,5680000]]])]]:
            with self.assertRaises(ValueError):transform(inputs,CTX)
    def test_service_uses_both_catalog_files_and_never_falls_back_to_unclipped_geometry(self):
        import json
        class Source:
            revision='hiking-test'; fail=False
            def read(self,url):
                if url=='boundary' and self.fail:raise OSError('Offline')
                return json.dumps(area() if url=='boundary' else fc([line([[6.9,51.1],[7.3,51.1]])])).encode()
        source=Source();item=dict(key='hiking-test',available=True,program='hiking',label='Routes',dataset='dataset',recordUrl='record',files=['routes'],helperFiles=['boundary'],stations=[],parameters={},metrics=[dict(key='geometry',unit='')],history=[])
        with patch.object(service,'catalog',source):
            result=service.transform(item,'geometry','',refresh=True);self.assertEqual(result['sourceFiles'],['routes','boundary']);self.assertEqual(len(result['features']),1)
            source.fail=True;result=service.transform(item,'geometry','',refresh=True);self.assertEqual(result['features'],[]);self.assertIn('boundary-file-unavailable',result['warnings'])
        self.assertEqual(service.program_info(item)['entrypoint'],'hiking.transform')

if __name__=='__main__':unittest.main()
