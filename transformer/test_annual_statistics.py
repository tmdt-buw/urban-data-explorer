import unittest
from programs.annual_statistics import transform
from unittest.mock import patch
import service

BOUNDARY={'type':'FeatureCollection','features':[{'type':'Feature','geometry':{'type':'Polygon','coordinates':[[[7,51],[8,51],[8,52],[7,51]]]},'properties':{}}]}

def context():
    return dict(id='stats',key='stats',label='Statistics',metric='total',date='',metrics=[dict(key='total',column='TOTAL',de='Gesamt',en='Total',unit='',limits=None)],breakdown=[dict(key='young',column='YOUNG',de='Jung',en='Young',unit='',limits=None)])

class AnnualStatisticsTest(unittest.TestCase):
    def test_latest_and_explicit_years_preserve_zero_missing_and_negatives(self):
        source='JAHR;TOTAL;YOUNG\n2025;100;20\n2024;0;\n2023;-4;3\n'
        result=transform([source,BOUNDARY],context())
        self.assertEqual(result['period'],'2025');self.assertEqual(len(result['features']),1)
        self.assertEqual(result['features'][0]['properties']['value'],100)
        self.assertEqual(result['features'][0]['geometry'],BOUNDARY['features'][0]['geometry'])
        self.assertIsNone(result['features'][0]['properties']['measuredAt'])
        self.assertEqual(result['features'][0]['properties']['history'],[])
        self.assertEqual([p['value'] for p in result['statistics']['series'][0]['points']],[-4,0,100])
        self.assertIsNone(result['statistics']['series'][1]['points'][1]['value'])
        ctx=context();ctx['date']='2024';self.assertEqual(transform([source,BOUNDARY],ctx)['features'][0]['properties']['value'],0)
        ctx['date']='2022';result=transform([source,BOUNDARY],ctx)
        self.assertIsNone(result['features'][0]['properties']['value']);self.assertEqual(result['period'],'2022')
    def test_conflicting_duplicates_are_not_silently_used(self):
        result=transform(['JAHR;TOTAL;YOUNG\n2024;1;2\n2024;3;2\n',BOUNDARY],context())
        self.assertIsNone(result['features'][0]['properties']['value']);self.assertIn('conflicting-year',result['warnings'])
        self.assertEqual(result['statistics']['series'][1]['points'][0]['value'],2)
    def test_invalid_columns_geometries_and_periods_are_rejected(self):
        for source,boundary in [('JAHR;TOTAL\n2024;3\n',BOUNDARY),('JAHR;TOTAL;YOUNG\n2024;3;1\n',{'type':'FeatureCollection','features':[]})]:
            with self.assertRaises(ValueError):transform([source,boundary],context())
        ctx=context();ctx['date']='2024-01'
        with self.assertRaises(ValueError):transform(['JAHR;TOTAL;YOUNG\n2024;3;1\n',BOUNDARY],ctx)
    def test_service_reads_csv_and_catalog_boundary_and_reports_provenance(self):
        import json
        class Catalog:
            revision='annual-stat-fixture'
            def read(self,url):return b'JAHR;TOTAL;YOUNG\n2024;3;1\n' if url=='csv' else json.dumps(BOUNDARY).encode()
        item={**context(),'available':True,'program':'annual_statistics','dataset':'dataset','recordUrl':'record','files':['csv'],'helperFiles':['boundary'],'stations':[],'history':[]}
        with patch.object(service,'catalog',Catalog()):result=service.transform(item,'total','')
        self.assertEqual(result['features'][0]['properties']['value'],3)
        self.assertEqual(result['sourceFiles'],['csv','boundary'])
        self.assertEqual(result['provenance']['aggregation'],'annual')
        self.assertEqual(result['statistics']['latestYear'],'2024')
