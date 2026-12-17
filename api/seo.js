// 카테고리×지역 SEO/GEO 랜딩 — 단일 서버리스 함수 (nail/hair/pmu).
// 요청(/{cat}/{slug})마다 regions.json의 해당 카테고리·지역 데이터로 완성 HTML 렌더.
//  - URL 영문 슬러그(/nail/gangnam/), canonical=영문. 기존 한글 URL은 301→영문.
//  - 자동 리다이렉트 없음(콘텐츠 우선). CTA로 앱 진입(유입 퍼널).
//  - GA4(gtag) + seo_landing/seo_cta_click 이벤트. AI 답변엔진(GEO) 인용 구조.
// 데이터: api/regions.json (scraper/seo_generate.py 가 RDS에서 생성).
import { categories as CATS, shopsById, SITE, jsonLd, observedAt, modifiedAt } from "./_seo-data.js";
import { slugFor } from "./_romanize.js";
import { CATEGORIES } from "./_categories.js";

const GA_ID = "G-Q0WLLSMTXM";
// 앱 유입: iOS 앱스토어(출시됨). 안드로이드는 Play 비공개 테스트 중이라 공개 링크 없음 → 버튼 숨김.
const IOS_APP_ID = "6807780736";
// App Store Connect의 provider token(pt)을 넣으면 ct(캠페인)가 앱 분석의 "캠페인"별 설치로 잡힌다. 비우면 일반 링크.
const APPSTORE_PT = "";

// 전 카테고리에 등장하는 gu → 영문 슬러그 (역방향 조회용)
const SLUG_TO_GU = {};
for (const c of Object.values(CATS)) {
  for (const gu of Object.keys(c.data || {})) SLUG_TO_GU[slugFor(gu)] = gu;
}
const slugOf = (gu) => slugFor(gu);

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ESC[c]);
const won = (p) => (Number.isFinite(Number(p)) && Number(p) > 0 ? `${Number(p).toLocaleString("ko-KR")}원` : null);
// 앱(지역 필터) 딥링크. 같은 도메인이라 utm 미부착(GA4 세션 왜곡 방지) →
// 퍼널은 이벤트 seo_landing/seo_cta_click + landing_page 차원으로.
function deepLink(linkGu, cat, gu, shopId) {
  const detail=shopsById.get(String(shopId));
  if(detail)return detail.url;
  const q = new URLSearchParams({ gu: linkGu, cat: CATEGORIES[cat].ko, from: `seo-${cat}-${slugOf(gu)}` });
  if (shopId != null && /^\d{5,}$/.test(String(shopId))) q.set("shop", String(shopId));
  return `${SITE}/?${q}`;
}
function cta(linkGu, cat, gu, placement, cls, label) {
  const href = deepLink(linkGu, cat, gu);
  const on = `window.syakTrack('event','seo_cta_click',{category:'${cat}',region:${jsonLd(gu)},region_slug:${jsonLd(slugOf(gu))},placement:'${placement}'})`;
  return `<a class="${cls}" href="${href}" onclick="${esc(on)}">${label}</a>`;
}

function appStoreUrl(campaign) {
  const base = `https://apps.apple.com/kr/app/id${IOS_APP_ID}`;
  return APPSTORE_PT ? `${base}?pt=${APPSTORE_PT}&ct=${encodeURIComponent(campaign)}&mt=8` : base;
}

// 앱 설치 유도 — 클릭은 GA4 app_install_click(store·placement·category·region)로 잡아 디코 리포트에 집계.
// 안드로이드 기기에선 숨김(공개 스토어 링크 없음). iOS 사파리는 상단 스마트 앱 배너도 함께 뜬다.
function appBlock(cat, region, slug, placement) {
  const on = `window.syakTrack('event','app_install_click',{store:'ios',category:'${cat}',region:${jsonLd(region)},region_slug:${jsonLd(slug)},placement:'${placement}'})`;
  return `<div class="app" data-app>` +
    `<div class="app-t"><b>마음에 드는 디자인을 샥 앱에서</b><span>iPhone 앱에서 사진과 샵을 둘러보세요</span></div>` +
    `<a class="app-b" href="${appStoreUrl(`seo-${cat}-${slug}`)}" target="_blank" rel="noopener" onclick="${esc(on)}">` +
    `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.5-1-2.5-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"/></svg>` +
    `App Store에서 받기</a></div>`;
}
// 안드로이드면 앱 블록 숨김(스크립트 꺼져 있으면 그냥 보임 — 무해)
const APP_HIDE_ANDROID = `<script>if(/Android/i.test(navigator.userAgent))document.querySelectorAll('[data-app]').forEach(function(e){e.style.display='none'})</script>`;
const APP_BANNER_META = `<meta name="apple-itunes-app" content="app-id=${IOS_APP_ID}">`;
const APP_CSS = `.app{display:flex;align-items:center;gap:12px;justify-content:space-between;background:#1f1f23;color:#fff;border-radius:14px;padding:14px 16px;margin:18px 0}` +
  `.app-t{display:flex;flex-direction:column;gap:2px;min-width:0}.app-t b{font-size:15px}.app-t span{font-size:12px;color:#c9c9cf}` +
  `.app-b{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;background:#fff;color:#111;font-weight:800;font-size:13px;padding:9px 12px;border-radius:10px;text-decoration:none}`;

