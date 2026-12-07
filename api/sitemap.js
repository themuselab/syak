// 동적 사이트맵 — regions.json의 전 카테고리 영문 슬러그 URL 생성.
// /sitemap.xml → rewrite → /api/sitemap.
import { pages, esc } from './_seo-data.js';

export default function handler(_req, res) {
  const urls = pages().map(p => `<url><loc>${esc(p.url)}</loc>${p.modified ? `<lastmod>${p.modified}</lastmod>` : ''}</url>`);

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.join("\n") + `\n</urlset>\n`;

  res.statusCode = 200;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.end(xml);
}
