// Meta 픽셀 — 광고로 들어온 사람이 상세 조회·앱스토어 이동·가입·로그인까지 갔는지 본다.
// 웹(www)과 앱 웹(app)이 같은 내용의 파일을 쓴다. 이름·연락처·검색어는 보내지 않는다.
type Properties = Record<string, string | number | boolean>;
type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void; queue?: unknown[][]; loaded?: boolean; version?: string; push?: unknown;
};
type Browser = Window & { fbq?: Fbq; _fbq?: Fbq };
const HOSTS = ['themuselab.kr', 'www.themuselab.kr', 'app.themuselab.kr'];

function content(type: string, id: unknown, category: unknown) {
  return { content_type: type, ...(id ? { content_ids: [String(id)] } : {}), ...(category ? { content_category: String(category) } : {}) };
}

/** 분석 이벤트 이름 → [Meta 이벤트, 속성, 커스텀 여부]. 해당 없으면 undefined. */
export function toMetaEvent(name: string, p: Properties): [string, Properties | object, boolean] | undefined {
  switch (name) {
    case 'shop_view': return ['ViewContent', content('shop', p.shop_id, p.shop_category), false];
    // 디자인(사진) 상세. photo_id가 없는 gallery_view는 샵 상세 안에서 사진을 넘긴 것이라 제외한다.
    case 'gallery_view': return p.photo_id ? ['ViewContent', content('design', p.photo_id, p.shop_category), false] : undefined;
    case 'reserve_click': return ['Lead', content('shop', p.shop_id, p.shop_category), false];
    case 'sign_up': return ['CompleteRegistration', { registration_method: String(p.method ?? '') }, false];
    case 'login': return ['Login', { login_method: String(p.method ?? '') }, true];
    // 스토어가 아니라 앱 웹 버전으로 가는 클릭(store=web)은 스토어 클릭이 아니다.
    case 'app_open_click':
    case 'app_install_click':
      return p.store === 'ios' || p.store === 'android'
        ? ['AppStoreClick', { store: p.store, placement: String(p.placement ?? '') }, true] : undefined;
    default: return undefined;
  }
}

export function createMetaPixel(pixelId: string | undefined, skip: () => boolean) {
  const id = pixelId?.trim() ?? '';
  let active: boolean | undefined;
  /** 픽셀을 한 번만 불러오고 PageView를 보낸다. 운영 도메인 밖이거나 skip()이면 아무것도 하지 않는다. */
  function start(): boolean {
    if (active !== undefined) return active;
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    active = /^\d+$/.test(id) && HOSTS.includes(window.location.hostname) && !skip();
    if (!active) return false;
    const w = window as Browser;
    if (!w.fbq) {
      const fn: Fbq = (...args) => { if (fn.callMethod) fn.callMethod(...args); else fn.queue!.push(args); };
      fn.queue = []; fn.loaded = true; fn.version = '2.0'; fn.push = fn;
      w.fbq = fn; w._fbq ??= fn;
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);
      w.fbq('init', id);
      w.fbq('track', 'PageView');
    }
    return true;
  }
  function emit(event: string, params?: object, custom = false) {
    try { if (start()) (window as Browser).fbq?.(custom ? 'trackCustom' : 'track', event, params); } catch { /* 계측 실패가 화면을 막지 않는다 */ }
  }
  return {
    start, emit,
    onEvent(name: string, params: Properties) { const e = toMetaEvent(name, params); if (e) emit(...e); },
  };
}
