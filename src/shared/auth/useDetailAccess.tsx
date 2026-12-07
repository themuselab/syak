import { useCallback, useRef, useState } from 'react';
import { AUTH_API, ensureSession, useSession } from './session';
import { ConsumerAuthView } from '../consumer/ConsumerAuthView';
import { isAppleDevice, oauthUrl } from '../consumer/authNavigation';
export function useDetailAccess() {
  const session=useSession();const returnTo=useRef(location.href);
  const [open,setOpen]=useState(new URLSearchParams(location.search).has('login_error'));
  const openDetail=useCallback(async (path:string,action:()=>void) => {
    const user=await ensureSession();
    if(user)action();else{returnTo.current=new URL(path,location.origin).href;setOpen(true);}
  },[]);
  return {...session,openDetail,loginView:open?<div className="consumer-auth-overlay" role="dialog" aria-modal="true" aria-label="로그인">
    <ConsumerAuthView apple={isAppleDevice()} onClose={()=>setOpen(false)} onBrowse={()=>setOpen(false)} error={new URLSearchParams(location.search).has('login_error')?'로그인에 실패했어요. 다시 시도해 주세요.':undefined} onProvider={p=>location.assign(oauthUrl(AUTH_API,p,returnTo.current))}/>
  </div>:null};
}
