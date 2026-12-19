import { dates, summary } from './adfit-summary.mjs';
const { ADFIT_API_KEY: apikey, DISCORD_WEBHOOK: webhook, DRY_RUN } = process.env;
async function run() {
  if (!apikey) {
    console.log('애드핏 API 키 미등록 · 수익 전송 건너뜀');
    return;
  }
  const range = dates();
  const url = new URL('https://adfit-external-api.kakao.com/publisher/v3/report');
  url.search = new URLSearchParams({apikey, ...range, periodType: 'DAY'});
  const options = () => ({redirect: 'error', signal: AbortSignal.timeout(20000)});
  const response = await fetch(url, options());
  if (!response.ok) throw Error();
  const message = summary(await response.json(), range);
  if (DRY_RUN === '1') return console.log(message.embeds[0].description);
  const result = await fetch(webhook, {...options(), method:'POST',
    headers:{'Content-Type':'application/json'}, body:JSON.stringify(message)});
  if (!result.ok) throw Error();
}
run().catch(() => {
  // Never print request URLs, response bodies or fetch errors containing credentials.
  console.error('애드핏 집계 또는 디스코드 전송 실패. 키와 권한을 확인하세요.');
  process.exitCode = 1;
});
