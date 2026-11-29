import base64
import gzip
import io
import json
import unittest
import zlib
from unittest.mock import patch
from synthesis import inspect, synthesize, request_source, read_upload
from catalog import access_rights
import service
import import_process
from synthesis_runtime import read_source, rows_from, geometry

FIVE_MIB = 5 * 1024 * 1024

CSV='Station;Breite;Länge;Temperatur;Zeit\nA;51,25;7,15;12,7;2026-11-13T11:00:00Z\nB;51,26;7,16;0;2026-11-13T12:00:00Z\n'

def request(text=CSV,name='test.csv',**changes):
    payload={'filename':name,'text':text}
    info=inspect(payload)
    payload['options']={**info['suggestions'],'decimal':info['decimal'],'records':info['records'],
        'name':'Weather','unit':'°C','metricLabel':'Temperature','theme':'weather','coordinatesConfirmed':True,**changes}
    return payload

class SynthesisTests(unittest.TestCase):
    def test_empty_geojson_sibling_preserves_selectable_and_executable_group(self):
        point = {'type':'Feature', 'geometry':{'type':'Point','coordinates':[7.1,51.2]}, 'properties':{}}
        stations = {'type':'FeatureCollection', 'features':[point]}
        empty = {'type':'FeatureCollection', 'features':[]}
        for groups in [{'alerts':empty,'stations':stations}, {'stations':stations,'alerts':empty}]:
            payload = request(json.dumps(groups), 'map.json')
            self.assertEqual(inspect(payload)['recordChoices'], [{'path':['stations'],'geojson':True,'count':1}])
            data = synthesize(payload)['data']
            self.assertEqual(data['features'][0]['geometry'], point['geometry'])
        for source in [empty, {'alerts':empty}]:
            with self.assertRaisesRegex(ValueError, 'rows'):
                inspect({'filename':'empty.geojson', 'text':json.dumps(source)})

    def test_csv_program_is_executable_and_preserves_zero(self):
        payload=request();result=synthesize(payload)
        self.assertEqual(result['data']['report']['mapped'],2)
        self.assertEqual(result['data']['features'][0]['geometry']['coordinates'],[7.15,51.25])
        self.assertEqual(result['data']['features'][0]['properties']['value'],12.7)
        self.assertEqual(result['data']['features'][1]['properties']['value'],0)
        code=result['program']['sources'][0]['code'];scope={};exec(code,scope)
        self.assertEqual(scope['transform'](payload['text']),result['data'])
        self.assertEqual(synthesize(payload)['program']['sha256'],result['program']['sha256'])
    def test_manual_coordinates_for_data_without_location_are_in_executed_python(self):
        text=json.dumps([{'name':'One','value':0},{'name':'Two','value':12}])
        payload=request(text,'measurements.json',coordinateMode='manual',manualLatitude='51,256',manualLongitude='7.150')
        result=synthesize(payload)
        self.assertEqual(result['theme'],'own')
        self.assertEqual(result['program']['parameters']['manualLatitude'],51.256)
        self.assertEqual(result['program']['parameters']['coordinateMode'],'manual')
        self.assertEqual(result['data']['report']['mapped'],2)
        for feature in result['data']['features']:
            self.assertEqual(feature['geometry'],{'type':'Point','coordinates':[7.15,51.256]})
        scope={};exec(result['program']['sources'][0]['code'],scope)
        self.assertEqual(scope['transform'](text),result['data'])
    def test_manual_coordinates_preserve_zero_and_ignore_source_coordinate_fields(self):
        payload=request(coordinateMode='manual',manualLatitude='0',manualLongitude=0,latitude='["missing"]',longitude='["missing"]')
        result=synthesize(payload)
        self.assertEqual(result['data']['features'][0]['geometry']['coordinates'],[0.0,0.0])
        self.assertIsNone(result['program']['parameters']['latitude'])
        self.assertIsNone(result['program']['parameters']['longitude'])
    def test_invalid_manual_coordinates_are_rejected(self):
        for latitude,longitude in [('',7),(None,7),(True,7),(91,7),(-91,7),(51,181),(51,-181),('NaN',7),('Infinity',7),('1,2.3',7),('__import__("os")',7)]:
            with self.subTest(latitude=latitude,longitude=longitude):
                with self.assertRaisesRegex(ValueError,'^manual-coordinates$'):
                    synthesize(request(coordinateMode='manual',manualLatitude=latitude,manualLongitude=longitude))
        with self.assertRaisesRegex(ValueError,'^coordinate-system$'):
            synthesize(request(coordinateMode='manual',manualLatitude='51.25',manualLongitude='7.1',coordinatesConfirmed=False))
    def test_geojson_manual_mode_is_explicit_and_source_mode_preserves_geometry(self):
        text=json.dumps({'type':'Feature','geometry':{'type':'LineString','coordinates':[[7.1,51.2],[7.2,51.3]]},'properties':{'name':'Route'}})
        self.assertEqual(synthesize(request(text,'route.geojson'))['data']['features'][0]['geometry']['type'],'LineString')
        result=synthesize(request(text,'route.geojson',coordinateMode='manual',manualLatitude=51.25,manualLongitude=7.15))
        self.assertEqual(result['data']['features'][0]['geometry'],{'type':'Point','coordinates':[7.15,51.25]})
    def test_import_cannot_be_assigned_to_catalog_themes(self):
        for theme in ['own','map','weather','air','population','soil','water','movement','nature']:
            self.assertEqual(synthesize(request(theme=theme))['theme'],'own')
    def test_nested_arrays_and_literal_keys(self):
        text=json.dumps({'observations':[{'location':{'latitude':51.25,'longitude':7.15},'name':"__import__('os').system('false')",'temperature':1}], 'other':[{'lat':2,'lon':3}]})
        result=synthesize(request(text,'source.json',records=['observations']))
        self.assertEqual(result['data']['features'][0]['properties']['name'],"__import__('os').system('false')")
        self.assertEqual(result['data']['report']['mapped'],1)
        one=json.dumps({'lat':51.25,'lon':7.15,'value':8})
        self.assertEqual(synthesize(request(one,'one.json'))['data']['report']['mapped'],1)
    def test_ambiguous_coordinate_candidates_require_selection(self):
        info=inspect({'filename':'x.json','text':json.dumps([{'lat':51,'latitude':50,'lon':7,'longitude':8}])})
        self.assertIn('latitude',info['ambiguous']);self.assertEqual(info['suggestions']['latitude'],'')
        self.assertEqual(len(info['hypotheses']),4)
    def test_bad_rows_do_not_discard_good_rows(self):
        payload=request(CSV+'C;999;7,2;2;2026-11-13T12:00:00Z\nD;51,2;7,3;oops;bad-time\n')
        report=synthesize(payload)['data']['report']
        self.assertEqual((report['mapped'],report['skipped'],report['invalidValues'],report['invalidTimes']),(3,1,1,1))
    def test_coordinate_and_unit_confirmation(self):
        for changes,code in [({'coordinatesConfirmed':False},'coordinate-system'),({'unit':''},'unit'),({'latitude':'["no-field"]'},'field'),({'longitude':'["Breite"]'},'coordinates')]:
            with self.assertRaisesRegex(ValueError,code):synthesize(request(**changes))
    def test_missing_time_offsets_are_not_guessed_and_dst_ambiguity(self):
        text=CSV.replace('2026-11-13T11:00:00Z','2026-11-13T11:00:00')
        self.assertEqual(synthesize(request(text))['data']['report']['invalidTimes'],1)
        self.assertEqual(synthesize(request(text,timezone='UTC'))['data']['report']['invalidTimes'],0)
        text=CSV.replace('2026-11-13T11:00:00Z','2026-10-25T02:30:00')
        self.assertEqual(synthesize(request(text,timezone='Europe/Berlin'))['data']['report']['invalidTimes'],1)
    def test_geojson_polygon_and_null_geometry(self):
        text=json.dumps({'type':'FeatureCollection','features':[{'type':'Feature','geometry':{'type':'Polygon','coordinates':[[[7,51],[8,51],[8,52],[7,51]]]},'properties':{'name':'Area'}},{'type':'Feature','geometry':None,'properties':{}}]})
        result=synthesize(request(text,'areas.geojson'))
        self.assertEqual(result['data']['features'][0]['geometry']['type'],'Polygon')
        self.assertEqual(result['data']['report']['skipped'],1)
    def test_bare_geojson_geometry_and_geometry_collection(self):
        for geometry in [dict(type='Point',coordinates=[7.15,51.25]), dict(type='GeometryCollection',geometries=[dict(type='Point',coordinates=[7.15,51.25])])]:
            result=synthesize(request(json.dumps(geometry),'shape.geojson'))
            self.assertEqual(result['data']['features'][0]['geometry'],geometry)
            self.assertEqual(result['data']['report']['mapped'],1)

    def test_rejects_projected_geojson_and_duplicate_headers(self):
        with self.assertRaisesRegex(ValueError,'coordinate-system'):
            inspect({'filename':'crs.geojson','text':json.dumps({'type':'FeatureCollection','crs':{'name':'EPSG:25832'},'features':[]})})
        for text in ['a,a\n1,2','lat,lon\n1,2,3']:
            with self.assertRaises(ValueError):inspect({'filename':'x.csv','text':text})
        with self.assertRaises(ValueError):inspect({'filename':'x.json','text':'[{"lat":1,"lat":2,"lon":3}]'})
    def test_no_submitted_code_or_urls_accepted(self):
        for key in ['code','url','program']:
            p=request();p[key]='http://localhost/private'
            with self.assertRaisesRegex(ValueError,'request'):synthesize(p)
    def test_public_and_restricted_do_not_depend_on_availability(self):
        self.assertEqual(access_rights(['http://publications.europa.eu/resource/authority/access-right/PUBLIC']),'public')
        self.assertEqual(access_rights(['restricted']),'restricted')
        self.assertEqual(access_rights([]),'unknown')
        self.assertEqual(access_rights(['public','restricted']),'unknown')


