// GA is the only behavioral source. No internal DB counts or estimated reservations.
export const ROLLOUT = '2026-12-10';
export const CONSUMER_HOSTS = ['themuselab.kr', 'www.themuselab.kr', 'app.themuselab.kr'];
const exact = (fieldName, value) => ({ filter: { fieldName, stringFilter: { matchType: 'EXACT', value } } });
// Since 2026-12-31 a crawler with this exact profile has sent thousands of zero-second visits a day.
// Every condition must match, so Korean visitors and other visitors from these countries stay in the report.
export const crawlerProfile = { andGroup: { expressions: [
  { filter: { fieldName: 'countryId', inListFilter: { values: ['SG', 'CN'] } } },
  exact('operatingSystem', 'Windows'), exact('browser', 'Chrome'), exact('screenResolution', '1920x1080'),
] } };
export const consumerFilter = { andGroup: { expressions: [
  { filter: { fieldName: 'hostName', inListFilter: { values: CONSUMER_HOSTS } } },
  { notExpression: crawlerProfile },
  { notExpression: { filter: { fieldName: 'sessionSource', stringFilter: { matchType: 'EXACT', value: 'internal_qa' } } } },
] } };
export function reportRange(now = new Date(), includeToday = false) {
  const day = new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);
  const end = Date.parse(day) - (includeToday ? 0 : 86400000);
  const endDate = new Date(end).toISOString().slice(0, 10);
  const startDate = [ROLLOUT, new Date(end - 6 * 86400000).toISOString().slice(0, 10)].sort().at(-1);
  return { startDate, endDate, available: startDate <= endDate, provisional: includeToday };
}
const event = (eventName, parameters = {}) => ({ funnelEventFilter: { eventName,
  ...(Object.keys(parameters).length ? { funnelParameterFilterExpression: { andGroup: { expressions:
    Object.entries(parameters).map(([eventParameterName, value]) => ({ funnelParameterFilter: {
      eventParameterName, stringFilter: { matchType: 'EXACT', value },
    } })),
  } } } : {}),
} });
const step = (name, eventName, parameters) => ({ name, filterExpression: event(eventName, parameters) });
export const FUNNELS = [
  { key: 'feed', title: '사진 피드 → 네이버 이동', color: '#ec4899', steps: [
    step('피드 방문', 'app_screen_view', { section: '사진 피드' }),
    step('사진 선택', 'card_click', { source: 'portfolio' }),
    step('디자인 상세', 'gallery_view', { source: 'portfolio' }),
    step('샵 상세', 'shop_view'),
    step('네이버 이동', 'reserve_click', { reservation_method: 'naver' }),
  ] },
  { key: 'login', title: '비회원의 로그인 통과', color: '#8b5cf6', steps: [
    step('로그인 필요', 'login_required'),
    step('로그인 시작', 'login_start'),
    { name: '로그인·가입 완료', filterExpression: { orGroup: { expressions: [event('login'), event('sign_up')] } } },
    step('디자인 상세', 'gallery_view', { source: 'portfolio' }),
  ] },
  { key: 'region', title: '지역 페이지 → 샥', color: '#10b981', steps: [
    step('지역 방문', 'seo_landing', { page_type: 'seo_geo' }),
    step('샥 이동 클릭', 'seo_cta_click'),
    step('샥 진입', 'service_enter'),
    step('샵 상세', 'shop_view'),
    step('네이버 이동', 'reserve_click', { reservation_method: 'naver' }),
  ] },
  { key: 'shops', title: '전체 샵 → 네이버', color: '#3b82f6', steps: [
    step('샵 상세', 'shop_view'),
    step('네이버 이동', 'reserve_click', { reservation_method: 'naver' }),
  ] },
];
export function funnelRequest(definition, range) {
  return { dateRanges: [{ startDate: range.startDate, endDate: range.endDate }], dimensionFilter: consumerFilter,
    funnel: { isOpenFunnel: false, steps: definition.steps.map((s, i) => ({ ...s,
      ...(i ? { withinDurationFromPriorStep: '86400s' } : {}),
    })) }, limit: '100' };
}
export function parseFunnel(report, definition) {
  const table = report.funnelTable;
  const stepIndex = table?.dimensionHeaders?.findIndex(h => h.name === 'funnelStepName');
  const metricIndex = table?.metricHeaders?.findIndex(h => h.name === 'activeUsers');
  if (!(stepIndex >= 0 && metricIndex >= 0)) throw new Error('Invalid funnel headers');
  const rows = table.rows ?? [];
  if (!rows.length) return { ...definition, status: 'empty', values: null, note: '데이터 없음·GA 처리 대기' };
  const values = definition.steps.map((s, i) => {
    const row = rows.find(r => r.dimensionValues?.[stepIndex]?.value?.startsWith(`${i + 1}.`));
    if (!row) return null;
    const raw = row?.metricValues?.[metricIndex]?.value;
    const value = raw === undefined || raw === '' ? NaN : Number(raw);
    if (!Number.isInteger(value) || value < 0) throw new Error('Incomplete funnel rows');
    return value;
  });
  const known = values.filter(v => v !== null);
  if (!known.length) throw new Error('Unknown step labels');
  if (known.some((v, i) => i > 0 && v > known[i - 1])) throw new Error('Non-monotonic closed funnel');
  const metadata = table.metadata ?? {};
  return { ...definition, status: values.includes(null) ? 'partial' : 'ok', values, note: metadata.subjectToThresholding ? 'GA 개인정보 기준값 적용' : '',
    metadata };
}
export async function collectFunnels(auth, property, range, request = fetch) {
  if (!range.available) return FUNNELS.map(f => ({ ...f, status: 'not_started', values: null, note: `${ROLLOUT}부터 새 계측 시작` }));
  const token = await auth.getAccessToken();
  // Sequential calls respect the GA property's shared concurrent-request quota.
  const results = [];
  for (const definition of FUNNELS) {
    try {
      const response = await request(`https://analyticsdata.googleapis.com/v1alpha/${property}:runFunnelReport`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(funnelRequest(definition, range)), signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) throw new Error(`GA HTTP ${response.status}`);
      results.push(parseFunnel(await response.json(), definition));
    } catch (error) {
      console.error(`Funnel ${definition.key}: ${error.message}`);
      results.push({ ...definition, status: 'unavailable', values: null, note: '조회 실패 — 0명 아님' });
    }
  }
  return results;
}
export const percent = (n, d) => n != null && d > 0 ? `${(n / d * 100).toFixed(1)}%` : '—';
const xml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
export function funnelSvg(results, range) {
  const text = (x, y, value, size = 22, color = '#e2e8f0') => `<text x="${x}" y="${y}" font-size="${size}" fill="${color}">${xml(value)}</text>`;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1240"><rect width="1200" height="1240" fill="#0f172a"/><g font-family="Noto Sans CJK KR,Malgun Gothic,sans-serif">`;
  svg += text(40, 54, '샥 · 사용자 행동 퍼널', 32);
  svg += text(40, 94, `${range.available ? `${range.startDate} ~ ${range.endDate}` : '새 계측 집계일 대기'} · GA 사용자 수${range.provisional ? ' · 오늘 포함 잠정치' : ''}`, 21, '#94a3b8');
  results.forEach((f, index) => {
    const x = 40 + index % 2 * 570, y = index < 2 ? 126 : 626, height = 476;
    svg += `<rect x="${x}" y="${y}" width="550" height="${height}" rx="18" fill="#1e293b"/>`;
    svg += text(x + 22, y + 42, f.title, 26, f.color);
    if (!f.values) { svg += text(x + 22, y + 100, f.note, 21); return; }
    const first = f.values[0];
    f.steps.forEach((s, i) => {
      const sy = y + 86 + i * 70, value = f.values[i];
      svg += text(x + 22, sy, s.name, 21);
      svg += text(x + 260, sy, value == null ? '미집계' : value.toLocaleString('ko-KR')+'명', 23);
      if (i) svg += text(x + 380, sy, `이전 대비 ${percent(value, f.values[i - 1])}`, 16, '#cbd5e1');
      svg += `<rect x="${x + 22}" y="${sy + 12}" width="506" height="17" rx="5" fill="#334155"/>`;
      if (first && value) svg += `<rect x="${x + 22}" y="${sy + 12}" width="${506 * value / first}" height="17" rx="5" fill="${f.color}"/>`;
    });
    svg += text(x + 22, y + height - 20, `전체 통과 ${percent(f.values.at(-1), first)}${f.note ? ` · ${f.note}` : ''}`, 19, '#94a3b8');
  });
  svg += text(40, 1145, '순서대로 행동한 사용자 · 각 단계 간 최대 24시간 · 소비자 웹·앱 웹뷰', 21);
  svg += text(40, 1178, '네이버 이동 ≠ 예약 완료 · 미집계는 GA에서 해당 단계를 반환하지 않은 경우', 19, '#94a3b8');
  svg += text(40, 1210, 'GA 처리 지연·기준값 적용 가능 · internal_qa 유입 제외 · 원시 검색어·개인정보 미포함', 19, '#94a3b8');
  return svg + '</g></svg>';
}
