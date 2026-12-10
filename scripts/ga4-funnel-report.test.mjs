import test from 'node:test';
import assert from 'node:assert/strict';
import { reportRange, FUNNELS, funnelRequest, parseFunnel, collectFunnels, funnelSvg, percent } from './ga4-funnel-report.mjs';
const fixture = values => ({ funnelTable: { dimensionHeaders: [{name:'funnelStepName'}], metricHeaders: [{name:'activeUsers'}],
  rows: values.map((v,i)=>({dimensionValues:[{value:`${i+1}. 단계`}],metricValues:[{value:String(v)}]})), metadata:{} } });
test('KST, seven complete days, and rollout clamp prevent invented historical zeroes',()=>{
  assert.equal(reportRange(new Date('2026-12-09T16:00:00Z')).available,false);
  assert.deepEqual(reportRange(new Date('2026-12-20T00:00:00Z')), {startDate:'2026-12-13',endDate:'2026-12-19',available:true,provisional:false});
  assert.equal(reportRange(new Date('2026-12-10T00:00:00Z'),true).startDate,'2026-12-10');
});
test('closed sequence excludes internal QA and scopes partner on BOTH steps',()=>{
  const body=funnelRequest(FUNNELS[2],reportRange(new Date('2026-12-20')));
  assert.equal(body.funnel.isOpenFunnel,false);
  assert.equal(body.funnel.steps[1].withinDurationFromPriorStep,'86400s');
  for(const s of body.funnel.steps) assert.ok(JSON.stringify(s).includes('partner'));
  assert.ok(JSON.stringify(body.dimensionFilter).includes('internal_qa'));
  assert.ok(JSON.stringify(body.funnel.steps[1]).includes('naver'));
  assert.ok(JSON.stringify(FUNNELS[1].steps[2]).includes('sign_up'));
});
test('missing, increasing, invalid and zero-denominator data cannot look like valid conversion',()=>{
  assert.deepEqual(parseFunnel(fixture([10,2]),FUNNELS[2]).values,[10,2]);
  assert.throws(()=>parseFunnel(fixture([1,2]),FUNNELS[2]));
  assert.throws(()=>parseFunnel(fixture([10]),FUNNELS[2]));
  assert.throws(()=>parseFunnel(fixture([10,'bad']),FUNNELS[2]));
  assert.equal(parseFunnel(fixture([]),FUNNELS[2]).status,'empty');
  assert.equal(percent(0,0),'—');
});
test('pre-rollout skips API; a failed funnel remains unavailable rather than zero',async()=>{
  const auth={getAccessToken:async()=> 'test'};
  const before=await collectFunnels(auth,'properties/test',{available:false},()=>{throw Error('must not call');});
  assert.ok(before.every(f=>f.values===null));
  const failed=await collectFunnels(auth,'properties/test',{available:true,startDate:'2026-12-10',endDate:'2026-12-10'},async()=>({ok:false,status:403}));
  assert.ok(failed.every(f=>f.status==='unavailable'&&f.values===null));
  const svg=funnelSvg(failed,{available:true,startDate:'2026-12-10',endDate:'2026-12-10'});
  assert.ok(svg.includes('조회 실패 — 0명 아님'));
  assert.ok(!svg.includes('NaN'));
});
