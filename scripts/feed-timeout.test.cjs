const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('node:fs');
const {test}=require('node:test');
function load(file,imports,fetch){
 const js=ts.transpileModule(fs.readFileSync(file,'utf8').replaceAll('import.meta.env','({})'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const out={};
 new Function('exports','require','fetch','window','document',js)(out,k=>imports[k],fetch,{addEventListener(){}},{addEventListener(){}});
 return out;
}
test('timeout unlocks retry and ignores delayed response',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const state=[],effects=[];
 const react={useCallback:f=>f,useRef:current=>({current}),useEffect:f=>effects.push(f),
 useState:v=>{const i=state.push(v)-1;return [v,x=>state[i]=typeof x==='function'?x(state[i]):x]}};
 const requests=[];
 const {usePortfolioFeed}=load('src/contexts/catalog/ui/hooks/usePortfolioFeed.ts',{
 react,'./mergePhotos':{mergePhotos:(_,incoming)=>incoming},'../../domain/portfolio':{PORTFOLIO_CATEGORIES:[]}
 },()=>new Promise(resolve=>requests.push(resolve)));
 const feed=usePortfolioFeed({});
 effects.forEach(fn=>fn());
 t.mock.timers.tick(15000);
 assert.equal(state[2],false);assert.match(state[3],/다시 시도/);
 const retry=feed.retry();
 requests[1](Response.json({items:[{id:'new'}],nextCursor:null}));
 await retry;
 requests[0](Response.json({items:[{id:'old'}],nextCursor:null}));
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(state[1],[{id:'new'}]);assert.equal(state[3],'');
});
