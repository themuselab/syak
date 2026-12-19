import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";

export function canShowFeedAds() {
  return (
    import.meta.env.VITE_TARGET === "vercel" &&
    ["www.themuselab.kr", "themuselab.kr"].includes(location.hostname) &&
    !("ReactNativeWebView" in window)
  );
}

export function useAdFit(
  unit: string,
  width: number,
  height: number,
  slot: number,
  onFail: Dispatch<SetStateAction<Set<string>>>,
) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const callback = "syakAdFail" + width + "_" + slot;
    let active = true;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const fail = () => {
      if (active && el.isConnected)
        onFail((prev) => new Set(prev).add(unit + ":" + slot));
    };
    const observer = new IntersectionObserver((entries) => {
      if (
        !active ||
        !entries.some((entry) => entry.isIntersecting) ||
        !el.isConnected
      )
        return;
      observer.disconnect();
      const ins = document.createElement("ins");
      ins.className = "kakao_ad_area";
      ins.style.display = "none";
      Object.assign(ins.dataset, {
        adUnit: unit,
        adWidth: String(width),
        adHeight: String(height),
        adOnfail: callback,
      });
      Reflect.set(window, callback, fail);
      const sdk = document.createElement("script");
      sdk.async = true;
      sdk.src = "https://t1.kakaocdn.net/kas/static/ba.min.js";
      sdk.onerror = fail;
      el.append(ins, sdk);
      // A blocked or stalled SDK may never issue the no-fill callback.
      timeout = setTimeout(() => {
        const frame = ins.querySelector("iframe");
        if (!frame || !frame.offsetWidth || !frame.offsetHeight) fail();
      }, 3500);
    });
    observer.observe(el);
    return () => {
      clearTimeout(timeout);
      active = false;
      observer.disconnect();
      if (Reflect.get(window, callback) === fail)
        Reflect.deleteProperty(window, callback);
      el.replaceChildren();
    };
  }, [slot, onFail, unit, width, height]);
  return host;
}
