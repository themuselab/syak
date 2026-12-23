import { useEffect, useState } from "react";
import { Chevron } from "./Chevron";
import { memberRequest } from "./memberRequest";

const check = () => memberRequest<{ allowed: boolean }>("/member/shop-access")
  .then(result => result.allowed === true, () => false);

export function OwnerModeButton() {
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let revision = 0;
    const refresh = () => {
      const id = ++revision;
      if (document.hidden) return;
      void check().then(ok => { if (revision === id) setAllowed(ok); });
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      ++revision;
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  if (!allowed) return null;
  return (
    <button type="button" className="v2-member-row" disabled={busy}
      onClick={async event => {
        const button = event.currentTarget;
        setBusy(true);
        const ok = await check();
        if (!button.isConnected) return;
        setBusy(false);
        if (!ok) return setAllowed(false);
        window.location.assign("https://owner.themuselab.kr/dashboard?mode=member");
      }}>
      <img src="/v2/shop.svg" alt="" aria-hidden="true" />
      <span>{busy ? "권한 확인 중…" : "사장님 모드"}</span>
      <Chevron />
    </button>
  );
}
