import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shopsById } from '../api/_seo-data.js';
import handler from '../api/seo.js';
import { slugFor } from '../api/_romanize.js';

import ts from 'typescript';
const domain = readFileSync(new URL('../src/contexts/catalog/domain/portfolio.ts', import.meta.url), 'utf8');
const { landingFilters } = await import('data:text/javascript,' + encodeURIComponent(ts.transpileModule(domain, {
  compilerOptions: {module:ts.ModuleKind.ESNext, target:ts.ScriptTarget.ES2022}
}).outputText));
test('shop metadata and explicit filters override saved region without replacing it',()=>{
  const shop={region:'강남구',category:'헤어'};
  assert.deepEqual(landingFilters('',shop,'송파구'),shop);
  assert.deepEqual(landingFilters('?gu=마포구&cat=네일',shop,'송파구'),{region:'마포구',category:'네일'});
  assert.deepEqual(landingFilters('?cat=unknown',{},'송파구'),{region:'송파구',category:''});
});
const regions = JSON.parse(readFileSync(new URL('../api/regions.json', import.meta.url), 'utf8'));
test('every SEO shop card and photo opens its own detail; region CTA stays a region link', () => {
  let checked = 0;
  for (const [cat, data] of Object.entries(regions.categories)) {
    for (const [gu, entry] of Object.entries(data.data)) {
      let html = '';
      const res = { setHeader() {}, end(value) { html = value; } };
      handler({ query: { cat, gu: slugFor(gu) } }, res);
      assert.equal(res.statusCode, 200);
      const links = [...html.matchAll(/<a (?:href="([^"]+)" class="brand"|class="cta" href="([^"]+)")/g)];
      assert.equal(links.length,3);
      for(const link of links){
        const target = new URL((link[1]||link[2]).replaceAll('&amp;', '&'));
        assert.equal(target.pathname,'/');
        assert.equal(target.searchParams.get('gu'),entry.linkGu||gu);
        assert.equal(target.searchParams.get('cat'),{nail:'네일',hair:'헤어',pmu:'반영구'}[cat]);
        assert.equal(target.searchParams.has('shop'),false);
        assert.deepEqual(landingFilters(target.search,{},'이전 지역'),{
          region:entry.linkGu||gu,category:{nail:'네일',hair:'헤어',pmu:'반영구'}[cat]
        });
      }
      const cards = [...html.matchAll(/<li class="card"><a href="([^"]+)"/g)];
      assert.equal(cards.length, entry.shops.length);
      const rows = [...html.matchAll(/<li class="(card|seo-ad)"/g)].map(m => m[1]);
      assert.equal(rows.length, cards.length + Math.floor(cards.length / 8));
      rows.forEach((row, i) => assert.equal(row, (i + 1) % 9 ? 'card' : 'seo-ad'));
      assert.equal(html.includes('/seo-adfit.js'), cards.length >= 8);
      cards.forEach((match, i) => {
        const url = new URL(match[1]);
        const id=String(entry.shops[i].id);
        if(shopsById.has(id)){
          assert.equal(url.href,'https://www.themuselab.kr/shop/'+id+'.html');
        }else{
          assert.equal(url.searchParams.get('shop'),id);
          assert.equal(url.searchParams.get('gu'),entry.linkGu||gu);
        }
        checked++;
      });
      const carousel = html.match(/<ul class="car"[\s\S]*?<\/ul>/)?.[0] || '';
      for (const match of carousel.matchAll(/<a href="([^"]+)"/g)) {
        const url=new URL(match[1]);
        const id=url.pathname.match(/^\/shop\/(\d+)\.html$/)?.[1] || url.searchParams.get('shop');
        assert.ok(entry.shops.some(s=>String(s.id)===id));
      }
      // Inline tracking must survive HTML attribute quoting (regions include Korean names).
      for (const match of html.matchAll(/onclick="([^"]*)"/g)) {
        const code = match[1].replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
        assert.doesNotThrow(() => new Function('window', code));
      }
      assert.ok(html.includes(`from=seo-${cat}-${slugFor(gu)}"`), 'region CTA has no shop ID');
    }
  }
  assert.ok(checked > 100);
});
