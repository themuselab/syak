// SEO 카테고리 정의 — 렌더러(api/seo.js)와 사이트맵(api/sitemap.js) 공유.
// slug(URL 영문) ↔ ko(한글, RDS category 값) ↔ place(카피용 명사).
// seo_generate.py 의 CATEGORIES 와 동일하게 유지할 것.
export const CATEGORIES = {
  nail:     { ko: "네일",   place: "네일샵" },
  hair:     { ko: "헤어",   place: "미용실" },
  pmu:      { ko: "반영구", place: "반영구" },
};
export const CAT_SLUGS = Object.keys(CATEGORIES);
export const KO_TO_SLUG = Object.fromEntries(
  Object.entries(CATEGORIES).map(([slug, v]) => [v.ko, slug])
);
