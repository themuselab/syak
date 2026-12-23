import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  comingSoon,
  districtsOf,
  groups,
  shortName,
  sidoOf,
} from "./portfolioRegion";
import "./region-onboarding.css";

const NEUTRAL = "지역만 고르면 바로 모아드려요";

/** 시/도별 할인 중인 샵 수. 조회 실패나 아직 배포되지 않은 API는 숫자 없이 보여준다. */
function useDealCounts(apiBase: string): Record<string, unknown> {
  const [counts, setCounts] = useState<Record<string, unknown>>({});
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${apiBase}/portfolios/deal-counts`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { provinces?: Record<string, unknown> } | null) => {
        if (!controller.signal.aborted && body?.provinces)
          setCounts(body.provinces);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [apiBase]);
  return counts;
}

export function RegionOnboarding({
  apiBase,
  selected,
  sido,
  onSido,
  onDistrict,
  onClear,
  onBack,
  onSkip,
  onDismiss,
}: {
  apiBase: string;
  selected: string;
  sido: string;
  onSido: (sido: string) => void;
  onDistrict: (region: string) => void;
  onClear: () => void;
  onBack: () => void;
  onSkip: () => void;
  onDismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const counts = useDealCounts(apiBase);
  // Layout cleanup runs while the dialog is attached, so close() can return focus to the region button.
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [sido]);
  const count = counts[sido];
  const current = sidoOf(selected);
  return (
    <dialog
      ref={dialog}
      className="v2-region-sheet"
      aria-labelledby="v2-region-title"
      aria-describedby="v2-region-description"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onDismiss();
      }}
      // Esc는 위에서 처리한다. 여기로 오는 것은 안드로이드 브라우저의 뒤로가기다.
      onCancel={(event) => {
        event.preventDefault();
        onBack();
      }}
      onClose={(event) => {
        if (!event.currentTarget.open) onDismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      <div className="v2-region-sheet-body">
        <header>
          {sido && (
            <button
              type="button"
              className="v2-region-back"
              aria-label="시·도 다시 고르기"
              onClick={onBack}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="m15 5-7 7 7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          <h1 id="v2-region-title" ref={title} tabIndex={-1}>
            {sido ? (
              <>
                <span>{sido}</span> 어디로 볼까요?
              </>
            ) : (
              "우리 동네 할인하는 곳 어디지?"
            )}
          </h1>
          <p id="v2-region-description">
            {sido && typeof count === "number" && count > 0 ? (
              <>
                지금 <strong>{count.toLocaleString("ko-KR")}곳</strong>에서 할인
                중이에요
              </>
            ) : (
              NEUTRAL
            )}
          </p>
        </header>
        <div
          className="v2-region-grid"
          role="group"
          aria-labelledby="v2-region-title"
          key={sido}
        >
          {sido ? (
            <>
              <button
                type="button"
                className={`v2-region-option ${current === sido ? "" : "is-default"}`}
                aria-pressed={selected === sido}
                aria-label={`${sido} 전체`}
                onClick={() => onDistrict(sido)}
              >
                전체
              </button>
              {districtsOf(sido).map((item) => (
                <button
                  type="button"
                  className="v2-region-option"
                  key={item}
                  aria-pressed={selected === item}
                  aria-label={item}
                  onClick={() => onDistrict(item)}
                >
                  {shortName(sido, item)}
                </button>
              ))}
            </>
          ) : (
            groups.map(([name]) => {
              const soon = comingSoon.includes(name);
              return (
                <button
                  type="button"
                  className={`v2-region-option ${soon ? "is-soon" : ""}`}
                  key={name}
                  aria-pressed={current === name}
                  disabled={soon}
                  onClick={() => onSido(name)}
                >
                  {name}
                  {soon && <small>오픈 예정</small>}
                </button>
              );
            })
          )}
        </div>
        <footer>
          {selected && (
            <button type="button" className="v2-region-link" onClick={onClear}>
              전체 지역 보기
            </button>
          )}
          <button type="button" className="v2-region-link" onClick={onSkip}>
            그냥 볼게요
          </button>
        </footer>
      </div>
    </dialog>
  );
}
