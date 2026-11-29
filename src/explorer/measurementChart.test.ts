import test from 'node:test';
import assert from 'node:assert/strict';
import { measurementChart, measurementInstant } from './measurementChart';
test('popup and chart interpret the same summer and winter instants with or without a source offset',()=>{
 for (const date of ['2026-07-01','2026-11-01']) {
   const expected=Date.parse(date+'T12:00:00Z');
   for (const value of [date+' 12:00:00',date+'T12:00:00.000000+00:00',date+' 14:00:00+02:00'])
     assert.equal(measurementInstant(value),expected);
 }
});
test('measurement chart uses elapsed time rather than sample index',()=>{
 const data=measurementChart([{time:'2026-11-12T10:00:00Z',value:10},{time:'2026-11-12T00:00:00Z',value:-5},{time:'2026-11-12T01:00:00Z',value:0}],true)!;
 const [a,b,c]=data.points;assert(Math.abs((b.x-a.x)/(c.x-a.x)-.1)<1e-8);
 assert.deepEqual(data.points.map(p=>p.value),[-5,0,10]);assert.equal(data.xTicks[0].label,'01:00');assert.equal(data.xTicks.at(-1)!.label,'11:00');assert.match(data.axis,/Uhrzeit.*Europe\/Berlin/);
});
test('UTC interpretation of offset-free source timestamps matches Python',()=>{
 const data=measurementChart([{time:'2026-07-01 10:00:00',value:1},{time:'2026-07-01T12:00:00Z',value:2}],false)!;
 assert.equal(data.xTicks[0].label,'12:00');assert.equal(data.xTicks.at(-1)!.label,'14:00');assert.match(data.axis,/Time/);
});
test('constant and zero readings have a finite labeled scale',()=>{
 const chart=measurementChart([{time:'2026-11-12T00:00:00Z',value:0},{time:'2026-11-12T01:00:00Z',value:0}],true)!;
 assert(chart.points.every(p=>Number.isFinite(p.y)));assert(chart.yTicks[0].value<0);assert(chart.yTicks.at(-1)!.value>0);
 assert.equal(chart.points[0].y,chart.points[1].y);
});
test('invalid samples do not fabricate a chart, and multi-day ranges show dates',()=>{
 assert.equal(measurementChart([{time:'invalid',value:2},{time:'2026-11-12T00:00:00Z',value:0}],true),null);
 assert.equal(measurementChart([{time:'2026-11-12T00:00:00Z',value:2},{time:'2026-11-12T00:00:00Z',value:1}],true),null);
 const chart=measurementChart([{time:'2026-11-10T00:00:00Z',value:2},{time:'2026-11-12T00:00:00Z',value:1}],true)!;
 assert.match(chart.axis,/Datum/);assert.match(chart.range,/10\.11\.2026.*12\.11\.2026/);
});

test('source microsecond timestamps normalize to portable millisecond precision',()=>{
 const chart=measurementChart([{time:'2026-10-30T02:59:59.666218+00:00',value:31.28},{time:'2026-10-30T22:59:59.1Z',value:31.14}],true)!;
 assert.equal(chart.points[0].time,Date.UTC(2026,9,30,2,59,59,666));
 assert.equal(chart.points[1].time,Date.UTC(2026,9,30,22,59,59,100));
});