function render(cat, gu, entry, catData, nowIso, freshLabel) {
  const info = CATEGORIES[cat];
  const label = info.ko;      // 네일/헤어/…
  const place = info.place;   // 네일샵/헤어샵/…
  const shops = entry.shops || [];
  const lg = entry.linkGu || gu;
  const sl = slugOf(gu);
  const n = shops.length;
  const prices = shops.map((s) => Number(s.min)).filter(p => Number.isFinite(p) && p > 0).sort((a, b) => a - b);
  const low = prices.length ? won(prices[0]) : "—";
  const mid = prices.length ? won((prices[Math.floor((prices.length - 1) / 2)] + prices[Math.floor(prices.length / 2)]) / 2) : "—";

  // 가격대 분포(실 데이터) — 유니크 콘텐츠
  const BANDS = ["1만원대", "2만원대", "3만원대", "4만원이상"];
  const bandCount = {};
  for (const s of shops) if (s.tier) bandCount[s.tier] = (bandCount[s.tier] || 0) + 1;
  const bandHtml = BANDS.filter((b) => bandCount[b]).map((b) => {
    const c = bandCount[b], pct = Math.round((c / n) * 100);
    return `<div class="bar"><span class="bl">${b}</span><span class="bt"><i style="width:${pct}%"></i></span><span class="bn">${c}곳</span></div>`;
  }).join("");

  const examples = shops.filter(shop => shop.m).slice(0, 4);
  const popHtml = examples.length
    ? `<h2>${esc(gu)} ${esc(place)} 매장별 시술 가격 예시</h2>` +
      `<ul class="menus">${examples.map(({name, m}) => `<li><span>${esc(name)} · ${esc(m.n)}</span><b>${esc(won(m.p))}</b></li>`).join("")}</ul>`
    : "";
  const pmu = cat === "pmu";
  const topic = pmu ? "사진·위치와 예약 안내" : "사진·가격 비교";
  // Snapshot facts only: no live booking guarantee in search snippets.
  const title = `${gu} ${place} ${topic} | 샥`;
  const desc = pmu
    ? `${gu} 반영구 매장 ${n}곳의 사진과 주소를 비교하세요. 원하는 부위의 시술 비용과 리터치 포함 여부는 매장별 예약 메뉴에서 확인하세요.`
    : `${gu} ${place} ${n}곳의 사진·주소·등록가격을 비교하세요. ${low !== "—" ? `가격 등록 ${prices.length}곳의 매장별 최저가 중앙값은 ${mid}입니다. ` : ""}최종 금액과 시간은 네이버 예약에서 확인하세요.`;
  const url = `${SITE}/${cat}/${sl}/`;

  // 사진 캐러셀 — 실제 매장 사진(앞쪽 최대 8곳). 이미지 alt에 "지역 업종 상호"를 넣어 이미지 검색·
  // 네이버 대표 이미지 선정에 쓰이게 한다. CSS scroll-snap만 사용(스크립트 없음), 첫 2장 외 lazy.
  const withPhoto = shops.filter((s) => s.ph);
  const ogImage = withPhoto.length ? withPhoto[0].ph : `${SITE}/og-syak-v2.png`;
  const carousel = withPhoto.length >= 3
    ? `<h2>${esc(gu)} ${esc(place)} 사진으로 둘러보기</h2>` +
      `<ul class="car" aria-label="${esc(gu)} ${esc(place)} 매장 사진">` +
      withPhoto.map((s, i) =>
        `<li><a href="${deepLink(lg, cat, gu, s.id)}" ${shopsById.has(String(s.id))?'':'rel="nofollow"'} ` +
          `onclick="${esc(`window.syakTrack('event','seo_cta_click',{category:'${cat}',region:${jsonLd(gu)},placement:'carousel'})`)}">` +
          `<img src="${esc(s.ph)}" alt="${esc(`${gu} ${place} ${s.name}`)}" width="150" height="150"` +
          `${i === 0 ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='/fallback.png'">` +
          `<span class="cn">${esc(s.name)}</span>` +
          `<span class="cm">${esc(won(s.min) ? `${won(s.min)}~` : s.tier || "")}</span>` +
        `</a></li>`).join("") +
      `</ul>`
    : "";

  const cards = [];
  const itemsLd = [];
  shops.forEach((s, i) => {
    const badges = [];

    if (s.ev) badges.push('<span class="b pink">수집된 이벤트 정보</span>');
    if (s.fv) badges.push('<span class="b pink">첫방문 조건 확인</span>');
    const price = won(s.min) ? `샵 기준 ${won(s.min)}부터` : "가격 확인 필요";
    const rv = s.rv ? ` · 리뷰 ${Number(s.rv).toLocaleString("en-US")}` : "";
    const menuLine = s.m ? `<div class="mn">${esc(s.m.n)} ${esc(won(s.m.p))}~</div>` : "";
    const roadLine = s.road ? `<div class="rd">📍 ${esc(s.road)}</div>` : "";
    cards.push(
      `<li class="card"><a href="${deepLink(lg, cat, gu, s.id)}" ${shopsById.has(String(s.id))?'':'rel="nofollow"'} ` +
        `onclick="${esc(`window.syakTrack('event','seo_cta_click',{category:'${cat}',region:${jsonLd(gu)},placement:'card'})`)}">` +
        `<div class="nm">${esc(s.name)}</div>` +
        `<div class="meta">${s.tier ? esc(s.tier) + " · " : ""}${pmu && s.m ? "시술 메뉴" : esc(price)}${rv}</div>` +
        menuLine + roadLine +
        `<div class="badges">${badges.join("")}</div></a></li>`
    );
    if ((i + 1) % 8 === 0) {
      cards.push(`<li class="seo-ad" data-nosnippet><aside aria-label="광고"><span>광고</span><div></div></aside></li>`);
    }
    itemsLd.push({
      "@type": "ListItem", position: i + 1,
      item: {
        "@type": "LocalBusiness", "@id": `${SITE}/#shop-${s.id}`, name: s.name, areaServed: gu, url: deepLink(lg, cat, gu, s.id),
        ...(s.ph ? { image: s.ph } : {}),
        ...(s.road ? { address: { "@type": "PostalAddress", streetAddress: s.road, addressCountry: "KR" } } : {}),
        ...(s.min ? { priceRange: `${won(s.min)}~` } : {}),
      },
    });
  });

  const ld = {
    "@context": "https://schema.org", "@type": "ItemList",
    "@id": `${url}#shops`, name: `${gu} ${place} 소개 목록`, itemListOrder: "https://schema.org/ItemListUnordered", numberOfItems: n, itemListElement: itemsLd,
  };
  const bcLd = {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "샥", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: `전국 ${place}`, item: `${SITE}/${cat}/` },
      { "@type": "ListItem", position: 3, name: `${gu} ${place}`, item: url },
    ],
  };

  const priceAnswer = pmu
    ? (examples.length
      ? `샥에 등록된 ${gu} 반영구 메뉴 예시로 ${examples[0].name}의 ‘${examples[0].m.n}’은 ${won(examples[0].m.p)}입니다. 매장별로 리터치 포함 여부를 확인하세요.`
      : `${gu} 반영구 매장 ${n}곳을 소개합니다. 시술명이 확인된 가격 예시가 없어 지역 가격을 산출하지 않습니다. 매장에 원하는 부위와 리터치 포함 총액을 문의하세요.`)
    : prices.length
    ? `샥의 ${gu} ${place} 소개 매장 ${n}곳 중 ${prices.length}곳에 가격이 등록돼 있습니다. 매장별 최저 등록가격의 중앙값은 ${mid}이며 가장 낮은 등록가격은 ${low}입니다. 동일 시술의 평균 가격이나 사진 속 디자인의 확정 견적은 아닙니다.`
    : `${gu} ${place} 소개 매장에는 비교 가능한 등록가격이 없습니다. 매장 상세와 네이버 예약에서 원하는 시술의 가격을 확인해 주세요.`;
  const faqs = [
    [`${gu} ${place} 가격은 얼마인가요?`, priceAnswer],
    [`${gu} ${place} 당일 예약은 어떻게 확인하나요?`, "샵 상세의 빈자리 정보를 참고하고 네이버 예약에서 시술·담당자·시간을 다시 확인하세요. 수집 시차가 있어 표시된 시간이 예약 가능 여부를 보장하지는 않습니다."],
    ["사진을 보고 같은 샵을 예약할 수 있나요?", "사진이나 매장 이름을 선택하면 해당 매장으로 연결됩니다. 네이버 예약 버튼으로 이동해 예약하세요. 버튼 클릭은 예약 완료를 뜻하지 않습니다."],
    pmu ? ["반영구 견적을 비교할 때 무엇을 확인하나요?", "원하는 부위와 시술 방식이 같은지 확인하고, 첫 시술 비용에 리터치가 포함되는지와 적용 기간을 매장에 문의하세요."] : ["사진 속 시술도 표시된 최저가격으로 받을 수 있나요?", "표시 가격은 샵 기준 최저 등록가격입니다. 사진별 시술 견적과 연결되어 있지 않으며 제거·길이·추가 옵션 등에 따라 달라질 수 있어요."],
    ["목록은 인기 순위인가요?", "수집된 매장 중 일부를 소개하는 목록으로 지역 전체 매장 수나 인기 순위가 아닙니다. 일반샵과 파트너샵이 함께 포함될 수 있어요."],
  ];
  const faqLd = {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: faqs.map(([q, a]) => ({
      "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };
  const faqHtml = faqs.map(([q, a]) => `<dt>${esc(q)}</dt><dd>${esc(a)}</dd>`).join("");

  const tldr = `<section class="tldr" aria-labelledby="quick-answer"><h2 id="quick-answer">${esc(gu)} ${esc(place)} 가격은 얼마인가요?</h2><p>${esc(priceAnswer)}</p><p><a href="/about-data.html">가격 집계 기준과 출처</a> · 최종 금액과 시간은 네이버 예약에서 확인하세요.</p></section>`;

  // 같은 카테고리 다른 지역 내부링크
  const linkTargets = (entry.nearby && entry.nearby.length)
    ? entry.nearby
    : (catData.order || []).filter((g) => g !== gu).slice(0, 24);
  const links = linkTargets
    .filter((g) => catData.data[g])
    .map((g) => `<a href="/${cat}/${slugOf(g)}/">${esc(g)} ${esc(label)}</a>`)
    .join(" · ");

  // 다른 카테고리 같은 지역 (교차 내부링크 — 링크그래프·탐색성)
  const crossCat = Object.keys(CATEGORIES)
    .filter((c) => c !== cat && CATS[c] && CATS[c].data[gu])
    .map((c) => `<a href="/${c}/${sl}/">${esc(gu)} ${esc(CATEGORIES[c].place)}</a>`)
    .join(" · ");

  const pageLd = {
    "@context": "https://schema.org", "@type": "CollectionPage", "@id": url,
    name: title, url, inLanguage: "ko-KR", dateModified: nowIso, description: desc,
    mainEntity: { "@id": `${url}#shops` }, citation: `${SITE}/about-data.html`,
    publisher: { "@type": "Organization", "@id": `${SITE}/#organization`, name: "뮤즈랩", url: SITE, email: "contact@themuselab.kr" },
    isPartOf: { "@type": "WebSite", "@id": `${SITE}/#website`, name: "샥", alternateName: ["SYAK", "syak"], url: `${SITE}/` },
  };
  const gaSnippet =
    `<script type="module" src="/assets/analytics.js"></script><script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>` +
    `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)};window.syakQueue=[];window.syakTrack=function(c,n,p){if(window.syakQueue.length<128)window.syakQueue.push([n,p])};` +
    `gtag('js',new Date());gtag('config','${GA_ID}');` +
    `window.syakTrack('event','seo_landing',{page_type:'seo_geo',category:'${cat}',` +
    `region:${jsonLd(gu)},region_slug:${jsonLd(sl)},shop_count:${n}});</script>`;

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<link rel="icon" type="image/png" href="/icon.png">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#ec4899">
<meta property="og:type" content="website">
<meta property="og:site_name" content="샥">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:alt" content="${esc(`${gu} ${place}`)}">
<meta property="og:locale" content="ko_KR">
${APP_BANNER_META}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(ogImage)}">
${gaSnippet}
<script type="application/ld+json">${jsonLd(ld)}</script>
<script type="application/ld+json">${jsonLd(bcLd)}</script>
<script type="application/ld+json">${jsonLd(faqLd)}</script>
<script type="application/ld+json">${jsonLd(pageLd)}</script>

<style>
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,'Apple SD Gothic Neo',sans-serif;color:#222;background:#fff;line-height:1.5}
.wrap{max-width:680px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:24px;margin:8px 0 6px}.sub{color:#666;font-size:14px;margin:0 0 14px}
.tldr{background:#fff7fb;border:1px solid #fbcfe3;border-radius:12px;padding:13px 14px;font-size:14px;color:#3a3a3a;margin:0 0 16px}.tldr b{color:#ec4899}
.cta{display:block;text-align:center;background:#ec4899;color:#fff;font-weight:800;font-size:16px;padding:15px;border-radius:14px;text-decoration:none;margin:18px 0}
.stats{display:flex;gap:8px;margin:14px 0}.stat{flex:1;background:#fdeef6;border-radius:12px;padding:11px;text-align:center}
.stat b{display:block;font-size:18px;color:#ec4899}.stat span{font-size:12px;color:#9b2a5e}
h2{font-size:17px;margin:26px 0 6px}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:2px 0 4px}.tab{font-size:13px;font-weight:700;padding:6px 12px;border-radius:999px;background:#f4f4f5;color:#555;text-decoration:none}.tab.on{background:#ec4899;color:#fff}
ul{list-style:none;padding:0;margin:0}.card{border-top:1px solid #f1f1f3}.card a{display:block;padding:12px 2px;text-decoration:none;color:inherit}
.seo-ad aside{width:300px;height:274px;margin:18px auto;text-align:center}
.seo-ad span{display:block;font-size:11px;line-height:24px;color:#666}
.seo-ad{display:none}
@media(min-width:332px){.seo-ad.ready{display:flow-root}}
@media(min-width:300px) and (max-width:331px){.seo-ad.ready{display:flow-root;margin-inline:-16px}}
.nm{font-weight:700;font-size:15px}.meta{font-size:13px;color:#666;margin-top:2px}
.mn{font-size:12px;color:#ec4899;margin-top:3px;font-weight:600}.rd{font-size:12px;color:#999;margin-top:2px}
.bars{margin:6px 0 2px}.bar{display:flex;align-items:center;gap:8px;margin:5px 0}.bl{font-size:12px;color:#555;width:64px}.bt{flex:1;height:8px;background:#f1f1f3;border-radius:6px;overflow:hidden}.bt i{display:block;height:100%;background:#ec4899;border-radius:6px}.bn{font-size:12px;color:#888;width:34px;text-align:right}
.menus{margin:6px 0}.menus li{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #f4f4f5;padding:9px 2px;font-size:14px}.menus span{color:#333}.menus b{color:#ec4899;white-space:nowrap}
.badges{margin-top:6px;display:flex;gap:5px;flex-wrap:wrap}.b{font-size:11px;font-weight:700;padding:2px 8px;border-radius:8px}
.b.green{background:#e7f7ee;color:#16a34a}.b.pink{background:#fde8f1;color:#ec4899}
.area{font-size:13px;color:#555;line-height:1.9;margin:6px 0 0}.area a{color:#ec4899;text-decoration:none;font-weight:600}
.faq dt{font-weight:700;font-size:15px;margin-top:14px}.faq dd{margin:4px 0 0;font-size:14px;color:#555}
.links{margin-top:30px;font-size:13px;color:#888;line-height:2}.links a{color:#888;text-decoration:none}
.fresh{font-size:12px;color:#b9739a;margin:2px 0 0}
.src{font-size:12px;color:#aaa;margin:18px 0 0;line-height:1.7}
footer{margin-top:30px;font-size:12px;color:#aaa}
.car{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;margin:6px -16px 0;padding:4px 16px 10px;scroll-padding-left:16px;-webkit-overflow-scrolling:touch}
.car li{flex:0 0 150px;scroll-snap-align:start}.car a{display:block;text-decoration:none;color:inherit}
.car img{display:block;width:150px;height:150px;object-fit:cover;border-radius:12px;background:#f4f4f5}
.cn{display:block;font-size:13px;font-weight:700;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cm{display:block;font-size:12px;color:#888}.cm em{font-style:normal;color:#16a34a;font-weight:700}
${APP_CSS}
@media(max-width:480px){.app{flex-wrap:wrap}.stats{flex-wrap:wrap}.stat{min-width:120px}}
</style>
</head>
<body><div class="wrap"><main id="main">
<nav aria-label="현재 위치"><a href="/">샥</a> › <a href="/${cat}/">전국 ${esc(place)}</a> › ${esc(gu)}</nav><h1>${esc(gu)} ${esc(place)} ${topic}</h1>
<p class="sub">${esc(gu)} ${esc(place)} ${n}곳의 ${pmu ? "사진과 주소를" : "사진·주소·등록가격을"} 모았어요. 전체 매장 수나 인기 순위는 아닙니다.</p>
<p class="fresh">목록 집계: ${esc(freshLabel)} · 각 원본 정보 갱신 시각과 다를 수 있습니다.</p>
${crossCat ? `<div class="tabs"><span class="tab on">${esc(label)}</span>${crossCat.replace(/<a /g, '<a class="tab" ')}</div>` : ""}
${tldr}
<div class="stats">
<div class="stat"><b>${n}</b><span>${esc(place)}</span></div>
${pmu ? `<div class="stat"><b>${withPhoto.length}</b><span>사진 등록 매장</span></div>
<div class="stat"><b>${shops.filter(s => s.m).length}</b><span>메뉴 가격 확인 매장</span></div>` : `<div class="stat"><b>${prices.length}</b><span>가격 정보 보유</span></div>
<div class="stat"><b>${esc(mid)}</b><span>샵별 최저가 중앙값</span></div>`}
</div>
${bandHtml ? `<h2>${esc(gu)} ${esc(place)} 가격대 분포</h2><div class="bars">${bandHtml}</div>` : ""}
${cta(lg, cat, gu, "cta_top", "cta", `${esc(gu)} ${esc(place)} 사진 피드 둘러보기 →`)}
${carousel}
<h2>${esc(gu)} ${esc(place)} 목록</h2>
<ul>${cards.join("")}</ul>
${n >= 8 ? '<script defer src="/seo-adfit.js"></script>' : ""}
${cta(lg, cat, gu, "cta_bottom", "cta", "사진을 보고 마음에 드는 샵 찾기 →")}
${appBlock(cat, gu, sl, "region")}
${popHtml}
<h2>자주 묻는 질문</h2>
<dl class="faq">${faqHtml}</dl>
<section class="tldr"><h2>사진 탐색부터 예약까지</h2><ol><li>지역과 분야를 선택하고 사진을 둘러보세요.</li><li>디자인 상세에서 ‘예약 가능한 빈자리 보기’를 누른 뒤 카카오 또는 네이버로 로그인하세요.</li><li>네이버 예약에서 시술·담당자·시간과 최종 금액을 확인하고 예약하세요.</li></ol><p>사진 피드와 디자인 상세는 로그인 없이 볼 수 있어요.</p></section>
<div class="links"><b style="color:#666">다른 지역 ${esc(label)}</b> · <a href="/${cat}/" style="color:#ec4899;font-weight:600">전국 ${esc(place)} 전체보기</a><br>${links}</div>
<p class="src">출처: 네이버 플레이스 등 매장 공개 정보를 샥이 목록으로 집계했습니다. 가격은 조건·옵션에 따라 달라질 수 있습니다. 사진의 권리는 각 권리자에게 있으며 수정·삭제 요청을 받습니다. <a href="/about-data.html">데이터 출처·집계 기준</a></p>
</main><footer>샥(SYAK) · 운영: 뮤즈랩 · <a href="/about-data.html">출처·집계 기준</a> · <a href="/privacy.html">개인정보처리방침</a> · <a href="mailto:contact@themuselab.kr">정보 수정·삭제 문의</a></footer>
</div>${APP_HIDE_ANDROID}</body></html>`;
}

// 카테고리 허브(/{cat}/) — 전 지역 링크 모음. 내부링크 그래프 강화(색인율↑).
function renderHub(cat, catData, nowIso) {
  const info = CATEGORIES[cat];
  const place = info.place, label = info.ko;
  const order = [...new Set([...(catData.order || []), ...Object.keys(catData.data)])].filter((g) => catData.data[g]);
  const nRegion = order.length;
  const totalShops = new Set(order.flatMap(g => catData.data[g].shops.map(s => String(s.id)))).size;
  const url = `${SITE}/${cat}/`;
  const topic = cat === "pmu" ? "사진·위치와 예약 안내" : "사진·가격 비교";
  const title = `전국 ${place} ${totalShops.toLocaleString("en-US")}곳 · 지역별 ${topic} | 샥`;
  const desc = `전국 ${nRegion}개 지역에서 소개하는 ${place} ${totalShops.toLocaleString("en-US")}곳의 ${cat === "pmu" ? "사진과 위치를" : "사진·등록가격을"} 비교하세요. 지역을 선택해 매장 주소를 찾고 네이버 예약에서 시술 시간과 최종 가격을 확인하세요.`;
  const regionLinks = order.map((g) => `<a href="/${cat}/${slugOf(g)}/">${esc(g)} ${esc(label)}</a>`).join(" · ");
  const crossHub = Object.keys(CATEGORIES)
    .filter((c) => c !== cat && CATS[c])
    .map((c) => `<a class="tab" href="/${c}/">${esc(CATEGORIES[c].place)}</a>`).join("");
  const bcLd = {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "샥", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: `전국 ${place}`, item: url },
    ],
  };
  const questions = [
    [`샥에서 전국 ${place} 몇 곳을 비교할 수 있나요?`,
      `${nRegion}개 지역의 ${place} 매장 ${totalShops.toLocaleString("ko-KR")}곳을 소개합니다. 같은 매장은 한 번만 집계하며, 전국 전체 업소 수와는 다릅니다.`],
    [`${place} 가격은 어떻게 비교하나요?`,
      cat === "pmu" ? "반영구는 매장 최저가에 다른 서비스가 포함될 수 있어 시술명을 확인할 수 있는 메뉴만 가격 예시로 제공합니다. 부위와 리터치 조건을 확인하세요." : "지역을 선택하면 가격을 등록한 매장 수와 매장별 최저 등록가격을 확인할 수 있습니다. 같은 시술끼리 비교하려면 매장별 메뉴와 추가 비용을 함께 확인하세요."],
    ["사진을 보려면 로그인해야 하나요?",
      "사진 피드와 디자인 상세는 로그인 없이 볼 수 있습니다. 디자인 상세에서 ‘예약 가능한 빈자리 보기’를 누르면 로그인이 필요합니다. 예약은 네이버 예약에서 진행합니다."],
  ];
  const faq = {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: questions.map(([name, text]) => ({
      "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text },
    })),
  };
  const pageLd = {
    "@context": "https://schema.org", "@type": "CollectionPage", "@id": url,
    publisher: { "@type": "Organization", "@id": `${SITE}/#organization`, name: "뮤즈랩", url: SITE },
    citation: `${SITE}/about-data.html`,
    mainEntity: {
      "@type": "ItemList", numberOfItems: nRegion,
      itemListElement: order.map((g, i) => ({
        "@type": "ListItem", position: i + 1, name: `${g} ${label}`, url: `${url}${slugOf(g)}/`,
      })),
    },
    name: title, url, inLanguage: "ko-KR", dateModified: nowIso, description: desc,
    isPartOf: { "@type": "WebSite", "@id": `${SITE}/#website`, name: "샥", alternateName: ["SYAK", "syak"], url: `${SITE}/` },
  };
  const gaSnippet =
    `<script type="module" src="/assets/analytics.js"></script><script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script>` +
    `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)};window.syakQueue=[];window.syakTrack=function(c,n,p){if(window.syakQueue.length<128)window.syakQueue.push([n,p])};` +
    `gtag('js',new Date());gtag('config','${GA_ID}');` +
    `window.syakTrack('event','seo_landing',{page_type:'seo_hub',category:'${cat}',region:'전국',region_slug:'hub',shop_count:${totalShops}});</script>`;
  return `<!doctype html>
<html lang="ko"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="icon" type="image/png" href="/icon.png">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#ec4899">
<meta property="og:type" content="website"><meta property="og:site_name" content="샥"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/og-syak-v2.png">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${SITE}/og-syak-v2.png">
${APP_BANNER_META}
${gaSnippet}
<script type="application/ld+json">${jsonLd(pageLd)}</script>
<script type="application/ld+json">${jsonLd(bcLd)}</script>
<style>
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,'Apple SD Gothic Neo',sans-serif;color:#222;background:#fff;line-height:1.6}
.wrap{max-width:760px;margin:0 auto;padding:22px 16px 60px}
h1{font-size:24px;margin:8px 0 6px}.sub{color:#666;font-size:14px;margin:0 0 14px}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 18px}.tab{font-size:13px;font-weight:700;padding:6px 12px;border-radius:999px;background:#f4f4f5;color:#555;text-decoration:none}
.cta{display:block;text-align:center;background:#ec4899;color:#fff;font-weight:800;font-size:16px;padding:15px;border-radius:14px;text-decoration:none;margin:18px 0}
.regions{font-size:14px;line-height:2.1}.regions a{color:#ec4899;text-decoration:none;font-weight:600}
h2{font-size:17px;margin:26px 0 6px}
footer{margin-top:30px;font-size:12px;color:#aaa}
${APP_CSS}
</style></head>
<body><div class="wrap"><main id="main">
<nav aria-label="현재 위치"><a href="/">샥</a> › ${esc(place)}</nav>
<h1>전국 ${esc(place)} · 지역별 ${topic}</h1>
<p class="sub">전국 <b>${nRegion}개 지역</b> · <b>${totalShops.toLocaleString("en-US")}곳</b>의 매장을 모았어요. 수집된 소개 목록이며 전체 업소 수는 아닙니다. 지역을 선택해 매장 정보를 비교하세요.</p>
<div class="tabs"><span class="tab" style="background:#ec4899;color:#fff">${esc(label)}</span>${crossHub}</div>
<a class="cta" href="${SITE}/?cat=${encodeURIComponent(label)}">내 주변 ${esc(place)} 사진 피드 둘러보기 →</a>
<h2>지역별 ${esc(place)}</h2>
<p class="regions">${regionLinks}</p>
<h2>자주 묻는 질문</h2>
<dl>${questions.map(([q,a]) => `<dt><strong>${esc(q)}</strong></dt><dd style="margin:4px 0 16px">${esc(a)}</dd>`).join("")}</dl>
<script type="application/ld+json">${jsonLd(faq)}</script>
${appBlock(cat, "전국", "hub", "hub")}

</main><footer>샥(SYAK) · 운영: 뮤즈랩 · <a href="/about-data.html">출처·집계 기준</a> · <a href="/privacy.html">개인정보처리방침</a> · <a href="mailto:contact@themuselab.kr">정보 수정·삭제 문의</a></footer>
</div>${APP_HIDE_ANDROID}</body></html>`;
}

// 진짜 없는 페이지 → 404(noindex). 소프트404(200 반환) 회피 — 색인 예산 보호.
// 주의: 데이터 "없음"에만 404. 조회 실패(못 가져옴)는 여기 오지 않음(로컬 JSON이라 항상 존재).
function notFound(res, status = 404) {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=60"); // 404 베이크 방지: 짧게만 캐시
  res.end(`<!doctype html><html lang="ko"><head><meta charset="UTF-8">` +
    `<meta name="robots" content="noindex,follow"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>페이지를 찾을 수 없어요 · 샥</title></head>` +
    `<body style="font-family:-apple-system,'Apple SD Gothic Neo',sans-serif;max-width:520px;margin:64px auto;padding:0 20px;text-align:center;color:#333">` +
    `<h1 style="font-size:22px">페이지를 찾을 수 없어요</h1>` +
    `<p style="color:#777">주소가 바뀌었거나 없는 페이지예요.</p>` +
    `<p><a href="${SITE}/" style="color:#ec4899;font-weight:700;text-decoration:none">샥 홈으로 →</a></p>` +
    `</body></html>`);
}

export default function handler(req, res) {
  // /{cat}/{slug} → rewrite → /api/seo?cat={cat}&gu={slug} (gu 없으면 허브)
  let cat = (req.query && req.query.cat) || "";
  if (Array.isArray(cat)) cat = cat[0];
  cat = String(cat).toLowerCase();
  // 기존 URL은 Vercel rewrite를 유지해 앱 대신 삭제 응답을 반환한다.
  if (["waxing", "eyelash", "massage", "skincare", "tanning"].includes(cat)) {
    notFound(res, 410);
    return;
  }
  const catData = CATS[cat];
  if (!Object.hasOwn(CATEGORIES, cat) || !catData) { notFound(res); return; }

  let raw = req.query && req.query.gu;
  if (Array.isArray(raw)) raw = raw[0];
  raw = (raw || "").toString().replace(/\/+$/, "");

  // gu 없음 → 카테고리 허브 페이지
  if (!raw) {
    const html = renderHub(cat, catData, Object.values(catData.data).map(e => modifiedAt(e)).sort().at(-1));
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=3600");
    res.end(html);
    return;
  }

  // 1) 영문 슬러그 → 한글 gu (해당 카테고리에 데이터 있는 경우만)
  let key = null;
  const bySlug = SLUG_TO_GU[raw] || SLUG_TO_GU[raw.toLowerCase()];
  if (bySlug && catData.data[bySlug]) key = bySlug;

  // 2) 구 한글 URL(강남구 / 부산-강서구) → 301 영문
  if (!key) {
    const kor = catData.data[raw] ? raw : raw.replace(/-/g, " ");
    if (catData.data[kor]) {
      res.statusCode = 301;
      res.setHeader("Location", `/${cat}/${slugOf(kor)}/`);
      res.end(); return;
    }
  }
  if (!key) { notFound(res); return; }

  const nowIso = modifiedAt(catData.data[key]);
  const observed = observedAt(catData.data[key]);
  const freshLabel = observed ? new Intl.DateTimeFormat("ko-KR", {timeZone:"Asia/Seoul", dateStyle:"long", timeStyle:"short"}).format(new Date(observed)) + " (한국 시간)" : "수집 시각 미기록";
  const html = render(cat, key, catData.data[key], catData, nowIso, freshLabel);
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=3600");
  res.end(html);
}
