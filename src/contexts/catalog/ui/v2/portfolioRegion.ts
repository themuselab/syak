import * as districts from "../../../../shared/domain/category";

// 도 단위 라벨은 데이터에 시·군 이름만 있어 여기서 나눈다. 시트의 표시 순서이기도 하다.
export const groups: readonly (readonly [sido: string, items: readonly string[]])[] = [
  ["서울", districts.SEOUL_GU],
  ["부산", districts.BUSAN_GU],
  ["대구", districts.DAEGU_GU],
  ["인천", districts.INCHEON_GU],
  ["광주", districts.GWANGJU_GU],
  ["대전", districts.DAEJEON_GU],
  ["울산", districts.ULSAN_GU],
  ["세종", districts.SEJONG_SI],
  ["경기", districts.GYEONGGI_SI],
  ["강원", districts.GANGWON_SI],
  ["충북", ["청주시", "충주시", "제천시"]],
  ["충남", ["천안시", "아산시", "서산시", "당진시", "공주시"]],
  ["전북", ["전주시", "익산시", "군산시", "정읍시", "남원시"]],
  ["전남", ["여수시", "순천시", "목포시", "광양시", "나주시"]],
  ["경북", ["포항시", "구미시", "경산시", "경주시", "안동시", "김천시", "영주시"]],
  ["경남", ["창원시", "김해시", "양산시", "거제시", "통영시", "진주시", "사천시", "밀양시", "함안군", "거창군"]],
  ["제주", districts.JEJU_SI],
];
/** 아직 고를 수 없는 시/도. 이미 저장된 값과 ?gu= 링크는 계속 동작한다. */
export const comingSoon: readonly string[] = ["제주"];

export function districtsOf(sido: string): string[] {
  const items = groups.find(([name]) => name === sido)?.[1] ?? [];
  return [...items].sort((a, b) => a.localeCompare(b, "ko"));
}
export function sidoOf(region: string): string {
  return groups.find(([name, items]) => name === region || items.includes(region))?.[0] ?? "";
}
/** "강남구" → "강남", "부산 해운대구" → "해운대". 한 글자가 되는 "중구"와 광역시와 겹치는 "광주시"는 그대로 둔다. */
export function shortName(sido: string, region: string): string {
  const name = region.startsWith(`${sido} `) ? region.slice(sido.length + 1) : region;
  const short = name.replace(/[시군구]$/, "");
  return short.length < 2 || groups.some(([other]) => other === short) ? name : short;
}

const key = "syak.portfolio.region.v1";
/** null이면 아직 고르거나 건너뛴 적이 없는 기기다. ""는 전체 지역. */
export function readPortfolioRegion(): string | null {
  try {
    const value = localStorage.getItem(key);
    return value === "" || (value && sidoOf(value)) ? value : null;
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
