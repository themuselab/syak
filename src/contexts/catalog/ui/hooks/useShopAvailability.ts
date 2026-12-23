import { useEffect, useState } from 'react';
import { portfolioApiBase } from './usePortfolioFeed';

type Slot = {date:string; startTime:string};
const koreaNow=()=>new Date(Date.now()+9*3600000).toISOString();

export function useShopAvailability(shopId:string){
  const [now,setNow]=useState(koreaNow);
  const today=now.slice(0,10);
  const [version,setVersion]=useState(0);
  const [snapshot,setSnapshot]=useState<{shopId:string;today:string;data:Slot[];failed:boolean;at:number}>();
  const days=['오늘','내일','모레'].map((label,i)=>{
    const date=new Date(Date.parse(today+'T00:00:00Z')+i*86400000);
    return {label,date:date.toISOString().slice(0,10),weekday:'일월화수목금토'[date.getUTCDay()]};
  });
  const dates=days.map(d=>d.date).join(',');
  useEffect(()=>{
    const update=()=>{if(!document.hidden)setNow(koreaNow())};
    const resume=()=>{if(!document.hidden){update();setVersion(v=>v+1)}};
    const tick=setInterval(update,15000);
    const refresh=setInterval(resume,90000);
    document.addEventListener('visibilitychange',resume);
    return ()=>{
      clearInterval(tick);clearInterval(refresh);
      document.removeEventListener('visibilitychange',resume);
    };
  },[]);
  useEffect(()=>{
    let alive=true;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),15000);
    async function load(){
      try{
        const res=await fetch(`${portfolioApiBase}/slots/shop/${encodeURIComponent(shopId)}?dates=${dates}`,{signal:controller.signal});
        if(!res.ok)throw Error();
        const {slots}=await res.json();
        if(!Array.isArray(slots))throw Error();
        if(alive)setSnapshot({shopId,today,data:slots,failed:false,at:Date.now()});
      }catch{
        // One failed background refresh should not erase times confirmed within the last five minutes.
        if(alive)setSnapshot(prev=>prev&&!prev.failed&&prev.shopId===shopId&&prev.today===today&&Date.now()-prev.at<300000
          ?prev:{shopId,today,data:[],failed:true,at:0});
      }finally{clearTimeout(timeout)}
    }
    void load();
    return ()=>{alive=false;clearTimeout(timeout);controller.abort()};
  },[shopId,today,dates,version]);
  const current=snapshot?.shopId===shopId&&snapshot.today===today?snapshot:undefined;
  const slots=days.map(({date})=>[...new Set((current?.data??[])
    .filter(s=>s.date===date&&typeof s.startTime==='string')
    .map(s=>s.startTime.slice(0,5)).filter(time=>date+'T'+time>now.slice(0,16)))].sort());
  return {days,slots,loading:!current,failed:current?.failed,retry:()=>{setSnapshot(undefined);setVersion(v=>v+1)}};
}
