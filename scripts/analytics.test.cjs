const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

test('CTA experiment includes guests with stable device allocation through login and safe fallback', async () => {
  global.window = { location: { pathname: '/' } };
  const calls = [];
  const client = { onInitialized: async () => {}, track() {},
    isFeatureOn: (key, user) => { calls.push([key, user]); return true; },
    variationDetail: (key, user) => { calls.push([key, user]); return { variation: 'B', reason: 'TRAFFIC_ALLOCATED' }; },
    remoteConfig: () => ({ get: () => '네이버에서 확인하기' }) };
  const { createAnalyticsDelivery } = load('../src/shared/platform/analytics-delivery.ts', { createInstance: () => client });
  const delivery = createAnalyticsDelivery({ sdkKey: 'test', deviceId: 'same-device' });
  const signal = new AbortController().signal;
  assert.equal((await delivery.decideNaverCta(signal)).variation, 'B');
  delivery.setIdentity('member'); await delivery.decideNaverCta(signal);
  assert.deepEqual(calls.map(c => c[1].deviceId), Array(4).fill('same-device'));
  assert.deepEqual(calls.map(c => c[0]), [4, 5, 4, 5]);
  client.isFeatureOn = () => false;
  assert.equal(await delivery.decideNaverCta(signal), undefined);
  client.isFeatureOn = () => true;
  client.variationDetail = () => ({ variation: 'A', reason: 'EXPERIMENT_DRAFT' });
  assert.equal(await delivery.decideNaverCta(signal), undefined);
});

test('cancelled CTA lookup never evaluates or exposes the experiment after initialization', async () => {
  global.window = { location: { pathname: '/' } }; let release; let allocations = 0;
  const client = { onInitialized: () => new Promise(r => release = r), isFeatureOn: () => { allocations++; return true; } };
  const { createAnalyticsDelivery } = load('../src/shared/platform/analytics-delivery.ts', { createInstance: () => client });
  const delivery = createAnalyticsDelivery({ sdkKey: 'test', deviceId: 'device' });
  delivery.setIdentity('member');
  const abort = new AbortController(); const decision = delivery.decideNaverCta(abort.signal);
  await new Promise(r => setImmediate(r)); abort.abort(); release();
  assert.equal(await decision, undefined); assert.equal(allocations, 0);
});

