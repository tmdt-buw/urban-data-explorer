import assert from 'node:assert/strict';
import test from 'node:test';
import {groupCatalogDatasets,catalogFilesForStationKind} from './catalogDatasets';
import type {CatalogSource, SourceFile} from './types';

const source = (catalogUrl = 'https://pod.example/catalog/record.ttl#dataset', id = catalogUrl + '-json'): CatalogSource => ({
  id, catalogUrl, recordUrl: catalogUrl.split('#')[0], sourceUrl: 'https://pod.example/data/latest.json',
  ownerWebId: 'https://pod.example/profile/card#me', podName: 'example', name: 'Weather readings', description: 'Weather history',
  publisher: '', creator: '', issued: '', modified: '', themes: [], schemaUrls: [], mediaType: 'application/json',
  adapter: 'community-v1', parameters: {}, containerUrl: null, available: true, files: [],
});
const file = (source: CatalogSource, status: SourceFile['status'], url = source.sourceUrl): SourceFile => ({
  id: source.id + '|' + url, source, status, url,
});

test('one catalog dataset includes its current file, archive and alternative distributions', () => {
  const json = source();
  const csv = {...source(json.catalogUrl, json.catalogUrl + '-csv'), sourceUrl: 'https://pod.example/data/latest.csv'};
  const files = [file(json, 'loaded'), file(csv, 'loaded'),
    ...Array.from({length: 1376}, (_, i) => file(json, 'archive', `https://pod.example/data/history-${i}.json`))];
  const [dataset, ...others] = groupCatalogDatasets(files);
  assert.equal(others.length, 0);
  assert.equal(dataset.id, json.catalogUrl);
  assert.equal(dataset.files.length, files.length);
  assert.equal(dataset.status, 'loaded');
  assert.equal(dataset.file.status, 'loaded');
  assert.deepEqual(new Set(dataset.files.map(f => f.id)), new Set(files.map(f => f.id)));
  assert.equal(files[0].url, json.sourceUrl);
});

test('different dataset IRIs stay separate even with matching names, files or record documents', () => {
  const a = source('https://pod.example/catalog/record.ttl#dataset-a');
  const b = source('https://pod.example/catalog/record.ttl#dataset-b');
  const c = source('https://other.example/catalog/record.ttl#dataset-a');
  assert.equal(groupCatalogDatasets([file(a, 'loaded'), file(b, 'loaded'), file(c, 'loaded')]).length, 3);
});

test('historical successes and failures do not override current dataset availability', () => {
  const s = source();
  assert.equal(groupCatalogDatasets([file(s, 'unavailable'), file(s, 'loaded', 'https://pod.example/history.json')])[0].status, 'unavailable');
  assert.equal(groupCatalogDatasets([file(s, 'loaded'), file(s, 'invalid', 'https://pod.example/history.json')])[0].status, 'loaded');
  assert.equal(groupCatalogDatasets([file(s, 'loaded', 'https://pod.example/history.json')])[0].status, 'loading');
});

test('a failed current distribution is visible even when another distribution loads', () => {
  const a = source();
  const b = {...source(a.catalogUrl, 'alternative'), sourceUrl: 'https://pod.example/data/alternative.json'};
  const dataset = groupCatalogDatasets([file(a, 'unavailable'), file(b, 'loaded')])[0];
  assert.equal(dataset.status, 'partial');
  assert.equal(dataset.file.source.id, b.id);
});

const station = (kind: 'weather'|'water'|'soil'|'bicycle') => ({
  id:kind,name:kind,kind,lat:51.25,lon:7.15,provider:'City',locationAccuracy:'exact',
  locationSource:'catalog',maxAgeSeconds:3600,lastObservedAt:null,
});

test('map categories select station metadata, including mixed and unavailable sources', () => {
  const entries = (['weather','water','soil','bicycle'] as const).map(kind =>
    file({...source('https://pod.example/'+kind),stations:[station(kind)]},'unavailable'));
  const mixed = file({...source('https://pod.example/mixed'),stations:[station('weather'),station('soil')]},'loading');
  const withoutStation = file(source('https://pod.example/summary'), 'loaded');
  const all = [...entries,mixed,withoutStation];
  assert.deepEqual(catalogFilesForStationKind(all,'bicycle'),[entries[3]]);
  assert.deepEqual(catalogFilesForStationKind(all,'water'),[entries[1]]);
  assert.deepEqual(catalogFilesForStationKind(all,'weather'),[entries[0],mixed]);
  assert.deepEqual(catalogFilesForStationKind(all,'soil'),[entries[2],mixed]);
  assert.equal(all.length,6);
});

test('filtering keeps the matching distribution and its history within a shared dataset', () => {
  const weather = {...source(),stations:[station('weather')]};
  const bicycle = {...source(weather.catalogUrl,'bike-distribution'),stations:[station('bicycle')]};
  const weatherFiles = [file(weather,'loaded'),file(weather,'archive','https://pod.example/old.json')];
  const all=[...weatherFiles,file(bicycle,'loaded')];
  const filtered=catalogFilesForStationKind(all,'weather');
  assert.deepEqual(filtered,weatherFiles);
  assert.equal(groupCatalogDatasets(filtered).length,1);
  assert.equal(groupCatalogDatasets(filtered)[0].files.length,2);
  assert.equal(all.length,3);
});

test('sources without usable map coordinates are not claimed to be visualized', () => {
  const invalid=file({...source(),stations:[{...station('weather'),lat:1000}]},'loaded');
  assert.deepEqual(catalogFilesForStationKind([invalid],'weather'),[]);
});
