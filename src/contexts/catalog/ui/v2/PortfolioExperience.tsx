import { AvailableSlots } from "./AvailableSlots";
import { ShopAvatar } from "./ShopAvatar";
import { RegionOnboarding } from "./RegionOnboarding";
import { readPortfolioRegion, savePortfolioRegion } from "./portfolioRegion";
import { MyTab, ReservationTab } from "./MemberTabs";
import { useMemberData } from "./useMemberData";
import { memberRequest } from "./memberRequest";
import { useSavedDesigns } from "./useSavedDesigns";
import { PortfolioSearch } from "./PortfolioSearch";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { PortfolioCard, PortfolioFilters } from "../../domain/portfolio";
import {
  portfolioImageUrl,
  rememberPortfolioCategory,
  usePortfolioFeed,
} from "../hooks/usePortfolioFeed";
import { LoadMore, PortfolioGrid, V2Icon } from "./PortfolioPrimitives";
import { usecases } from "../../../../app/composition-root";
import { Icon } from "../../../../shared/ui/Icon";
import { resolveAttribution } from "../../../../shared/platform/attribution";
import { isReturningVisitor } from "../../../../shared/platform/visitor";
import "./portfolio.css";
import "./responsive.css";

const ShopDetail = lazy(() =>
  import("../ShopDetailSheet").then((m) => ({ default: m.ShopDetailSheet })),
);
const categories = ["네일", "헤어", "메이크업"];
const defaultFilters: PortfolioFilters = {
  category: "",
  region: "",
  search: "",
  sort: "recommend",
};

function PhotoDetail({
  card,
  saved,
  onSave,
  saveError,
  onClose,
  onShop,
  onSelect,
}: {
  card: PortfolioCard;
  saved: boolean;
  onSave: () => void;
  saveError: string;
  onClose: () => void;
  onShop: (id: string) => void;
  onSelect: (card: PortfolioCard) => void;
}) {
  const related = usePortfolioFeed({ ...defaultFilters, shopId: card.shopId });
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog
      className="v2-detail"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header className="v2-detail-bar">
        <button aria-label="사진 상세 닫기" onClick={onClose}>
          <Icon name="back" />
        </button>
        <button
          aria-label={saved ? "디자인 저장 해제" : "디자인 저장"}
          aria-pressed={saved}
          onClick={onSave}
        >
          <V2Icon name={saved ? "heart-solid" : "heart-outline"} />
        </button>
      </header>
      <div className="v2-detail-content">
        {saveError && <p role="alert">{saveError}</p>}
        <img
          className="v2-detail-photo"
          src={portfolioImageUrl(card.imageUrl)}
          alt={`${card.shopName} ${card.category} 디자인`}
        />
        <p className="v2-muted">{card.category}</p>
        {card.treatmentName && <h2>{card.treatmentName}</h2>}
        {card.shopMinPrice != null && (
          <p className="v2-detail-price">
            샵 시술 {card.shopMinPrice.toLocaleString("ko-KR")}원부터
          </p>
        )}
        <button className="v2-shop-card" onClick={() => onShop(card.shopId)}>
          <ShopAvatar src={card.shopImageUrl} name={card.shopName} />
          <span>
            <strong>{card.shopName}</strong>
            <small>{card.region}</small>
            {card.isPartner && (
              <small className="v2-primary-text">샥 파트너샵</small>
            )}
          </span>
          <Icon name="arrow" />
        </button>
        <AvailableSlots key={card.shopId} shopId={card.shopId} />
        <h3>이 샵의 다른 디자인</h3>
        <PortfolioGrid
          items={related.items.filter((x) => x.id !== card.id)}
          onSelect={onSelect}
        />
        <LoadMore
          {...related}
          onMore={related.loadMore}
          onRetry={related.refresh}
        />
        <a
          className="v2-source"
          href={card.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          사진 출처 · Instagram
        </a>
      </div>
      <footer>
        <button className="v2-primary" onClick={() => onShop(card.shopId)}>
          예약 가능한 빈자리 보기
        </button>
      </footer>
    </dialog>
  );
}