function load(relative, sdk, modules = {}) {
  const filename = path.resolve(__dirname, relative);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = new Module(filename);
  module.paths = module.constructor._nodeModulePaths(path.dirname(filename));
  const original = module.require.bind(module);
  module.require = name => name === '@hackler/javascript-sdk' ? sdk : modules[name] ?? original(name);
  module._compile(code, filename);
  return module.exports;
}
function browser() {
  const ga = [], scripts = [];
  global.window = { location: { pathname: '/home', search: '?private=hidden' }, gtag: (...args) => ga.push(args) };
  global.document = { querySelector: () => scripts[0], createElement: () => ({ dataset: {} }), head: { appendChild: e => scripts.push(e) } };
  return { ga, scripts };
}
test('partner/general and booking method survive payload mapping without guessing unknown status', () => {
  const { eventPayload } = load('../src/contexts/analytics/infrastructure/event-payload.ts');
  assert.deepEqual(eventPayload({ event: 'reserve_click', shopId: 's', isPartner: false, route: 'naver' }),
    { shop_id: 's', route: 'naver', reservation_method: 'naver', shop_type: 'general', is_partner: 0 });
  assert.equal(eventPayload({ event: 'reserve_click', isPartner: true }).shop_type, 'partner');
  assert.equal(eventPayload({ event: 'shop_view' }).shop_type, undefined);
});
test('one GA event, clean GTM payload, and identity captured before asynchronous Hackle initialization', async () => {
  const { ga } = browser(); const calls = []; let release;
  const client = { onInitialized: () => new Promise(r => release = r), track: (...a) => calls.push(a) };
  const { createAnalyticsDelivery } = load('../src/shared/platform/analytics-delivery.ts', { createInstance: () => client });
  const delivery = createAnalyticsDelivery({ sdkKey: 'test', deviceId: 'device' });
  delivery.setIdentity('user-a');
  delivery.send('reserve_click', { shop_type: 'partner', reservation_method: 'naver', search_term: 'private', email: 'private' });
  delivery.setIdentity(null);
  delivery.send('shop_view', { shop_type: 'general' });
  await new Promise(r => setImmediate(r)); release(); await new Promise(r => setImmediate(r));
  assert.equal(ga.length, 2); assert.equal(calls.length, 2);
  assert.equal(calls[0][1].userId, 'user-a'); assert.equal(calls[1][1].userId, undefined);
  assert.equal(calls[0][1].deviceId, 'device');
  assert.equal(ga[0][2].search_term, undefined); assert.equal(ga[0][2].email, undefined);
  assert.equal(ga[0][2].page_path, '/home');
  assert.notEqual(ga[0][2].event_id, ga[1][2].event_id);
  assert.equal(window.dataLayer.filter(e => e.event === 'syak_event').length, 2);
});
test('GTM transport loads one container and never sends a duplicate direct GA event', () => {
  const { ga, scripts } = browser();
  const { createAnalyticsDelivery } = load('../src/shared/platform/analytics-delivery.ts');
  const delivery = createAnalyticsDelivery({ gtmId: 'GTM-TEST123', transport: 'gtm' });
  delivery.send('reserve_click', { shop_type: 'partner' }); delivery.send('shop_view', {});
  assert.equal(ga.length, 0); assert.equal(scripts.length, 1);
  assert.ok(window.dataLayer.some(e => e.event === 'syak_event' && e.analytics_transport === 'gtm'));
});
test('Hackle unavailable does not break GA and server rendering sends nothing', async () => {
  const { ga } = browser();
  const { createAnalyticsDelivery } = load('../src/shared/platform/analytics-delivery.ts', { createInstance: () => { throw Error('offline'); } });
  const delivery = createAnalyticsDelivery({ sdkKey: 'test' });
  assert.doesNotThrow(() => delivery.send('reserve_click', {}));
  await new Promise(r => setImmediate(r)); assert.equal(ga.length, 1);
  delete global.window; assert.doesNotThrow(() => delivery.send('shop_view', {}));
});

test('generic interaction coverage avoids text and values; scrolling deduplicates per route', () => {
  browser(); const listeners = {}; const events = [];
  class Element {
    constructor() { this.tagName = 'BUTTON'; this.innerText = 'private customer text'; this.scrollHeight = 1000; this.clientHeight = 100; this.scrollTop = 850; }
    closest() { return this; }
    getAttribute() { return null; }
  }
  global.Element = Element;
  const control = new Element();
  document.querySelectorAll = () => [control];
  document.addEventListener = (name, fn) => { listeners[name] = fn; };
  document.removeEventListener = name => { delete listeners[name]; };
  window.addEventListener = () => {}; window.removeEventListener = () => {};
  const { installInteractionTracking } = load('../src/shared/platform/analytics-delivery.ts');
  const stop = installInteractionTracking((...args) => events.push(args));
  listeners.click({ target: control, isTrusted: false }); assert.equal(events.length, 0);
  listeners.click({ target: control, isTrusted: true });
  assert.equal(events[0][0], 'ui_interaction'); assert.equal(JSON.stringify(events).includes('private'), false);
  listeners.scroll({ target: control }); assert.equal(events.length, 5);
  listeners.scroll({ target: control }); assert.equal(events.length, 5);
  window.location.pathname = '/my'; listeners.scroll({ target: control }); assert.equal(events.length, 9);
  stop(); assert.equal(listeners.click, undefined); delete global.Element;
});

