import { useEffect, useSyncExternalStore } from 'react';
import { completeLogin } from './loginTracking';
import { analyticsDelivery } from '../platform/analytics-runtime';
export const AUTH_API=(import.meta.env.VITE_API_BASE_URL as string|undefined)?.replace(/\/$/,'')??'https://api.themuselab.kr/api/v1';
type User={id:string;nickname:string|null;profileImage:string|null};
type State={user:User|null;status:'loading'|'authenticated'|'guest'|'error'};
let state:State={user:null,status:'loading'};const listeners=new Set<()=>void>();
let pending:Promise<User|null>|null=null;let refreshing:Promise<boolean>|null=null;
function publish(next:State){
  state=next;
  analyticsDelivery.setIdentity(next.user?.id ?? null);
  const gtag=(window as Window & {gtag?:(...args:unknown[])=>void}).gtag;
  try { gtag?.('set',{user_id:next.user?.id ?? null}); } catch { /* optional analytics */ }
  if(next.user)completeLogin(true);
  listeners.forEach(fn=>fn());
}
export async function authRequest<T>(path:string,init:RequestInit={},retry=true):Promise<T> {
  const response=await fetch(`${AUTH_API}${path}`,{...init,credentials:'include',signal:AbortSignal.timeout(10000)});
  if(response.status===401&&retry){
    refreshing??=fetch(`${AUTH_API}/auth/token/refresh`,{method:'POST',credentials:'include',signal:AbortSignal.timeout(10000)}).then(r=>{
      if (!r.ok && r.status !== 401) throw Object.assign(new Error('Refresh unavailable'), {status:r.status});
      return r.ok;
    }).finally(()=>{refreshing=null;});
    if(await refreshing)return authRequest<T>(path,init,false);
  }
  if(!response.ok){if(response.status===401)publish({user:null,status:'guest'});throw Object.assign(new Error('Request failed'),{status:response.status});}
  return response.status===204?undefined as T:response.json();
}
export function ensureSession(force=false):Promise<User|null>{
  if(pending)return pending;
  if(!force&&state.status!=='loading'&&state.status!=='error')return Promise.resolve(state.user);
  pending=authRequest<User>('/users/me').then(user=>{publish({user,status:'authenticated'});return user;}).catch(error=>{
    // Only a confirmed 401 signs the user out; a network or server failure keeps the known user.
    if(error.status!==401&&state.user)return state.user;
    publish({user:null,status:error.status===401?'guest':'error'});return null;
  }).finally(()=>{pending=null;});
  return pending;
}
export function sessionUnavailable(){return state.status==='error';}
const subscribe=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export function useSession(){const value=useSyncExternalStore(subscribe,()=>state,()=>state);useEffect(()=>{
    void ensureSession();
    const recover=()=>{if(sessionUnavailable() && document.visibilityState==='visible')void ensureSession();};
    window.addEventListener('online',recover);
    document.addEventListener('visibilitychange',recover);
    return ()=>{window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);};
  },[]);return value;}