export default function PortfolioExperience() {
  const [filters, setFilters] = useState<PortfolioFilters>(defaultFilters);
  const [tab, setTab] = useState<"home" | "search" | "calendar" | "my">("home");
  const [draft, setDraft] = useState("");
  const [regionOpen, setRegionOpen] = useState(false);
  const [firstRegionVisit, setFirstRegionVisit] = useState(true);
  useEffect(() => {
    const saved = readPortfolioRegion();
    setFirstRegionVisit(saved === null);
    setRegionOpen(saved === null);
    if (saved !== null) setFilters((f) => ({ ...f, region: saved }));
  }, []);
  const [sortOpen, setSortOpen] = useState(false);
  const [photo, setPhoto] = useState<PortfolioCard | null>(null);
  const [shopId, setShopId] = useState<string | null>(() =>
    new URLSearchParams(location.search).get("shop"),
  );
  const feed = usePortfolioFeed(filters);
  const designs = useSavedDesigns();
  const memberData = useMemberData(memberRequest, tab === "my");
  const [memberStart, setMemberStart] = useState<"main" | "settings">("main");
  const browse = () => {
    setTab("home");
    setDraft("");
  };
  const openSettings = () => {
    setMemberStart("settings");
    setTab("my");
  };
  const searchLanding = tab === "search" && !draft.trim() && !filters.category;
  const openSearch = () => {
    setTab("search");
    setDraft("");
    setFilters((f) => ({ ...f, category: "", collection: "all", search: "" }));
  };
  useEffect(() => {
    const attr = resolveAttribution();
    usecases.analytics.track({
      event: "session_start",
      entry: attr.entry,
      source: attr.source,
      route: isReturningVisitor ? "returning" : "new",
    });
    const started = Date.now();
    let ended = false;
    const onHide = () => {
      if (document.visibilityState === "hidden" && !ended) {
        ended = true;
        usecases.analytics.track({
          event: "session_end",
          ms: Date.now() - started,
        });
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);
  useEffect(() => {
    const timer = setTimeout(
      () => setFilters((f) => ({ ...f, search: draft })),
      300,
    );
    return () => clearTimeout(timer);
  }, [draft]);
  function selectPhoto(card: PortfolioCard) {
    rememberPortfolioCategory(card.category);
    setPhoto(card);
    usecases.analytics.track({
      event: "gallery_view",
      shopId: card.shopId,
      isPartner: card.isPartner,
      source: "portfolio",
    });
  }
  function selectShop(id: string) {
    setPhoto(null);
    setShopId(id);
    const url = new URL(location.href);
    url.searchParams.set("shop", id);
    history.pushState({}, "", url);
  }
  function closeShop() {
    setShopId(null);
    const url = new URL(location.href);
    url.searchParams.delete("shop");
    history.replaceState({}, "", url);
  }
  useEffect(() => {
    const onPop = () => {
      setShopId(new URLSearchParams(location.search).get("shop"));
      setPhoto(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return (
    <main className="portfolio-v2">
      <div className="v2-scroll" key={tab}>
        {tab === "home" && (
          <header className="v2-header">
            <div className="v2-brand">
              <V2Icon name="syak" />
              <button className="v2-region" onClick={() => setRegionOpen(true)}>
                {filters.region || "전체 지역"}
                <Icon name="down" size={16} />
              </button>
            </div>
            <a
              className="v2-bell"
              href="https://app.themuselab.kr/notifications"
              aria-label="알림"
            >
              <V2Icon name="bell" />
            </a>
          </header>
        )}
        {tab === "search" && (
          <form className="v2-search" onSubmit={(e) => e.preventDefault()}>
            <V2Icon name="search" />
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="샵, 시술, 지역 검색"
              aria-label="샵, 시술, 지역 검색"
            />
            {draft && (
              <button
                type="button"
                onClick={() => setDraft("")}
                aria-label="검색어 지우기"
              >
                ×
              </button>
            )}
          </form>
        )}
        {(tab === "home" || tab === "search") &&
          (searchLanding ? (
            <PortfolioSearch
              region={filters.region}
              onSelect={selectPhoto}
              onCategory={(category) =>
                setFilters((f) => ({ ...f, category, collection: "all" }))
              }
            />
          ) : (
            <>
              <div className="v2-filters">
                <button
                  className="v2-sort"
                  aria-label="정렬 선택"
                  aria-expanded={sortOpen}
                  onClick={() => setSortOpen((v) => !v)}
                >
                  <V2Icon name="sort" />
                </button>
                <button
                  className={`v2-chip ${!filters.category && (!filters.collection || filters.collection === "all") ? "selected" : ""}`}
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      category: "",
                      collection: "all",
                    }))
                  }
                >
                  전체
                </button>
                {(
                  [
                    ["vacancy", "빈자리"],
                    ["deal", "핫딜"],
                  ] as const
                ).map(([collection, label]) => (
                  <button
                    key={collection}
                    className={`v2-chip ${filters.collection === collection ? "selected" : ""}`}
                    onClick={() =>
                      setFilters((f) => ({
                        ...f,
                        collection:
                          f.collection === collection ? "all" : collection,
                      }))
                    }
                  >
                    {collection === "deal" && <V2Icon name="flame" />}
                    {label}
                  </button>
                ))}
                <span className="v2-filter-divider" aria-hidden="true" />
                {categories.map((category) => (
                  <button
                    className={`v2-chip ${filters.category === (category === "전체" ? "" : category) ? "selected" : ""}`}
                    key={category}
                    onClick={() =>
                      setFilters((f) => ({
                        ...f,
                        category: category === "전체" ? "" : category,
                      }))
                    }
                  >
                    {category}
                  </button>
                ))}
              </div>
              {sortOpen && (
                <div className="v2-sort-menu">
                  {(
                    [
                      ["recommend", "추천순"],
                      ["latest", "최신순"],
                    ] as const
                  ).map(([sort, label]) => (
                    <button
                      className={filters.sort === sort ? "selected" : ""}
                      key={sort}
                      onClick={() => {
                        setFilters((f) => ({ ...f, sort }));
                        setSortOpen(false);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {feed.loading && !feed.items.length ? (
                <div
                  className="v2-grid v2-skeleton"
                  aria-label="사진을 불러오는 중"
                >
                  {Array.from({ length: 8 }, (_, i) => (
                    <div key={i} />
                  ))}
                </div>
              ) : (
                <PortfolioGrid items={feed.items} onSelect={selectPhoto} />
              )}
              {!feed.loading && !feed.error && !feed.items.length && (
                <div className="v2-empty">
                  <p>아직 등록된 디자인이 없어요.</p>
                  <button
                    onClick={() => {
                      setFilters(defaultFilters);
                      setDraft("");
                    }}
                  >
                    전체 디자인 보기
                  </button>
                </div>
              )}
              <LoadMore
                {...feed}
                onMore={feed.loadMore}
                onRetry={feed.refresh}
              />
            </>
          ))}
        {tab === "calendar" && (
          <ReservationTab onBrowse={browse} onSettings={openSettings} />
        )}
        {tab === "my" && (
          <MyTab
            key={memberStart}
            initialPage={memberStart}
            {...memberData}
            saved={designs.saved}
            onPhoto={selectPhoto}
            onShop={selectShop}
            onBrowse={browse}
            onAccount={() => {
              location.href =
                "https://app.themuselab.kr/" +
                (memberData.member ? "account" : "login");
            }}
            onNotifications={() => {
              location.href = "https://app.themuselab.kr/notifications";
            }}
          />
        )}
      </div>
      <nav className="v2-nav" aria-label="주요 메뉴">
        <button
          className={tab === "home" ? "selected" : ""}
          aria-label="홈"
          aria-current={tab === "home" ? "page" : undefined}
          onClick={() => {
            setTab("home");
            setDraft("");
            feed.refresh();
          }}
        >
          <V2Icon name={tab === "home" ? "home" : "home-outline"} />
        </button>
        <button
          className={tab === "search" ? "selected" : ""}
          aria-label="검색"
          aria-current={tab === "search" ? "page" : undefined}
          onClick={openSearch}
        >
          <V2Icon name="search" />
        </button>
        <button
          aria-label="예약"
          className={tab === "calendar" ? "selected" : ""}
          aria-current={tab === "calendar" ? "page" : undefined}
          onClick={() => setTab("calendar")}
        >
          <V2Icon name={tab === "calendar" ? "calendar-solid" : "calendar"} />
        </button>
        <button
          aria-label="마이페이지"
          className={tab === "my" ? "selected" : ""}
          aria-current={tab === "my" ? "page" : undefined}
          onClick={() => {
            setMemberStart("main");
            setTab("my");
          }}
        >
          <V2Icon name={tab === "my" ? "user-solid" : "user"} />
        </button>
      </nav>
      {photo && (
        <PhotoDetail
          key={photo.id}
          card={photo}
          saved={designs.saved.some((card) => card.id === photo.id)}
          onSave={() => designs.toggle(photo)}
          saveError={designs.error}
          onClose={() => setPhoto(null)}
          onShop={selectShop}
          onSelect={selectPhoto}
        />
      )}
      {shopId && (
        <Suspense
          fallback={
            <div className="v2-overlay-loading">
              매장 정보를 불러오고 있어요
            </div>
          }
        >
          <ShopDetail
            shopId={shopId}
            onClose={closeShop}
            onReserveClick={(id, route, meta) =>
              usecases.analytics.track({
                event: "reserve_click",
                shopId: id,
                isPartner: meta?.isPartner,
                route: route.type,
                slotDate: meta?.slot?.date,
                slotTime: meta?.slot?.time,
                shopDistrict: meta?.district,
                shopCategory: meta?.category,
              })
            }
          />
        </Suspense>
      )}
      {regionOpen && (
        <RegionOnboarding
          selected={filters.region}
          firstVisit={firstRegionVisit}
          onClose={() => setRegionOpen(false)}
          onApply={(region) => {
            savePortfolioRegion(region);
            setFilters((f) => ({ ...f, region }));
            setFirstRegionVisit(false);
            setRegionOpen(false);
          }}
        />
      )}
    </main>
  );
}
