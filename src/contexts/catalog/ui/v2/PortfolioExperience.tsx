import { ServiceFooter } from "../../../../shared/consumer/ServiceFooter";
import { ProgressivePhoto } from '../../../../shared/consumer/ProgressivePhoto';
import { LANDING_CATEGORIES, landingFilters, PORTFOLIO_CATEGORIES } from '../../domain/portfolio';
import { GlassNav } from '../../../../shared/consumer/GlassNav';
import { AvailableSlots } from "./AvailableSlots";
import { ShopAvatar } from "./ShopAvatar";
import { RegionOnboarding } from "./RegionOnboarding";
import { readPortfolioRegion } from "./portfolioRegion";
import { useRegionOnboarding } from "./useRegionOnboarding";
import { MyTab, ReservationTab } from "./MemberTabs";
import { useMemberData } from "./useMemberData";
import { memberRequest } from "./memberRequest";
import { useSavedDesigns } from "./useSavedDesigns";
import { PortfolioSearch } from "./PortfolioSearch";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { photoProperties, usePortfolioAnalytics, type PhotoPlace } from '../../../../shared/consumer/portfolioAnalytics';
import { decideRegionOnboarding, regionExperimentKey, trackPortfolio } from '../../../../shared/platform/portfolio-tracking';
import type { PortfolioCard, PortfolioFilters } from "../../domain/portfolio";
import {
  portfolioApiBase,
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
import { useDetailAccess } from '../../../../shared/auth/useDetailAccess';
import { appLink } from '../../../../shared/platform/app-link';

const ShopDetail = lazy(() =>
  import("../ShopDetailSheet").then((m) => ({ default: m.ShopDetailSheet })),
);

function linkedShop(){
  return new URLSearchParams(location.search).get('shop') || location.pathname.match(/^\/shop\/(\d+)\.html$/)?.[1];
}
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
  const booking = useDetailAccess(false);
  const [fullPhoto, setFullPhoto] = useState(false);
  const related = usePortfolioFeed({ ...defaultFilters, shopId: card.shopId });
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    // showModal() focuses the back button and draws its keyboard outline.
    element?.focus({ preventScroll: true });
    return () => element?.close();
  }, []);
  return (
    <dialog
      className="v2-detail"
      ref={dialog}
      tabIndex={-1}
      aria-label="사진 상세"
      onCancel={(e) => {
        e.preventDefault();
        if (booking.loginView) booking.dismiss();
        else onClose();
      }}
    >
      {booking.loginView ?? <>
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
        <button type="button" className="v2-photo-toggle" aria-pressed={fullPhoto}
            aria-label={fullPhoto ? "사진 맞춤 보기" : "사진 전체 보기"} onClick={() => setFullPhoto(!fullPhoto)}>
            <ProgressivePhoto
          className="v2-detail-photo"
          src={portfolioImageUrl(card.imageUrl)}
          preview={card.thumbnailUrl ? portfolioImageUrl(card.thumbnailUrl) : undefined}
          alt={`${card.shopName} ${card.category} 디자인`}
        />
          </button>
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
            <span className="v2-shop-meta">
              <small>{card.region}</small>
              <AvailableSlots key={card.shopId} shopId={card.shopId} />
            </span>
            {card.isPartner && (
              <small className="v2-primary-text">샥 파트너샵</small>
            )}
          </span>
          <Icon name="arrow" />
        </button>
        <h3>이 샵의 다른 디자인</h3>
        <PortfolioGrid
          surface="related"
          items={related.items.filter((x) => x.id !== card.id)}
          onSelect={onSelect}
        />
        <LoadMore
          {...related}
          onMore={related.loadMore}
          onRetry={related.retry}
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
        <button className="v2-primary" onClick={() => {
          const target = new URL(location.href);
          target.searchParams.delete("photo");
          target.searchParams.set("shop", card.shopId);
          void booking.openDetail(target.href, () => onShop(card.shopId));
        }}>
          예약 가능한 빈자리 보기
        </button>
      </footer>
      </>}
    </dialog>
  );
}

