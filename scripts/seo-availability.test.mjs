import {test} from 'node:test';
import assert from 'node:assert/strict';
import {availability} from '../api/_availability.js';

const entry={shops:['12345','12346','12347','12348'].map(id=>({id}))};
const stamp=Date.parse('2026-12-31T14:55:00Z');
test('only regional examples, bounded requests, Seoul year rollover and elapsed times',async()=>{
  const calls=[];
  const result=await availability('네일','강남구',entry,stamp,async url=>{
    calls.push(url);
    const shopId=url.match(/shop\/(\d+)/)?.[1];
    return Response.json(shopId?{slots:[
      {shopId,date:'2026-12-31',startTime:'23:59'},
      {shopId,date:'2027-01-01',startTime:'10:00'},
      {shopId,date:'2027-01-01',startTime:'08:00'},
      {shopId:'99999',date:'2027-01-01',startTime:'06:00'},
      {shopId,date:'2027-01-01',startTime:'07:99'},
    ]}:{items:[{id:99999},...entry.shops]});
  });
  assert.equal(result.asOf,'2026-12-31T23:55');
  assert.equal(calls.length,5);
  assert.deepEqual(result.rows.map(r=>r.shop.id),['12345','12346','12347']);
  assert.ok(result.rows.every(r=>r.time==='2027-01-01T08:00'));
});
test('unavailable upstream produces no claims',async()=>{
  for(const request of [async()=>{throw Error()},async()=>Response.json({items:[]}),async()=>new Response('',{status:429})]){
    assert.deepEqual((await availability('헤어','강남구',entry,stamp,request)).rows,[]);
  }
});
