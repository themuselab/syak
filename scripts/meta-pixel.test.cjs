const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const ts = require('typescript'); const Module = require('node:module');
function load(relative, modules = {}) {
  const file = path.resolve(__dirname, relative); const m = new Module(file); const original = m.require.bind(m);
  m.require = name => modules[name] ?? original(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  return m.exports;
}
function page(href) {
  const scripts = []; const store = new Map(); const location = new URL(href);
  global.window = { location, history: { state: null, replaceState: (_s, _t, url) => { location.href = String(url); } } };
  global.location = location; global.history = window.history;
  global.document = { createElement: () => ({}), head: { appendChild: s => scripts.push(s) } };
  global.sessionStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  return scripts;
}
const calls = () => (window.fbq?.queue ?? []).map(c => [...c]);
test('requested conversions reach Meta once, without unrelated events or personal data', () => {
  const scripts = page('https://www.themuselab.kr/');
  const pixel = load('../src/shared/platform/meta-pixel.ts').createMetaPixel('123', () => false);
  pixel.start(); pixel.start();
  pixel.onEvent('shop_view', { shop_id: '7', shop_category: '네일', phone: '010' });
  pixel.onEvent('gallery_view', { photo_id: 'p1', shop_id: '7', shop_category: '네일' });
  pixel.onEvent('gallery_view', { shop_id: '7' });
  pixel.onEvent('app_open_click', { store: 'ios', placement: 'top_banner' });
  pixel.onEvent('app_open_click', { store: 'web', placement: 'top_banner' });
  pixel.onEvent('app_install_click', { store: 'ios', placement: 'footer' });
  pixel.onEvent('sign_up', { method: 'kakao' }); pixel.onEvent('login', { method: 'naver' });
  pixel.onEvent('ui_interaction', { action: 'x' });
  assert.equal(scripts.length, 1);
  assert.deepEqual(calls(), [['init', '123'], ['track', 'PageView'],
    ['track', 'ViewContent', { content_type: 'shop', content_ids: ['7'], content_category: '네일' }],
    ['track', 'ViewContent', { content_type: 'design', content_ids: ['p1'], content_category: '네일' }],
    ['trackCustom', 'AppStoreClick', { store: 'ios', placement: 'top_banner' }],
    ['trackCustom', 'AppStoreClick', { store: 'ios', placement: 'footer' }],
    ['track', 'CompleteRegistration', { registration_method: 'kakao' }], ['trackCustom', 'Login', { login_method: 'naver' }]]);
});
test('pixel stays off for previews, missing id and skipped visitors', () => {
  for (const [href, id, skip] of [['https://x.vercel.app/', '123', false], ['https://www.themuselab.kr/', '', false], ['https://app.themuselab.kr/', '123', true]]) {
    const scripts = page(href); const pixel = load('../src/shared/platform/meta-pixel.ts').createMetaPixel(id, () => skip);
    pixel.start(); pixel.onEvent('login', { method: 'kakao' });
    assert.equal(scripts.length, 0); assert.equal(window.fbq, undefined);
  }
});
test('returning from social login counts a new member as sign_up and an existing one as login', () => {
  for (const [query, expected] of [['?tab=my&signup=1', 'sign_up'], ['?tab=my', 'login']]) {
    page('https://www.themuselab.kr/' + query); const sent = [];
    const login = load('../src/shared/auth/loginTracking.ts', { '../platform/portfolio-tracking': { trackPortfolio: name => sent.push(name) } });
    login.completeLogin(true); // no login was started here
    login.beginLogin('kakao'); login.completeLogin(true); login.completeLogin(true);
    assert.deepEqual(sent, ['login_start', expected]); assert.equal(location.search, '?tab=my');
  }
});
