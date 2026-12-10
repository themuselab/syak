import { trackPortfolio } from '../platform/portfolio-tracking';
const key = 'syak:analytics:pending-login';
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
    trackPortfolio(success ? 'login' : 'login_failed', { method: pending.method,
      section: success ? '로그인 완료' : '로그인 실패' });
  } catch { /* storage must not block authentication */ }
}