test('SEO hub and geographic HTML have executable analytics bootstrap and queue the landing once', async () => {
  const apiPath = path.resolve(__dirname, '../api/seo.js');
  const { default: handler } = await import(pathToFileURL(apiPath).href);
  const { slugFor } = await import(pathToFileURL(path.resolve(__dirname, '../api/_romanize.js')).href);
  const regions = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../api/regions.json'), 'utf8'));
  const cat = Object.keys(regions.categories)[0];
  const gu = Object.keys(regions.categories[cat].data)[0];
  for (const query of [{ cat }, { cat, gu: slugFor(gu) }]) {
    let html;
    const res = { statusCode: 0, setHeader() {}, end(value) { html = value; } };
    handler({ query }, res); assert.equal(res.statusCode, 200);
    assert.ok(html.includes('/assets/analytics.js'));
    const bootstrap = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
      .map(m => m[1]).find(code => code.includes('window.syakQueue'));
    const context = {}; context.window = context;
    new vm.Script(bootstrap).runInNewContext(context);
    assert.equal(context.syakQueue.length, 1);
    assert.equal(context.syakQueue[0][0], 'seo_landing');
  }
});

test('indexers skip tracking and experiment initialization, regular browsers remain eligible',async()=>{
  const {createAnalyticsDelivery,isIndexingAgent}=load('../src/shared/platform/analytics-delivery.ts');
  for(const token of ['meta-webindexer/1.1','Googlebot/2.1','Yeti/1.1','OAI-SearchBot/1.0','ClaudeBot/1.0']){
    assert.equal(isIndexingAgent(`Mozilla/5.0 (compatible; ${token}; +https://example.org)`),true);
  }
  for(const ua of ['Mozilla/5.0 Chrome/159.0 Safari/537.36','Mozilla/5.0 (iPhone) NAVER(inapp)','Mozilla/5.0 Mobile FBAN/Messenger','']) assert.equal(isIndexingAgent(ua),false);
  const saved=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  const original=global.window;
  try {
    Object.defineProperty(globalThis,'navigator',{value:{userAgent:'meta-webindexer/1.1'},configurable:true});
    global.window={location:{pathname:'/shop/1.html'}};
    let sent=0;
    const delivery=createAnalyticsDelivery({deviceId:'d',sdkKey:'test',onEvent:()=>sent++});
    delivery.send('shop_view',{});
    assert.equal(sent,0);
    assert.equal(global.window.dataLayer,undefined);
    assert.equal(await delivery.decideNaverCta(new AbortController().signal),undefined);
  } finally {
    if(saved)Object.defineProperty(globalThis,'navigator',saved);else delete globalThis.navigator;
    global.window=original;
  }
});

test('automated visits send nothing; phones, Mac, Windows and ChromeOS still do', () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const { createAnalyticsDelivery } = load('../src/shared/platform/analytics-delivery.ts');
  const sent = navigator => {
    Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true });
    browser(); let count = 0;
    createAnalyticsDelivery({ deviceId: 'd', onEvent: () => count++ }).send('gallery_view', {});
    return count;
  };
  const chrome = os => ({ userAgent: `Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36`, webdriver: false });
  try {
    for (const os of ['X11; Linux x86_64', 'X11; Ubuntu; Linux x86_64']) assert.equal(sent(chrome(os)), 0, os);
    assert.equal(sent({ ...chrome('Macintosh; Intel Mac OS X 10_15_7'), webdriver: true }), 0);
    assert.equal(sent({ userAgent: 'HeadlessChrome/140.0' }), 0);
    assert.equal(sent({ userAgent: 'Googlebot/2.1' }), 0);
    for (const os of ['Linux; Android 10; K', 'Linux; Android 15; SM-S928N; wv', 'iPhone; CPU iPhone OS 18_0 like Mac OS X', 'Macintosh; Intel Mac OS X 10_15_7', 'Windows NT 10.0; Win64; x64', 'X11; CrOS x86_64 14541.0.0']) assert.equal(sent(chrome(os)), 1, os);
    assert.equal(sent({}), 1); // native runtimes have no userAgent
  } finally {
    if (saved) Object.defineProperty(globalThis, 'navigator', saved); else delete globalThis.navigator;
  }
});

