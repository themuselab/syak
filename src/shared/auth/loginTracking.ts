import { trackPortfolio } from '../platform/portfolio-tracking';
const key = 'syak:analytics:pending-login';
/** 로그인 콜백이 신규 가입이면 signup=1을 붙여 돌려보낸다. 화면이 주소를 바꾸기 전에 읽고 바로 지운다. */
function takeSignup() {
  if (typeof location === 'undefined') return false;
  const url = new URL(location.href);
  if (!url.searchParams.has('signup')) return false;
  const created = url.searchParams.get('signup') === '1';
  url.searchParams.delete('signup');
  try { history.replaceState(history.state, '', url); } catch { /* address cleanup is optional */ }
  return created;
}
const signedUp = takeSignup();
export function beginLogin(method: string) {
  try { sessionStorage.setItem(key, JSON.stringify({ method, at: Date.now() })); } catch { /* storage optional */ }
  trackPortfolio('login_start', { method, section: '소셜 로그인 시작' });
}
export function completeLogin(success: boolean) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    sessionStorage.removeItem(key);
    const pending = JSON.parse(raw);
    if (!['naver', 'kakao'].includes(pending.method) || Date.now() - pending.at > 30 * 60 * 1000) return;
    trackPortfolio(success ? (signedUp ? 'sign_up' : 'login') : 'login_failed', { method: pending.method,
      section: success ? (signedUp ? '회원가입 완료' : '로그인 완료') : '로그인 실패' });
  } catch { /* storage must not block authentication */ }
}
