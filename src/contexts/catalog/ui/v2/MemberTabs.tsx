import { OwnerModeButton } from "./OwnerModeButton";
import { Chevron } from "./Chevron";
import { useState } from "react";
import type { PortfolioCard } from "../../domain/portfolio";
import { portfolioImageUrl } from "../hooks/usePortfolioFeed";
import { PortfolioGrid, V2Icon } from "./PortfolioPrimitives";
import "./member-tabs.css";

export type Member = { id: string; nickname: string | null; profileImage?: string | null };
export type SavedShop = {
  shopId: string;
  shopName: string;
  shopRegion: string | null;
};
export type MemberTabProps = {
  initialPage?: "main" | "settings";
  member: Member | null;
  loading: boolean;
  error: string;
  favorites: SavedShop[];
  saved: PortfolioCard[];
  onPhoto: (card: PortfolioCard) => void;
  onShop: (id: string) => void;
  onBrowse: () => void;
  onAccount: () => void;
  onRetry: () => void;
  onNotifications: () => void;
  favoriteEnabled: boolean | null;
  onFavoriteChange: (next: boolean) => Promise<void>;
};
function Asset({ name }: { name: string }) {
  return <img src={`/v2/${name}.svg`} alt="" aria-hidden="true" />;
}
function BackTitle({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="v2-member-title">
      <button aria-label="마이로 돌아가기" onClick={onBack}>
        <Chevron back />
      </button>
      <h1>{title}</h1>
    </header>
  );
}
function Empty({
  icon,
  title,
  children,
  onBrowse,
}: {
  icon: string;
  title: string;
  children: React.ReactNode;
  onBrowse?: () => void;
}) {
  return (
    <div className="v2-member-empty">
      <span className="v2-empty-symbol">
        <Asset name={icon} />
      </span>
      <h2>{title}</h2>
      <p>{children}</p>
      {onBrowse && (
        <button className="v2-primary" onClick={onBrowse}>
          디자인 둘러보기
        </button>
      )}
    </div>
  );
}

export function ReservationTab({
  onBrowse,
  onSettings,
}: {
  onBrowse: () => void;
  onSettings: () => void;
}) {
  const [period, setPeriod] = useState<"current" | "past">("current");
  return (
    <section className="v2-member-page v2-reservations">
      <header className="v2-member-title">
        <h1>예약</h1>
      </header>
      <button className="v2-reservation-notice" onClick={onSettings}>
        <Asset name="bell-outline" />
        <span>빈자리 소식을 놓치지 않도록 알림을 켜주세요.</span>
        <strong>알림 설정</strong>
      </button>
      <div
        className="v2-reservation-tabs"
        role="tablist"
        aria-label="예약 기간"
      >
        <button
          role="tab"
          id="reservation-current"
          aria-controls="reservation-panel"
          aria-selected={period === "current"}
          onClick={() => setPeriod("current")}
        >
          진행 중
        </button>
        <button
          role="tab"
          id="reservation-past"
          aria-controls="reservation-panel"
          aria-selected={period === "past"}
          onClick={() => setPeriod("past")}
        >
          지난 예약
        </button>
      </div>
      <div
        id="reservation-panel"
        role="tabpanel"
        aria-labelledby={`reservation-${period}`}
      >
        <Empty
          icon="calendar"
          title={
            period === "current"
              ? "샥에서 확인할 수 있는 예약이 없어요"
              : "샥에서 확인할 수 있는 지난 예약이 없어요"
          }
          onBrowse={onBrowse}
        >
          현재 예약은 네이버에서 진행돼요.
          <br />
          예약 확정·변경·취소 내역은 네이버에서 확인해 주세요.
        </Empty>
      </div>
    </section>
  );
}

