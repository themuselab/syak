import { canShowFeedAds } from "./adFit";
import { FeedAd } from "./FeedAd";
import { adCardHeight, feedAdLayout } from "./feedAdLayout";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PortfolioCard } from "../../domain/portfolio";
import { portfolioImageUrl } from "../hooks/usePortfolioFeed";
import { imageOverscan } from "../../../../shared/consumer/imagePolicy";
import { usePhotoImpression } from "../../../../shared/consumer/portfolioAnalytics";
import { trackPortfolio } from "../../../../shared/platform/portfolio-tracking";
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
        <span className="v2-caption">
          {card.matchTime && "수집 " + card.matchTime + " · "}
          {card.shopName}
        </span>
      </span>
    </button>
  );
}
// Column rows are sorted and never overlap. Skip everything above the window.
function visibleRows<T extends { top: number; height?: number }>(
  rows: T[],
  range: { top: number; bottom: number },
  height = 0,
) {
  let lo = 0,
    hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (rows[mid].top + (rows[mid].height ?? height) < range.top) lo = mid + 1;
    else hi = mid;
  }
  let end = lo;
  while (end < rows.length && rows[end].top <= range.bottom) end++;
  return rows.slice(lo, end);
}
export function PortfolioGrid({
  feedAds = false,
  items,
  onSelect,
}: {
  feedAds?: boolean;
  items: PortfolioCard[];
  onSelect: (card: PortfolioCard) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({
    count: 2,
    width: 0,
    columnGap: 0,
    gap: 16,
    stagger: 128,
    descriptions: true,
  });
  const [range, setRange] = useState({ top: 0, bottom: 900 });
  useLayoutEffect(() => {
    const element = grid.current;
    if (!element) return;
    let parent = element.parentElement;
    while (parent && !/(auto|scroll)/.test(getComputedStyle(parent).overflowY))
      parent = parent.parentElement;
    const scroller = parent ?? window;
    let frame = 0;
    let lastTop = NaN,
      lastBottom = NaN;
    function updateRange() {
      frame = 0;
      if (!element) return;
      const y =
        (parent?.getBoundingClientRect().top ?? 0) -
        element.getBoundingClientRect().top;
      const pad = imageOverscan();
      // Move the window in chunks; keep overscan even at a chunk boundary.
      const top = Math.floor((y - pad) / 192) * 192;
      const bottom =
        Math.ceil((y + (parent?.clientHeight ?? innerHeight) + pad) / 192) *
        192;
      if (top === lastTop && bottom === lastBottom) return;
      lastTop = top;
      lastBottom = bottom;
      setRange({ top, bottom });
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(updateRange);
    }
    const measure = () => {
      const column = element.querySelector<HTMLElement>(".v2-column");
      if (!column) return;
      const css = getComputedStyle(element);
      const count = Number(css.getPropertyValue("--v2-columns")) || 2;
      const columnGap = parseFloat(css.columnGap) || 0;
      const width =
        (element.clientWidth -
          parseFloat(css.paddingLeft) -
          parseFloat(css.paddingRight) -
          (count - 1) * columnGap) /
        count;
      const second = element.children[1];
      const next = {
        count,
        width,
        columnGap,
        gap: parseFloat(getComputedStyle(column).rowGap) || 0,
        stagger: second
          ? parseFloat(getComputedStyle(second).paddingTop) || 0
          : 0,
        descriptions: !element.closest(".v2-detail"),
      };
      setLayout((prev) =>
        Object.keys(next).every(
          (k) => prev[k as keyof typeof next] === next[k as keyof typeof next],
        )
          ? prev
          : next,
      );
      updateRange();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (parent) observer.observe(parent);
    scroller.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
    };
  }, [layout.count]);
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const { columns, format } = useMemo(() => {
    const columns = Array.from({ length: layout.count }, (_, index) => ({
      height: index % 2 ? layout.stagger : 0,
      tiles: [] as { card: PortfolioCard; top: number; height: number }[],
      ads: [] as { slot: number; top: number }[],
    }));
    const format =
      feedAds && canShowFeedAds()
        ? feedAdLayout(layout.width, layout.columnGap, columns.length)
        : null;
    for (let index = 0; index < items.length && layout.width > 0; index++) {
      const card = items[index];
      const column =
        format && index >= 12
          ? columns.reduce((a, b) => (a.height <= b.height ? a : b))
          : columns[index % columns.length];
      const lines =
        1 + Number(!!card.treatmentName) + Number(card.shopMinPrice != null);
      const description = layout.descriptions
        ? 6 +
          16 +
          (card.treatmentName ? 18 : 0) +
          (card.shopMinPrice != null ? 20 : 0) +
          (lines - 1) * 2
        : 0;
      const size =
        layout.width / (175.5 / 225) + description;
      column.tiles.push({ card, top: column.height, height: size });
      column.height += size + layout.gap;
      if (!format || (index + 1) % 12 !== 0) continue;
      const slot = (index + 1) / 12;

      const { span } = format;
      // Reserve adjacent columns without stretching the fixed-size banner.
      let start = 0;
      let top = Infinity;
      for (let k = 0; k <= columns.length - span; k++) {
        const y = Math.max(...columns.slice(k, k + span).map((c) => c.height));
        if (y < top) {
          start = k;
          top = y;
        }
      }
      columns[start].ads.push({ slot, top });
      for (let k = start; k < start + span; k++)
        columns[k].height = top + adCardHeight + layout.gap;
    }
    return { columns, format };
  }, [items, layout, feedAds]);
  return (
    <div className="v2-grid" ref={grid} style={{ overflowAnchor: "none" }}>
      {columns.map(({ height, tiles, ads }, column) => (
        <div
          className="v2-column"
          key={column}
          style={{
            position: "relative",
            height: Math.max(0, height - layout.gap),
            flexShrink: 0,
          }}
        >
          {visibleRows(tiles, range).map((item) => (
            <div
              key={item.card.id}
              style={{
                position: "absolute",
                top: item.top,
                left: 0,
                right: 0,
                height: item.height,
              }}
            >
              <PortfolioTile
                card={item.card}
                onSelect={onSelect}
                priority={item.top < range.bottom - imageOverscan()}
              />
            </div>
          ))}
          {format &&
            visibleRows(ads, range, adCardHeight).map((ad) =>
              failed.has(format.unit + ":" + ad.slot) ? (
                <div
                  key={"tip" + ad.slot}
                  style={{
                    position: "absolute",
                    top: ad.top,
                    left: format.left,
                    width: format.width,
                    height: adCardHeight,
                    display: "grid",
                    placeContent: "center",
                    textAlign: "center",
                    borderRadius: 12,
                    background: "var(--syak-panel)",
                    padding: 24,
                  }}
                >
                  <img
                    src="/brand/syak-symbol-pink.png"
                    alt="샥"
                    width="32"
                    height="32"
                    style={{ margin: "0 auto 12px" }}
                  />
                  {ad.slot % 2
                    ? "마음에 드는 사진을 눌러 같은 샵의 다른 디자인도 확인해 보세요."
                    : "지역을 선택하면 가까운 샵의 디자인을 모아 볼 수 있어요."}
                </div>
              ) : (
                <FeedAd
                  key={format.unit + ad.slot}
                  format={format}
                  {...ad}
                  onFail={setFailed}
                />
              ),
            )}
        </div>
      ))}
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
    let root = target.current.parentElement;
    while (root && !/(auto|scroll)/.test(getComputedStyle(root).overflowY))
      root = root.parentElement;
    const ahead = Math.min(
      1800,
      Math.max(700, (root?.clientHeight || innerHeight) * 1.6),
    );
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) onMore();
      },
      { root, rootMargin: `0px 0px ${ahead}px 0px` },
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
