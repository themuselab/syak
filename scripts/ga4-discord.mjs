#!/usr/bin/env node
/**
 * GA4 일일 지표를 디스코드로 보낸다.
 *   node scripts/ga4-discord.mjs
 *
 * env: GA4_PROPERTY_ID, GA4_SA_KEY(서비스계정 JSON base64),
 *      DISCORD_WEBHOOK(또는 DISCORD_WEBHOOK_APP)
 * 의존성: @google-analytics/data (워크플로에서 격리 설치)
 */
import { BetaAnalyticsDataClient } from '@google-analytics/data';
import { GoogleAuth } from 'google-auth-library';
import { Resvg } from '@resvg/resvg-js';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { consumerFilter, reportRange, collectFunnels, funnelSvg, percent } from './ga4-funnel-report.mjs';

const PROPERTY = `properties/${process.env.GA4_PROPERTY_ID}`;
const WEBHOOK = process.env.DISCORD_WEBHOOK || process.env.DISCORD_WEBHOOK_APP;
const SA = process.env.GA4_SA_KEY;

if (!process.env.GA4_PROPERTY_ID || !SA) { console.error('❌ GA4_PROPERTY_ID / GA4_SA_KEY 필요'); process.exit(1); }

const cred = JSON.parse(Buffer.from(SA, 'base64').toString('utf-8'));
const client = new BetaAnalyticsDataClient({
  credentials: { client_email: cred.client_email, private_key: cred.private_key },
});
const num = v => Number(v ?? 0) || 0;

// GA4 Data API는 속성당 동시 요청 10개 제한(RESOURCE_EXHAUSTED). 리포트 항목이 늘어 한꺼번에 25개쯤
// 날리게 돼서, 실제 요청은 5개씩만 동시에 보낸다.
let running = 0;
const waiting = [];
async function runReport(req) {
  if (running >= 5) await new Promise(r => waiting.push(r));
  running++;
  try { return await client.runReport(req); }
  finally { running--; waiting.shift()?.(); }
}

async function metric(metricName, { start, end = 'yesterday', event } = {}) {
  const [res] = await runReport({
    property: PROPERTY,
    dateRanges: [{ startDate: start, endDate: end }],
    metrics: [{ name: metricName }],
    dimensionFilter: event ? { andGroup: { expressions: [consumerFilter, { filter: { fieldName: 'eventName', stringFilter: { value: event } } }] } } : consumerFilter,
  });
  return num(res.rows?.[0]?.metricValues?.[0]?.value);
}

// 호스트(사장님 사이트 owner.themuselab.kr 등)로 거른 지표. 같은 GA4 속성을 소비자·사장님이 같이 쓴다.
async function hostMetric(metricName, host, { start, end = 'yesterday', event } = {}) {
  const host_ = { filter: { fieldName: 'hostName', stringFilter: { value: host } } };
  const ev = event ? { filter: { fieldName: 'eventName', stringFilter: { value: event } } } : null;
  const [res] = await runReport({
    property: PROPERTY,
    dateRanges: [{ startDate: start, endDate: end }],
    metrics: [{ name: metricName }],
    dimensionFilter: ev ? { andGroup: { expressions: [host_, ev] } } : host_,
  });
  return num(res.rows?.[0]?.metricValues?.[0]?.value);
}

async function top(dimension, metricName, { start, end = 'yesterday', event, limit = 5, host } = {}) {
  const scope = host ? { filter: { fieldName: 'hostName', stringFilter: { value: host } } } : consumerFilter;
  const [res] = await runReport({
    property: PROPERTY,
    dateRanges: [{ startDate: start, endDate: end }],
    dimensions: [{ name: dimension }],
    metrics: [{ name: metricName }],
    dimensionFilter: event ? { andGroup: { expressions: [scope, { filter: { fieldName: 'eventName', stringFilter: { value: event } } }] } } : scope,
    orderBys: [{ metric: { metricName }, desc: true }],
    limit,
  });
  return (res.rows ?? []).map(r => ({ key: r.dimensionValues?.[0]?.value ?? '(없음)', value: num(r.metricValues?.[0]?.value) }));
}

const YtoD = { start: 'yesterday', end: 'yesterday' };

