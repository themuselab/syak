import { useEffect, useRef, useState } from "react";
import {
  districtsOf,
  readPortfolioRegion,
  savePortfolioRegion,
} from "./portfolioRegion";

export type RegionVariation = "A" | "B";
type Source = "auto" | "button";
type Send = (
  name: string,
  properties: Record<string, string | number | boolean>,
) => void;

const DECISION_MS = 2500;
const assignmentKey = "syak.region.experiment.v1";

/** 지역·샵·사진을 정하고 들어온 방문(SEO 랜딩, 딥링크)은 실험 대상이 아니다. */
export function isRegionExperimentEntry(...urls: string[]): boolean {
  return urls.every((value) => {
    const { pathname, searchParams } = new URL(value);
    return (
      !/^\/shop(\/|$)/.test(pathname) &&
      !["gu", "cat", "shop", "photo"].some((name) => searchParams.has(name))
    );
  });
}
function entryUrl(): string {
  const [entry] = performance.getEntriesByType?.("navigation") ?? [];
  return /^https?:/.test(entry?.name ?? "") ? entry.name : location.href;
}
/** 저장이 안 되는 브라우저는 기기 ID도 매번 바뀌어 같은 그룹을 유지할 수 없다. */
function canPersist(): boolean {
  try {
    localStorage.setItem(`${assignmentKey}.test`, "1");
    localStorage.removeItem(`${assignmentKey}.test`);
    return true;
  } catch {
    return false;
  }
}
function readAssignment(experimentKey?: number): RegionVariation | undefined {
  try {
    const [saved, variation] = (localStorage.getItem(assignmentKey) ?? "").split(":");
    if (!experimentKey || saved !== String(experimentKey)) return undefined;
    return variation === "A" || variation === "B" ? variation : undefined;
  } catch {
    return undefined;
  }
}

/** 지역 시트의 열림·단계·이벤트와 첫 진입 A/B(A=자율 선택, B=자동으로 열기). */
export function useRegionOnboarding({
  experimentKey,
  decide,
  send,
  region,
  onRegion,
}: {
  experimentKey?: number;
  decide: (
    key: number,
    ready: () => boolean,
  ) => Promise<RegionVariation | undefined>;
  send: Send;
  region: string;
  onRegion: (region: string) => void;
}) {
  const [source, setSource] = useState<Source | null>(null);
  const [sido, setSido] = useState("");
  const opened = useRef<Source | null>(null);
  const variation = useRef<RegionVariation | undefined>(undefined);

  const emit = (
    event: "view" | "select" | "skip",
    from: Source,
    properties: Record<string, string | number | boolean> = {},
  ) =>
    send(`region_onboarding_${event}`, {
      ...properties,
      source: from,
      variation: variation.current ?? readAssignment(experimentKey) ?? "none",
    });
  const open = (from: Source) => {
    if (opened.current) return;
    opened.current = from;
    setSido("");
    setSource(from);
    emit("view", from);
  };
  const close = () => {
    opened.current = null;
    setSource(null);
  };
  const apply = (next: string, properties: { sido: string; gu: string; step: number }) => {
    const from = opened.current;
    if (!from) return;
    emit("select", from, { ...properties, applied: true });
    savePortfolioRegion(next);
    onRegion(next);
    close();
  };
  const skip = (method: "link" | "dismiss") => {
    const from = opened.current;
    if (!from) return;
    emit("skip", from, { step: sido ? 2 : 1, method });
    // ?gu= 등으로 이미 보고 있는 지역은 건드리지 않는다.
    if (!region && readPortfolioRegion() === null) savePortfolioRegion("");
    close();
  };

  const autoOpen = useRef(open);
  autoOpen.current = open;
  const evaluate = useRef(decide);
  evaluate.current = decide;
  useEffect(() => {
    if (
      !experimentKey ||
      readPortfolioRegion() !== null ||
      !canPersist() ||
      !isRegionExperimentEntry(entryUrl(), location.href)
    )
      return;
    let active = true;
    let interacted = false;
    const interact = () => {
      interacted = true;
    };
    const inputs = ["pointerdown", "touchstart", "wheel", "keydown"] as const;
    const path = location.pathname;
    const start = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", start);
      const deadline = performance.now() + DECISION_MS;
      // A/B 배정(=노출 기록) 직전에 확인한다. 두 그룹에 같은 조건이며 사용자의 조작 여부로는 거르지 않는다.
      const ready = () =>
        active &&
        performance.now() < deadline &&
        location.pathname === path &&
        readPortfolioRegion() === null;
      void evaluate.current(experimentKey, ready).then((assigned) => {
        if (!assigned || !active) return;
        variation.current = assigned;
        try {
          localStorage.setItem(assignmentKey, `${experimentKey}:${assigned}`);
        } catch {
          /* Only used to label later events. */
        }
        // 이미 둘러보기 시작한 B는 방해하지 않는다. 그래도 B로 집계되고 다음 진입 때 열린다.
        if (assigned === "B" && !interacted) autoOpen.current("auto");
      });
    };
    for (const name of inputs)
      window.addEventListener(name, interact, { capture: true, passive: true });
    document.addEventListener("visibilitychange", start);
    start();
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", start);
      for (const name of inputs)
        window.removeEventListener(name, interact, { capture: true });
    };
  }, [experimentKey]);

  return {
    isOpen: source !== null,
    open: () => open("button"),
    back: () => (sido ? setSido("") : skip("dismiss")),
    sheet: {
      selected: region,
      sido,
      onSido: (name: string) => {
        const items = districtsOf(name);
        if (items.length === 1) {
          apply(items[0], { sido: name, gu: items[0], step: 1 });
          return;
        }
        if (opened.current)
          emit("select", opened.current, { sido: name, step: 1, applied: false });
        setSido(name);
      },
      onDistrict: (next: string) =>
        apply(next, { sido, gu: next === sido ? "전체" : next, step: 2 }),
      onClear: () =>
        apply("", { sido: "전체", gu: "전체", step: sido ? 2 : 1 }),
      onSkip: () => skip("link"),
      onDismiss: () => skip("dismiss"),
    },
  };
}
