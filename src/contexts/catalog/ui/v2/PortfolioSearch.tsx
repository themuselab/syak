import { PORTFOLIO_CATEGORIES } from '../../domain/portfolio';
import type { PortfolioCard, PortfolioFilters } from "../../domain/portfolio";
import { portfolioImageUrl, usePortfolioFeed } from "../hooks/usePortfolioFeed";
import { LoadMore } from "./PortfolioPrimitives";

function SearchSection({
  category,
  region,
  onSelect,
  onCategory,
}: {
  category: string;
  region: string;
  onSelect: (card: PortfolioCard) => void;
  onCategory: (category: string) => void;
}) {
  const feed = usePortfolioFeed({
    category,
    region,
    search: "",
    sort: "recommend",
  });
  return (
    <section className="v2-search-section">
      <small>추천 디자인</small>
      <div className="v2-search-section-title">
        <h2>{category}</h2>
        <button onClick={() => onCategory(category)}>더보기</button>
      </div>
      <div className="v2-search-previews">
        {feed.items.slice(0, 3).map((card) => (
          <button
            key={card.id}
            onClick={() => onSelect(card)}
            aria-label={`${card.shopName} 디자인 보기`}
          >
            <img
              src={portfolioImageUrl(card.thumbnailUrl || card.imageUrl)}
              alt={`${card.shopName} ${card.category}`}
              loading="lazy"
            />
          </button>
        ))}
      </div>
      {feed.loading && (
        <div className="v2-search-previews" aria-label="사진을 불러오는 중">
          {[0, 1, 2].map((i) => (
            <span className="v2-search-placeholder" key={i} />
          ))}
        </div>
      )}
      {feed.error && (
        <LoadMore
          loading={false}
          error={feed.error}
          hasMore={false}
          onMore={feed.loadMore}
          onRetry={feed.refresh}
        />
      )}
      {!feed.loading && !feed.error && !feed.items.length && (
        <p className="v2-muted">이 지역의 디자인을 준비하고 있어요.</p>
      )}
    </section>
  );
}

export function PortfolioSearch({
  region,
  onSelect,
  onCategory,
}: {
  region: PortfolioFilters["region"];
  onSelect: (card: PortfolioCard) => void;
  onCategory: (category: string) => void;
}) {
  return (
    <div className="v2-search-landing">
      <button
        className="v2-search-banner"
        onClick={() => onCategory("네일")}
        aria-label="네일 디자인 둘러보기"
      >
        <img
          src="/v2/search-banner-art.png"
          alt="WE'RE OPEN! 네일 디자인 둘러보기"
        />
      </button>
      {PORTFOLIO_CATEGORIES.map((category) => (
        <SearchSection
          key={category}
          category={category}
          region={region}
          onSelect={onSelect}
          onCategory={onCategory}
        />
      ))}
    </div>
  );
}