// 유입 채널: GA4 기본 채널 그룹은 스레드 링크(l.threads.com)·인스타 텍스트 게시물(ig_text_post_permalink)을
// 'Referral'(추천 링크)로 분류해 소셜이 과소집계된다 → 채널 그룹 × 소스로 받아 소셜 소스는 소셜로 다시 묶는다.
const SOCIAL_SRC = /(^|\.)(threads\.(com|net)|instagram\.com|facebook\.com|fb\.com|t\.co|x\.com|twitter\.com|youtube\.com|tiktok\.com|kakao)|^(threads|ig|instagram|fb|facebook|ig_text_post_permalink)$/i;
async function channels({ start, end = 'yesterday' }) {
  const [res] = await runReport({
    property: PROPERTY,
    dateRanges: [{ startDate: start, endDate: end }],
    dimensions: [{ name: 'sessionDefaultChannelGroup' }, { name: 'sessionSource' }],
    dimensionFilter: consumerFilter,
    metrics: [{ name: 'sessions' }],
    orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
    limit: 200,
  });
  return (res.rows ?? []).map(r => {
    const group = r.dimensionValues?.[0]?.value ?? '';
    const src = r.dimensionValues?.[1]?.value ?? '';
    const key = /Social/.test(group) || (group === 'Referral' && SOCIAL_SRC.test(src)) ? 'Organic Social' : group;
    return { key, value: num(r.metricValues?.[0]?.value) };
  });
}

const [
  yUsers, ySessions, yReserve, yViews, yDwell,
  w7Users, w7Reserve,
  m30Users, m30Reserve, m30Views,
  topShops, acq, yAcq,
  ySeoLand, ySeoCta, w7SeoLand, w7SeoCta, topSeoPages,
  yAppClick, w7AppClick, appByPlacement,
  w7OwnerUsers, w7OwnerFromSeo, w7OwnerCta, w7OwnerInquiry, ownerPages,
] = await Promise.all([
  metric('activeUsers', YtoD),
  metric('sessions', YtoD),
  metric('eventCount', { ...YtoD, event: 'reserve_click' }),
  metric('eventCount', { ...YtoD, event: 'shop_view' }),
  metric('averageSessionDuration', YtoD), // 평균 체류(초) — 기존 리포트 dwell 대체
  metric('activeUsers', { start: '7daysAgo' }),
  metric('eventCount', { start: '7daysAgo', event: 'reserve_click' }),
  metric('activeUsers', { start: '30daysAgo' }),
  metric('eventCount', { start: '30daysAgo', event: 'reserve_click' }),
  metric('eventCount', { start: '30daysAgo', event: 'shop_view' }),
  top('customEvent:shop_id', 'eventCount', { start: '7daysAgo', event: 'shop_view', limit: 5 }),
  // 채널 그룹(Direct/Organic Social/Referral…)이 날것 소스보다 읽기 좋음. 노이즈는 아래서 정리
  channels({ start: '7daysAgo' }),
  channels(YtoD),
  // SEO 유입 퍼널 (지역 랜딩 페이지)
  metric('eventCount', { ...YtoD, event: 'seo_landing' }),
  metric('eventCount', { ...YtoD, event: 'seo_cta_click' }),
  metric('eventCount', { start: '7daysAgo', event: 'seo_landing' }),
  metric('eventCount', { start: '7daysAgo', event: 'seo_cta_click' }),
  top('pagePath', 'eventCount', { start: '7daysAgo', event: 'seo_landing', limit: 10 }),
  // 앱 유입: SEO 페이지의 App Store 버튼(app_install_click)
  metric('eventCount', { ...YtoD, event: 'app_install_click' }),
  metric('eventCount', { start: '7daysAgo', event: 'app_install_click' }),
  top('pagePath', 'eventCount', { start: '7daysAgo', event: 'app_install_click', limit: 5 }),
  // 사장님 유입: 사장님 사이트 방문자, 손님 지역 페이지 → 사장님 가이드 클릭, 시작/문의 버튼, 도입 문의 제출
  hostMetric('activeUsers', 'owner.themuselab.kr', { start: '7daysAgo' }),
  metric('eventCount', { start: '7daysAgo', event: 'seo_owner_click' }),
  hostMetric('eventCount', 'owner.themuselab.kr', { start: '7daysAgo', event: 'owner_cta_click' }),
  hostMetric('eventCount', 'owner.themuselab.kr', { start: '7daysAgo', event: 'owner_inquiry_open' }), // 도입 문의는 구글폼(2026-11) — 제출은 디코 알림으로, GA엔 폼 열기만
  top('pagePath', 'eventCount', { start: '7daysAgo', event: 'owner_landing', limit: 5, host: 'owner.themuselab.kr' }),
]);

const convRate = m30Views ? ((m30Reserve / m30Views) * 100).toFixed(1) + '%' : '-';

// 샵 이름 매핑(백엔드 internal API, RDS). 실패하면 shop_id 그대로.
let names = {};
try {
  const ids = topShops.map(s => s.key).filter(x => x && x !== '(없음)' && x !== '(not set)');
  const base = process.env.API_BASE_URL, key = process.env.INTERNAL_API_KEY;
  if (ids.length && base && key) {
    const r = await fetch(`${base.replace(/\/$/, '')}/internal/shops/meta?ids=${encodeURIComponent(ids.join(','))}`, {
      headers: { 'X-Internal-Key': key },
    });
    if (r.ok) for (const s of (await r.json()).shops ?? []) names[s.id] = s.name;
    else console.error('⚠️ 샵 이름 매핑 실패', r.status);
  }
} catch (e) { console.error('⚠️ 샵 이름 매핑 skip', e.message); }

