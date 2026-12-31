// Only these AdFit placements belong to SYAK. Ignore other publishers' apps in this account.
const placements = new Map([
  ['DAN-yH8xaBMOhbEBTR1A', '웹 검색'],
  ['DAN-ItAcI2WWnOdo0iOt', '웹 검색'],
  ['DAN-sb4zmay62zX4PF4I', '웹 검색'],
  ['DAN-OWlgSSKG40URiYFg', '웹 피드'],
  ['DAN-K6ZvADhJd7u8Obn1', '웹 피드'],
  ['DAN-KpVM7N1Q6W5UbCgY', '지역 페이지'],
  ['DAN-9WbUJwt1A9W2rDKt', 'iOS 검색'],
  ['DAN-FfKxZdCrBAqrDYGQ', '앱 홈 피드'],
  ['DAN-aGxeFTE0mpxsTtLP', '앱 홈 피드'],
]);

export function dates(now = Date.now()) {
  const day = n => new Date(now + 9 * 3600000 - n * 86400000).toISOString().slice(0,10);
  return { fromDate: day(7), toDate: day(1) };
}

export function summary(report, {fromDate, toDate}) {
  if (!Array.isArray(report.rows) || report.totalMatchedRows !== report.rows.length)
    throw Error('애드핏 응답 누락 또는 불완전한 데이터');
  const daily = new Map(), bySlot = new Map(), seen = new Set();
  let views = 0, clicks = 0;
  for (const row of report.rows) {
    const label = placements.get(row.adunitId);
    if (!label) continue;
    const {reportDate: date, profit, viewableImpressionCount: impressions, clickCount} = row;
    const key = date + row.adunitId;
    if (seen.has(key) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < fromDate || date > toDate ||
        ![profit, impressions, clickCount].every(Number.isSafeInteger))
      throw Error('애드핏 응답 형식 오류 또는 중복');
    seen.add(key);
    daily.set(date, (daily.get(date) ?? 0) + profit);
    if (date !== toDate) continue;
    bySlot.set(label, (bySlot.get(label) ?? 0) + profit);
    views += impressions;
    clicks += clickCount;
  }
  const won = n => n.toLocaleString('ko-KR') + '원';
  const lines = daily.has(toDate) ? [
    '어제 적립금 **' + won(daily.get(toDate)) + '**',
    '노출 ' + views.toLocaleString('ko-KR') + '회 · 클릭 ' + clicks.toLocaleString('ko-KR') + '회',
    ...Array.from(bySlot, ([slot, n]) => slot + '  ' + won(n)),
  ] : ['어제 SYAK 데이터 없음 · 집계 대기'];
  if (daily.size) lines.push('최근 7일 중 ' + daily.size + '일 집계  ' + won([...daily.values()].reduce((a,b) => a+b,0)));
  return { allowed_mentions: {parse: []}, embeds: [{
    title: '샥 · 카카오 애드핏 광고 수익  ' + toDate,
    description: lines.join('\n'), color: 0xd33e6c,
    footer: {text: fromDate + ' ~ ' + toDate + ' KST · 적립금 기준 · 최종 지급액과 다를 수 있어요'},
  }] };
}
