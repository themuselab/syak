# 지역 SEO · GEO · AEO · AI 가시성 운영

2026-12-08 적용. 소비자 v2의 사진 탐색 → 로그인 → 샵 상세 → 네이버 예약 이동 흐름을 설명한다. GSC 제출은 운영자가 직접 진행한다.

## 공개 주소

- 사이트맵: https://www.themuselab.kr/sitemap.xml
- 출처·집계 기준: https://www.themuselab.kr/about-data.html
- AI용 안내 링크 모음: https://www.themuselab.kr/llms.txt
- 예시: https://www.themuselab.kr/nail/gangnam/

지역·업종 페이지는 로그인 및 JavaScript 실행 없이 완성 HTML을 반환한다. 일반 사용자와 검색 로봇에 같은 본문을 제공하며, 소비자 상세의 로그인 정책을 우회하지 않는다.

## 반영 기준

- SEO: 고유 제목·설명, 정규 URL, 기존 한글 URL 301, 없는 지역 404, 업종/지역 내부 링크, 이미지 alt, 사이트맵.
- GEO/AEO: 본문 첫 부분의 직접 답변, 실제 표본 수·가격 산식, 예약 절차, 질문과 답변, 출처·수정 연락처. JSON-LD CollectionPage/ItemList/LocalBusiness/BreadcrumbList/FAQPage는 실제 본문과 동일한 정보만 표현한다.
- AVO는 AI 답변에서의 브랜드 언급·인용 가시성으로 운영한다. 음성 질문에도 읽기 쉬운 짧은 질문/답변을 제공하지만, 이 서비스에 맞지 않는 Speakable·확정 예약 Offer 마크업은 사용하지 않는다.
- FAQ와 llms.txt는 내용 전달 보조 수단이다. 특정 리치 결과·AI 인용·순위 상승을 보장하는 설정은 아니다.
- 지역 최저가격은 **소개된 매장의 샵별 최저 등록가격**이다. 동일 시술 평균이나 사진 속 디자인 견적이 아니다. 예약 수집값을 현재 예약 확정 가능으로 표현하지 않는다.

## 데이터 갱신

`scraper/seo_generate.py`는 운영 API의 `/internal/shops/seo` 결과를 `api/regions.json`으로 만든다. 실행 환경에 `API_BASE_URL`과 `INTERNAL_API_KEY`가 필요하다. 키는 저장소에 넣지 않는다.

- `generatedAt`: 목록 집계 시각. 매장의 개별 원본 수집 시각이 아니다.
- `updatedAt`: 페이지 데이터가 바뀔 때만 갱신. 동일 내용 재집계 시 이전 값을 유지한다.
- `_seo-data.js`의 `EDITED_AT`: 템플릿 문구가 실질적으로 변경된 날짜. 요청마다 현재 날짜를 만들지 않는다.
- 억제 목록은 렌더러·사이트맵·RSS가 공통으로 적용한다. 유효 매장 5곳 미만이면 목록에서 제외한다.
- 페이지 본문은 집계 시각, 사이트맵은 실제 데이터/편집 변경 시각을 사용한다. 갱신 후 테스트·배포가 필요하며 DB 변경 즉시 이 정적 집계 파일이 바뀌는 것은 아니다.

## 배포와 IndexNow

1. 데이터 생성 후 `node --test scripts/seo-navigation.test.mjs scripts/seo-contract.test.mjs` 실행.
2. 웹 빌드·배포가 끝난 뒤 운영 URL과 사이트맵 확인.
3. `node scripts/indexnow.mjs` 실행. 공개 키 파일을 먼저 검증하고 동일 호스트의 사이트맵 URL만 중복 제거하여 최대 10,000개씩 네이버 IndexNow 엔드포인트에 전송한다.
4. HTTP 200은 접수, 202는 키 확인 대기다. 색인 완료로 보고하지 않는다. 반복 제출로 순위를 높일 수 없으므로 콘텐츠 변경 후에만 실행한다.

## 성과 확인

기존 `seo_landing`, `seo_cta_click`, 샵 상세·네이버 이동 이벤트를 유지한다. 같은 목적의 이벤트를 추가하여 GA 데이터와 섞지 않는다.

- GSC: 지역 URL별 노출·클릭·CTR·평균 순위 및 색인 제외 사유. 배포 전후 같은 기간을 비교한다.
- GA4: `/nail/`, `/hair/` 등 랜딩 경로별 유입 → `seo_cta_click` → 상세 → 네이버 이동. AI 서비스에서 링크를 클릭한 유입은 세션 소스/매체와 추천 도메인으로 확인한다. 추천 정보가 없는 방문도 있어 전체 AI 인용 수와 같지 않다.
- AI 가시성: 같은 지역·업종 질문을 정해 ChatGPT/Gemini/Perplexity 등에서 샥 언급 여부, 정확한 인용 URL, 가격·예약 설명의 정확성, 확인 날짜를 수동 기록한다. 검색 결과 순위와 별도 지표로 관리한다.
- 핵심 KPI는 파트너샵 상세 유입과 네이버 이동이다. 예약 완료는 샥에서 확인되지 않으므로 추정 클릭을 실제 예약 완료로 표시하지 않는다.

공식 참고: [Google AI 검색 안내](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide), [IndexNow 프로토콜](https://www.indexnow.org/documentation).

## 적용 확인 기록

- 2026-12-08 운영 RDS 재집계: 지역 페이지 962개, 업종 허브 8개. 사이트맵은 홈·출처 안내를 포함해 972개 URL.
- 2026-12-08 08:50 KST 네이버 IndexNow에 972개 URL 제출, HTTP 200 접수. 색인 완료 판정은 아니다.
- 공용 api.indexnow.org는 SiteVerificationNotCompleted(403)를 반환하여, 기존에 사용하던 네이버 엔드포인트로 제출했다.
- 전체 로컬 렌더 계약 검사, 타입 검사, 린트(기존 경고 1개), 웹 빌드 및 GitHub CI 통과. 운영 대표 업종·사이트맵·출처 문서 HTTP 200, 없는 지역 404 확인.
- 테스트 PC에서 Googlebot/OAI-SearchBot 이름의 요청은 200, PerplexityBot 이름의 요청은 Cloudflare 403. User-Agent 모방 결과만으로 실제 검증된 크롤러의 접근 여부를 확정할 수 없으므로 Cloudflare 설정을 별도로 확인해야 한다.
