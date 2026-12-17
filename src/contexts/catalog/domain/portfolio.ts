// Public photo categories; retained shop records may have other categories.
export const PORTFOLIO_CATEGORIES = ['네일', '헤어'] as const;
export interface PortfolioCard {
  id: string; shopId: string; shopName: string; matchTime?: string|null; region: string; category: string;
  imageUrl: string; thumbnailUrl?: string; sourceUrl: string; archivedAt: string;
  shopImageUrl?: string | null; shopMinPrice: number | null; isPartner: boolean;
  treatmentName: string | null; treatmentPrice: number | null; tags: string[];
}
export interface PortfolioPage { items: PortfolioCard[]; nextCursor: string | null; asOf: string }
export interface PortfolioFilters { category: string; region: string; search: string; sort: 'recommend' | 'latest'; shopId?: string; collection?: 'all' | 'vacancy' | 'deal' }
