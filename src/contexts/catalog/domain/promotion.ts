// A single-month promotion must match the Korean calendar. Leave ranges alone.
export function currentPromotion(text?:string|null,now=Date.now()){
  if(!text)return null;
  const month=text.match(/^\s*[\[(【]?\s*(?:(20\d{2})년\s*)?(1[0-2]|0?[1-9])월\s*(?:한정|이벤트|행사|할인|프로모션|특가)/);
  if(!month)return text;
  const date=new Date(now+9*3600000);
  if(month[1]&&Number(month[1])!==date.getUTCFullYear())return null;
  return Number(month[2])===date.getUTCMonth()+1?text:null;
}
