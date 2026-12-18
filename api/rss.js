import { SITE_DEFINITION } from './_site.js';
// RSS — 네이버 서치어드바이저 "RSS 제출"용. 사이트맵과 같은 페이지(허브 + 카테고리×지역)를 RSS 2.0으로.
// /rss.xml → rewrite → /api/rss. pubDate는 실제 데이터/콘텐츠 변경일을 사용한다.
import { categories as CATS, SITE, modifiedAt } from './_seo-data.js';
import { slugFor } from "./_romanize.js";
import { CATEGORIES, CAT_SLUGS } from "./_categories.js";


const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ESC[c]);

function item(title, link, description, pubDate) {
  return `<item><title>${esc(title)}</title><link>${link}</link><guid isPermaLink="true">${link}</guid>` +
    `<description>${esc(description)}</description><pubDate>${pubDate}</pubDate></item>`;
}

export default function handler(_req, res) {
  const pubDate = new Date(modifiedAt()).toUTCString();
  const items = [];
  for (const cat of CAT_SLUGS) {
    const c = CATS[cat];
    if (!c || !c.data) continue;
    const place = CATEGORIES[cat].place;
    const topic = cat === "pmu" ? "사진·위치와 예약 안내" : "사진·가격 비교";
    items.push(item(`전국 ${place} 지역별 ${topic}`, `${SITE}/${cat}/`,
      `전국 ${place}의 지역별 사진과 매장 정보를 샥에서 한눈에 비교하세요.`, pubDate));
    for (const gu of Object.keys(c.data)) {
      const shops = c.data[gu].shops || [];
      const prices = shops.map((s) => s.min).filter(Boolean).sort((a, b) => a - b);
      const low = prices.length ? ` 최저 ${Number(prices[0]).toLocaleString("en-US")}원부터.` : "";
      items.push(item(`${gu} ${place} ${topic}`, `${SITE}/${cat}/${slugFor(gu)}/`,
        `${gu} ${place} 소개 매장 ${shops.length}곳의 사진과 주소.${low} 최종 가격과 시간은 네이버 예약에서 확인하세요.`, new Date(modifiedAt(c.data[gu])).toUTCString()));
    }
  }

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0"><channel>` +
    `<title>샥(SYAK) — 동네 네일샵·미용실·반영구 매장 찾기</title><link>${SITE}/</link>` +
    `<description>${esc(SITE_DEFINITION)}</description>` +
    `<language>ko</language><lastBuildDate>${pubDate}</lastBuildDate>\n` +
    items.join("\n") + `\n</channel></rss>\n`;

  res.statusCode = 200;
  res.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.end(xml);
}