export function MyTab(props: MemberTabProps) {
  const [page, setPage] = useState<
    "main" | "photos" | "shops" | "payments" | "settings"
  >(props.initialPage ?? "main");
  const [saving, setSaving] = useState(false);
  const [settingError, setSettingError] = useState("");
  const goBack = () => setPage("main");
  async function toggle(next: boolean) {
    if (!props.member) {
      props.onAccount();
      return;
    }
    setSaving(true);
    setSettingError("");
    try {
      await props.onFavoriteChange(next);
    } catch {
      setSettingError("설정을 저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  }
  if (page === "photos")
    return (
      <section className="v2-member-page">
        <BackTitle
          title={`저장한 디자인 ${props.saved.length}`}
          onBack={goBack}
        />
        <p className="v2-member-note">
          이 브라우저·기기에 저장한 디자인이에요.
        </p>
        {props.saved.length ? (
          <div className="v2-saved-grid">
            <PortfolioGrid surface="saved" items={props.saved} onSelect={props.onPhoto} />
          </div>
        ) : (
          <Empty
            icon="heart-outline"
            title="아직 저장한 사진이 없어요"
            onBrowse={props.onBrowse}
          >
            마음에 드는 디자인을 저장해두고
            <br />
            언제든 다시 확인해보세요.
          </Empty>
        )}
      </section>
    );
  if (page === "shops")
    return (
      <section className="v2-member-page">
        <BackTitle
          title={`저장한 샵${props.member ? " " + props.favorites.length : ""}`}
          onBack={goBack}
        />
        {props.loading ? (
          <p role="status">저장한 샵을 불러오고 있어요.</p>
        ) : props.error ? (
          <div className="v2-member-error" role="alert">
            {props.error}
            <button onClick={props.onRetry}>다시 시도</button>
          </div>
        ) : !props.member ? (
          <Empty icon="shop" title="로그인하고 저장한 샵을 확인하세요">
            즐겨찾기는 로그인한 계정에 저장돼요.
            <button className="v2-primary" onClick={props.onAccount}>
              로그인하기
            </button>
          </Empty>
        ) : props.favorites.length ? (
          <div className="v2-saved-shops">
            {props.favorites.map((shop) => (
              <button
                key={shop.shopId}
                className="v2-saved-shop"
                onClick={() => props.onShop(shop.shopId)}
              >
                <Asset name="shop" />
                <span>
                  <strong>{shop.shopName}</strong>
                  <small>{shop.shopRegion}</small>
                </span>
                <Chevron />
              </button>
            ))}
          </div>
        ) : (
          <Empty
            icon="shop"
            title="아직 저장한 샵이 없어요"
            onBrowse={props.onBrowse}
          >
            마음에 드는 샵을 즐겨찾기에 담아보세요.
          </Empty>
        )}
      </section>
    );
  if (page === "payments")
    return (
      <section className="v2-member-page">
        <BackTitle title="결제 · 환불 내역" onBack={goBack} />
        <Empty icon="payment" title="샥에서 결제한 내역이 없어요">
          현재 샥에서는 결제를 받지 않아요.
          <br />
          네이버 또는 매장에서 결제한 내역은 해당 예약처에서 확인해 주세요.
        </Empty>
      </section>
    );
  if (page === "settings")
    return (
      <section className="v2-member-page">
        <BackTitle title="알림 설정" onBack={goBack} />
        <button className="v2-member-row" onClick={props.onNotifications}>
          <Asset name="bell-outline" />
          <span>알림함</span>
          <Chevron />
        </button>
        <div className="v2-setting-row">
          <span>
            <strong>저장한 샵 빈자리 알림</strong>
            <small>즐겨찾는 샵에 빈자리가 생기면 알려드려요.</small>
          </span>
          <button
            role="switch"
            aria-label="저장한 샵 빈자리 알림"
            aria-checked={props.favoriteEnabled === true}
            disabled={
              saving ||
              (props.member !== null && props.favoriteEnabled === null)
            }
            className="v2-switch"
            onClick={() => toggle(!props.favoriteEnabled)}
          >
            <span />
          </button>
        </div>
        {!props.member && (
          <p className="v2-member-note">로그인하면 알림을 설정할 수 있어요.</p>
        )}
        {settingError && <p role="alert">{settingError}</p>}
        {props.error && (
          <div className="v2-member-error" role="alert">
            {props.error}
            <button onClick={props.onRetry}>다시 시도</button>
          </div>
        )}
      </section>
    );
  return (
    <section className="v2-member-page">
      <header className="v2-member-title">
        <h1>마이</h1>
      </header>
      <button className="v2-profile" onClick={props.onAccount}>
        <span className="v2-avatar">
          {props.member?.profileImage ? (
            <img src={props.member.profileImage} alt="" />
          ) : (
            <Asset name="avatar" />
          )}
        </span>
        <span>
          <strong>
            {props.loading
              ? "불러오는 중…"
              : props.member
                ? props.member.nickname || "닉네임을 설정해 주세요"
                : "로그인하고 샥을 이용해보세요"}
          </strong>
          <small>{props.member ? "계정 관리" : "로그인 · 회원가입"}</small>
        </span>
        <Chevron />
      </button>
      <div className="v2-saved-collections">
        <button onClick={() => setPage("photos")}>
          <span className="v2-collection-cover">
            {props.saved.length ? (
              <span className="v2-cover-photos">
                {props.saved.slice(0, 4).map((card) => (
                  <img
                    key={card.id}
                    src={portfolioImageUrl(card.thumbnailUrl || card.imageUrl)}
                    alt=""
                  />
                ))}
              </span>
            ) : (
              <V2Icon name="heart-outline" />
            )}
          </span>
          <span className="v2-collection-caption">
            저장한 디자인 <strong>{props.saved.length}</strong>
          </span>
        </button>
        <button onClick={() => setPage("shops")}>
          <span className="v2-collection-cover">
            <Asset name="shop" />
          </span>
          <span className="v2-collection-caption">
            저장한 샵{" "}
            <strong>
              {props.loading || props.error ? "—" : props.favorites.length}
            </strong>
          </span>
        </button>
      </div>
      <div className="v2-member-menu">
        <button className="v2-member-row" onClick={() => setPage("payments")}>
          <Asset name="payment" />
          <span>결제 · 환불 내역</span>
          <Chevron />
        </button>
        {props.member?.id && <OwnerModeButton key={props.member.id} />}
        <button className="v2-member-row" onClick={() => setPage("settings")}>
          <Asset name="bell-outline" />
          <span>알림 설정</span>
          <Chevron />
        </button>
      </div>
      {props.error && (
        <div className="v2-member-error" role="alert">
          {props.error}
          <button onClick={props.onRetry}>다시 시도</button>
        </div>
      )}
    </section>
  );
}
