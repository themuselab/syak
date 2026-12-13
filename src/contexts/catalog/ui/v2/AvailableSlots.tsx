import { useEffect, useState } from "react";
import { portfolioApiBase } from "../hooks/usePortfolioFeed";
import "./available-slots.css";

type Slot = { date: string; startTime: string };
function koreaNow() {
  return new Date(Date.now() + 9 * 3600000).toISOString();
}
export function AvailableSlots({ shopId }: { shopId: string }) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [today, setToday] = useState(() => koreaNow().slice(0, 10));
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
  }, [shopId, today]);
  const now = koreaNow();
  const times = [
    ...new Set(
      slots
        .filter(
          (s) =>
            s.date === today &&
            `${s.date}T${s.startTime.slice(0, 5)}` > now.slice(0, 16),
        )
        .map((s) => s.startTime.slice(0, 5)),
    ),
  ].sort();
  if (loading || error || !times.length) return null;
  return <small className="v2-primary-text">오늘 빈자리 {times.length}개</small>;
}
