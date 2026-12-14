import { readFileSync } from 'node:fs';
import { CATEGORIES } from './_categories.js';
import { slugFor } from './_romanize.js';
export const SITE = 'https://www.themuselab.kr';
export const EDITED_AT = '2026-12-14T00:00:00+09:00';
const raw = JSON.parse(readFileSync(new URL('./regions.json', import.meta.url), 'utf8'));
const exclusions = JSON.parse(readFileSync(new URL('./seo-exclusions.json', import.meta.url), 'utf8'));
const suppressed = new Set(JSON.parse(readFileSync(new URL('./catalog-suppressions.json', import.meta.url), 'utf8')).map(String));
export const categories = Object.fromEntries(Object.entries(raw.categories).filter(([cat]) => CATEGORIES[cat]).map(([cat, value]) => [cat, {
  ...value, data: Object.fromEntries(Object.entries(value.data).map(([region, entry]) => [region, {
    ...entry, shops: entry.shops.filter(shop => !suppressed.has(String(shop.id))
      && !exclusions[cat]?.[region]?.includes(String(shop.id))),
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
export function pages() {
  const result = [{url:`${SITE}/`, modified:EDITED_AT}, {url:`${SITE}/about-data.html`, modified:EDITED_AT}];
  for (const cat of Object.keys(categories)) {
    const entries=regionEntries(cat);if(!entries.length)continue;
    result.push({url:`${SITE}/${cat}/`,modified:entries.map(([,e])=>modifiedAt(e)).sort().at(-1)});
    for(const [region,entry] of entries) result.push({url:`${SITE}/${cat}/${slugFor(region)}/`,modified:modifiedAt(entry)});
  }
  return result;
}
