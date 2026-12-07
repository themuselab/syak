import * as districts from "../../../../shared/domain/category";
export const groups = [
  ["서울", districts.SEOUL_GU],
  ["경기", districts.GYEONGGI_SI],
  ["인천", districts.INCHEON_GU],
  ["부산", districts.BUSAN_GU],
  ["대구", districts.DAEGU_GU],
  ["대전", districts.DAEJEON_GU],
  ["울산", districts.ULSAN_GU],
  ["광주", districts.GWANGJU_GU],
  ["세종", districts.SEJONG_SI],
  ["강원", districts.GANGWON_SI],
  ["충청", districts.CHUNGCHEONG_SI],
  ["경상", districts.GYEONGSANG_SI],
  ["전라", districts.JEOLLA_SI],
  ["제주", districts.JEJU_SI],
] as const;
const key = "syak.portfolio.region.v1";
export function readPortfolioRegion(): string | null {
  try {
    const value = localStorage.getItem(key);
    return value === "" ||
      groups.some(([, items]) =>
        (items as readonly string[]).includes(value ?? ""),
      )
      ? value
      : null;
  } catch {
    return null;
  }
}
export function savePortfolioRegion(region: string) {
  try {
    localStorage.setItem(key, region);
  } catch {
    /* This visit still works when storage is unavailable. */
  }
}

