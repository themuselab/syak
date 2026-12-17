import { currentPromotion } from '../domain/promotion';
// Catalog 어댑터 — 백엔드 API(RDS)에서 카탈로그 조회.
// (예전 Supabase 직접 호출 → api-shop-repository로 이전. 매핑은 동일, 원천만 RDS)
import type { ShopRepository, Bounds } from "../ports/shop-repository";
import type { ShopSummary, ShopDetail, ShopPin } from "../domain/shop";
import { apiGet } from "../../../shared/platform/api";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toSummary(r: any): ShopSummary {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    categories: r.categories ?? [],
    gu: r.gu,
    coord: { lat: r.lat, lng: r.lng },
    representativeImage: r.representative_image,
    reviewCount: r.review_count ?? 0,
    priceTier: r.price_tier,
    minPrice: r.min_price,
    firstVisitDeal: r.first_visit_deal,
    hasEvent: !!currentPromotion(r.event_desc),
    eventDesc: currentPromotion(r.event_desc),
    eventPrice: currentPromotion(r.event_desc) ? r.event_price ?? null : null,
    isPartner: !!r.is_partner,
    pilotCoupon: currentPromotion(r.pilot_coupon),
    todayOpen: !!r.today_open,
    reservable: r.reservable,
    services: r.services ?? [],
  };
}

const bboxQuery = (b: Bounds, limit: number) =>
  `swLat=${b.swLat}&swLng=${b.swLng}&neLat=${b.neLat}&neLng=${b.neLng}&limit=${limit}`;

type FeedItem = { id: string; photos: string[]; previewReview: string | null; slotSummary: { times: string[] }[] };

// Reuse the app's public batch read model; never fetch each card's full detail.
async function enrichFeed(rows: ShopSummary[], query: string): Promise<ShopSummary[]> {
  try {
    const result = await apiGet<{ items: FeedItem[] }>(`shops?${query}&sort=review&limit=100`);
    const items = new Map(result.items.map(item => [item.id, item]));
    const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' }).format(new Date());
    return rows.map(row => {
      const item = items.get(row.id);
      return item ? { ...row, photos: item.photos, previewReview: item.previewReview,
        todayTimes: row.todayOpen ? [...new Set(item.slotSummary.flatMap(slot => slot.times).map(t => t.slice(0, 5)).filter(t => t >= now))].sort() : [] } : row;
    });
  } catch { return rows; }
}

export class ApiShopRepository implements ShopRepository {
  private detailCache = new Map<string, {value:ShopDetail;expires:number}>();

  async inBounds(b: Bounds, limit = 600): Promise<ShopSummary[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await apiGet<any[]>(`web/shops/in-bounds?${bboxQuery(b, limit)}`);
    return enrichFeed(rows.map(toSummary), bboxQuery(b, limit).replace(/&limit=\d+$/, ''));
  }

  async pinsInBounds(b: Bounds, limit = 5000): Promise<ShopPin[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await apiGet<any[]>(`web/shops/pins?${bboxQuery(b, limit)}`);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return rows.map((r: any) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      gu: r.gu,
      coord: { lat: r.lat, lng: r.lng },
      hasEvent: !!currentPromotion(r.event_desc),
      eventPrice: currentPromotion(r.event_desc) ? r.event_price ?? null : null,
      isPartner: !!r.is_partner,
      todayOpen: !!r.today_open,
    }));
  }

  async byGu(gu: string, limit = 600): Promise<ShopSummary[]> {
    return this.byGus([gu], limit);
  }

  async byGus(gus: string[], limit = 600): Promise<ShopSummary[]> {
    if (!gus.length) return [];
    const q = encodeURIComponent(gus.join(","));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await apiGet<any[]>(`web/shops/by-gu?gus=${q}&limit=${limit}`);
    return enrichFeed(rows.map(toSummary), `districts=${q}`);
  }

  async partners(limit = 200): Promise<ShopSummary[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await apiGet<any[]>(`web/shops/partners?limit=${limit}`);
    return enrichFeed(rows.map(toSummary), 'is_partner=true');
  }

  async searchByName(query: string): Promise<ShopSummary[]> {
    const q0 = query.trim();
    if (!q0) return [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await apiGet<any[]>(`web/shops/search?q=${encodeURIComponent(q0)}`);
    return enrichFeed(rows.map(toSummary), `q=${encodeURIComponent(q0)}`);
  }

  async byId(id: string): Promise<ShopDetail | null> {
    const cached=this.detailCache.get(id);
    if(cached && cached.expires>Date.now())return cached.value;
    this.detailCache.delete(id);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await apiGet<any[]>(`web/shops/${encodeURIComponent(id)}/detail`);
    let detail: ShopDetail | null = null;
    const row = rows[0];
    if (row?.detail) {
      let routes = (row.detail.reservationRoutes ?? []) as ShopDetail["reservationRoutes"];
      if (row.biz_id && !routes.some((r) => r.type === "naver")) {
        const url = `https://m.booking.naver.com/booking/${row.biz_type ?? 13}/bizes/${row.biz_id}`;
        routes = [{ type: "naver", label: "네이버 예약", value: url }, ...routes];
      }
      detail = {
        ...(row.detail as ShopDetail),
        id,
        reservationRoutes: routes,
        services: row.services ?? row.detail.services ?? [],
        hasEvent: !!currentPromotion(row.event_desc),
        eventDesc: currentPromotion(row.event_desc),
        eventPrice: currentPromotion(row.event_desc) ? row.event_price ?? null : null,
        isPartner: !!row.is_partner,
        pilotCoupon: currentPromotion(row.pilot_coupon),
        pilotHours: row.pilot_hours ?? null,
        todayOpen: !!row.today_open,
      };
    }
    if(detail){
      if(this.detailCache.size>=24)this.detailCache.delete(this.detailCache.keys().next().value!);
      this.detailCache.set(id,{value:detail,expires:Date.now()+60000});
    }
    return detail;
  }
}
