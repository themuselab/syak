import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";

export function FeedAd({
  slot,
  top,
  scale,
  onFail,
}: {
  slot: number;
  top: number;
  scale: number;
  onFail: Dispatch<SetStateAction<Set<number>>>;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const callback = "syakAdFail" + slot;
    const fail = () => {
      if (el.isConnected) onFail((prev) => new Set(prev).add(slot));
    };
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting) || !el.isConnected)
        return;
      observer.disconnect();
      const ins = document.createElement("ins");
      ins.className = "kakao_ad_area";
      ins.style.display = "none";
      Object.assign(ins.dataset, {
        adUnit: "DAN-K6ZvADhJd7u8Obn1",
        adWidth: "300",
        adHeight: "250",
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
      observer.disconnect();
      if (Reflect.get(window, callback) === fail)
        Reflect.deleteProperty(window, callback);
      el.replaceChildren();
    };
  }, [slot, onFail]);
  return (
    <aside
      aria-label="광고"
      style={{
        position: "absolute",
        left: 0,
        top,
        width: "100%",
        textAlign: "center",
        background: "rgba(128,128,128,.06)",
        borderRadius: 14,
      }}
    >
      <span
        style={{
          display: "block",
          fontSize: 11,
          lineHeight: "24px",
          fontWeight: 600,
        }}
      >
        광고
      </span>
      <div
        style={{
          width: 300 * scale,
          height: 250 * scale,
          overflow: "clip",
          marginInline: "auto",
        }}
      >
        <div
          ref={host}
          style={{
            width: 300,
            height: 250,
            transformOrigin: "top left",
            transform: `scale(${scale})`,
          }}
        />
      </div>
    </aside>
  );
}
