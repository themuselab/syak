import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { canShowFeedAds, useAdFit } from "./adFit";

// 광고가 없었으면 이 시간 동안은 광고 자리를 비우지 않고 안내만 보여준다.
const EMPTY_TTL_MS = 10 * 60 * 1000;
let emptyAt = 0;

function SearchAd({ wide, onFail }: { wide: boolean; onFail: () => void }) {
  const [unit, width, height] = wide
    ? ["DAN-yH8xaBMOhbEBTR1A", 728, 90] as const
    : ["DAN-ItAcI2WWnOdo0iOt", 320, 100] as const;
  const host = useAdFit(unit, width, height, 0, onFail);
  return <aside aria-label="광고" className="search-ad" style={{ width }}>
    <span>광고</span><div ref={host} style={{ width, height }} />
  </aside>;
}

export function SearchBanner() {
  const container = useRef<HTMLDivElement>(null);
  const [skip] = useState(() => !canShowFeedAds() || Date.now() - emptyAt < EMPTY_TTL_MS);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);
  const noAd = useCallback(() => { emptyAt = Date.now(); setFailed(true); }, []);
  useLayoutEffect(() => {
    const node = container.current;
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return () => observer.disconnect();
  }, []);
  const wide = width >= 728;
  const adFits = !skip && width >= 320;
  // 광고를 요청한 화면은 실패해도 같은 높이를 유지한다. 접는 것은 다음 진입부터다.
  return (
    <div ref={container} className="search-ad-slot" style={adFits ? { minHeight: wide ? 112 : 122 } : undefined}>
      {adFits && !failed
        ? <SearchAd key={String(wide)} wide={wide} onFail={noAd} />
        : <SearchIntro />}
    </div>
  );
}

function SearchIntro() {
  return <div className="syak-search-guide">
    <strong>취향에 맞는 디자인을 찾아보세요</strong>
    <span>마음에 드는 디자인을 누르면 샵과 가격을 확인할 수 있어요.</span>
  </div>;
}
