import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import geometry_reader as reader

class Response(io.BytesIO):
    headers={}

class GeometryReaderTest(unittest.TestCase):
    def test_streamed_features_reuse_the_compressed_cache(self):
        data=json.dumps({'type':'FeatureCollection','features':[{'type':'Feature','geometry':{'type':'Point','coordinates':[7.1,51.2]},'properties':{'name':'a'}}]}).encode()
        with tempfile.TemporaryDirectory() as d, patch.object(reader,'ROOT',Path(d)), patch.object(reader.opener,'open',return_value=Response(data)) as fetch:
            first=list(reader.features(reader.POD_PREFIX+'one.json'))
            second=list(reader.features(reader.POD_PREFIX+'one.json'))
            self.assertEqual(first,second);self.assertEqual(len(first),1);fetch.assert_called_once()
            self.assertEqual(len(list(Path(d).glob('*.gz'))),1)
    def test_oversized_source_leaves_no_partial_cache(self):
        with tempfile.TemporaryDirectory() as d, patch.object(reader,'ROOT',Path(d)), patch.object(reader,'MAX_SOURCE',10), patch.object(reader.opener,'open',return_value=Response(b'X'*20)):
            with self.assertRaises(ValueError):list(reader.features(reader.POD_PREFIX+'large.json'))
            self.assertEqual(list(Path(d).iterdir()),[])
    def test_only_public_pod_resources_and_feature_collections(self):
        for url in ['http://127.0.0.1/secret',reader.POD_PREFIX+'%2e%2e/private']:
            with self.assertRaises(ValueError):list(reader.features(url))
        with tempfile.TemporaryDirectory() as d, patch.object(reader,'ROOT',Path(d)), patch.object(reader.opener,'open',return_value=Response(b'{"type":"Point","coordinates":[7,51]}')):
            with self.assertRaises(ValueError):list(reader.features(reader.POD_PREFIX+'point.json'))
