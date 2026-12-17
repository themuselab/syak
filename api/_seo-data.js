import { readFileSync } from 'node:fs';
import { CATEGORIES } from './_categories.js';
import { slugFor } from './_romanize.js';
export const SITE = 'https://www.themuselab.kr';
export const EDITED_AT = '2026-12-14T00:00:00+09:00';
const raw = JSON.parse(readFileSync(new URL('./regions.json', import.meta.url), 'utf8'));
const exclusions = JSON.parse(readFileSync(new URL('./seo-exclusions.json', import.meta.url), 'utf8'));
const suppressed = new Set(JSON.parse(readFileSync(new URL('./catalog-suppressions.json', import.meta.url), 'utf8')).map(String));
// A shop minimum may be for supplies, training or an unrelated service.
const menuPatterns = {
  nail: /네일|손젤|발젤|젤손|젤발|젤아트|이달의아트|패디|페디|젤원컬러|젤기본|젤프렌치|손케어|발케어/,
  hair: /헤어컷|커트|남성컷|여성컷|남자컷|여자컷|앞머리컷|염색|탈색|드라이|다운펌|열펌|셋팅펌|매직펌|볼륨매직|두피클리닉/,
  pmu: /눈썹문신|눈썹반영구|반영구눈썹|자연눈썹|콤보눈썹|입술반영구|반영구입술|아이라인|두피문신|헤어라인반영구/,
};
export function publicShop(cat, shop) {
  const name = String(shop.m?.n || "").replace(/\s+/g, "");
  const price = Number(shop.m?.p);
  const valid = Number.isFinite(price) && price > 0 && menuPatterns[cat]?.test(name)
    && !/교육|수강|체험반|색소|재료|제품|용품|왁싱|속눈썹|예약금|보증금|쿠폰|행사|이벤트|할인|특가|한정|제거|수강료|모델|회원권|리터치|판매|펜슬|\d+(ml|kg|리터)/i.test(name);
  return {
    ...shop, m: valid ? shop.m : null,
    ...(cat === "pmu" ? { min: null, tier: null } : {}),
  };
}
export const categories = Object.fromEntries(Object.entries(raw.categories).filter(([cat]) => CATEGORIES[cat]).map(([cat, value]) => [cat, {
  ...value, data: Object.fromEntries(Object.entries(value.data).map(([region, entry]) => [region, {
    ...entry, shops: entry.shops.filter(shop => !suppressed.has(String(shop.id))
      && !exclusions[cat]?.[region]?.includes(String(shop.id))).map(shop => publicShop(cat, shop)),
  }]).filter(([, entry]) => entry.shops.length >= 5)),
}]));
export const jsonLd = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function observedAt(entry) {
  const date = entry?.generatedAt || raw.generatedAt;
  return date && Number.isFinite(Date.parse(date)) ? new Date(date).toISOString() : null;
}
export function modifiedAt(entry) {
  return new Date(Math.max(Date.parse(EDITED_AT), Date.parse(entry?.updatedAt || raw.updatedAt || '') || 0)).toISOString();
}
export function regionEntries(cat) { return Object.entries(categories[cat]?.data || {}); }
// Share a deterministic list between the HTML build, sitemap and regional links.
export const shopsById=new Map();
const listedAddresses=new Set();
for(const [cat,c] of Object.entries(categories)){
  for(const [region,entry] of Object.entries(c.data)){
    for(const shop of entry.shops){
      const id=String(shop.id);
      if(!/^\d{5,15}$/.test(id)||!shop.name?.trim()||!shop.road?.trim()||
         !/^https:\/\/[^/]+\.pstatic\.net\//.test(shop.ph)||shopsById.has(id))continue;
      const identity=JSON.stringify([shop.name,shop.road]);
      if(listedAddresses.has(identity))continue;
      listedAddresses.add(identity);
      shopsById.set(id,{shop,cat,region,entry,url:`${SITE}/shop/${id}.html`});
    }
  }
}
export function pages() {
  const result = [{url:`${SITE}/`, modified:EDITED_AT}, {url:`${SITE}/about-data.html`, modified:EDITED_AT}];
  for (const cat of Object.keys(categories)) {
    const entries=regionEntries(cat);if(!entries.length)continue;
    result.push({url:`${SITE}/${cat}/`,modified:entries.map(([,e])=>modifiedAt(e)).sort().at(-1)});
    for(const [region,entry] of entries) result.push({url:`${SITE}/${cat}/${slugFor(region)}/`,modified:modifiedAt(entry)});
  }
  for(const {url,entry} of shopsById.values())result.push({url,modified:modifiedAt(entry)});
  return result;
}
