const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('node:fs');
const {test}=require('node:test');
function load(file,imports,fetch,window,document){
 const js=ts.transpileModule(fs.readFileSync(file,'utf8').replaceAll('import.meta.env','({})'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const out={};
 new Function('exports','require','fetch','window','document',js)(out,k=>imports[k],fetch,window,document);
 return out;
}
function setup(fetch,ensureSession=async()=>null){
 const state=[],effects=[],listeners={};
 const on=(name,fn)=>{(listeners[name]??=[]).push(fn);};
 const win={addEventListener:on,removeEventListener(){}},doc={visibilityState:'visible',addEventListener:on,removeEventListener(){}};
 // Minimal hooks: effects run once by hand; state is read by its declaration order.
 const react={useCallback:f=>f,useRef:current=>({current}),useEffect:f=>effects.push(f),
  useState:v=>{const i=state.push(v)-1;return [v,x=>state[i]=typeof x==='function'?x(state[i]):x]}};
 const {usePortfolioFeed}=load('src/contexts/catalog/ui/hooks/usePortfolioFeed.ts',{
  react,'./mergePhotos':{mergePhotos:(a,b)=>[...a,...b.filter(x=>!a.some(y=>y.id===x.id))]},'../../domain/portfolio':{PORTFOLIO_CATEGORIES:[]},
  '../../../../shared/auth/session':{ensureSession}
 },fetch,win,doc);
 const feed=usePortfolioFeed({category:'',region:'',search:'',sort:'recommend',collection:'all'});
 return {feed,win,effects,listeners,start:()=>effects.forEach(fn=>fn()),reload:()=>effects[0](),
  get:()=>({answer:state[0],ids:state[1].map(x=>x.id),loading:state[2],error:state[3],hasMore:state[4],refreshing:state[6],refreshFailed:state[7]})};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const page=(ids,nextCursor=null)=>Response.json({items:ids.map(id=>({id})),nextCursor});
const bad=()=>Response.json({code:'VALIDATION_ERROR'},{status:400});

test('refresh keeps the photos until new ones arrive, and after a failure',async()=>{
 const replies=[page(['a'],'c1')];let pendingReply;
 const t=setup(()=>replies.shift()??new Promise(resolve=>{pendingReply=resolve;}));
 t.start();await flush();
 t.reload();
 assert.deepEqual(t.get().ids,['a']);assert.equal(t.get().refreshing,true);assert.equal(t.get().loading,false);
 pendingReply(new Response(null,{status:503}));await flush();
 assert.deepEqual(t.get(),{answer:'',ids:['a'],loading:false,error:'',hasMore:true,refreshing:false,refreshFailed:true});
 // Pagination continues from the kept list.
 replies.push(page(['b']));await t.feed.loadMore();
 assert.deepEqual(t.get().ids,['a','b']);
 replies.push(page(['z']));t.reload();await flush();
 assert.deepEqual(t.get().ids,['z']);assert.equal(t.get().refreshFailed,false);
});
test('a cursor rejected after the access cookie expired continues once the session is renewed',async()=>{
 const urls=[];let renewed=0;
 const t=setup(url=>{urls.push(new URL(url).searchParams.get('cursor'));
  return urls.length===1?page(['a'],'c1'):urls.length===2?bad():page(['b']);},async force=>{assert.equal(force,true);renewed++;return {id:'u'};});
 t.start();await flush();await t.feed.loadMore();
 assert.equal(renewed,1);assert.deepEqual(urls,[null,'c1','c1']);
 assert.deepEqual(t.get().ids,['a','b']);assert.equal(t.get().error,'');
});
test('an expired or foreign cursor restarts from the top without losing or repeating photos',async()=>{
 for(const user of [null,{id:'u'}]){
  const t=setup(url=>{const cursor=new URL(url).searchParams.get('cursor');
   return cursor==='old'?bad():cursor==='new'?page(['c']):t.win.first?page(['a','b'],'new'):(t.win.first=true,page(['a'],'old'));},async()=>user);
  t.start();await flush();await t.feed.loadMore();
  assert.deepEqual(t.get().ids,['a','b']);assert.equal(t.get().hasMore,true);assert.equal(t.get().error,'');
  await t.feed.loadMore();assert.deepEqual(t.get().ids,['a','b','c']);
 }
});
test('a failed first load recovers once when the app returns or reconnects',async()=>{
 let calls=0;
 const t=setup(()=>++calls===1?Promise.reject(new TypeError('offline')):page(['a']));
 t.start();await flush();assert.match(t.get().error,/다시 시도/);
 for(const name of ['visibilitychange','pageshow','online'])t.listeners[name].forEach(fn=>fn());
 await flush();
 assert.equal(calls,2);assert.deepEqual(t.get().ids,['a']);assert.equal(t.get().error,'');
 t.listeners.visibilitychange.forEach(fn=>fn());await flush();assert.equal(calls,2);
});
test('a malformed response shows a readable error instead of an empty list',async()=>{
 const t=setup(()=>Response.json({}));t.start();await flush();
 assert.match(t.get().error,/다시 시도/);
});
test('collection all and no collection are the same feed',()=>{
 assert.ok(!setup(()=>page([])).feed.feedKey.includes('collection'));
});
test('timeout unlocks retry and ignores the delayed response',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const requests=[];
 const h=setup(()=>new Promise(resolve=>requests.push(resolve)));
 h.start();t.mock.timers.tick(15000);
 assert.equal(h.get().loading,false);assert.match(h.get().error,/다시 시도/);
 const retry=h.feed.retry();
 requests[1](page(['new']));await retry;
 requests[0](page(['old']));await flush();
 assert.deepEqual(h.get().ids,['new']);assert.equal(h.get().error,'');
});
