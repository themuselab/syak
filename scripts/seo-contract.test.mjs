import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/seo.js';
import rss from '../api/rss.js';
import sitemap from '../api/sitemap.js';
import {publicShop, categories, pages, jsonLd, modifiedAt, observedAt} from '../api/_seo-data.js';
import {slugFor} from '../api/_romanize.js';
const schemas=html=>Array.from(html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),m=>JSON.parse(m[1]));
function render(query, fn=handler) {const result={headers:{},setHeader(k,v){this.headers[k]=v},end(body){this.body=body}};fn({query},result);return result;}
test('only active categories are listed and retired URLs are gone',()=>{
  assert.deepEqual(Object.keys(categories).sort(),['hair','nail','pmu']);
  for(const cat of ['waxing','eyelash','massage','skincare','tanning']){
    for(const query of [{cat},{cat,gu:'goyang'}]){
      const {statusCode,body}=render(query);
      assert.equal(statusCode,410);
      assert.match(body,/noindex/);
      assert.doesNotMatch(body,/1219911866|캐리랩/);
    }
    for(const fn of [sitemap,rss])assert.ok(!render({},fn).body.includes('/'+cat+'/'));
  }
});
test('every listed page has matching canonical, visible FAQ and parseable safe structured data',()=>{
  const urls=new Set();
  for(const [cat,c] of Object.entries(categories))for(const [region,entry] of Object.entries(c.data)) {
    const url=`https://www.themuselab.kr/${cat}/${slugFor(region)}/`;
    assert.ok(!urls.has(url));urls.add(url);
    const {body,statusCode}=render({cat,gu:slugFor(region)});assert.equal(statusCode,200);
    assert.ok(body.includes(`rel="canonical" href="${url}"`));assert.equal([...body.matchAll(/<h1>/g)].length,1);
    assert.ok(!body.includes('오늘 예약 가능'));assert.ok(!body.includes('1차 데이터'));
    const schemas=[...body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
    assert.equal(schemas.find(s=>s['@type']==='ItemList').numberOfItems,entry.shops.length);
    assert.equal(schemas.find(s=>s['@type']==='CollectionPage').dateModified,modifiedAt(entry));
    for(const q of schemas.find(s=>s['@type']==='FAQPage').mainEntity)assert.ok(body.includes(q.acceptedAnswer.text));
    assert.ok(!schemas.some(s=>s['@type']==='OfferCatalog'));
  }
  const xml=render({},sitemap).body;assert.equal([...xml.matchAll(/<loc>/g)].length,pages().length);
  for(const url of urls)assert.ok(xml.includes(`<loc>${url}</loc>`));
});
test('unknown paths are 404; Korean legacy routes preserve a permanent redirect',()=>{
  assert.equal(render({cat:'nail',gu:'not-a-region'}).statusCode,404);
  assert.equal(render({cat:'invalid'}).statusCode,404);
  const redirect=render({cat:'nail',gu:'강남구'});assert.equal(redirect.statusCode,301);assert.equal(redirect.headers.Location,'/nail/gangnam/');
});
test('structured data cannot close script tags; snapshot dates do not follow request time',()=>{
  const input={name:'</script><script>alert(1)</script>'};const safe=jsonLd(input);
  assert.ok(!safe.includes('<'));assert.deepEqual(JSON.parse(safe),input);
  assert.equal(observedAt({generatedAt:'invalid'}),null);
  assert.equal(modifiedAt({updatedAt:'2026-01-01'}),'2026-12-13T15:00:00.000Z');
});

test('homepage and category hubs identify the site and expose accurate regional links',()=>{
  const home=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const site='https://www.themuselab.kr/';
  assert.ok(home.includes('rel="canonical" href="'+site+'"'));
  assert.equal(schemas(home)[0]['@graph'].find(x=>x['@type']==='WebSite').url,site);
  for(const [cat,c] of Object.entries(categories)){
    const {body,statusCode}=render({cat});
    assert.equal(statusCode,200);
    assert.ok(home.includes('href="/'+cat+'/"'));
    const data=schemas(body);
    const page=data.find(x=>x['@type']==='CollectionPage');
    assert.equal(page.url,site+cat+'/');
    assert.equal(page.mainEntity.numberOfItems,Object.keys(c.data).length);
    const urls=page.mainEntity.itemListElement.map(x=>x.url);
    for(const region of Object.keys(c.data)){
      const path='/'+cat+'/'+slugFor(region)+'/';
      assert.ok(urls.includes(site.slice(0,-1)+path));
      assert.ok(body.includes('href="'+path+'"'));
    }
    for(const q of data.find(x=>x['@type']==='FAQPage').mainEntity){
      assert.ok(body.includes(q.name));
      assert.ok(body.includes(q.acceptedAnswer.text));
    }
  }
});

test('service examples exclude unrelated products, training and dated offers',()=>{
  const sample=n=>({min:5000,tier:'1만원대',m:{n,p:5000}});
  for(const name of ['왁싱 여자 턱','반영구 색소','눈썹문신 교육','자연눈썹 행사','오일 5L']){
    assert.equal(publicShop('pmu',sample(name)).m,null);
  }
  assert.equal(publicShop('pmu',sample('반영구 눈썹')).m.n,'반영구 눈썹');
  for(const region of Object.keys(categories.pmu.data)){
    const {body}=render({cat:'pmu',gu:slugFor(region)});
    assert.doesNotMatch(body,/priceRange|샵별 최저가 중앙값|왁싱 여자 턱|프로즈비 소프트/);
    assert.match(body,/리터치/);
  }
  const feed=render({},rss).body;
  for(const item of feed.split('<item>').filter(x=>x.includes('/pmu/')))assert.doesNotMatch(item,/최저 [0-9]/);
});

test('public site identity is consistent across discovery channels',async()=>{
  const {SITE_DEFINITION}=await import('../api/_site.js');
  for(const path of ['index.html','public/about-data.html','public/llms.txt']){
    const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');
    assert.equal(source.split(SITE_DEFINITION).length-1,path==='index.html'?5:1);
  }
  assert.ok(render({},rss).body.includes(SITE_DEFINITION));
  for(const cat of ['hair','nail','pmu']){
    for(const query of [{cat},{cat,gu:'gangnam'}]){
      const {body}=render(query);
      assert.ok(body.includes(SITE_DEFINITION));
      assert.ok(schemas(body).some(x=>x.isPartOf?.description===SITE_DEFINITION));
      if(cat==='hair')assert.match(body,/<title>[^<]*미용실/);
    }
  }
});

test('origin robots delegates training policy to Cloudflare and allows search and retrieval',()=>{
  const robots=readFileSync(new URL('../public/robots.txt', import.meta.url),'utf8');
  const agents=Array.from(robots.matchAll(/^User-agent: (.+)$/gm),m=>m[1].trim().toLowerCase());
  for(const name of ['gptbot','claudebot','claude-web','google-extended','applebot-extended','bytespider','*']){
    assert.ok(!agents.includes(name),name);
  }
  for(const name of ['googlebot','yeti','oai-searchbot','chatgpt-user','claude-searchbot','claude-user']){
    assert.ok(agents.includes(name),name);
  }
  assert.equal(robots.match(/^Allow: \/$/gm)?.length,1);
  assert.doesNotMatch(robots,/^Disallow:/im);
  assert.ok(robots.includes('Sitemap: https://www.themuselab.kr/sitemap.xml'));
});

test('ad inquiry appears once outside the main content and never in metadata',()=>{
  for(const cat of Object.keys(categories))for(const query of [{cat},{cat,gu:'gangnam'}]){
    const {body,statusCode}=render(query);
    assert.equal(statusCode,200);
    const blocks=[...body.matchAll(/<aside class="inquiry"[\s\S]*?<\/aside>/g)].map(m=>m[0]);
    assert.equal(blocks.length,1);
    const [block]=blocks;
    assert.ok(body.indexOf(block)>body.indexOf('</main>')&&body.indexOf(block)<body.indexOf('<footer>'));
    assert.match(block,/data-nosnippet/);
    assert.ok(block.includes('이 자리에 광고를 원하시나요?'));
    const mail=new URL(block.match(/href="([^"]+)"/)[1]);
    assert.equal(mail.protocol+mail.pathname,'mailto:contact@themuselab.kr');
    assert.equal(mail.searchParams.get('subject'),'[샥] 광고 문의');
    assert.doesNotMatch(body.slice(0,body.indexOf('</head>')),/광고/);
    assert.doesNotMatch(JSON.stringify(schemas(body)),/광고/);
    const code=block.match(/onclick="([^"]*)"/)[1].replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&');
    const calls=[];
    new Function('window',code)({syakTrack:(...args)=>calls.push(args)});
    assert.equal(calls[0][1],'seo_ad_inquiry_click');
    assert.equal(calls[0][2].category,cat);
    assert.equal(calls[0][2].placement,query.gu?'region':'hub');
  }
});