JSON_SAMPLE=json.dumps({'observations':[{'name':'Barmen 🌦','latitude':51.27,'longitude':7.2,'value':0}]},ensure_ascii=False)

def compressed_request(raw=JSON_SAMPLE.encode(),**changes):
    return {'filename':'weather.json.gz','gzipBase64':base64.b64encode(gzip.compress(raw)).decode(),**changes}

class GzipSynthesisTests(unittest.TestCase):
    def test_same_json_yields_same_program_features_and_input_hash(self):
        plain=request(JSON_SAMPLE,'weather.json')
        zipped=compressed_request(options=plain['options'],filename='weather.JSON.GZ')
        self.assertEqual(inspect(zipped),inspect(plain))
        a=synthesize(plain);b=synthesize(zipped)
        for key in ['program','inputSha256','data']: self.assertEqual(a[key],b[key])
        self.assertEqual(b['data']['features'][0]['properties']['value'],0)
        self.assertEqual(b['data']['features'][0]['properties']['name'],'Barmen 🌦')
    def test_geojson_in_json_gz_and_utf8_bom(self):
        text=json.dumps({'type':'Feature','geometry':{'type':'Point','coordinates':[7.2,51.27]},'properties':{'name':'Point'}})
        plain=request(text,'shape.json')
        zipped=compressed_request(b'\xef\xbb\xbf'+text.encode(),options=plain['options'])
        self.assertTrue(inspect(zipped)['geojson'])
        self.assertEqual(synthesize(zipped)['data'],synthesize(plain)['data'])
    def test_decompressed_content_can_exceed_upload_size(self):
        raw=JSON_SAMPLE.encode();raw+=b' '*(3*FIVE_MIB-len(raw)+1)
        payload=compressed_request(raw)
        self.assertEqual(request_source(payload)[0].encode(),raw)
        self.assertEqual(inspect(payload)['rows'],1)
        self.assertEqual(inspect(compressed_request(b'\xef\xbb\xbf'+raw))['rows'],1)
    def test_gzip_is_decoded_once_for_inspection_and_generation(self):
        from synthesis import gzip_text
        payload=compressed_request(options=request(JSON_SAMPLE,'weather.json')['options'])
        with patch('synthesis.gzip_text',wraps=gzip_text) as decode:
            synthesize(payload)
            self.assertEqual(decode.call_count,1)
    def test_gzip_upload_larger_than_old_limit(self):
        raw=JSON_SAMPLE.encode()+b' '*(6*1024*1024)
        encoded=base64.b64encode(gzip.compress(raw,compresslevel=0)).decode()
        self.assertGreater(len(base64.b64decode(encoded)),FIVE_MIB)
        self.assertEqual(inspect({'filename':'x.json.gz','gzipBase64':encoded})['rows'],1)
    def test_all_gzip_members_are_read_and_validated_beyond_old_limit(self):
        first=gzip.compress(JSON_SAMPLE.encode());second=gzip.compress(b' '*(FIVE_MIB+1))
        joined={'filename':'x.json.gz','gzipBase64':base64.b64encode(first+second).decode()}
        self.assertEqual(inspect(joined)['rows'],1)
        joined['gzipBase64']=base64.b64encode(first+second[:-1]).decode()
        with self.assertRaisesRegex(ValueError,'^invalid-gzip$'):inspect(joined)
    def test_truncation_checksum_bad_header_and_base64(self):
        raw=gzip.compress(JSON_SAMPLE.encode());corrupt=bytearray(raw);corrupt[-8]^=1
        for value in [b'not gzip',raw[:-1],raw[:-8],bytes(corrupt)]:
            with self.subTest(value=value[:8]):
                with self.assertRaisesRegex(ValueError,'^invalid-gzip$'):
                    inspect({'filename':'x.json.gz','gzipBase64':base64.b64encode(value).decode()})
        for value in ['%%%', 'é', 'H4sI\nAAAA']:
            with self.assertRaisesRegex(ValueError,'^invalid-gzip$'):
                inspect({'filename':'x.json.gz','gzipBase64':value})
    def test_invalid_utf8_empty_data_and_invalid_json(self):
        with self.assertRaisesRegex(ValueError,'^file-encoding$'):inspect(compressed_request(b'\xff'))
        for raw in [b'',b'   ']:
            with self.assertRaisesRegex(ValueError,'^file-empty$'):inspect(compressed_request(raw))
        with self.assertRaises(ValueError):inspect(compressed_request(b'not JSON'))
    def test_envelope_and_extension_must_match(self):
        for p in [compressed_request(text=JSON_SAMPLE), {'filename':'x.json.gz','text':JSON_SAMPLE},
                  {'filename':'x.json.gz'}, compressed_request(filename='x.json'), compressed_request(gzipBase64=7)]:
            with self.subTest(payload_keys=list(p)):
                with self.assertRaisesRegex(ValueError,'^request$'):inspect(p)
        for filename in ['x.csv.gz','x.geojson.gz','x.gz','x.json.gz.zip']:
            with self.assertRaisesRegex(ValueError,'^file-format$'):inspect(compressed_request(filename=filename))

