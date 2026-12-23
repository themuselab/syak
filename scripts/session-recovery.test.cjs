const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('node:fs');
const {test}=require('node:test');
function load(file,imports,fetch){
 const js=ts.transpileModule(fs.readFileSync(file,'utf8').replaceAll('import.meta.env','({})'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const out={};
 new Function('exports','require','fetch','window',js)(out,k=>imports[k],fetch,{});
 return out;
}
function setup(fetch){
 return load('src/shared/auth/session.ts',{'react':{},'./loginTracking':{completeLogin(){}},'../platform/analytics-runtime':{analyticsDelivery:{setIdentity(){}}}},fetch);
}
for(const failure of [503,429,0])test('recover after refresh failure '+failure,async()=>{
 let calls=0;
 const auth=setup(async()=>{
  if(++calls===1)return new Response(null,{status:401});
  if(calls===2){if(!failure)throw new TypeError('offline');return new Response(null,{status:failure});}
  return Response.json({id:'1'});
 });
 assert.equal(await auth.ensureSession(),null);
 assert.equal(auth.sessionUnavailable(),true);
 assert.equal((await auth.ensureSession()).id,'1');
});
test('confirmed guest does not loop',async()=>{
 let calls=0;
 const auth=setup(async()=>{calls++;return new Response(null,{status:401})});
 await auth.ensureSession();await auth.ensureSession();
 assert.equal(calls,2);assert.equal(auth.sessionUnavailable(),false);
});
test('two concurrent requests share refresh',async()=>{
 let count=0;
 const auth=setup(async url=>{
 if(url.endsWith('/refresh')){count++;return new Response(null,{status:204})}
 return count?Response.json(true):new Response(null,{status:401});
 });
 assert.deepEqual(await Promise.all([auth.authRequest('/a'),auth.authRequest('/b')]),[true,true]);
 assert.equal(count,1);
});
test('a transient failure keeps a signed-in user; a confirmed 401 does not',async()=>{
 let status=200;
 const auth=setup(async()=>status===200?Response.json({id:'1'}):new Response(null,{status}));
 await auth.ensureSession();
 status=503;assert.equal((await auth.ensureSession(true)).id,'1');assert.equal(auth.sessionUnavailable(),false);
 status=401;assert.equal(await auth.ensureSession(true),null);
});
