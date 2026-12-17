import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { shopsById, SITE, esc, jsonLd } from '../api/_seo-data.js';
import { CATEGORIES } from '../api/_categories.js';
import { slugFor } from '../api/_romanize.js';

const shell=readFileSync('dist/index.html','utf8');
mkdirSync('dist/shop',{recursive:true});
const titles=new Set(), descriptions=new Set();
for(const [id,{shop,cat,region,entry,url}] of shopsById){
  const {name,road,m}=shop;
  const {ko,place}=CATEGORIES[cat];
  const area=`${region} ${place}`;
  const regionUrl=`${SITE}/${cat}/${slugFor(region)}/`;
  const menu=m?`등록 메뉴 예시 · ${m.n} ${Number(m.p).toLocaleString('ko-KR')}원. `:'';
  const title=`${name} · ${area} | 샥`;
  const desc=`${area} ${name}의 위치는 ${road}입니다. ${menu}시술 사진과 위치를 확인하고 네이버에서 예약 시간과 최종 가격을 확인하세요.`;
  const uniqueTitle=titles.has(title)?`${name} · ${area} · ${road} | 샥`:title;
  if(titles.has(uniqueTitle)||descriptions.has(desc))throw Error('Duplicate metadata for '+id);
  titles.add(uniqueTitle);descriptions.add(desc);
  const schema={'@context':'https://schema.org','@type':'LocalBusiness','@id':url+'#business',name,url,address:road,areaServed:region};
  const overview=`<h1>${esc(name)}</h1><p>${esc(desc)}</p><a href="${esc(regionUrl)}">${esc(area)} 더 보기</a>`;
  const html=shell
    .replace('<html lang="ko"',()=>`<html lang="ko" data-category="${esc(ko)}" data-region="${esc(entry.linkGu||region)}"`)
    .replace(/<title>[^<]*<\/title>/,()=>`<title>${esc(uniqueTitle)}</title>`)
    .replace(/(<meta (?:property|name)="(?:og:title|twitter:title)" content=")[^"]*/g,(_,prefix)=>prefix+esc(uniqueTitle))
    .replace(/(<meta (?:property|name)="(?:description|og:description|twitter:description)" content=")[^"]*/g,(_,prefix)=>prefix+esc(desc))
    .replace(/(<link rel="canonical" href="|<meta property="og:url" content=")[^"]*/g,(_,prefix)=>prefix+url)
    .replace('</head>',()=>`<script type="application/ld+json">${jsonLd(schema)}</script></head>`)
    .replace(/<div id="root"><\/div>/,()=>`<div id="root"><main style="padding:24px">${overview}</main></div>`)
    .replace(/<h1 style="font-size:18px[^>]*>(.*?)<\/h1>/,'<strong>$1</strong>');
  if(!html.includes(`rel="canonical" href="${url}"`)||!html.includes(overview)||!html.includes('data-region=')||
     !html.includes(`name="description" content="${esc(desc)}"`))throw Error('Unexpected Vite template: '+id);
  writeFileSync(`dist/shop/${id}.html`,html);
}
console.log('Generated shop pages:',titles.size);
