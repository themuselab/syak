import { useEffect, useState } from "react";
import type { PortfolioCard } from "../../domain/portfolio";
const key = "syak.portfolio.saved-designs.v1";
function read(): PortfolioCard[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value)
      ? value
          .filter(
            (x): x is PortfolioCard =>
              x &&
              typeof x.id === "string" &&
              typeof x.shopId === "string" &&
              typeof x.imageUrl === "string",
          )
          .slice(0, 200)
      : [];
  } catch {
    return [];
  }
}
export function useSavedDesigns() {
  const [saved, setSaved] = useState<PortfolioCard[]>(read);
  const [error, setError] = useState("");
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === key || event.key === null) setSaved(read());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const toggle = (card: PortfolioCard) => {
    const current = read();
    if (!current.some((c) => c.id === card.id) && current.length >= 200) {
      setError(
        "디자인은 최대 200개까지 저장할 수 있어요. 저장한 디자인을 정리한 뒤 다시 시도해 주세요.",
      );
      return;
    }
    const next = current.some((c) => c.id === card.id)
      ? current.filter((c) => c.id !== card.id)
      : [card, ...current].slice(0, 200);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setSaved(next);
      setError("");
    } catch {
      setError(
        "이 브라우저에서 사진을 저장할 수 없어요. 저장 공간과 브라우저 설정을 확인해 주세요.",
      );
    }
  };
  return { saved, toggle, error };
}