function loadRegion() {
  const districts = load('../src/shared/domain/category.ts');
  return load('../src/contexts/catalog/ui/v2/portfolioRegion.ts', undefined, { '../../../../shared/domain/category': districts });
}
test('region experiment allocates by device only when ready, visible and not automated', async () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const agent = value => Object.defineProperty(globalThis, 'navigator', { value, configurable: true });
  try {
    const person = { userAgent: 'Mozilla/5.0 (iPhone) NAVER(inapp)', webdriver: false };
    agent(person); browser(); document.visibilityState = 'visible';
    const calls = []; let result = { variation: 'B', reason: 'TRAFFIC_ALLOCATED' };
    const client = { onInitialized: async () => {}, track() {}, variationDetail: (key, user) => { calls.push([key, user]); return result; } };
    const { createAnalyticsDelivery } = load('../src/shared/platform/analytics-delivery.ts', { createInstance: () => client });
    const delivery = createAnalyticsDelivery({ sdkKey: 'test', deviceId: 'device' });
    const decide = (ready = () => true, key = 7) => delivery.decideRegionOnboarding(key, ready);
    assert.equal(await decide(), 'B');
    delivery.setIdentity('member'); result = { variation: 'A', reason: 'OVERRIDDEN' };
    assert.equal(await decide(), 'A');
    assert.deepEqual(calls.map(([key, user]) => [key, user.deviceId]), [[7, 'device'], [7, 'device']]);
    result = { variation: 'A', reason: 'EXPERIMENT_DRAFT' };
    assert.equal(await decide(), undefined);
    calls.length = 0;
    let checks = 0;
    assert.equal(await decide(() => checks++ === 0), undefined); // timed out while the SDK was loading
    assert.equal(await decide(undefined, NaN), undefined);
    document.visibilityState = 'hidden'; assert.equal(await decide(), undefined);
    document.visibilityState = 'visible';
    for (const visitor of [{ ...person, webdriver: true }, { userAgent: 'Googlebot/2.1' }, { userAgent: 'HeadlessChrome/140.0' }]) {
      agent(visitor); assert.equal(await decide(), undefined);
    }
    assert.equal(calls.length, 0);
    agent(person); client.variationDetail = () => { throw Error('offline'); };
    assert.equal(await decide(), undefined);
  } finally {
    if (saved) Object.defineProperty(globalThis, 'navigator', saved); else delete globalThis.navigator;
  }
});
test('region sheet covers every district once with unambiguous labels; saved values keep working', () => {
  const region = loadRegion(); const districts = load('../src/shared/domain/category.ts');
  const all = Object.entries(districts).filter(([name]) => /_(GU|SI)$/.test(name)).flatMap(([, items]) => items);
  const listed = region.groups.flatMap(([, items]) => items);
  assert.deepEqual([...listed].sort(), [...all].sort());
  for (const [sido, items] of region.groups) {
    const labels = items.map(item => region.shortName(sido, item));
    assert.equal(new Set(labels).size, labels.length);
  }
  assert.equal(region.shortName('서울', '강남구'), '강남');
  assert.equal(region.shortName('서울', '중구'), '중구');
  assert.equal(region.shortName('부산', '부산 해운대구'), '해운대');
  assert.equal(region.shortName('경기', '광주시'), '광주시');
  assert.equal(region.sidoOf('광주시'), '경기'); assert.equal(region.sidoOf('광주 북구'), '광주');
  let stored = null;
  global.localStorage = { getItem: () => stored, setItem: (_, value) => { stored = value; } };
  assert.equal(region.readPortfolioRegion(), null);
  for (const value of ['', '강남구', '부산 중구', '제주시', '서울', '충북']) {
    region.savePortfolioRegion(value); assert.equal(region.readPortfolioRegion(), value);
  }
  stored = '없는 지역'; assert.equal(region.readPortfolioRegion(), null);
  delete global.localStorage;
});
test('region experiment excludes regional, photo and shop entries', () => {
  const { isRegionExperimentEntry: eligible } = load('../src/contexts/catalog/ui/v2/useRegionOnboarding.ts', undefined, { './portfolioRegion': {} });
  const home = 'https://www.themuselab.kr/';
  assert.equal(eligible(home, home + '?utm_source=x'), true);
  for (const path of ['?gu=강남구', '?cat=네일', '?photo=1', '?shop=1', 'shop/1.html', 'shop/1'])
    assert.equal(eligible(home + path, home), false);
});