class SynthesisApiTests(unittest.TestCase):
    def call(self,action='inspect',payload=None,raw=None,**headers):
        raw=json.dumps(payload or request()).encode() if raw is None else raw;captured=[]
        env={'PATH_INFO':'/urban-data-explorer/api/synthesis/'+action,'REQUEST_METHOD':'POST','CONTENT_TYPE':'application/json','CONTENT_LENGTH':str(len(raw)),
            'HTTP_X_URBAN_IMPORT':'1','HTTP_HOST':'localhost','HTTP_ORIGIN':'http://localhost','wsgi.input':io.BytesIO(raw),**headers}
        body=b''.join(service.application(env,lambda status,h:captured.append((status,dict(h)))))
        return captured[0][0],captured[0][1],json.loads(body)
    def test_real_disposable_process_inspect_and_generate(self):
        for action in ['inspect','generate']:
            status,headers,result=self.call(action)
            self.assertEqual(status,'200 OK',result);self.assertEqual(headers['Cache-Control'],'private, no-store')
        self.assertEqual(result['data']['report']['mapped'],2)
    def test_legacy_import_api_preserves_post_body_and_origin_checks(self):
        for action in ['inspect','generate']:
            path='/environmental-monitoring/api/synthesis/'+action
            status,_,result=self.call(action,PATH_INFO=path)
            self.assertEqual(status,'200 OK',result)
            self.assertTrue(self.call(action,PATH_INFO=path,HTTP_ORIGIN='https://foreign.example')[0].startswith('403'))

    def test_rejects_cross_origin_unmarked_or_invalid_length_requests(self):
        for changes,status in [({'HTTP_ORIGIN':'https://evil.example'},'403'),({'HTTP_X_URBAN_IMPORT':''},'403'),({'CONTENT_LENGTH':'0'},'400'),({'REQUEST_METHOD':'GET'},'405')]:
            self.assertTrue(self.call(**changes)[0].startswith(status))
    def test_no_uploaded_content_in_errors(self):
        status,_,body=self.call(payload={'filename':'private.json','text':'SECRET_NOT_JSON'})
        self.assertTrue(status.startswith('422'));self.assertNotIn('SECRET',json.dumps(body));self.assertNotIn('private',json.dumps(body))
    def test_gzip_uses_real_disposable_process_for_both_actions(self):
        payload=compressed_request(options=request(JSON_SAMPLE,'weather.json')['options'])
        for action in ['inspect','generate']:
            status,headers,result=self.call(action,payload)
            self.assertEqual(status,'200 OK',result)
            self.assertEqual(headers['Cache-Control'],'private, no-store')
        self.assertEqual(result['data']['report']['mapped'],1)
        self.assertEqual(result['data']['features'][0]['properties']['value'],0)
    def test_gzip_errors_are_precise_and_do_not_expose_content(self):
        for payload,error in [({'filename':'private.json.gz','gzipBase64':base64.b64encode(b'SECRET').decode()},'invalid-gzip'),
                              (compressed_request(b'\xff'),'file-encoding')]:
            for action in ['inspect','generate']:
                status,_,result=self.call(action,payload)
                self.assertTrue(status.startswith('422'))
                self.assertEqual(result,{'error':error})
    def test_large_decompressed_json_import_and_zero_measurements(self):
        # A real 12 MiB JSON object, not just whitespace padding.
        text=json.dumps({'observations':[{'name':'Large example','latitude':51.27,'longitude':7.2,'value':0}],
                         'description':'x'*(12*1024*1024)})
        payload=compressed_request(text.encode(),options=request(JSON_SAMPLE,'weather.json')['options'])
        for action in ['inspect','generate']:
            status,_,result=self.call(action,payload)
            self.assertEqual(status,'200 OK',result)
        self.assertEqual(result['data']['report']['mapped'],1)
        self.assertEqual(result['data']['features'][0]['properties']['value'],0)
    def test_excessive_expansion_hits_process_budget_and_next_import_works(self):
        # Build a small gzip expanding to 384 MiB without allocating that input
        # in the test/server process. Only the isolated child may decode it.
        encoder=zlib.compressobj(wbits=31);chunk=b' '*(1024*1024)
        raw=b''.join(encoder.compress(chunk) for _ in range(384))+encoder.flush()
        payload={'filename':'large.json.gz','gzipBase64':base64.b64encode(raw).decode()}
        status,_,result=self.call('inspect',payload)
        self.assertTrue(status.startswith('422'),(status,result))
        self.assertEqual(result,{'error':'processing-limit'})
        self.assertEqual(self.call('inspect',compressed_request())[0],'200 OK')
    def binary(self,filename,data,options=None,action='inspect'):
        raw=json.dumps({'filename':filename,'options':options or {}}).encode()+b'\n'+data
        return self.call(action,raw=raw,CONTENT_TYPE='application/octet-stream')
    def test_binary_upload_exceeds_old_file_and_http_limits(self):
        text=json.dumps({'observations':[{'name':'Large','latitude':51.27,'longitude':7.2,'value':0}],
                         'description':'x'*(9*1024*1024)}).encode()
        options=request(JSON_SAMPLE,'weather.json')['options']
        for filename,data in [('large.json',text),('large.json.gz',gzip.compress(text,compresslevel=0))]:
            self.assertGreater(len(data),8*1024*1024)
            for action in ['inspect','generate']:
                status,headers,result=self.binary(filename,data,options,action)
                self.assertEqual(status,'200 OK',result)
                self.assertEqual(headers['Cache-Control'],'private, no-store')
            self.assertEqual(result['data']['report']['mapped'],1)
            self.assertEqual(result['data']['features'][0]['properties']['value'],0)
    def test_json_csv_and_geojson_more_than_ten_thousand_records_are_not_truncated(self):
        count=12001
        row={'name':'Station','latitude':51.27,'longitude':7.2,'value':0}
        json_text=json.dumps([row]*count).encode()
        csv_text=b'name,latitude,longitude,value\n'+b'Station,51.27,7.2,0\n'*count
        geo=json.dumps({'type':'FeatureCollection','features':[
            {'type':'Feature','geometry':{'type':'Point','coordinates':[7.2,51.27]},'properties':{'name':'Station','value':0}}]*count}).encode()
        for name,data in [('many.json',json_text),('many.csv',csv_text),('many.geojson',geo),('many.json.gz',gzip.compress(json_text))]:
            status,_,info=self.binary(name,data)
            self.assertEqual(status,'200 OK',info);self.assertEqual(info['rows'],count)
            options={**info['suggestions'],'records':info['records'],'coordinatesConfirmed':True,
                     'name':'Many points','unit':'1','metricLabel':'Count','theme':'map'}
            status,_,result=self.binary(name,data,options,'generate')
            self.assertEqual(status,'200 OK',result)
            self.assertEqual(result['data']['report']['rows'],count)
            self.assertEqual(result['data']['report']['mapped'],count)
            self.assertEqual(len(result['data']['features']),count)
    def test_binary_manual_location_works_and_reports_invalid_coordinates(self):
        raw=b'name,value\nManual station,0\n'
        options={'name':'Own data','unit':'1','metricLabel':'Count','value':'["value"]',
                 'coordinateMode':'manual','manualLatitude':'51,25','manualLongitude':'7,15','coordinatesConfirmed':True,'theme':'weather'}
        status,_,result=self.binary('manual.csv',raw,options,'generate')
        self.assertEqual(status,'200 OK',result);self.assertEqual(result['theme'],'own')
        self.assertEqual(result['data']['features'][0]['geometry']['coordinates'],[7.15,51.25])
        self.assertEqual(result['data']['features'][0]['properties']['value'],0)
        status,_,result=self.binary('manual.csv',raw,{**options,'manualLatitude':'999'},'generate')
        self.assertTrue(status.startswith('422'));self.assertEqual(result,{'error':'manual-coordinates'})
    def test_binary_empty_bad_metadata_truncation_and_encoding(self):
        for raw,error in [(b'not-json\nFILE','invalid-file'),
                          (json.dumps({'filename':'x.json','code':'bad'}).encode()+b'\n{}','request'),
                          (b'x'*65537,'request')]:
            status,_,result=self.call(raw=raw,CONTENT_TYPE='application/octet-stream')
            self.assertTrue(status.startswith('422'));self.assertEqual(result,{'error':error})
        self.assertEqual(self.binary('x.json',b'')[2],{'error':'file-empty'})
        self.assertEqual(self.binary('x.json',b'\xff')[2],{'error':'file-encoding'})
        self.assertEqual(self.binary('x.json',b'\xff'+b'x'*(2*1024*1024))[2],{'error':'file-encoding'})
        self.assertEqual(self.binary('x.json.gz',gzip.compress(JSON_SAMPLE.encode())[:-1])[2],{'error':'invalid-gzip'})
        self.assertEqual(self.call(raw=b'{}',CONTENT_LENGTH='3')[0],'400 Bad Request')
    def test_request_body_is_copied_in_bounded_chunks_and_result_memory_is_guarded(self):
        class Chunked(io.BytesIO):
            def read(self,size=-1):
                if not 0<size<=import_process.CHUNK_BYTES: raise AssertionError('unbounded parent read')
                return super().read(size)
        payload=json.dumps(request(JSON_SAMPLE,'weather.json')).encode()
        status,result=import_process.run_import(Chunked(payload),len(payload),'generate')
        self.assertEqual(status,'200');self.assertEqual(json.loads(bytes(result))['data']['report']['mapped'],1)
        with patch.object(import_process,'RESPONSE_MEMORY_BYTES',32):
            self.assertEqual(self.call('generate')[2],{'error':'processing-limit'})
        self.assertEqual(self.call()[0],'200 OK')
    def test_stalled_upload_deadline_does_not_block_future_imports(self):
        import socket,time
        server,client=socket.socketpair()
        with server,client,server.makefile('rb') as stream:
            client.sendall(b'{')
            start=time.monotonic()
            with patch.object(import_process,'WALL_SECONDS',0.2):
                with self.assertRaises(import_process.ProcessingLimit):
                    import_process.run_import(stream,100,'inspect',request_socket=server)
            self.assertLess(time.monotonic()-start,2)
        self.assertEqual(self.call()[0],'200 OK')
    def test_response_keeps_single_import_slot_until_closed(self):
        raw=json.dumps(request()).encode()
        env={'PATH_INFO':'/urban-data-explorer/api/synthesis/inspect','REQUEST_METHOD':'POST',
             'CONTENT_TYPE':'application/json','CONTENT_LENGTH':str(len(raw)),'HTTP_X_URBAN_IMPORT':'1',
             'HTTP_HOST':'localhost','wsgi.input':io.BytesIO(raw)}
        result=service.application(env,lambda status,headers:None)
        try:
            self.assertEqual(self.call()[0],'503 Service Unavailable')
        finally:result.close()
        result.close()  # Disconnection/WSGI cleanup must not release twice.
        self.assertEqual(self.call()[0],'200 OK')
    def test_busy_and_timeout(self):
        service.import_slot.acquire()
        try:self.assertTrue(self.call()[0].startswith('503'))
        finally:service.import_slot.release()
        with patch.object(service,'run_import',side_effect=import_process.ProcessingLimit()):
            self.assertTrue(self.call()[0].startswith('422'))

class ImportRuntimeTests(unittest.TestCase):
    def test_geometry_count_does_not_replace_the_removed_row_limit(self):
        coordinates=[[7.2,51.27]]*100001
        self.assertEqual(len(geometry({'type':'MultiPoint','coordinates':coordinates})['coordinates']),len(coordinates))
    def test_csv_large_cell_is_not_rejected_by_the_parser_default(self):
        text='latitude,longitude,description\n51.27,7.2,'+'x'*(256*1024)+'\n'
        rows=read_source(text,'csv',',');self.assertEqual(len(rows),1)
        self.assertEqual(len(rows[0]['description']),256*1024)

if __name__=='__main__':unittest.main()
