import { useEffect, useState } from "react";
import { portfolioApiBase } from "../hooks/usePortfolioFeed";
import "./available-slots.css";

type Slot = { date: string; startTime: string };
function koreaNow() {
  return new Date(Date.now() + 9 * 3600000).toISOString();
}
export function AvailableSlots({ shopId }: { shopId: string }) {
  const [day, setDay] = useState(0);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [today, setToday] = useState(() => koreaNow().slice(0, 10));
  const dates = Array.from({ length: 3 }, (_, i) =>
    new Date(Date.parse(today + "T00:00:00Z") + i * 86400000)
      .toISOString()
      .slice(0, 10),
  );
  useEffect(() => {
    let active: AbortController | null = null;
    const load = async () => {
      active?.abort();
      const controller = new AbortController();
      active = controller;
      setLoading(true);
      setError(false);
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const days = Array.from({ length: 3 }, (_, i) =>
          new Date(Date.parse(today + "T00:00:00Z") + i * 86400000)
            .toISOString()
            .slice(0, 10),
        );
        const response = await fetch(
          `${portfolioApiBase}/slots/shop/${encodeURIComponent(shopId)}?dates=${days.join(",")}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error();
        const data = (await response.json()) as { slots: Slot[] };
        if (active === controller && !controller.signal.aborted)
          setSlots(data.slots);
      } catch {
        if (active === controller) setError(true);
      } finally {
        clearTimeout(timeout);
        if (active === controller) setLoading(false);
      }
    };
    void load();
    const refresh = () => {
      if (!document.hidden) {
        setToday(koreaNow().slice(0, 10));
        void load();
      }
    };
    const interval = setInterval(refresh, 90000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      const controller = active;
      active = null;
      controller?.abort();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [shopId, today, revision]);
  const now = koreaNow();
  const times = [
    ...new Set(
      slots
        .filter(
          (s) =>
            s.date === dates[day] &&
            `${s.date}T${s.startTime.slice(0, 5)}` > now.slice(0, 16),
        )
        .map((s) => s.startTime.slice(0, 5)),
    ),
  ].sort();
  return (
    <section className="v2-available-slots" aria-label="예약 가능 시간">
      <h3>예약 가능 시간</h3>
      <div className="v2-slot-days" aria-label="예약 날짜">
        {dates.map((date, i) => (
          <button key={date} aria-pressed={day === i} onClick={() => setDay(i)}>
            {["오늘", "내일", "모레"][i]}{" "}
            <small>{date.slice(5).replace("-", ".")}</small>
          </button>
        ))}
      </div>
      <div className="v2-slot-times" aria-live="polite">
        {loading ? (
          <p>예약 시간을 확인하고 있어요.</p>
        ) : error ? (
          <p>
            예약 시간을 불러오지 못했어요.{" "}
            <button onClick={() => setRevision((r) => r + 1)}>다시 시도</button>
          </p>
        ) : times.length ? (
          times.map((time) => <span key={time}>{time}</span>)
        ) : (
          <p>수집된 예약 가능 시간이 없어요. 네이버에서 확인해 주세요.</p>
        )}
      </div>
      <p className="v2-slot-note">
        네이버에서 수집한 시간이에요. 갱신 시차가 있어 최종 예약 가능 여부는
        네이버에서 확인해 주세요.
      </p>
    </section>
  );
}
