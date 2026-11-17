import unittest
from programs import PROGRAMS
from programs.common import day
from catalog import SELECTION, Catalog

class ProgramsTest(unittest.TestCase):
    def test_berlin_day(self):
        self.assertEqual(day('2026-10-21T23:00:00Z'),'2026-10-22')
        self.assertEqual(day('2026-07-01T23:00:00Z'),'2026-07-02')
    def test_bicycle_deduplicates_and_preserves_zero_and_missing(self):
        s=dict(id='b',name='Bike',lat=51.25,lon=7.15)
        a=dict(id='one',measured_at='2026-10-22T10:00:00Z',data=dict(left_count_class0=0,right_count_class0=0))
        b=dict(id='two',measured_at='2026-10-22T10:01:00Z',data=dict(left_count_class0=3,right_count_class0=2))
        c=dict(id='missing',measured_at='2026-10-22T10:02:00Z',data={})
        ctx=dict(id='b',stations=[s],date='2026-10-22')
        self.assertEqual(PROGRAMS['bicycle']([[a,a,b,c]],ctx)['features'][0]['properties']['value'],5)
        self.assertEqual(PROGRAMS['bicycle']([[a]],ctx)['features'][0]['properties']['value'],0)
        self.assertIsNone(PROGRAMS['bicycle']([[c]],ctx)['features'][0]['properties']['value'])
        ctx['date']='2026-10-23'
        self.assertIsNone(PROGRAMS['bicycle']([[a,b]],ctx)['features'][0]['properties']['value'])
    def test_no2_join_and_year_month_selection(self):
        station=dict(type='FeatureCollection',features=[dict(geometry=dict(type='Point',coordinates=[7.1,51.2]),properties=dict(MESSPUNKT=1,STR_NAME='Test'))])
        csv='MESSPUNKT;JAHR;MONAT;MESSWERT;ZEIT_BIS\n1;2020;Januar;0;20200201\n1;2020;Februar;20;20200301\n'
        result=PROGRAMS['nitrogen']([csv,station],dict(period='month',date='2020-01'))
        self.assertEqual(result['features'][0]['properties']['value'],0)
        result=PROGRAMS['nitrogen']([csv,station],dict(period='month',date='2021-01'))
        self.assertIsNone(result['features'][0]['properties']['value'])
    def test_observations_units_duplicate_timestamp_and_no_forward_fill(self):
        station=dict(id='x',name='X',latitude=51.2,longitude=7.1)
        row=dict(station=station,observedAt='2026-10-22T10:00:00Z',measurements=dict(air_temperature=dict(value=0,unit='Cel')))
        invalid=dict(station=station,observedAt='2026-10-22T11:00:00Z',measurements=dict(air_temperature=dict(value=999,unit='Cel')))
        context=dict(metric='air_temperature',label='X',date='2026-10-22')
        self.assertEqual(PROGRAMS['observations']([[row,row,invalid]],context)['features'][0]['properties']['value'],0)
        context['date']='2026-10-23'
        self.assertIsNone(PROGRAMS['observations']([[row]],context)['features'][0]['properties']['value'])
    def test_dwd_station_has_no_duplicate_placeholder(self):
        row=dict(station=dict(id='dwd-05717-hourly',name='DWD',latitude=51.2,longitude=7.1),observedAt='2026-10-22T10:00:00Z',measurements=dict(air_temperature=dict(value=10,unit='Cel')))
        ctx=dict(metric='air_temperature',label='DWD',stations=[dict(id='dwd-05717',name='DWD',lat=51.2,lon=7.1)])
        self.assertEqual(len(PROGRAMS['observations']([[row]],ctx)['features']),1)
    def test_geography_rejects_projected_coordinates(self):
        data=dict(type='FeatureCollection',features=[dict(geometry=dict(type='Point',coordinates=[375000,5680000]),properties={})])
        self.assertEqual(PROGRAMS['geography']([data],dict(metric='geometry',label='test'))['features'],[])
    def test_geography_extent_preserves_crossing_polygons_and_flags_limits(self):
        inside=dict(type='Feature', geometry=dict(type='Point',coordinates=[7.15,51.25]),properties={'STRNAME':'Testweg','HAUSNR':3})
        outside=dict(type='Feature', geometry=dict(type='Point',coordinates=[8.0,52.0]),properties={})
        crossing=dict(type='Feature',geometry=dict(type='Polygon',coordinates=[[[7.1,51.2],[7.2,51.2],[7.2,51.3],[7.1,51.2]]]),properties={})
        data=dict(type='FeatureCollection',features=iter([outside,inside,crossing]))
        ctx=dict(metric='geometry',label='Test',bounds=(7.14,51.24,7.16,51.26),maxFeatures=10)
        result=PROGRAMS['geography']([data],ctx)
        self.assertEqual(len(result['features']),2)
        self.assertEqual(result['features'][0]['properties']['name'],'Testweg 3')
        data['features']=iter([inside,crossing]);ctx['maxFeatures']=1
        result=PROGRAMS['geography']([data],ctx)
        self.assertEqual(len(result['features']),1)
        self.assertIn('feature-limit',result['warnings'])

    def test_curated_selection_and_url_boundary(self):
        self.assertEqual(len(SELECTION),55)
        by_key = {item['key']: item for item in SELECTION}
        self.assertNotIn('parcels', by_key)
        self.assertEqual(by_key['cycleways']['theme'], 'map')
        self.assertEqual(by_key['hofkamp']['theme'], 'movement')
        self.assertEqual(len({s['dataset'] for s in SELECTION}),len(SELECTION))
        self.assertEqual(len([s for s in SELECTION if s['theme']=='map']),11)
        self.assertEqual(by_key['hiking']['helper'],by_key['city-boundary']['dataset'])
        with self.assertRaises(ValueError):Catalog().read('http://127.0.0.1/private')
        with self.assertRaises(ValueError):Catalog().read('https://solid-community-server.tmdt.info/private/test')

if __name__=='__main__':unittest.main()
