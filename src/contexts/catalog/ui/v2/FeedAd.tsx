import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import {
  adCardHeight,
  creativeHeight,
  type feedAdLayout,
} from "./feedAdLayout";

export function FeedAd({
  slot,
  top,
  format,
  onFail,
}: {
  slot: number;
  top: number;
  format: NonNullable<ReturnType<typeof feedAdLayout>>;
  onFail: Dispatch<SetStateAction<Set<string>>>;
}) {
  const { width, unit, left } = format;
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const callback = "syakAdFail" + width + "_" + slot;
    let active = true;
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
        adHeight: String(creativeHeight),
        adOnfail: callback,
      });
      Reflect.set(window, callback, fail);
      const sdk = document.createElement("script");
      sdk.async = true;
      sdk.src = "https://t1.kakaocdn.net/kas/static/ba.min.js";
      sdk.onerror = fail;
      el.append(ins, sdk);
    });
    observer.observe(el);
    return () => {
      active = false;
      observer.disconnect();
      if (Reflect.get(window, callback) === fail)
        Reflect.deleteProperty(window, callback);
      el.replaceChildren();
    };
  }, [slot, onFail, unit, width]);
  return (
    <aside
      aria-label="광고"
      style={{
        position: "absolute",
        left,
        top,
        width,
        height: adCardHeight,
        display: "grid",
        justifyItems: "center",
        alignContent: "start",
        background: "rgba(128,128,128,.06)",
        borderRadius: 14,
      }}
    >
      <span style={{ fontSize: 11, lineHeight: "24px", fontWeight: 600 }}>
        광고
      </span>
      <div ref={host} style={{ width, height: creativeHeight }} />
    </aside>
  );
}
