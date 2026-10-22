import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { fetchImportHistory } from './importHistory';
const source = 'https://pod.example/public/sensor.json', rows = [{ time: '2026-10-22T00:00:00Z', value: 3 }];
test('import readers accept stored gzip and decoded cache JSON with identical observations', async () => {
  for (const data of [new Uint8Array(gzipSync(JSON.stringify(rows))), JSON.stringify(rows)]) {
    const result = await fetchImportHistory(source, {}, async url => {
      assert.equal(url, source + '.gz'); return new Response(data);
    });
    assert.deepEqual(result, rows);
  }
});
test('only a missing gzip resource falls back to its legacy address', async () => {
  const calls: string[] = [];
  assert.deepEqual(await fetchImportHistory(source, {}, async url => {
    calls.push(url); return calls.length === 1 ? new Response(null, { status: 404 }) : Response.json(rows);
  }), rows);
  assert.deepEqual(calls, [source + '.gz', source]);
  for (const status of [401, 403, 500]) {
    let count = 0;
    await assert.rejects(fetchImportHistory(source, {}, async () => { count++; return new Response(null, { status }); }));
    assert.equal(count, 1);
  }
});
test('corrupt gzip cannot fall back to an old JSON history', async () => {
  let count = 0;
  await assert.rejects(fetchImportHistory(source, {}, async () => { count++; return new Response(new Uint8Array(gzipSync('[]').subarray(0, 12))); }));
  assert.equal(count, 1);
});
