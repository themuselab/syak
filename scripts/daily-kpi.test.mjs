import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periods,drops,svg } from './daily-kpi.mjs';
test('previous complete KST day and rolling 30 days',()=>{
  assert.deepEqual(periods(Date.parse('2026-12-31T15:00:00Z')), {date:'2026-12-31',previous:'2026-12-30',month:'2026-12-02'});
});
test('loss uses the previous step as denominator and distinguishes null',()=>{
  assert.deepEqual(drops([200,80,20]),[{count:120,percent:'60.0'},{count:60,percent:'75.0'}]);
  assert.deepEqual(drops([20,null,0]),[null,null]);
  assert.equal(drops([20,0,0])[0].percent,'100.0');
});
test('never infer largest loss from incomplete data',()=>{
  const partial=svg({date:'2026-12-18',values:[100,30,null]});
  assert.doesNotMatch(partial,/NaN|undefined|방문 후/);
  assert.match(svg({date:'2026-12-18',values:[100,30,10]}),/방문 후 70명/);
});
