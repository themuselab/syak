// Public photo categories; retained shop records may have other categories.
export const PORTFOLIO_CATEGORIES = ['네일', '헤어'] as const;
// Keep SEO-only categories selectable on their landing feed even before photos arrive.
export const LANDING_CATEGORIES = [...PORTFOLIO_CATEGORIES, '반영구'] as const;
export function landingFilters(search: string, data: {region?:string;category?:string}, savedRegion: string) {
  const params = new URLSearchParams(search);
  const category = params.get('cat') || data.category || '';
  return {
    region: params.get('gu') ?? data.region ?? savedRegion,
    category: LANDING_CATEGORIES.some(value => value === category) ? category : '',
  };
}
export interface PortfolioCard {
  id: string; shopId: string; shopName: string; matchTime?: string|null; region: string; category: string;
  imageUrl: string; thumbnailUrl?: string; sourceUrl: string; archivedAt: string;
  shopImageUrl?: string | null; shopMinPrice: number | null; isPartner: boolean;
  treatmentName: string | null; treatmentPrice: number | null; tags: string[];
}
export interface PortfolioPage { items: PortfolioCard[]; nextCursor: string | null; asOf: string }
export interface PortfolioFilters { category: string; region: string; search: string; sort: 'recommend' | 'latest'; shopId?: string; collection?: 'all' | 'vacancy' | 'deal' }
