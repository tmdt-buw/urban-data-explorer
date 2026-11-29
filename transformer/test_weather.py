import copy
import json
import unittest
from unittest.mock import patch
from programs.observations import transform
from catalog import SELECTION
import service

STATION = dict(id='weather-test', name='Test weather', latitude=51.25, longitude=7.15)
def row(metric, value, time='2025-01-03T10:00:00Z', unit=None, **extra):
    units = {'wind_direction':'deg','wind_speed':'m/s','air_temperature':'Cel','precipitation':'mm'}
    return dict(station=STATION, observedAt=time, measurements={metric:dict(value=value,unit=unit or units[metric],**extra)})
def props(result): return result['features'][0]['properties']
def context(metric, **extra):return dict(metric=metric,label='Weather',**extra)

class WeatherTest(unittest.TestCase):
    def test_station_location_survives_incomplete_or_invalid_observations(self):
        source = row('air_temperature', 18)
        catalog = dict(id=STATION['id'], name='Catalog station', lat=51.3, lon=7.2)
        for position in [{}, {'latitude': 48}, {'latitude': 111, 'longitude': 7}]:
            observation = {**source, 'station': {'id': STATION['id'], **position}}
            for rows, coordinates in [([observation], [7.2, 51.3]), ([source, observation], [7.15, 51.25])]:
                result = transform([rows], context('air_temperature', stations=[catalog]))
                self.assertEqual(len(result['features']), 1)
                self.assertEqual(result['features'][0]['geometry']['coordinates'], coordinates)
                self.assertEqual(props(result)['value'], 18)

    def test_five_existing_catalog_records_are_selected_once_under_weather(self):
        items={x['key']:x for x in SELECTION}
        for key in ['bundesallee','wupper-barmen','wupper-beyenburg','wupper-buchenhofen','wupper-ronsdorfer-talsperre']:
            item=items[key];self.assertEqual(item['theme'],'weather');self.assertEqual(item['program'],'observations')
            self.assertTrue(item['dataset'].endswith('/environmental-'+key+'.ttl#it'))
            self.assertEqual([m['key'] for m in item['metrics']],['air_temperature','relative_humidity','wind_speed','wind_direction'] if key=='bundesallee' else ['air_temperature','precipitation'])
        self.assertEqual(len({s['dataset'] for s in SELECTION}),len(SELECTION))
    def test_wind_uses_circular_mean_across_north_and_preserves_input(self):
        rows=[row('wind_direction',359),row('wind_direction',1,time='2025-01-03T11:00:00Z')];before=copy.deepcopy(rows)
        result=transform([rows],context('wind_direction'))
        self.assertEqual(props(result)['value'],0);self.assertEqual(result['aggregation'],'circular-mean');self.assertEqual(rows,before)
    def test_opposite_wind_directions_have_no_defined_mean(self):
        result=transform([[row('wind_direction',90),row('wind_direction',270,time='2025-01-03T11:00:00Z')]],context('wind_direction'))
        self.assertIsNone(props(result)['value']);self.assertEqual(props(result)['status'],'missing')
    def test_wind_units_ranges_and_real_zero(self):
        result=transform([[row('wind_speed',0),row('wind_speed',100,time='2025-01-03T11:00:00Z',unit='km/h'),row('wind_speed',-1)]],context('wind_speed'))
        self.assertEqual(props(result)['value'],0)
        self.assertIsNone(props(transform([[row('wind_direction',361)]],context('wind_direction')))['value'])
    def test_rain_uses_completed_day_and_latest_interval_revision_once(self):
        rows=[row('precipitation',2,time='2025-01-03T23:00:00Z',intervalSeconds=86400),
              row('precipitation',3,time='2025-01-04T00:00:00+01:00',intervalSeconds=86400),
              row('air_temperature',10,time='2025-01-04T12:00:00Z')]
        before=copy.deepcopy(rows);result=transform([rows],context('precipitation'))
        self.assertEqual(result['period'],'2025-01-03');self.assertEqual(result['aggregation'],'daily-total');self.assertEqual(props(result)['value'],3)
        self.assertEqual(props(result)['measuredAt'],'2025-01-03T23:00:00+00:00');self.assertEqual(props(result)['intervalStart'],'2025-01-02T23:00:00+00:00');self.assertEqual(rows,before)
    def test_rain_zero_is_valid_and_missing_day_remains_empty(self):
        rows=[row('precipitation',0,time='2025-01-03T23:00:00Z',intervalSeconds=86400)]
        self.assertEqual(props(transform([rows],context('precipitation')))['value'],0)
        missing=transform([rows],context('precipitation',date='2025-01-04'));self.assertIsNone(props(missing)['value']);self.assertEqual(len(missing['features']),1)
    def test_rain_requires_mm_and_explicit_daily_interval(self):
        rows=[row('precipitation',10),row('precipitation',20,intervalSeconds=300),row('precipitation',30,unit='cm',intervalSeconds=86400),row('precipitation',-1,intervalSeconds=86400)]
        result=transform([rows],context('precipitation'));self.assertIsNone(props(result)['value'])
    def test_rain_interval_is_assigned_to_start_day_across_dst(self):
        result=transform([[row('precipitation',3,time='2025-03-30T23:00:00Z',intervalSeconds=86400)]],context('precipitation'))
        self.assertEqual(result['period'],'2025-03-30')
    def test_service_exposes_metric_specific_aggregation_and_catalog_file(self):
        class Source:
            revision='weather-test'
            def read(self,url):return json.dumps([row('precipitation',1,time='2025-01-03T23:00:00Z',intervalSeconds=86400)]).encode()
        item=dict(key='weather-test',available=True,program='observations',label='Weather',dataset='dataset',recordUrl='record',files=['weather'],helperFiles=[],stations=[],parameters={},metrics=[dict(key='precipitation',unit='mm')],history=[])
        with patch.object(service,'catalog',Source()):
            result=service.transform(item,'precipitation','',refresh=True)
            self.assertEqual(result['sourceFiles'],['weather']);self.assertEqual(result['provenance']['aggregation'],'daily-total');self.assertNotIn('aggregation',result)

if __name__=='__main__':unittest.main()
