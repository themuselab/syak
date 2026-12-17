import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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

export function SearchBanner() {
  const container = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);
  const [failed, setFailed] = useState(false);
  const noAd = useCallback(() => setFailed(true), []);
  useLayoutEffect(() => {
    const node = container.current?.parentElement;
    if (!node || !canShowFeedAds()) return;
    const measure = () => {
      const style = getComputedStyle(node);
      const inset = window.matchMedia("(max-width:351px)").matches
        ? 0
        : parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      setFits(node.clientWidth - inset >= 320);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return () => observer.disconnect();
  }, []);
  const show = fits && !failed;
  return (
    <div ref={container} className="search-ad-slot" hidden={!show}>
      {show && <SearchAd onFail={noAd} />}
    </div>
  );
}
