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
import { periods, journey, svg } from './daily-kpi.mjs';
import { consumerFilter, funnelRequest, parseFunnel } from './ga4-funnel-report.mjs';

const PROPERTY = `properties/${process.env.GA4_PROPERTY_ID}`;
const WEBHOOK = process.env.DISCORD_WEBHOOK || process.env.DISCORD_WEBHOOK_APP;
const SA = process.env.GA4_SA_KEY;

if (!process.env.GA4_PROPERTY_ID || !SA) { console.error('❌ GA4_PROPERTY_ID / GA4_SA_KEY 필요'); process.exit(1); }

const cred = JSON.parse(Buffer.from(SA, 'base64').toString('utf-8'));
const client = new BetaAnalyticsDataClient({
  credentials: { client_email: cred.client_email, private_key: cred.private_key },
});

const { date, previous, month } = periods();
const daily = ['activeUsers','userEngagementDuration','bounceRate','sessions'];
async function report(startDate,endDate,names) {
  const [result] = await client.runReport({property:PROPERTY,dimensionFilter:consumerFilter,
    dateRanges:[{startDate,endDate}],metrics:names.map(name=>({name}))});
  const row = result.rows?.[0];
  if (!row) return null;
  const values = row.metricValues.map(v=>Number(v.value));
  if (values.length !== names.length || !values.every(Number.isFinite)) throw Error('GA4 metrics incomplete');
  const [users, duration, bounce, sessions] = values;
  return {users,time:duration != null && users ? Math.round(duration/users) : null,
    bounce:sessions ? bounce : null,threshold:result.metadata?.subjectToThresholding};
}
async function funnel() {
  const auth = new GoogleAuth({ credentials: cred, scopes: ['https://www.googleapis.com/auth/analytics.readonly'] });
  const token = await auth.getAccessToken();
  const response = await fetch(`https://analyticsdata.googleapis.com/v1alpha/${PROPERTY}:runFunnelReport`,{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(funnelRequest(journey,{startDate:date,endDate:date})),signal:AbortSignal.timeout(30000)
  });
  if (!response.ok) throw Error('Funnel HTTP '+response.status);
  return parseFunnel(await response.json(),journey);
}
const results = await Promise.allSettled([report(date,date,daily),report(previous,previous,daily),
  report(month,date,['activeUsers']),funnel()]);
const [today, prior, monthly, flow] = results.map((r,i)=>{
  if(r.status==='fulfilled')return r.value;
  console.error(['DAU','전일','MAU','퍼널'][i]+' 조회 실패',i===3 && /^Funnel HTTP \d+$/.test(r.reason?.message)?r.reason.message:'');
  return null;
});
if (!today && !monthly && !flow?.values) throw Error('GA4 데이터 없음');
const image = svg({date,today,previous:prior,mau:monthly?.users,values:flow?.values,
  threshold:today?.threshold||monthly?.threshold||flow?.metadata?.subjectToThresholding});
const png = new Resvg(image).render().asPng();
console.log('핵심 지표 이미지 생성',date,'단계 집계',flow?.status ?? '실패');
const dry = process.env.DRY_RUN==='1';
if(!dry) {
  if(!WEBHOOK)throw Error('KPI 웹훅 미등록');
  const form = new FormData();
  form.append('payload_json',JSON.stringify({username:'샥 · 핵심 지표',allowed_mentions:{parse:[]},
    attachments:[{id:0,filename:'syak-kpi.png',description:'일·월 활성 사용자, 평균 체류 시간, 이탈률과 단계별 이탈'}]}));
  form.append('files[0]',new Blob([png],{type:'image/png'}),'syak-kpi.png');
  const target=new URL(WEBHOOK);
  target.searchParams.set('wait','true');
  const res=await fetch(target,{method:'POST',body:form,signal:AbortSignal.timeout(30000)}).catch(()=>null);
  if(!res?.ok)throw Error('KPI 디스코드 전송 실패');
}
if(results.some(r=>r.status==='rejected'))process.exitCode=1;
