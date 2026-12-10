import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PortfolioCard } from "../../domain/portfolio";
import { portfolioImageUrl } from "../hooks/usePortfolioFeed";
import { imageOverscan } from '../../../../shared/consumer/imagePolicy';
import { usePhotoImpression } from '../../../../shared/consumer/portfolioAnalytics';
import { trackPortfolio } from '../../../../shared/platform/portfolio-tracking';
export type V2IconName =
  | "home-outline"
  | "user-solid"
  | "home"
  | "search-solid"
  | "search"
  | "calendar-solid"
  | "calendar"
  | "user"
  | "bell"
  | "heart-outline"
  | "heart-solid"
  | "syak"
  | "sort"
  | "flame";
export function V2Icon({ name }: { name: V2IconName }) {
  return (
    <img
      className={`v2-icon v2-icon-${name}`}
      src={`/v2/${name}.svg`}
      alt=""
      aria-hidden="true"
    />
  );
}
export function PortfolioTile({
  card,
  onSelect,
  priority = false,
}: {
  priority?: boolean;
  card: PortfolioCard;
  onSelect: (card: PortfolioCard) => void;
}) {
  const [failed, setFailed] = useState(false);
  const impressionRef = usePhotoImpression(card, trackPortfolio);
  const ratio = 175.5 / 225;
  // PortfolioGrid already bounds mounted tiles; start these small images immediately.
  return (
    <button
      className="v2-tile"
      ref={impressionRef}
      onClick={() => onSelect(card)}
      aria-label={`${card.shopName} ${card.category} 디자인 보기`}
    >
      {!failed ? (
        <img
          className="v2-photo"
          style={{ aspectRatio: ratio }}
          src={portfolioImageUrl(card.thumbnailUrl || card.imageUrl)}
          alt={`${card.shopName}의 ${card.category} 디자인`}
          loading="eager"
          fetchPriority={priority ? "high" : "low"}
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="v2-photo-placeholder" style={{ aspectRatio: ratio }}>
          {failed ? "사진을 불러오지 못했어요" : null}
        </span>
      )}
      <span className="v2-card-description">
        {card.treatmentName && (
          <span className="v2-treatment">{card.treatmentName}</span>
        )}
        {card.shopMinPrice != null && (
          <strong className="v2-price" title="샵 기준 최저 시술 가격">
            {card.shopMinPrice.toLocaleString("ko-KR")}원부터
          </strong>
        )}
        <span className="v2-caption">{card.shopName}</span>
      </span>
    </button>
  );
}
export function PortfolioGrid({
  items,
  onSelect,
}: {
  items: PortfolioCard[];
  onSelect: (card: PortfolioCard) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({
    count: 2,
    width: 0,
    gap: 16,
    stagger: 128,
    descriptions: true,
    top: 0,
    bottom: 900,
  });
  useLayoutEffect(() => {
    const element = grid.current;
    if (!element) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const column = element.querySelector<HTMLElement>(".v2-column");
      if (!column) return;
      let parent = element.parentElement;
      while (
        parent &&
        !/(auto|scroll)/.test(getComputedStyle(parent).overflowY)
      )
        parent = parent.parentElement;
      const viewport = parent?.getBoundingClientRect() ?? {
        top: 0,
        bottom: innerHeight,
      };
      const bounds = element.getBoundingClientRect();
      const style = getComputedStyle(column);
      const second = element.children[1] as HTMLElement | undefined;
      const next = {
        count:
          Number(getComputedStyle(element).getPropertyValue("--v2-columns")) ||
          2,
        width: column.getBoundingClientRect().width,
        gap: parseFloat(style.rowGap) || 0,
        stagger: second
          ? parseFloat(getComputedStyle(second).paddingTop) || 0
          : 0,
        descriptions: !element.closest(".v2-detail"),
        top: viewport.top - bounds.top - imageOverscan(),
        bottom: viewport.bottom - bounds.top + imageOverscan(),
      };
      setLayout((previous) =>
        Object.keys(next).every(
          (key) =>
            previous[key as keyof typeof next] ===
            next[key as keyof typeof next],
        )
          ? previous
          : next,
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    document.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    measure();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return (
    <div className="v2-grid" ref={grid}>
      {Array.from({ length: layout.count }, (_, column) => {
        let height = 0;
        const visible: { card: PortfolioCard; top: number; height: number }[] =
          [];
        const offset = column % 2 ? layout.stagger : 0;
        for (let index = column; index < items.length; index += layout.count) {
          const card = items[index];
          const lines =
            1 +
            Number(!!card.treatmentName) +
            Number(card.shopMinPrice != null);
          const description = layout.descriptions
            ? 6 +
              16 +
              (card.treatmentName ? 18 : 0) +
              (card.shopMinPrice != null ? 20 : 0) +
              (lines - 1) * 2
            : 0;
          const size = layout.width / (175.5 / 225) + description;
          if (
            layout.width > 0 &&
            height + offset + size >= layout.top &&
            height + offset <= layout.bottom
          )
            visible.push({ card, top: height, height: size });
          height += size + layout.gap;
        }
        return (
          <div
            className="v2-column"
            key={column}
            style={{
              position: "relative",
              height: Math.max(0, height - layout.gap),
              flexShrink: 0,
            }}
          >
            {visible.map((item) => (
              <div
                key={item.card.id}
                style={{
                  position: "absolute",
                  top: item.top + offset,
                  left: 0,
                  right: 0,
                  height: item.height,
                }}
              >
                <PortfolioTile card={item.card} onSelect={onSelect} priority={item.top + offset < layout.bottom - imageOverscan()} />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
export function LoadMore({
  loading,
  error,
  hasMore,
  onMore,
  onRetry,
}: {
  loading: boolean;
  error: string;
  hasMore: boolean;
  onMore: () => void;
  onRetry: () => void;
}) {
  const target = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!target.current || !hasMore || loading || error) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) onMore();
      },
      { rootMargin: "1000px" },
    );
    observer.observe(target.current);
    return () => observer.disconnect();
  }, [hasMore, loading, error, onMore]);
  return (
    <div ref={target} className="v2-load" aria-live="polite">
      {loading ? (
        "사진을 불러오고 있어요"
      ) : error ? (
        <>
          <p>{error}</p>
          <button onClick={onRetry}>다시 시도</button>
        </>
      ) : hasMore ? (
        <button onClick={onMore}>더 보기</button>
      ) : null}
    </div>
  );
}
