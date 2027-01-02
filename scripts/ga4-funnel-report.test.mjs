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
test('closed sequence excludes internal QA and tracks regional entry separately from clicks',()=>{
  const body=funnelRequest(FUNNELS[2],reportRange(new Date('2026-12-20')));
  assert.equal(body.funnel.isOpenFunnel,false);
  assert.equal(body.funnel.steps[1].withinDurationFromPriorStep,'86400s');
  assert.deepEqual(body.funnel.steps.map(s=>s.filterExpression.funnelEventFilter.eventName), ['seo_landing','seo_cta_click','service_enter','shop_view','reserve_click']);
  assert.ok(JSON.stringify(body.dimensionFilter).includes('internal_qa'));
  assert.ok(JSON.stringify(body.funnel.steps[4]).includes('naver'));
  assert.ok(JSON.stringify(FUNNELS[1].steps[2]).includes('sign_up'));
});
test('missing, increasing, invalid and zero-denominator data cannot look like valid conversion',()=>{
  assert.deepEqual(parseFunnel(fixture([10,2]),FUNNELS[3]).values,[10,2]);
  assert.throws(()=>parseFunnel(fixture([1,2]),FUNNELS[3]));
  const partial=parseFunnel(fixture([10]),FUNNELS[3]);
  assert.deepEqual(partial.values,[10,null]);
  assert.equal(percent(null,10),'—');
  assert.ok(funnelSvg([partial],{}).includes('미집계'));
  assert.throws(()=>parseFunnel(fixture([10,'bad']),FUNNELS[3]));
  assert.equal(parseFunnel(fixture([]),FUNNELS[3]).status,'empty');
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
test('crawler exclusion needs every condition, so Korean desktop visitors are kept',()=>{
  const {dimensionFilter}=funnelRequest(FUNNELS[0],reportRange(new Date('2027-01-02')));
  const conditions=dimensionFilter.andGroup.expressions.find(e=>e.notExpression?.andGroup).notExpression.andGroup.expressions;
  assert.deepEqual(conditions.map(c=>[c.filter.fieldName,c.filter.inListFilter?.values ?? c.filter.stringFilter.value]),
    [['countryId',['SG','CN']],['operatingSystem','Windows'],['browser','Chrome'],['screenResolution','1920x1080']]);
});
