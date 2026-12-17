import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { canShowFeedAds, useAdFit } from "./adFit";

function SearchAd({ onFail }: { onFail: () => void }) {
  const host = useAdFit("DAN-sb4zmay62zX4PF4I", 320, 200, 0, onFail);
  return (
    <aside aria-label="광고" className="search-ad">
      <span>광고</span>
      <div ref={host} style={{ width: 320, height: 200 }} />
    </aside>
  );
}

export function SearchBanner({ onDesign }: { onDesign: () => void }) {
  const rail = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    const el = rail.current;
    if (!el || !canShowFeedAds()) return;
    const measure = () => setFits(el.clientWidth >= 320);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);
  const noAd = useCallback(() => setFailed(true), []);
  const show = fits && !failed;
  return (
    <div ref={rail} className="search-rail" aria-label="검색 배너">
      {show && <SearchAd onFail={noAd} />}
      <button
        type="button"
        className="search-art"
        onClick={onDesign}
        aria-label="네일 디자인 둘러보기"
      >
        <img src="/v2/search-banner-art.png" alt="네일 디자인 둘러보기" />
      </button>
    </div>
  );
}
