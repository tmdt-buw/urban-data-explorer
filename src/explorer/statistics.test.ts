import test from 'node:test';
import assert from 'node:assert/strict';
import { annualChart, annualValue } from './statistics';
test('annual charts preserve gaps, negative values and genuine zeros', () => {
  const points=[{year:'2021',value:-10},{year:'2022',value:null},{year:'2023',value:0},{year:'2024',value:20}];
  const chart=annualChart(points);
  assert.equal(chart.lines.length,2);
  assert.equal(chart.min,-10);assert.equal(chart.max,20);
  assert.equal(chart.marks[2].y,chart.zeroY);
  assert.equal(chart.marks[1].y,null);
  assert(chart.marks[0].y!>chart.zeroY);assert(chart.marks[3].y!<chart.zeroY);
  const series={key:'count',de:'Anzahl',en:'Count',unit:'',limits:null,points};
  assert.equal(annualValue(series,'2023'),0);assert.equal(annualValue(series,'2020'),null);
});
test('a single observation and all-missing years have finite chart coordinates', () => {
  for(const points of [[{year:'2024',value:0}],[{year:'2023',value:null},{year:'2024',value:null}]]) {
    const chart=annualChart(points);assert(Number.isFinite(chart.zeroY));
    assert(chart.marks.every(p=>Number.isFinite(p.x)&&(p.y===null||Number.isFinite(p.y))));
  }
});
