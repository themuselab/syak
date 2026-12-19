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
  const next=useRef<string|null>(null);const busy=useRef(false);const request=useRef<AbortController|null>(null);
  const generation=useRef(0);
  const startedAt=useRef(0);
  const key=JSON.stringify(filters);
  const load=useCallback(async(reset=false)=>{
    if(!reset&&(busy.current||!next.current))return;
    if(reset){request.current?.abort();generation.current++;next.current=null;setAnswer('');setItems([]);setHasMore(false);}
    const ownGeneration=generation.current;
    startedAt.current=Date.now();
    const controller=new AbortController();request.current=controller;busy.current=true;setLoading(true);setError('');
    const timeout=setTimeout(()=>{
      if(request.current!==controller || controller.signal.aborted)return;
      controller.abort();
      request.current=null;
      busy.current=false;
      setLoading(false);
      setError('사진을 불러오는 데 시간이 걸리고 있어요. 다시 시도해 주세요.');
    },15000);
    const query=new URLSearchParams({...JSON.parse(key),interests:interests(),limit:'24'});
    if(reset && !query.get('region') && query.get('sort')==='recommend'){
      try { const anchor=localStorage.getItem('syak.portfolio.anchor');if(anchor)query.set('anchorShop',anchor); } catch { /* optional */ }
    }
    if(!reset&&next.current)query.set('cursor',next.current);
    try{
      const url=`${portfolioApiBase}/portfolios?${query}`;
      type Page=PortfolioPage & {answer?:string};
      const boot=window as Window & {__syakFeed?:{url:string;page:Promise<Page|null>}};
      const early=reset&&boot.__syakFeed?.url===url?boot.__syakFeed:undefined;
      let page=early?await early.page:null;
      if(controller.signal.aborted)return;
      if(early)delete boot.__syakFeed;
      if(!page){
        const response=await fetch(url,{credentials:'include',signal:controller.signal});
        if(!response.ok)throw new Error('사진을 불러오지 못했어요. 다시 시도해 주세요.');
        page=await response.json() as Page;
      }
      if(!Array.isArray(page?.items))throw new Error('Invalid portfolio response');
      const incoming=page.items;
      if(generation.current!==ownGeneration||controller.signal.aborted)return;
      if(reset)setAnswer(page.answer||'');
      setItems(previous => mergePhotos(reset ? [] : previous, incoming));
      next.current = page.nextCursor === query.get('cursor') ? null : page.nextCursor;
      setHasMore(Boolean(next.current));
    }catch{
      if(request.current===controller && !controller.signal.aborted && generation.current===ownGeneration)
        setError('사진을 불러오지 못했어요. 다시 시도해 주세요.');
    }
    finally{clearTimeout(timeout);if(generation.current===ownGeneration&&request.current===controller){busy.current=false;setLoading(false);}}
  },[key]);
  useEffect(()=>{void load(true);return()=>{request.current?.abort();busy.current=false;};},[load,revision]);
  useEffect(()=>{
    const resume=()=>{if(document.visibilityState==='visible'&&busy.current&&Date.now()-startedAt.current>15000){request.current?.abort();busy.current=false;void load(!next.current);}};
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('pageshow',resume);
    return()=>{document.removeEventListener('visibilitychange',resume);window.removeEventListener('pageshow',resume);};
  },[load]);
  return {answer,items,loading,error,hasMore,retry:()=>load(!next.current),loadMore:()=>load(false),refresh:()=>setRevision(x=>x+1)};
}
