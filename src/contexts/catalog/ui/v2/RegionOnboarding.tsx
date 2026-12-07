import { useEffect, useRef, useState } from "react";
import { groups } from "./portfolioRegion";
import "./region-onboarding.css";

export function RegionOnboarding({
  selected,
  firstVisit,
  onApply,
  onClose,
}: {
  selected: string;
  firstVisit: boolean;
  onApply: (region: string) => void;
  onClose: () => void;
}) {
  const [region, setRegion] = useState(selected);
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const visible = groups
    .map(([name, items]) => ({
      name,
      items: items.filter((item) => `${name} ${item}`.includes(query.trim())),
    }))
    .filter((group) => group.items.length);
  return (
    <dialog
      ref={dialog}
      className="v2-region-dialog"
      aria-labelledby="v2-region-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!firstVisit) onClose();
      }}
    >
      <header>
        <div>
          <span className="v2-primary-text">
            {firstVisit ? "샥에 오신 걸 환영해요" : "관심 지역"}
          </span>
          <h1 id="v2-region-title">어느 지역의 디자인을 볼까요?</h1>
          <p>자주 찾는 지역을 선택해 주세요. 언제든 바꿀 수 있어요.</p>
        </div>
        {!firstVisit && (
          <button
            className="v2-region-close"
            aria-label="지역 선택 닫기"
            onClick={onClose}
          >
            ×
          </button>
        )}
      </header>
      <input
        className="v2-region-search"
        aria-label="지역 검색"
        placeholder="시·구 이름으로 검색"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="v2-region-options">
        <button
          className="v2-region-option"
          aria-pressed={region === ""}
          onClick={() => setRegion("")}
        >
          전체 지역
        </button>
        {visible.map(({ name, items }) => (
          <section key={name} aria-label={name}>
            <h2>{name}</h2>
            <div>
              {items.map((item) => (
                <button
                  className="v2-region-option"
                  key={item}
                  aria-pressed={region === item}
                  onClick={() => setRegion(item)}
                >
                  {item.startsWith(`${name} `)
                    ? item.slice(name.length + 1)
                    : item}
                </button>
              ))}
            </div>
          </section>
        ))}
        {!visible.length && (
          <p role="status">검색한 지역이 없어요. 시·구 이름을 확인해 주세요.</p>
        )}
      </div>
      <footer>
        <p>{region || "전체 지역"}의 디자인을 보여드릴게요.</p>
        <button className="v2-primary" onClick={() => onApply(region)}>
          {region ? `${region} 디자인 보기` : "전체 지역 둘러보기"}
        </button>
      </footer>
    </dialog>
  );
}