export default function PortfolioExperience() {
  const access=useDetailAccess();
  const [filters, setFilters] = useState<PortfolioFilters>(() => {
    const search = typeof location === 'undefined' ? '' : location.search;
    const data = typeof document === 'undefined' ? {} : document.documentElement.dataset;
    return {...defaultFilters,...landingFilters(search, data, readPortfolioRegion() ?? '')};
  });
  const categories = filters.category === '반영구' ? LANDING_CATEGORIES : PORTFOLIO_CATEGORIES;
  const localFeed = Boolean(filters.region && filters.category && !filters.search && (!filters.collection || filters.collection === 'all'));
  const categoryBar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = categoryBar.current;
    const active = bar?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    if (!bar || !active) return;
    const right = active.getBoundingClientRect().right - bar.getBoundingClientRect().right;
    if (right > 0) bar.scrollLeft += right + 12;
  }, [filters.category]);
  const [tab, setTab] = useState<"home" | "search" | "calendar" | "my">("home");
  const [draft, setDraft] = useState("");
  const regionSheet = useRegionOnboarding({
    experimentKey: regionExperimentKey,
    decide: decideRegionOnboarding,
    send: trackPortfolio,
    region: filters.region,
    onRegion: (region) => setFilters((f) => ({ ...f, region })),
  });

  const [sortOpen, setSortOpen] = useState(false);
  const [photo, setPhoto] = useState<PortfolioCard | null>(null);
  usePortfolioAnalytics(trackPortfolio, { ...filters, tab, photo });
  const [shopId, setShopId] = useState<string | null>(null);
  const entryHandled=useRef(false);
  useEffect(()=>{
    if(entryHandled.current)return;
    entryHandled.current=true;
    const params=new URLSearchParams(location.search);const shop=linkedShop();const photoId=params.get('photo');
    if(shop) setShopId(shop);
    else if(photoId) void memberRequest<PortfolioCard>(`/portfolios/${encodeURIComponent(photoId)}`).then(setPhoto).catch(()=>{});
  },[]);
  const feed = usePortfolioFeed(filters);
  const designs = useSavedDesigns();
  const memberData = useMemberData(memberRequest, tab === "my");
  const [memberStart, setMemberStart] = useState<"main" | "settings">("main");
  const scroller = useRef<HTMLDivElement>(null);
  const homeTop = useRef(0);
  // Each tab remounts the scroller. Return to the same place while the home feed is unchanged.
  useEffect(() => { homeTop.current = 0; }, [feed.feedKey]);
  useEffect(() => {
    const top = homeTop.current;
    if (tab !== "home" || !top) return;
    // The grid measures itself first; restore once its height is known.
    const frame = requestAnimationFrame(() => { if (scroller.current) scroller.current.scrollTop = top; });
    return () => cancelAnimationFrame(frame);
  }, [tab]);
  const browse = () => {
    setTab("home");
    setDraft("");
    // Do not wait for the search debounce, or home would briefly show search results.
    setFilters((f) => (f.search ? { ...f, search: "" } : f));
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
  const entryTracked = useRef(false);
  useEffect(() => {
    const attr = resolveAttribution();
    if (!entryTracked.current) usecases.analytics.track({
      event: "session_start",
      entry: attr.entry,
      source: attr.source,
      route: isReturningVisitor ? "returning" : "new",
    });
    entryTracked.current = true;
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
  function selectPhoto(card: PortfolioCard, place?: PhotoPlace) {
    trackPortfolio('card_click', { ...photoProperties(card), ...place, section: '사진 카드 선택' });
    rememberPortfolioCategory(card.category, card.shopId);
    setPhoto(card);
  }
  function selectShop(id: string) {
    setPhoto(null);
    setShopId(id);
    const url = new URL(location.href);
    url.searchParams.set("shop", id);
    history.pushState({fromFeed:true}, "", url);
  }
  function closeShop() {
    if(location.pathname.startsWith('/shop/')){
      const {region,category}=document.documentElement.dataset;
      const home=region&&category?'/?'+new URLSearchParams({gu:region,cat:category}):'/';
      location.replace(home);
      return;
    }
    setShopId(null);
    const url = new URL(location.href);
    url.searchParams.delete("shop");
    history.replaceState({}, "", url);
  }
  useEffect(() => {
    const onPop = () => {
      const id=linkedShop()??null;
      setShopId(id);
      setPhoto(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return (
    <main className="portfolio-v2">
      <div
        className="v2-scroll"
        key={tab}
        ref={scroller}
        aria-busy={feed.refreshing}
        onScroll={(e) => {
          if (tab === "home" && e.target === e.currentTarget) homeTop.current = e.currentTarget.scrollTop;
        }}
      >
        <aside className="consumer-app-banner"><span>마음에 드는 디자인을 샥 앱에서도 만나보세요</span><a href={appLink.url} target="_blank" rel="noopener noreferrer" onClick={() => usecases.analytics.track({ event: 'app_open_click', placement: 'top_banner', store: appLink.store })}>{appLink.store==='web'?'앱 둘러보기':'앱 설치'}</a></aside>
        {tab === "home" && (
          <header className="v2-header">
            <div className="v2-brand">
              <V2Icon name="syak" />
              <button
                className="v2-region"
                aria-haspopup="dialog"
                aria-label={`지역 선택, 현재 ${filters.region || "전체"}`}
                onClick={regionSheet.open}
              >
                {filters.region || "전체"}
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
            <>
            <div className="v2-search-suggestions">
              {['추천해줘','네일 5만원 이하 찾아줘','오늘 빈자리 보여줘'].map(label =>
                <button key={label} type="button" className="v2-chip" onClick={()=>{setFilters(f=>({...f,collection:'all',sort:'recommend'}));setDraft(label)}}>{label}</button>)}
            </div>
            <PortfolioSearch
              region={filters.region}
              onSelect={selectPhoto}
              onCategory={(category) =>
                setFilters((f) => ({ ...f, category, collection: "all" }))
              }
            />
            </>
          ) : (
            <>
              <div className="v2-filters" ref={categoryBar}>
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
                    data-collection={collection}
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
                    className={`v2-chip ${filters.category === category ? "selected" : ""}`}
                    key={category}
                    aria-pressed={filters.category === category}
                    onClick={() =>
                      setFilters((f) => ({
                        ...f,
                        category: f.category === category ? "" : category,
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
              {tab === "search" && feed.answer && !feed.error && (
                <div role="status" style={{margin:'8px 16px 14px',padding:14,borderRadius:16,background:'rgba(255,255,255,.07)',fontSize:14,lineHeight:1.6}}>
                  {feed.answer}
                  {feed.items.length>0 && <div className="v2-muted">가격은 시작가 기준이며 수집한 빈자리는 네이버에서 다시 확인해 주세요.</div>}
                </div>
              )}
              {feed.refreshFailed && (
                <div className="v2-load" role="alert">
                  <p>새로고침하지 못했어요. 이전 목록을 보여드려요.</p>
                  <button onClick={feed.refresh}>다시 시도</button>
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
                <PortfolioGrid feedAds surface="feed" items={feed.items} onSelect={selectPhoto} />
              )}
              {!feed.loading && !feed.error && !feed.items.length && (
                <div className="v2-empty">
                  <p>{filters.collection === "vacancy" ? "사장님이 공개한 빈자리를 여기서 만나보세요" : filters.collection === "deal" ? "사장님이 준비한 핫딜을 여기서 만나보세요" : localFeed ? filters.region + " " + filters.category + " 디자인은 아직 등록되지 않았어요." : "아직 등록된 디자인이 없어요."}</p>
                  {(filters.collection === "vacancy" || filters.collection === "deal") && <p className="v2-muted">지금은 사장님이 공개한 일정이 없어요.</p>}
                  <button
                    onClick={() => {
                      setFilters(localFeed ? {...defaultFilters, region:filters.region} : defaultFilters);
                      setDraft("");
                    }}
                  >
                    {localFeed ? filters.region + " 전체 디자인 보기" : "전체 디자인 보기"}
                  </button>
                </div>
              )}
              <LoadMore
                {...feed}
                onMore={feed.loadMore}
                onRetry={feed.retry}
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
              void access.openDetail(location.href,()=>{location.href='https://app.themuselab.kr/account';});
            }}
            onNotifications={() => {
              location.href = "https://app.themuselab.kr/notifications";
            }}
          />
        )}
        {(tab === "my" || ((tab === "home" || tab === "search") && !feed.loading && !feed.hasMore)) && <ServiceFooter />}
      </div>
      <GlassNav active={tab}>
        <button
          className={tab === "home" ? "selected" : ""}
          aria-label="홈" aria-pressed={tab === "home"}
          aria-current={tab === "home" ? "page" : undefined}
          onClick={() => {
            if (tab !== "home") return browse();
            if (scroller.current) scroller.current.scrollTop = 0;
            feed.refresh();
          }}
        >
          <V2Icon name={tab === "home" ? "home" : "home-outline"} />
        </button>
        <button
          className={tab === "search" ? "selected" : ""}
          aria-label="검색" aria-pressed={tab === "search"}
          aria-current={tab === "search" ? "page" : undefined}
          onClick={openSearch}
        >
          <V2Icon name={tab === "search" ? "search-solid" : "search"} />
        </button>
        <button
          aria-label="예약" aria-pressed={tab === "calendar"}
          className={tab === "calendar" ? "selected" : ""}
          aria-current={tab === "calendar" ? "page" : undefined}
          onClick={() => setTab("calendar")}
        >
          <V2Icon name={tab === "calendar" ? "calendar-solid" : "calendar"} />
        </button>
        <button
          aria-label="마이페이지" aria-pressed={tab === "my"}
          className={tab === "my" ? "selected" : ""}
          aria-current={tab === "my" ? "page" : undefined}
          onClick={() => {
            setMemberStart("main");
            setTab("my");
          }}
        >
          <V2Icon name={tab === "my" ? "user-solid" : "user"} />
        </button>
      </GlassNav>
      {access.loginView}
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
            key={shopId}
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
      {regionSheet.isOpen && (
        <RegionOnboarding
          {...regionSheet.sheet}
          apiBase={portfolioApiBase}
          onBack={regionSheet.back}
        />
      )}
    </main>
  );
}
