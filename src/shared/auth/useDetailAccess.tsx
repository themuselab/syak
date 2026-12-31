import { useCallback, useEffect, useRef, useState } from 'react';
import { AUTH_API, ensureSession, sessionUnavailable, useSession } from './session';
import { ConsumerAuthView } from '../consumer/ConsumerAuthView';
import { oauthUrl } from '../consumer/authNavigation';
import { trackPortfolio } from '../platform/portfolio-tracking';
import { beginLogin, completeLogin } from './loginTracking';
export function useDetailAccess(handleError = true) {
  const session=useSession();const returnTo=useRef(location.href);
  const [open,setOpen]=useState(handleError && new URLSearchParams(location.search).has('login_error'));
  useEffect(()=>{if(handleError && new URLSearchParams(location.search).has('login_error'))completeLogin(false);},[handleError]);
  const openDetail=useCallback(async (path:string,action:()=>void) => {
    const user=await ensureSession();
    if(!user && sessionUnavailable()){
      window.alert('로그인 상태를 확인할 수 없어요. 연결을 확인하고 다시 시도해 주세요.');
      return;
    }
    if(user)action();else{trackPortfolio('login_required',{source: path.includes('/shop/') || path.includes('shop=') ? 'reservation' : 'account', section: path.includes('/shop/') || path.includes('shop=') ? '예약 로그인 필요' : '회원 기능 로그인 필요'});returnTo.current=new URL(path,location.origin).href;setOpen(true);}
  },[]);
  const dismiss=()=>{trackPortfolio('login_cancelled',{section:'로그인 닫기'});setOpen(false);};
  // 이미 로그인된 상태로 login_error 주소가 다시 열려도 로그인 창을 띄우지 않는다.
  return {...session,openDetail,dismiss,loginView:open&&!session.user&&session.status!=='loading'?<div className="consumer-auth-overlay" role="dialog" aria-modal="true" aria-label="로그인">
    <ConsumerAuthView apple={false} onClose={dismiss} onBrowse={()=>{trackPortfolio('login_cancelled',{section:'둘러보기 계속'});setOpen(false);}} error={new URLSearchParams(location.search).has('login_error')?'로그인에 실패했어요. 다시 시도해 주세요.':undefined} onProvider={p=>{beginLogin(p);location.assign(oauthUrl(AUTH_API,p,returnTo.current));}}/>
  </div>:null};
}