const shopLines = topShops.length
  ? topShops.map((s, i) => `${i + 1}. ${names[s.key] || s.key} — ${s.value.toLocaleString()}회`).join('\n')
  : '데이터 없음';

// 유입 경로: 미확인/처리중 값은 '미확인'으로 합치고, 채널은 한글 라벨로
const CHANNEL_KR = {
  'Direct': '직접 유입', 'Organic Social': '소셜(인스타 등)', 'Referral': '추천 링크',
  'Organic Search': '검색', 'Paid Social': '소셜 광고', 'Paid Search': '검색 광고',
  'Unassigned': '미확인', '(not set)': '미확인', '(data not available)': '미확인',
};
const acqTop = (rows) => {
  const m = new Map();
  for (const a of rows) {
    const label = CHANNEL_KR[a.key] ?? a.key;
    m.set(label, (m.get(label) ?? 0) + a.value);
  }
  return [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5);
};
const acqSorted = acqTop(acq);
const acqLines = acqSorted.length
  ? acqSorted.map(([k, v]) => `${k} — ${v.toLocaleString()}`).join('\n')
  : '데이터 없음';
const yAcqLine = acqTop(yAcq).map(([k, v]) => `${k} ${v.toLocaleString()}`).join(' · ') || '데이터 없음';

// Sequential GA users, not ratios of independent event totals.
const range = reportRange(new Date(), process.env.REPORT_END === 'today');
const auth = new GoogleAuth({ credentials: cred, scopes: ['https://www.googleapis.com/auth/analytics.readonly'] });
const funnels = await collectFunnels(auth, PROPERTY, range);
const svg = funnelSvg(funnels, range);
const png = new Resvg(svg, { font: { loadSystemFonts: true, defaultFontFamily: 'Noto Sans CJK KR' } }).render().asPng();
const out = process.env.REPORT_OUTPUT_DIR || 'report-output';
await mkdir(out, { recursive: true });
await writeFile(join(out, 'funnel.png'), png);
await writeFile(join(out, 'funnel.svg'), svg);
await writeFile(join(out, 'funnel.json'), JSON.stringify({ range, funnels }, null, 2));
const funnelEmbed = {
  title: '사진 피드 · 순서 기반 사용자 퍼널', color: 0xec4899,
  description: range.available ? range.startDate + ' ~ ' + range.endDate + (range.provisional ? ' · 오늘 포함 잠정치' : ' · 어제까지 최대 7일') : '새 계측은 2026-12-10부터 시작했습니다. 집계 가능한 날짜가 아직 없습니다.',
  fields: funnels.map(f => ({ name: f.title, inline: true, value: f.values ?
    f.values.map((v,i) => f.steps[i].name + ' ' + v.toLocaleString('ko-KR') + '명').join(' → ') + '\n전체 통과 ' + percent(f.values.at(-1), f.values[0]) + (f.note ? '\n' + f.note : '') : f.note })),
  image: { url: 'attachment://funnel.png' },
  footer: { text: 'GA Funnel API · 사용자 순서 기준 · 각 단계 최대 24시간 · 네이버 이동은 예약 완료가 아닙니다' },
};

// SEO 유입 퍼널: 지역 랜딩(seo_landing) → 앱 진입(seo_cta_click). "어디로 들어오는지"
const CAT_KR = { nail: '네일', hair: '헤어', waxing: '왁싱', eyelash: '속눈썹', pmu: '반영구', massage: '마사지', skincare: '피부', tanning: '태닝' };
const catAgg = new Map();
const seoPageRows = [];
for (const p of topSeoPages) {
  const m = /^\/([a-z]+)(?:\/([a-z-]+))?\/?$/.exec(p.key || '');
  if (!m || !CAT_KR[m[1]]) continue;
  const cat = CAT_KR[m[1]];
  catAgg.set(cat, (catAgg.get(cat) ?? 0) + p.value);
  if (m[2]) seoPageRows.push({ label: `${cat} ${m[2]}`, v: p.value });
}
const seoCtr = w7SeoLand ? ((w7SeoCta / w7SeoLand) * 100).toFixed(1) + '%' : '-';
const catLine = [...catAgg.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toLocaleString()}`).join(' · ') || '-';
const seoPagesLine = seoPageRows.length
  ? seoPageRows.slice(0, 5).map((r, i) => `${i + 1}. ${r.label} — ${r.v.toLocaleString()}`).join('\n')
  : '아직 지역 페이지 유입이 없어요';
const seoField = {
  name: '🔎 SEO 유입 현황 (지역 랜딩 · 횟수)',
  value: `어제: 랜딩 ${ySeoLand.toLocaleString()} · CTA클릭 ${ySeoCta.toLocaleString()}\n`
       + `7일: 랜딩 ${w7SeoLand.toLocaleString()} · CTA클릭 ${w7SeoCta.toLocaleString()} · 클릭횟수/랜딩횟수 ${seoCtr}\n`
       + `카테고리(7일): ${catLine}\n인기 유입 페이지(7일):\n${seoPagesLine}`,
  inline: false,
};

const appField = {
  name: '📲 앱 설치 유도 (SEO 페이지 App Store 버튼)',
  value: `어제 ${yAppClick.toLocaleString()} · 7일 ${w7AppClick.toLocaleString()}`
       + (appByPlacement.length ? `
