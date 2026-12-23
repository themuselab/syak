import { ensureSession } from '../../../../shared/auth/session';
import { mergePhotos } from './mergePhotos';
import { PORTFOLIO_CATEGORIES } from '../../domain/portfolio';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PortfolioCard, PortfolioFilters, PortfolioPage } from '../../domain/portfolio';

export const portfolioApiBase=(import.meta.env.VITE_API_BASE_URL as string|undefined)?.replace(/\/$/,'')??'https://api.themuselab.kr/api/v1';
export function portfolioImageUrl(path: string): string { return new URL(path,`${portfolioApiBase}/`).href; }
const preferenceKey='syak.portfolio.interests';
export function rememberPortfolioCategory(category: string, shopId?: string) {
  try { if(shopId && /^\d+$/.test(shopId))localStorage.setItem('syak.portfolio.anchor',shopId); } catch { /* optional */ }
  try {const previous=JSON.parse(localStorage.getItem(preferenceKey)??'[]') as string[];
    localStorage.setItem(preferenceKey,JSON.stringify([category,...previous.filter(v=>v!==category)].slice(0,3)));
  }catch{/* Browsing also works when storage is unavailable. */}
}
function interests(): string {try {const value:unknown=JSON.parse(localStorage.getItem(preferenceKey)??'[]');
  return Array.isArray(value)?value.filter(x=>PORTFOLIO_CATEGORIES.some(category=>category===x)).slice(0,3).join(','):'';
}catch{return '';}}
export function usePortfolioFeed(filters: PortfolioFilters) {
  const [answer,setAnswer]=useState('');
  const [items,setItems]=useState<PortfolioCard[]>([]);
  const [loading,setLoading]=useState(true);const [error,setError]=useState('');
  const [hasMore,setHasMore]=useState(false);const [revision,setRevision]=useState(0);
  const [refreshing,setRefreshing]=useState(false);const [refreshFailed,setRefreshFailed]=useState(false);
  const next=useRef<string|null>(null);const busy=useRef(false);const request=useRef<AbortController|null>(null);
  const generation=useRef(0);
  const startedAt=useRef(0);
  const shownKey=useRef('');const lastReset=useRef(true);const failed=useRef(false);
  // 'all' means the same as no collection; do not refetch when only the spelling changes.
  const key=JSON.stringify({...filters,collection:filters.collection==='all'?undefined:filters.collection});
  const load=useCallback(async(reset=false)=>{
    if(!reset&&(busy.current||!next.current))return;
    // Refreshing the same filters keeps the current photos until the new page arrives (or fails).
    const keep=reset&&shownKey.current===key;
    if(reset){
      request.current?.abort();generation.current++;
      if(!keep){shownKey.current='';next.current=null;setAnswer('');setItems([]);setHasMore(false);}
    }
    const ownGeneration=generation.current;
    startedAt.current=Date.now();lastReset.current=reset;failed.current=false;
    const controller=new AbortController();request.current=controller;busy.current=true;
    setLoading(!keep);setRefreshing(keep);setRefreshFailed(false);setError('');
    const fail=(message:string)=>{failed.current=true;if(keep)setRefreshFailed(true);else setError(message);};
    const finish=()=>{busy.current=false;setLoading(false);setRefreshing(false);};
    const timeout=setTimeout(()=>{
      if(request.current!==controller || controller.signal.aborted)return;
      controller.abort();
      request.current=null;
      finish();
      fail('사진을 불러오는 데 시간이 걸리고 있어요. 다시 시도해 주세요.');
    },15000);
    const query=new URLSearchParams({...JSON.parse(key),interests:interests(),limit:'24'});
    const startAtTop=()=>{
      query.delete('cursor');
      if(query.get('region') || query.get('sort')!=='recommend')return;
      try { const anchor=localStorage.getItem('syak.portfolio.anchor');if(anchor)query.set('anchorShop',anchor); } catch { /* optional */ }
    };
    if(reset)startAtTop();
    else if(next.current)query.set('cursor',next.current);
    const get=()=>fetch(`${portfolioApiBase}/portfolios?${query}`,{credentials:'include',signal:controller.signal});
    try{
      const url=`${portfolioApiBase}/portfolios?${query}`;
      type Page=PortfolioPage & {answer?:string};
      const boot=window as Window & {__syakFeed?:{url:string;page:Promise<Page|null>}};
      const early=reset&&boot.__syakFeed?.url===url?boot.__syakFeed:undefined;
      let page=early?await early.page:null;
      if(controller.signal.aborted)return;
      if(early)delete boot.__syakFeed;
      if(!page){
        let response=await get();
        if(response.status===400&&query.has('cursor')){
          // A cursor belongs to one account and lasts an hour. It is rejected once the 15-minute access
          // cookie expires (or is renewed) between pages. Renew the session, then continue from the top.
          const member=await ensureSession(true);
          if(controller.signal.aborted)return;
          if(member)response=await get();
          if(response.status===400){startAtTop();response=await get();}
        }
        if(!response.ok)throw new Error('Portfolio request failed');
        page=await response.json() as Page;
      }
      if(!Array.isArray(page?.items))throw new Error('Invalid portfolio response');
      const incoming=page.items;
      if(generation.current!==ownGeneration||controller.signal.aborted)return;
      if(reset){shownKey.current=key;setAnswer(page.answer||'');}
      setItems(previous => mergePhotos(reset ? [] : previous, incoming));
      next.current = page.nextCursor === query.get('cursor') ? null : page.nextCursor;
      setHasMore(Boolean(next.current));
    }catch{
      if(request.current===controller && !controller.signal.aborted && generation.current===ownGeneration)
        fail('사진을 불러오지 못했어요. 다시 시도해 주세요.');
    }
    finally{clearTimeout(timeout);if(generation.current===ownGeneration&&request.current===controller)finish();}
  },[key]);
  useEffect(()=>{void load(true);return()=>{request.current?.abort();busy.current=false;};},[load,revision]);
  useEffect(()=>{
    // Requests die while the app is in the background; repeat the one that was stuck or failed.
    const resume=()=>{
      if(document.visibilityState!=='visible')return;
      if(busy.current?Date.now()-startedAt.current<=15000:!failed.current)return;
      request.current?.abort();busy.current=false;void load(lastReset.current||!next.current);
    };
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('pageshow',resume);
    window.addEventListener('online',resume);
    return()=>{document.removeEventListener('visibilitychange',resume);window.removeEventListener('pageshow',resume);window.removeEventListener('online',resume);};
  },[load]);
  return {answer,items,loading,error,hasMore,refreshing,refreshFailed,feedKey:key,
    retry:()=>load(!next.current),loadMore:()=>load(false),refresh:()=>setRevision(x=>x+1)};
}
