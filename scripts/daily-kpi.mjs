const day = 86400000;
export function periods(now = Date.now()) {
  const ago = n => new Date(now + 9 * 3600000 - n * day).toISOString().slice(0,10);
  return { date: ago(1), previous: ago(2), month: ago(30) };
}

function step(name, ...events) {
  const expressions = events.map(eventName => ({funnelEventFilter:{eventName}}));
  return { name, filterExpression: expressions.length === 1 ? expressions[0] : {orGroup:{expressions}} };
}
export const journey = {steps: [
  step('방문', 'session_start','service_enter','seo_landing','app_screen_view'),
  step('상세 조회', 'gallery_view','shop_view'),
  step('네이버 이동', 'reserve_click'),
]};
journey.steps[2].filterExpression.funnelEventFilter.funnelParameterFilterExpression = {
  funnelParameterFilter: {eventParameterName:'reservation_method',stringFilter:{matchType:'EXACT',value:'naver'}},
};

export function drops(values) {
  return journey.steps.slice(1).map((_, i) => {
    const from = values?.[i], to = values?.[i+1];
    if (!(from > 0) || to == null || to > from) return null;
    return { count: from - to, percent: (100 * (from-to)/from).toFixed(1) };
  });
}
const count = n => n == null ? '—' : n.toLocaleString('ko-KR')+'명';
const duration = n => n == null ? '—' : (n >= 60 ? Math.floor(n/60)+'분 ' : '')+n%60+'초';
const pct = n => n == null ? '—' : (n*100).toFixed(1)+'%';
function delta(n, prev, suffix, scale=1) {
  if (n == null || prev == null) return '비교 대기';
  const d = Number(((n-prev)*scale).toFixed(scale===1 ? 0 : 1));
  return !d ? '전일과 동일' : '전일 대비 '+(d>0?'+':'')+d.toLocaleString('ko-KR')+suffix;
}

export function svg({date,today,previous,mau,values,threshold}) {
  const paper='#212529', panel='#30363c', white='#f8f9fa', muted='#bcc5cf', rose='#ff86ac';
  const rect=(x,y,w,h,c,r=18)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
  const text=(x,y,label,size=24,c=white,weight=500,anchor='start')=>`<text x="${x}" y="${y}" fill="${c}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${label}</text>`;
  let out='<svg xmlns="http://www.w3.org/2000/svg" width="960" height="910"><g font-family="Noto Sans CJK KR, Malgun Gothic, sans-serif">';
  out+=rect(0,0,960,910,paper,0)+text(40,63,'SYAK   하루 요약',37,white,800)+text(916,60,date,26,muted,500,'end');
  const tiles=[
    ['일 활성 사용자 · DAU',count(today?.users),delta(today?.users,previous?.users,'명')],
    ['월 활성 사용자 · MAU',count(mau),'최근 30일 중복 제외'],
    ['1인당 평균 체류 시간',duration(today?.time),delta(today?.time,previous?.time,'초')],
    ['세션 이탈률',pct(today?.bounce),delta(today?.bounce,previous?.bounce,'%p',100)]
  ];
  tiles.forEach(([title,value,sub],i)=>{
    const x=40+i%2*448, y=94+Math.floor(i/2)*180;
    out+=rect(x,y,432,164,panel)+text(x+24,y+39,title,23,muted)+text(x+24,y+100,value,46,white,700)+text(x+24,y+140,sub,22,muted);
  });
  out+=text(40,508,'어디서 이탈했나요?',32,white,700);
  const loss=drops(values);
  const max=loss.every(Boolean) ? Math.max(...loss.map(d=>d.count)) : null;
  const best=loss.findIndex(d=>d?.count===max && max>0);
  if(best>=0)out+=text(918,506,journey.steps[best].name+' 후 '+count(max)+' 이탈',26,rose,700,'end');
  journey.steps.forEach(({name},i)=>{
    const y=546+i*90, n=values?.[i], d=loss[i];
    out+=text(42,y+29,name,24)+rect(220,y,484,36,panel,9);
    if(n>0 && values[0]>0)out+=rect(220,y,484*n/values[0],36,['#e85382','#f989ae','#ffbad1'][i],8);
    out+=text(915,y+29,count(n),26,white,700,'end');
    if(i<2)out+=text(220,y+70,d ? '↓  '+count(d.count)+' 이탈  ·  '+d.percent+'%' : '단계 집계 대기',22,i===best?rose:muted);
  });
  out+=text(40,845,'GA4 소비자 웹·앱  ·  체류 시간은 활성 사용자당 참여 시간',20,muted);
  out+=text(40,878,'단계 이탈은 당일 다음 단계 미진행  ·  네이버 이동은 예약 링크 클릭'+(threshold?'  ·  기준값 적용':''),20,muted);
  return out+'</g></svg>';
}