많이 누른 페이지(7일): ${appByPlacement.map(a => `${a.key} ${a.value}`).join(' · ')}` : ''),
  inline: false,
};

const ownerField = {
  name: '🧑‍💼 사장님 유입 (7일)',
  value: `사장님 사이트 방문 ${w7OwnerUsers.toLocaleString()}명 · 손님 지역페이지→사장님 가이드 클릭 ${w7OwnerFromSeo.toLocaleString()}`
       + `
시작·문의 버튼 ${w7OwnerCta.toLocaleString()} · 문의 폼 열기 ${w7OwnerInquiry.toLocaleString()}(제출은 디코 알림)`
       + (ownerPages.length ? `
가이드 조회: ${ownerPages.map(p => `${p.key} ${p.value}`).join(' · ')}` : ''),
  inline: false,
};

const embed = {
  title: '📊 GA4 소비자 리포트 · 어제까지',
  color: 0xec4899,
  fields: [
    { name: '어제', value: `활성 ${yUsers.toLocaleString()} · 세션 ${ySessions.toLocaleString()} · 상세조회 ${yViews.toLocaleString()} · 예약클릭 ${yReserve.toLocaleString()} · 평균체류 ${Math.round(yDwell)}초`, inline: false },
    { name: '최근 7일', value: `활성 ${w7Users.toLocaleString()} · 예약클릭 ${w7Reserve.toLocaleString()}`, inline: true },
    { name: '최근 30일', value: `MAU ${m30Users.toLocaleString()} · 예약클릭 ${m30Reserve.toLocaleString()} · 클릭횟수/상세횟수 ${convRate}(사용자 전환율 아님)`, inline: true },
    { name: '인기 샵 Top5 (7일, 상세조회)', value: shopLines, inline: false },
    seoField,
    appField,
    ownerField,
    { name: '유입 채널 (어제, 세션)', value: yAcqLine, inline: false },
    { name: '유입 채널 Top5 (7일, 세션)', value: `${acqLines}\n※ 스레드·인스타 링크 유입은 소셜로 합산`, inline: false },
  ],
  timestamp: new Date().toISOString(),
  footer: { text: 'GA4 Data API · 소비자 호스트만 · internal_qa 제외 · 횟수 지표 / 순서 기반 퍼널은 위 그래프' },
};

console.log(`GA4: 어제 활성 ${yUsers} · 30일 MAU ${m30Users} · 예약클릭(30일) ${m30Reserve}`);

console.log(`유입 채널(어제): ${yAcqLine}
유입 채널(7일):
${acqLines}
${seoField.value}
${appField.value}
${ownerField.value}`);

if (process.env.DRY_RUN === '1') { console.log(JSON.stringify({ range, funnels: funnels.map(({key,status,values,note}) => ({key,status,values,note})) })); console.log('(DRY_RUN — 디스코드 전송 안 함)'); process.exit(funnels.some(f => f.status === 'unavailable') ? 1 : 0); }
if (!WEBHOOK) { console.error('⚠️ DISCORD_WEBHOOK 없음 — 콘솔 출력만'); process.exit(0); }
const form = new FormData();
form.append('payload_json', JSON.stringify({ username: '샥 GA4', allowed_mentions: { parse: [] },
  embeds: [funnelEmbed, embed], attachments: [{ id: 0, filename: 'funnel.png', description: 'GA 사용자 순서 기반 퍼널' }] }));
form.append('files[0]', new Blob([png], { type: 'image/png' }), 'funnel.png');
const target = new URL(WEBHOOK); target.searchParams.set('wait', 'true');
const res = await fetch(target, { method: 'POST', body: form, signal: AbortSignal.timeout(30000) });
if (!res.ok) { console.error('❌ 디스코드 전송 실패', res.status, await res.text()); process.exit(1); }
console.log('✅ 디스코드 전송 완료');
