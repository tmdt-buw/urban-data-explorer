import unittest
from unittest.mock import patch

import catalog


class CatalogRefreshTest(unittest.TestCase):
    record = catalog.POD_PREFIX + 'catalog/bicycle.ttl'
    source = catalog.POD_PREFIX + 'bicycle.json'
    config = dict(key='bike', dataset=record+'#it', label='Bike', program='bicycle', metrics=[])
    station = dict(id='station', name='Station', lat=51.2, lon=7.1)

    def page(self, access='public', source=None):
        ttl = (f'<#it> <{catalog.DCT.title}> "Bike"; <{catalog.DCT.accessRights}> "{access}"; '
               f'<{catalog.DCAT.distribution}> <#d>. <#d> <{catalog.DCAT.downloadURL}> <{source or self.source}>.')
        return dict(registryUrl=catalog.REGISTRY, revision='revision', documents=[dict(url=self.record, body=ttl)])

    def setUp(self):
        self.cache = catalog.Catalog()
        self.descriptor = dict(catalogUrl=self.config['dataset'], sourceUrl=self.source,
                               stations=[self.station], files=[dict(url=self.source, time=1)])
        self.sources = dict(registryUrl=catalog.REGISTRY, sources=[self.descriptor])

    def refresh(self, page, sources):
        self.cache.loaded = 0
        with patch.object(catalog, 'SELECTION', [self.config]), patch.object(catalog, 'fetch_json', side_effect=[page, sources]):
            listing = self.cache.listing()
        return listing['partial'], listing['datasets'][0]

    def test_timeout_retains_public_stations_history_and_recovers(self):
        self.refresh(self.page(), self.sources)
        for failure in [TimeoutError(), TimeoutError()]:
            partial, item = self.refresh(self.page(), failure)
            self.assertTrue(partial and item['available'] and item['sourceMetadataPartial'])
            self.assertEqual(item['stations'], [self.station])
            self.assertEqual(item['historyCount'], 1)
        partial, updated = self.refresh(self.page(), {**self.sources, 'sources':[{**self.descriptor, 'stations':[]}]})
        self.assertFalse(partial or updated['sourceMetadataPartial'])
        self.assertEqual(updated['stations'], [])

    def test_fallback_never_reuses_a_removed_restricted_or_replaced_distribution(self):
        for page in [self.page(access='restricted'), self.page(source=catalog.POD_PREFIX+'new.json'),
                     {**self.page(), 'documents':[]}]:
            self.refresh(self.page(), self.sources)
            partial, item = self.refresh(page, TimeoutError())
            self.assertTrue(partial)
            self.assertEqual(item['stations'], [])
            self.assertEqual(item['historyCount'], 0)
            self.assertFalse(self.cache.public_descriptors)
        self.refresh(self.page(), self.sources)
        partial, removed = self.refresh(self.page(), {**self.sources, 'sources':[]})
        self.assertFalse(partial)
        self.assertEqual(removed['historyCount'], 0)
        self.assertEqual(self.refresh(self.page(), TimeoutError())[1]['stations'], [])

    def test_cold_cache_reports_missing_source_metadata(self):
        partial, item = self.refresh(self.page(), TimeoutError())
        self.assertTrue(partial and item['sourceMetadataPartial'])
        self.assertEqual(item['stations'], [])
