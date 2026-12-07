export type ConsumerProvider = 'kakao' | 'naver' | 'apple';
export const consumerProviders: {id: ConsumerProvider; label: string; icon: string}[] = [
  {id:'apple',label:'Apple 로그인',icon:'/v2/social-apple.png'},
  {id:'kakao',label:'카카오 로그인',icon:'/v2/social-kakao.png'},
  {id:'naver',label:'네이버 로그인',icon:'/v2/social-naver.png'},
];
export function isAppleDevice(userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent) {
  return /iPhone|iPad|iPod|Macintosh|Mac OS X/i.test(userAgent) && !/Android/i.test(userAgent);
}
export function oauthUrl(apiBase: string, provider: ConsumerProvider, returnTo: string) {
  return `${apiBase.replace(/\/$/,'')}/auth/web/${provider}/start?${new URLSearchParams({returnTo})}`;
}
const RETURN_KEY='syak.auth.returnTo';
export function rememberReturn(path: string) {
  if(typeof window==='undefined') return;
  try { const u=new URL(path,location.origin); if(u.origin===location.origin) sessionStorage.setItem(RETURN_KEY,u.pathname+u.search); } catch { /* storage unavailable */ }
}
export function loginReturnPath(fallback = '/home', consume = false) {
  if(typeof window==='undefined') return fallback;
  try { const path=sessionStorage.getItem(RETURN_KEY);if(consume)sessionStorage.removeItem(RETURN_KEY);const u=new URL(path||fallback,location.origin);return u.origin===location.origin?u.pathname+u.search:fallback; } catch {return fallback;}
}
