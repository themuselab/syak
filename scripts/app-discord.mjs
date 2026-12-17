#!/usr/bin/env node
/**
 * 샥 앱 지표(최근 N시간)를 디스코드로 보낸다. 백엔드 internal API(RDS 집계)만 사용 — DB 직접 접속 없음.
 *   node scripts/app-discord.mjs
 *
 * env: API_BASE_URL, INTERNAL_API_KEY, DISCORD_WEBHOOK, REPORT_HOURS(기본 24), DRY_RUN(1이면 콘솔만)
 * 의존성 없음(Node 20 fetch)
 */
const BASE = (process.env.API_BASE_URL || '').replace(/\/$/, '');
const KEY = process.env.INTERNAL_API_KEY;
const WEBHOOK = process.env.DISCORD_WEBHOOK;
const HOURS = Number(process.env.REPORT_HOURS || 24) || 24;

if (!BASE || !KEY) { console.error('❌ API_BASE_URL / INTERNAL_API_KEY 필요'); process.exit(1); }

const r = await fetch(`${BASE}/internal/app-metrics?hours=${HOURS}`, { headers: { 'X-Internal-Key': KEY } });
if (!r.ok) { console.error('❌ 앱 지표 조회 실패', r.status, await r.text()); process.exit(1); }
const m = await r.json();

// 항목별 조회 실패는 null → '-'
const n = v => (v == null ? '-' : Number(v).toLocaleString());
const p = m.partner;

const stamp = `최근 ${m.hours}시간 · 서버 DB 집계`;

const embeds = [
  {
    title: `📱 샥 운영 현황 (최근 ${m.hours}시간 · DB)`,
    color: 0x6366f1,
    fields: [
      { name: '👤 신규 가입', value: `신규 ${n(m.users.new)}명 (누적 ${n(m.users.total)}명)`, inline: true },
      { name: '⭐ 즐겨찾기', value: `추가 ${n(m.favorites.added ?? m.favorites.new)} · 해제 ${n(m.favorites.removed)} (누적 ${n(m.favorites.total)}개)`, inline: true },
      { name: '📍 관심 동네 설정', value: `이번 기간 ${n(m.regionSet)}명 (누적 ${n(m.users.regionSet)}명)`, inline: true },
      { name: '📲 푸시 등록 기기', value: `${n(m.users.pushDevices)}대`, inline: true },
    ],
    footer: { text: stamp },
  },
  {
    title: '🤝 파트너 현황',
    color: 0x10b981,
    fields: [
      { name: '등록된 파트너샵', value: n(p.partnerShops)+'곳', inline: true },
      { name: '사진 보유 매장 중 오늘 남은 빈자리', value: m.catalog.coverage ? n(m.catalog.coverage.available)+'곳 / '+n(m.catalog.coverage.photos)+'곳 (사장님 공개 또는 24시간 이내 수집)' : '집계 확인 필요', inline:false },
      { name: '전체 매장', value: n(m.catalog.shops)+'곳', inline: true },
    ],
    footer: { text: stamp },
  },
];

console.log(JSON.stringify(embeds, null, 2));

if (process.env.DRY_RUN === '1' || !WEBHOOK) { console.log('(DRY_RUN — 디스코드 전송 안 함)'); process.exit(0); }
const res = await fetch(WEBHOOK, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: '샥 앱봇', embeds }),
});
if (!res.ok) { console.error('❌ 디스코드 전송 실패', res.status, await res.text()); process.exit(1); }
console.log('✅ 디스코드 전송 완료');
