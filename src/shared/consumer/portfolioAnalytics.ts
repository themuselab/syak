import { useEffect, useRef } from 'react';

export type SendPortfolioEvent = (name: string, properties: Record<string, string | number | boolean>) => void;
type Card = { id: string; shopId: string; category: string; isPartner: boolean; region: string };
/** 사진이 놓인 자리. surface: feed(홈·검색 결과) / related(상세의 같은 샵 사진) / saved(저장한 디자인), position은 1부터. */
export type PhotoPlace = { surface: 'feed' | 'related' | 'saved'; position: number };
export function photoProperties(card: Card) {
  return { photo_id: card.id, shop_id: card.shopId, shop_category: card.category,
    shop_type: card.isPartner ? 'partner' : 'general', is_partner: card.isPartner ? 1 : 0,
    shop_district: card.region, source: 'portfolio', ui_version: 'v2' };
}
export function usePortfolioAnalytics(send: SendPortfolioEvent, state: {
  tab: string; category: string; region: string; sort: string; collection?: string;
  search: string; photo: Card | null;
}) {
  const screen = state.photo ? 'photo_detail' : state.tab;
  const lastScreen = useRef('');
  const lastFilters = useRef('');
  const lastPhoto = useRef('');
  useEffect(() => {
    if (lastScreen.current === screen) return;
    lastScreen.current = screen;
    const labels: Record<string, string> = { home: '사진 피드', search: '검색', calendar: '예약', my: '마이페이지', photo_detail: '디자인 상세' };
    send('app_screen_view', { screen_name: screen, section: labels[screen] ?? screen, ui_version: 'v2' });
  }, [send, screen]);
  const filterKey = JSON.stringify([state.category, state.region, state.sort, state.collection ?? 'all', state.search]);
  useEffect(() => {
    if (lastFilters.current === filterKey) return;
    const initialized = Boolean(lastFilters.current);
    lastFilters.current = filterKey;
    if (initialized) send('filter_apply', { category: state.category, region: state.region,
      sort: state.sort, collection: state.collection ?? 'all', has_query: Boolean(state.search),
      section: '피드 탐색 조건', ui_version: 'v2' });
  }, [send, filterKey, state.category, state.region, state.sort, state.collection, state.search]);
  useEffect(() => {
    const id = state.photo?.id ?? '';
    if (lastPhoto.current === id) return;
    lastPhoto.current = id;
    if (state.photo) send('gallery_view', { ...photoProperties(state.photo), section: '디자인 상세 조회' });
  }, [send, state.photo]);
  usePhotoDwell(state.photo, send);
}

/** 사진 상세를 실제로 보고 있던 시간. 화면이 가려지면 끊어서 보내므로 한 번 볼 때 여러 번 나올 수 있다(ms를 더해서 쓴다). */
export function usePhotoDwell(photo: Card | null, send: SendPortfolioEvent) {
  useEffect(() => {
    if (!photo) return;
    let since = document.visibilityState === 'visible' ? Date.now() : 0;
    const flush = () => {
      if (!since) return;
      const ms = Date.now() - since;
      since = 0;
      send('gallery_close', { ...photoProperties(photo), ms, section: '디자인 상세 체류' });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') since ||= Date.now();
      else flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { document.removeEventListener('visibilitychange', onVisibility); flush(); };
  }, [photo, send]);
}

// Bound memory even during long infinite-scroll sessions; remounts do not inflate impressions.
const seen = new Set<string>();
export function usePhotoImpression(card: Card, send: SendPortfolioEvent, { surface, position }: PhotoPlace) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined' || seen.has(card.id)) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.5)) return;
      if (!seen.has(card.id)) {
        seen.add(card.id);
        if (seen.size > 2000) seen.delete(seen.values().next().value!);
        send('impression', { ...photoProperties(card), surface, position, section: '사진 카드 노출' });
      }
      observer.disconnect();
    }, { threshold: 0.5 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [card, send, surface, position]);
  return ref;
}
