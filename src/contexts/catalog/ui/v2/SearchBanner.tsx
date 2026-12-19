import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { canShowFeedAds, useAdFit } from "./adFit";
import { shuffleGuides } from "./feedGuideDeck";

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
  const [guide] = useState(() => shuffleGuides()[0]);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);
  const noAd = useCallback(() => setFailed(true), []);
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
  return (
    <div ref={container} className="search-ad-slot" style={{ minWidth: 0 }}>
      {width >= 320 && canShowFeedAds() && !failed
        ? <SearchAd key={String(wide)} wide={wide} onFail={noAd} />
        : <aside className="syak-search-guide" style={{ minHeight: wide ? 112 : 122 }}>
            <strong>{guide.title}</strong>
            {guide.email ? <a href={"mailto:" + guide.email}>{guide.email}</a> : guide.text}
          </aside>}
    </div>
  );
}
